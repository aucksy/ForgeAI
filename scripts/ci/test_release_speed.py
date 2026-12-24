#!/usr/bin/env python3
"""Self-tests for the release-speed fixes (R-898, owner 4 Dec 2026: "I need the no gaps framework, but you need to
optimize everything"). Every No Gaps gate stays; these prove where the proof is read and that the release waits.
Seconds; no network (a fake GitHub API), git only in a temporary folder.

Run: python3 -m unittest discover -s scripts/ci -p 'test_release_speed.py'   (ci.yml and release-apk.yml run it)
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import card_check as cc  # noqa: E402
import phone_gate as pg  # noqa: E402


def setUpModule():
    """R-1070 back-fill (17 Dec 2026): docs/qa/fix-me.json now holds real blocks (uat-r1014-declined.yaml,
    uat-rel-r482-d-swap.yaml), and every release check read it, so these tests went red (ci.yml run 50014044831).
    A test never reads the live fix list: here it reads an empty one; a test that names its own file still reads it."""
    import fix_me
    global _REAL_FIX_ME_LOAD
    _REAL_FIX_ME_LOAD = fix_me.load
    fix_me.load = lambda path=None: (fix_me.blank() if path in (None, fix_me.LIST_PATH)
                                     else _REAL_FIX_ME_LOAD(path))


def tearDownModule():
    import fix_me
    fix_me.load = _REAL_FIX_ME_LOAD
import precommit_fast as pf  # noqa: E402
import qa_dispatch as qd  # noqa: E402
import red_flows as rf  # noqa: E402
import release_preflight as rp  # noqa: E402
import release_ready as rr  # noqa: E402

STD = [g for g in cc.GATES if g != "G2_goldfish"]


def card(cid="R-700", status="active", done=(), lane="standard", **kw):
    c = {"id": cid, "title": "t", "lane": lane, "family": "a cause", "approved_by": "his words", "status": status,
         "gates": {g: {"done": g in done, "evidence": "run 47000000001" if g in done else ""} for g in cc.GATES}}
    c.update(kw)
    return c


# ---------------------------------------------------------------- fix 1: the release-ready count

class ReleaseReady(unittest.TestCase):
    def test_blocking_cards_and_commits(self):
        ids, commits = rr.blocking(["R-896: code is in this release but G4_build not done with evidence",
                                    "R-883: code is in this release but G6_proven not done with evidence",
                                    "R-896: and a TEST fault", "commit abcd1234 changes 1 app file(s) ..."])
        self.assertEqual(ids, ["R-883", "R-896"])
        self.assertEqual(len(commits), 1)

    def test_headline(self):
        self.assertEqual(rr.headline(["R-883", "R-896"], [], "v0.81.0"),
                         "2 cards block the next release (code since v0.81.0): R-883, R-896")
        self.assertIn("1 card blocks", rr.headline(["R-1000"], [], None))
        self.assertIn("release-ready", rr.headline([], [], "v0.81.0"))


class ReadyPoint(unittest.TestCase):
    """Fix B (owner, 4 Dec 2026): an unready change waits for next Sunday; the release is cut before it, never with
    it (no unfinished code ships)."""

    def test_the_newest_commit_before_an_unready_card_is_release_ready(self):
        cards = {"R-701": card("R-701", done=STD[:-1]), "R-702": card("R-702", done=["G0_family"])}
        commits = [("c3", "R-702: later", ["apps/mobile/b.ts"]), ("c2", "R-701: ready", ["apps/mobile/a.ts"]),
                   ("c1", "notes", ["PROGRESS.md"])]
        self.assertEqual(rr.ready_point(commits, cards), ("c2", {"R-702"}))

    def test_all_ready_is_the_newest_commit(self):
        cards = {"R-701": card("R-701", done=STD[:-1])}
        self.assertEqual(rr.ready_point([("c2", "R-701: x", ["apps/a.ts"])], cards), ("c2", set()))

    def test_unready_card_still_blocks_a_release_that_holds_its_code(self):
        cards = {"R-702": card("R-702", done=["G0_family"])}
        self.assertTrue(cc.release_problems(cards, {"R-702"}))


# ---------------------------------------------------------------- fix 2a: proof on main counts at release

def git(d, *a):
    return subprocess.run(["git", *a], cwd=d, capture_output=True, text=True, check=True).stdout.strip()


class CardsFromMain(unittest.TestCase):
    """v1.0.0 <- B (tag v1.1.0: R-700's app code, its card still open) <- C on main (R-700's proof written)."""

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        d = self.d = self.dir.name
        git(d, "init", "-q", "-b", "main")
        git(d, "config", "user.email", "t@t")
        git(d, "config", "user.name", "t")
        os.makedirs(os.path.join(d, "docs", "changes"))
        os.makedirs(os.path.join(d, "apps", "mobile"))
        self.write("apps/mobile/a.ts", "1")
        git(d, "add", "-A")
        git(d, "commit", "-q", "-m", "start")
        git(d, "tag", "v1.0.0")
        self.write("apps/mobile/a.ts", "2")
        self.write("docs/changes/R-700.json", json.dumps(card(done=["G0_family", "G1_design", "G3_tests_first"])))
        git(d, "add", "-A")
        git(d, "commit", "-q", "-m", "R-700: the change")
        self.tag = git(d, "rev-parse", "HEAD")
        git(d, "tag", "v1.1.0")
        self.write("docs/changes/R-700.json", json.dumps(card(done=STD[:-1])))
        git(d, "add", "-A")
        git(d, "commit", "-q", "-m", "R-700: proof (card only)")
        self.cwd = os.getcwd()
        os.chdir(d)

    def tearDown(self):
        os.chdir(self.cwd)
        self.dir.cleanup()

    def write(self, rel, text):
        os.makedirs(os.path.dirname(os.path.join(self.d, rel)), exist_ok=True)
        with open(os.path.join(self.d, rel), "w", encoding="utf-8") as f:
            f.write(text)

    def check(self, *extra):
        git(self.d, "checkout", "-q", self.tag)
        return cc.main(["--release", "--head", self.tag, "--since", "v1.0.0", "--summary", os.devnull, *extra])

    def test_the_tags_own_copy_still_blocks(self):
        self.assertEqual(self.check(), 1)

    def test_main_newer_proof_counts_without_moving_the_tag(self):
        self.assertEqual(self.check("--cards-ref", "main"), 0)

    def test_a_ref_that_does_not_hold_the_tag_is_not_used(self):
        git(self.d, "checkout", "-q", "-b", "side", "v1.0.0")
        self.write("docs/changes/R-700.json", json.dumps(card(done=STD[:-1])))
        git(self.d, "add", "-A")
        git(self.d, "commit", "-q", "-m", "side")
        self.assertEqual(self.check("--cards-ref", "side"), 1)

    def test_load_cards_from_a_ref(self):
        cards, problems = cc.load_cards(".", "main")
        self.assertEqual(problems, [])
        self.assertTrue(cards["R-700"]["gates"]["G6_proven"]["done"])
        self.assertIsNone(cc.load_cards(".", "no-such-ref"))

    def test_release_ready_reads_main(self):
        ids, commits, _p, base, point = rr.judge("main")
        self.assertEqual((ids, commits, point), ([], [], None))


class MergeCards(unittest.TestCase):
    def test_newer_wins_and_tag_only_card_is_kept(self):
        out = cc.merge_cards({"R-1": "old", "R-2": "tag only"}, {"R-1": "new"})
        self.assertEqual(out, {"R-1": "new", "R-2": "tag only"})


# ---------------------------------------------------------------- fix 2b + 3: the build check and the waits

class FakeApi:
    """A tiny GitHub: commits B (tag) -> A; ci runs and phone runs per commit, changing over polls."""

    def __init__(self):
        self.ci = {}          # sha -> list of run dicts (or a callable(poll) -> list)
        self.phone = {}       # sha -> list of (title, status, conclusion)
        self.posts = []
        self.polls = 0

    def api(self, path):
        if "/commits/" in path:
            sha = path.rsplit("/", 1)[1]
            return {"parents": [{"sha": "A"}]} if sha == "B" else {"parents": []}
        sha = path.split("head_sha=")[1].split("&")[0]
        if f"/workflows/{pg.CI_WORKFLOW}/" in path:
            v = self.ci.get(sha, [])
            return {"workflow_runs": v(self) if callable(v) else v}
        v = self.phone.get(sha, [])
        rows = v(self) if callable(v) else v
        journeys = f"/workflows/{pg.JOURNEY_WORKFLOW}/" in path
        runs = [{"id": 100 + i, "html_url": f"u{i}", "head_sha": sha, "display_title": t, "status": st,
                 "conclusion": c} for i, (t, st, c) in enumerate(rows) if pg.journey_run(t) == journeys]
        if "status=success" in path:
            runs = [r for r in runs if r["conclusion"] == "success"]
        if "status=failure" in path:
            runs = [r for r in runs if r["conclusion"] == "failure"]
        return {"workflow_runs": runs}

    def post(self, path, body):
        self.posts.append((path, body))
        return 204


def ci_run(sha, status="completed", conclusion="success"):
    return {"id": 9, "html_url": "ci", "head_sha": sha, "status": status, "conclusion": conclusion}


class Waits(unittest.TestCase):
    def setUp(self):
        self.fake = FakeApi()
        self.saved = {k: getattr(pg, k) for k in ("api", "api_post", "only_paperwork", "say", "CI_WAIT_SECONDS",
                                                  "CI_DISPATCH_REF", "PHONE_WAIT_SECONDS", "PHONE_POLL_SECONDS",
                                                  "lane_runs", "round_reader", "fault_rows")}
        self.sleep = pg.time.sleep
        pg.api, pg.api_post = self.fake.api, self.fake.post
        pg.say = lambda m: pg.lines.append(m)
        pg.lane_runs = lambda lane: []  # no nightly runs here: the runs on the commit decide
        # R-1099: the verdict has its own tests (test_phone_gate.Verdict); here only the waiting counts. A whole round
        # is one piece with every must-pass part, green or red as the run is.
        import types
        parts = " ".join(sorted(pg.must_pass("android")))
        pg.fault_rows = lambda: [{"id": "TF-1", "verdict": "CLOUD", "runs": [1]}]
        pg.round_reader = lambda run: (
            [{"name": "plan", "conclusion": "success"}, {"name": "build", "conclusion": "success"},
             {"name": "device-qa (1-x)", "conclusion": run["conclusion"]}],
            [{"shard": "1-x", "parts": parts}],
            {"1-x": "".join(f"[qa] PART {p.upper()} " + ("PASSED on its first try\n" if run["conclusion"] == "success"
                                                         else "FAILED\n") for p in parts.split())
             + "[qa] SCAN CLEAN\n[qa] status outside the u-parts: 0 (x)\n"})
        fakes = {"card_ready": types.SimpleNamespace(release_items=lambda sha: []),
                 "not_working": types.SimpleNamespace(build=lambda *a: {"items": [], "text": ""}, has_go=lambda m: False),
                 "database_job": types.SimpleNamespace(check=lambda sha: None)}
        old = {m: sys.modules.get(m) for m in fakes}
        self.addCleanup(lambda: [sys.modules.pop(m) if s is None else sys.modules.__setitem__(m, s)
                                 for m, s in old.items()])
        sys.modules.update(fakes)
        self.paper = True
        pg.only_paperwork = lambda base, head, build_check=False: self.paper
        pg.CI_WAIT_SECONDS, pg.CI_DISPATCH_REF, pg.PHONE_WAIT_SECONDS, pg.PHONE_POLL_SECONDS = 0, "", 0, 1
        pg.time.sleep = lambda s: setattr(self.fake, "polls", self.fake.polls + 1)
        pg._CI_ANCESTOR.clear()
        pg._CI_STARTED.clear()
        pg.lines.clear()
        pg.REPORT.update({"missing": [], "partial": {}, "ci": ""})
        self.env = {k: os.environ.get(k) for k in ("GITHUB_SHA", "GITHUB_REF_TYPE", "GITHUB_EVENT_NAME",
                                                   "SKIP_PHONE_GATE", "PHONE_GATE_REPORT")}
        os.environ.update({"GITHUB_SHA": "B", "GITHUB_REF_TYPE": "branch", "GITHUB_EVENT_NAME": "push",
                           "SKIP_PHONE_GATE": "false"})

    def tearDown(self):
        for k, v in self.saved.items():
            setattr(pg, k, v)
        pg.time.sleep = self.sleep
        for k, v in self.env.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    # fix 2b
    def test_green_build_check_on_a_paperwork_parent_counts(self):
        self.fake.ci = {"A": [ci_run("A")]}
        self.assertTrue(pg.ci_ok("B"), pg.lines)
        self.assertEqual(self.fake.posts, [])

    def test_a_code_change_after_it_does_not_count(self):
        self.fake.ci = {"A": [ci_run("A")]}
        self.paper = False
        self.assertFalse(pg.ci_ok("B"))
        self.assertEqual(pg.REPORT["ci"], "none")

    def test_a_red_parent_does_not_count(self):
        self.fake.ci = {"A": [ci_run("A", conclusion="failure")]}
        self.assertFalse(pg.ci_ok("B"))

    def test_red_on_the_commit_still_fails(self):
        self.fake.ci = {"B": [ci_run("B", conclusion="failure")], "A": [ci_run("A")]}
        self.assertFalse(pg.ci_ok("B"))
        self.assertEqual(pg.REPORT["ci"], "fail")

    # fix 3: start the build check and wait for it
    def test_no_build_check_is_started_and_waited_for(self):
        pg.CI_WAIT_SECONDS, pg.CI_DISPATCH_REF = 3600, "v9.9.9"
        self.paper = False
        self.fake.ci = {"B": lambda f: [ci_run("B")] if f.posts and f.polls >= 2 else
                        ([ci_run("B", "in_progress", None)] if f.posts and f.polls >= 1 else [])}
        self.assertTrue(pg.ci_ok("B"), pg.lines)
        self.assertEqual(self.fake.posts, [(f"/repos/{pg.REPO}/actions/workflows/{pg.CI_WORKFLOW}/dispatches",
                                            {"ref": "v9.9.9"})])

    def test_a_running_build_check_that_ends_red_fails(self):
        pg.CI_WAIT_SECONDS = 3600
        self.fake.ci = {"B": lambda f: [ci_run("B", conclusion="failure")] if f.polls else
                        [ci_run("B", "in_progress", None)]}
        self.assertFalse(pg.ci_ok("B"))

    def test_the_wait_has_a_limit(self):
        self.fake.ci = {"B": [ci_run("B", "in_progress", None)]}
        self.assertFalse(pg.ci_ok("B"))
        self.assertEqual(pg.REPORT["ci"], "wait")

    # fix 3: a phone run in progress on the commit is waited for
    def test_a_running_phone_run_is_waited_for(self):
        pg.PHONE_WAIT_SECONDS = 3600
        self.fake.ci = {"B": [ci_run("B")]}
        whole, jour = "Device QA (Android emulator)", "Cross-role journeys (owner phone, api 34)"
        owner = "Device QA (owner phone, api 34)"
        self.fake.phone = {"B": lambda f: [(whole, "completed", "success"), (jour, "completed", "success"),
                                      (owner, "completed", "success")]
                           if f.polls >= 2 else [(whole, "in_progress", None), (jour, "completed", "success"),
                                                         (owner, "completed", "success")]}
        self.assertEqual(pg.main(), 0, pg.lines)
        self.assertEqual(self.fake.polls, 2)

    def test_a_phone_run_that_ends_red_blocks(self):
        pg.PHONE_WAIT_SECONDS = 3600
        self.fake.ci = {"B": [ci_run("B")]}
        whole, jour = "Device QA (Android emulator)", "Cross-role journeys (owner phone, api 34)"
        owner = "Device QA (owner phone, api 34)"
        self.fake.phone = {"B": lambda f: [(whole, "completed", "failure"), (jour, "completed", "success"),
                                      (owner, "completed", "success")]
                           if f.polls >= 1 else [(whole, "queued", None), (jour, "completed", "success"),
                                                         (owner, "completed", "success")]}
        self.paper = False  # nothing on A covers it
        self.assertEqual(pg.main(), 1)

    def test_no_run_going_fails_at_once_and_reports(self):
        pg.PHONE_WAIT_SECONDS = 3600
        rep = os.path.join(tempfile.mkdtemp(), "r.json")
        os.environ["PHONE_GATE_REPORT"] = rep
        self.paper = False
        self.assertEqual(pg.main(), 1)
        self.assertEqual(self.fake.polls, 0)
        with open(rep, encoding="utf-8") as f:
            r = json.load(f)
        self.assertEqual(r["missing"], ["default", "owner", "journeys"])  # R-1099: both phones
        self.assertEqual(r["ci"], "none")


# ---------------------------------------------------------------- fix 4: prove the tag commit first

class Preflight(unittest.TestCase):
    def test_dispatch_plan(self):
        plan = rp.dispatch_plan({"ci": "none", "missing": ["default", "journeys"], "partial": {"default": "u731"}})
        self.assertEqual(plan, [("ci",), ("qa", "u731", "default"), ("journeys",)])
        self.assertEqual(rp.dispatch_plan({"ci": "pass", "missing": ["default"], "partial": {}}),
                         [("qa", "", "default")])
        self.assertEqual(rp.dispatch_plan({"ci": "wait", "missing": []}), [])

    def test_several_partial_runs_start_side_by_side(self):
        # R-1069: the gate asks for up to 3 partial runs per phone ("only1;only2"); a fix-me blocker starts nothing.
        rep = {"ci": "pass", "missing": ["default", "owner", "fix-me list"], "partial": {"default": "c,j;u750", "owner": ""}}
        self.assertEqual(rp.dispatch_plan(rep), [("qa", "c,j", "default"), ("qa", "u750", "default"), ("qa", "", "owner")])
        self.assertEqual(rp.missing_lines(rep), [
            "phone run, profile default: a green partial run with only=c,j",
            "phone run, profile default: a green partial run with only=u750",
            "phone run, profile owner: a green whole run on API 34 covering this commit",
            "fix-me list: needs a fix first (the release check's summary says what)"])

    def test_missing_lines_say_exactly_what(self):
        out = rp.missing_lines({"ci": "wait", "missing": ["default"], "partial": {"default": "u731,uat"}})
        self.assertEqual(out, ["build check (ci.yml): still running",
                               "phone run, profile default: a green partial run with only=u731,uat"])


# ---------------------------------------------------------------- fix 5: fast checks before each commit

class Precommit(unittest.TestCase):
    def test_plan_picks_only_what_changed(self):
        p = pf.plan(["docs/changes/R-898.json", "apps/mobile/qa/uat-a2.yaml", "PROGRESS.md"])
        self.assertEqual(p["cards"], ["docs/changes/R-898.json"])
        self.assertEqual(p["flows"], ["apps/mobile/qa/uat-a2.yaml"])
        self.assertFalse(p["alarm"] or p["e2e"])
        self.assertTrue(pf.plan(["apps/mobile/qa/run-device-qa.sh"])["alarm"])
        self.assertEqual(pf.plan(["README.md"]), {"cards": [], "flows": [], "alarm": False, "e2e": False})

    def test_card_mistakes_are_caught(self):
        self.assertTrue(pf.card_file_problems("docs/changes/R-900.json", "{bad"))
        self.assertTrue(any("id inside" in p for p in
                            pf.card_file_problems("docs/changes/R-900.json", json.dumps(card("R-901")))))
        self.assertTrue(pf.card_file_problems("docs/changes/R-900.json", json.dumps(card("R-900", lane="huge"))))
        self.assertEqual(pf.card_file_problems("docs/changes/R-900.json", json.dumps(card("R-900"))), [])


# ---------------------------------------------------------------- fix 6: one owner per phone run

class OneOwner(unittest.TestCase):
    def runs(self, *rows):
        return [{"id": i, "head_sha": s, "status": st, "display_title": t} for i, (t, s, st) in enumerate(rows, 1)]

    def test_run_names_are_read(self):
        self.assertEqual(qd.run_key("Device QA (partial u731,uat, api 34, profile default)"),
                         (frozenset({"u731", "uat"}), "default", "34", ""))
        self.assertEqual(qd.run_key("Device QA (Android emulator)"), (frozenset(), "default", "34", ""))
        self.assertEqual(qd.run_key("Device QA (owner phone, api 34, + mk)"), (frozenset(), "owner", "34", ""))
        self.assertEqual(qd.run_key("Device QA (partial a, api 34, profile owner, env font=2.0)")[3], "font=2.0")

    def test_a_twin_queued_or_running_on_the_same_commit_is_found(self):
        want = qd.want_key("uat,u731", "default")
        rows = self.runs(("Device QA (partial u731,uat, api 34, profile default)", "S", "queued"))
        self.assertEqual(len(qd.twins(rows, "S", want)), 1)

    def test_other_parts_commits_or_finished_runs_are_not_twins(self):
        want = qd.want_key("u731", "default")
        rows = self.runs(("Device QA (partial u731,uat, api 34, profile default)", "S", "in_progress"),
                         ("Device QA (partial u731, api 34, profile owner)", "S", "in_progress"),
                         ("Device QA (partial u731, api 34, profile default)", "T", "in_progress"),
                         ("Device QA (partial u731, api 34, profile default)", "S", "completed"))
        self.assertEqual(qd.twins(rows, "S", want), [])


# ---------------------------------------------------------------- fix 7: red test SLA

class WholeRunCancels(unittest.TestCase):
    """R-927 (owner, 6 Dec 2026: "Fix it permanently"): a new whole run must not cancel a running whole run when only
    paperwork or phone-test files changed since its commit (run 47616316001 lost 5 pieces after 1 h 40 min)."""

    def runs(self, *rows):
        return [{"id": i, "head_sha": s, "status": st, "display_title": t, "head_branch": b}
                for i, (t, s, st, b) in enumerate(rows, 1)]

    def test_a_running_whole_run_on_the_branch_at_another_commit_would_be_cancelled(self):
        want = qd.want_key("", "default")
        rows = self.runs(("Device QA (Android emulator)", "OLD", "in_progress", "main"))
        self.assertEqual([r["id"] for r in qd.would_cancel(rows, "NEW", want, "main")], [1])

    def test_partials_other_phones_branches_same_commit_or_finished_runs_are_not_cancelled(self):
        want = qd.want_key("", "default")
        rows = self.runs(("Device QA (partial u705, api 34, profile default)", "OLD", "in_progress", "main"),
                         ("Device QA (owner phone, api 34)", "OLD", "in_progress", "main"),
                         ("Device QA (Android emulator)", "OLD", "in_progress", "other"),
                         ("Device QA (Android emulator)", "NEW", "in_progress", "main"),
                         ("Device QA (Android emulator)", "OLD", "completed", "main"))
        self.assertEqual(qd.would_cancel(rows, "NEW", want, "main"), [])

    def test_a_partial_request_never_cancels(self):
        rows = self.runs(("Device QA (Android emulator)", "OLD", "in_progress", "main"))
        self.assertEqual(qd.would_cancel(rows, "NEW", qd.want_key("u705", "default"), "main"), [])

    def test_refused_only_when_nothing_but_paperwork_or_phone_tests_changed(self):
        victim = {"id": 7, "head_sha": "OLD", "html_url": "u"}
        self.assertEqual(qd.cancel_refusal([victim], lambda base: True)["id"], 7)
        self.assertEqual(qd.cancel_refusal([victim], lambda base: ["apps/mobile/qa/r705_narrow.py"])["id"], 7)
        self.assertIsNone(qd.cancel_refusal([victim], lambda base: False))  # app code changed: cancelling is right

    def test_iphone_maestro_flows_are_paperwork_for_the_android_gate(self):
        self.assertTrue(pg.is_paperwork_path(".maestro/ios/plus-life.yaml"))
        self.assertFalse(pg.is_paperwork_path(".maestro/plus-life.yaml"))  # not an iPhone folder
        self.assertFalse(pg.is_paperwork_path("apps/mobile/src/plus/PlanScreen.tsx"))
        self.assertFalse(pg.is_build_paperwork_path(".maestro/ios/plus-life.yaml"))  # ci.yml still checks it

    def test_a_failed_compare_allows_the_run(self):
        def boom(base):
            raise OSError("GitHub down")
        self.assertIsNone(qd.cancel_refusal([{"id": 7, "head_sha": "OLD"}], boom))


class RedFlows(unittest.TestCase):
    H = 3600

    def ev(self, t, failed=(), green=False, covers=lambda f: True, run=1):
        return {"time": t * self.H, "run": run, "url": "", "failed": set(failed), "green": green, "covers": covers}

    def test_red_for_more_than_a_day_is_listed(self):
        rows = rf.red_flows([self.ev(0, ["a.yaml"], run=7), self.ev(10, ["a.yaml"], run=8)], now=25 * self.H)
        self.assertEqual([(r["flow"], r["run"]) for r in rows], [("a.yaml", 7)])

    def test_under_a_day_or_fixed_is_not(self):
        self.assertEqual(rf.red_flows([self.ev(0, ["a.yaml"])], now=23 * self.H), [])
        self.assertEqual(rf.red_flows([self.ev(0, ["a.yaml"]), self.ev(5, green=True)], now=48 * self.H), [])

    def test_a_green_run_that_did_not_run_it_does_not_clear_it(self):
        rows = rf.red_flows([self.ev(0, ["a.yaml"]), self.ev(5, green=True, covers=lambda f: f == "b.yaml")],
                            now=48 * self.H)
        self.assertEqual([r["flow"] for r in rows], ["a.yaml"])

    def test_lines(self):
        self.assertIn("No phone flow", rf.lines_for([])[0])


# ---------------------------------------------------------------- fix 8: Android does not wait for iPhone proof

class IphoneProof(unittest.TestCase):
    def ios_card(self, g6_checks, tag="check", **kw):
        c = card(done=[g for g in STD if g not in ("G6_proven", "G7_delivered")], touches=["none"],
                 iphone={"tag": tag, "real_iphone": ["none: no screen"]}, **kw)
        c["gates"]["G6_proven"] = {"done": False, "evidence": "Android run 47000000002 green", "checks": g6_checks}
        c["gates"]["G4_build"]["checks"] = {"iphone_build": "iPhone run 47000000003"}
        return c

    def test_only_iphone_open_does_not_block_android(self):
        c = self.ios_card({"examples_run": "run 47000000002", "iphone_flows": ""})
        self.assertEqual(cc.release_problems({"R-700": c}, {"R-700"}, platform="android"), [])

    def test_the_iphone_gate_still_blocks_it(self):
        c = self.ios_card({"examples_run": "run 47000000002", "iphone_flows": ""})
        out = cc.release_problems({"R-700": c}, {"R-700"}, platform="ios")
        self.assertTrue(out and "iphone_flows" in out[0], out)

    def test_a_non_iphone_open_item_still_blocks_android(self):
        c = self.ios_card({"examples_run": "", "iphone_flows": ""})
        self.assertTrue(cc.release_problems({"R-700": c}, {"R-700"}, platform="android"))

    def test_no_evidence_still_blocks_android(self):
        c = self.ios_card({"iphone_flows": ""})
        c["gates"]["G6_proven"]["evidence"] = "will run later"
        self.assertTrue(cc.release_problems({"R-700": c}, {"R-700"}, platform="android"))

    def test_iphone_gate_needs_run_ids_the_tag_owes(self):
        c = self.ios_card({"iphone_flows": "iPhone run 47000000004"}, tag="shared")
        c["gates"]["G6_proven"]["done"] = True
        self.assertEqual(cc.release_problems({"R-700": c}, {"R-700"}, platform="ios"), [])
        c["gates"]["G4_build"]["checks"]["iphone_build"] = "later"
        self.assertTrue(cc.release_problems({"R-700": c}, {"R-700"}, platform="ios"))
        self.assertEqual(cc.release_problems({"R-700": c}, {"R-700"}, platform="android"), [])


if __name__ == "__main__":
    unittest.main()
