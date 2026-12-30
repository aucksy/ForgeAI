#!/usr/bin/env python3
"""Self-tests for the one release command (R-1050 E: scripts/release.py), card readiness (D1: card_ready.py) and card
fill (D2: card_fill.py). Seconds; no network, no git (fakes only).

Run: python3 -m unittest discover -s scripts/ci -p 'test_release_cmd.py'   (ci.yml runs it)
"""
import datetime
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.dirname(HERE))
import card_check as cc  # noqa: E402
import card_fill as cf  # noqa: E402
import card_ready as cr  # noqa: E402
import not_working as nw  # noqa: E402
import release as rel  # noqa: E402

GOOD = 'Owner, 20 Dec 2026 21:05 IST: "release 0.85.0 with everything approved today"'
APP = '{\n  "expo": {\n    "name": "MettleUp",\n    "version": "0.84.0",\n    "android": {}\n  }\n}\n'
WN = "export const WHATS_NEW_LOG = [\n  {\n    version: '0.85.0',\n    date: '21 Dec 2026',\n    lines: [],\n  },\n]\n"


GO = f'Go with known problems 0.85.0 [{nw.list_code([{"id": "TF-901"}])}]: "go, the chart can wait" (20 Dec 2026 21:05)'
LIST = "Known problems in this version (aaaaaaaaa): 1.\n\n1. The chart shows the wrong week.\n" + "   - more\n" * 9


class FakeOps:
    def __init__(self, ready=True, gate=True, ios_built=False, wn=WN, fill=()):
        self.calls, self.ready, self.gate, self.ios_built, self.wn, self.fill = [], ready, gate, ios_built, wn, fill
        self.files = {rel.APP_JSON: APP, rel.WHATS_NEW: wn}

    def _c(self, name, *a):
        self.calls.append((name,) + a)

    def repo(self): return "o/r"
    def fetch(self): self._c("fetch")
    def checkout_problems(self): return []
    def head(self): return "a" * 40
    def fill_cards(self, write): self._c("fill", write); return list(self.fill)
    moved = False

    def commit_and_push(self, paths, msg):
        self._c("commit_and_push", tuple(paths), msg)
        if self.moved:
            raise rel.Stop(rel.push_problem("! [rejected]        HEAD -> main (fetch first)"))
        return "b" * 40

    def pause(self, v): self._c("pause", v); return "p" * 40
    def unpause(self, v): self._c("unpause", v); return "removed in cccccccccccc"

    def readiness(self, iphone):
        self._c("readiness", iphone)
        return {"ok": self.ready, "missing": [] if self.ready else ["R-901: G4 (a green build check, ci.yml) names no run id"],
                "code_ids": ["R-901"], "notes": []}

    fresh = None  # the commit of a rehearsal that passed in the last 30 minutes, with only papers after it

    def fresh_pass(self, sha): self._c("fresh_pass", sha); return self.fresh

    known = ()  # the phones that have a known problem: the real phone_gate.owner_go decides on the message

    def _phone(self, name, sha, message):
        import types
        import phone_gate as pg
        self._c(name, sha, message)
        self.said, stub, real = [], types.SimpleNamespace(
            build=lambda *a: {"items": [{"id": "TF-901"}], "text": LIST}, go_missing=nw.go_missing), sys.modules.get("not_working")
        pg.TAG.update(message=message, version=pg.tag_version("release-command", message))
        say, pg.say, clock = pg.say, self.said.append, (nw.last_release, nw._now)
        nw.last_release = lambda sha: datetime.datetime(2026, 12, 19, tzinfo=nw.IST)
        nw._now = lambda: datetime.datetime(2026, 12, 20, 22, tzinfo=nw.IST)
        sys.modules["not_working"] = stub
        try:
            why = pg.owner_go(sha, [], [], "2026-12-23", True) if name in self.known else None
        finally:
            sys.modules["not_working"], pg.say = real, say
            nw.last_release, nw._now = clock
        return why is None and self.gate, "\n".join(self.said + ([f"::error::{why}"] if why else [])) or "gate lines"

    def phone_gate(self, sha, message): return self._phone("phone_gate", sha, message)
    def ios_gate_built(self): return self.ios_built
    def ios_gate(self, sha, message): return self._phone("ios_gate", sha, message)
    def read(self, path): return self.files[path]
    def write(self, path, text): self._c("write", path); self.files[path] = text
    def tags(self): return ["v0.83.0", "v0.84.0"]
    def notes_check(self, v): self._c("notes_check", v); return True, ""
    def tag_and_push(self, v, sha, msg): self._c("tag_and_push", v, sha, msg)
    def ios_dispatch(self, v): self._c("ios_dispatch", v)


MUTATING = {"commit_and_push", "write", "tag_and_push", "ios_dispatch"}


def run(ops, approval=GOOD, go=False, **kw):
    lines = []
    rc = rel.run("0.85.0", approval, go=go, ops=ops, out=lines.append, **kw)
    return rc, "\n".join(lines)


class ReleaseCommand(unittest.TestCase):
    def test_dry_run_prints_every_step_and_changes_nothing(self):
        ops = FakeOps()
        rc, text = run(ops)
        self.assertEqual(rc, 0, text)
        for n in range(1, 7):
            self.assertIn(f"Step {n}.", text)
        self.assertIn("would tag v0.85.0", text)
        self.assertFalse(MUTATING & {c[0] for c in ops.calls}, ops.calls)
        self.assertIn(("fill", False), ops.calls)

    def test_missing_approval_refused_before_anything(self):
        for bad in ("", "release it", "release, 20 Dec 2026", "yes go ahead, 20 Dec 2026 21:05"):
            ops = FakeOps()
            rc, text = run(ops, approval=bad, go=True)
            self.assertEqual(rc, 2, bad)
            self.assertIn("REFUSED", text)
            self.assertEqual(ops.calls, [], bad)

    def test_readiness_failure_stops_before_tagging(self):
        ops = FakeOps(ready=False)
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 1)
        self.assertIn("STOPPED at step 2", text)
        names = {c[0] for c in ops.calls}
        self.assertNotIn("phone_gate", names)
        self.assertFalse(MUTATING & names)

    def test_phone_gate_failure_stops_before_bump(self):
        ops = FakeOps(gate=False)
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 1)
        self.assertIn("STOPPED at step 3", text)
        self.assertFalse(MUTATING & {c[0] for c in ops.calls})

    def test_the_long_check_is_not_done_twice_after_a_passed_rehearsal(self):
        """R-1050, 30 Dec 2026: 0.89.0 did the same 20-minute check twice within an hour."""
        ops = FakeOps(gate=False)  # a gate that would stop: proves that it is not asked
        ops.fresh = "d" * 40
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 0, text)
        self.assertIn("passed in the last 30 minutes on dddddddddddd", text)
        names = {c[0] for c in ops.calls}
        self.assertNotIn("phone_gate", names)
        self.assertIn("tag_and_push", names)

    def test_without_a_fresh_rehearsal_the_long_check_runs(self):
        ops = FakeOps()
        run(ops, go=True)
        names = [c[0] for c in ops.calls]
        self.assertLess(names.index("fresh_pass"), names.index("phone_gate"))

    def test_known_problems_need_his_go_before_the_tag(self):
        """R-1099: the tag used to be made first and refused by the build after it."""
        for phone in ("phone_gate", "ios_gate"):
            for go in (True, False):
                ops = FakeOps(ios_built=True)
                ops.known = (phone,)
                rc, text = run(ops, go=go)
                self.assertEqual(rc, 1, (phone, text))
                self.assertIn("step 3", text)
                self.assertIn(GO.split(": ")[0] + ': "<his words>" (date time)', text, "the whole line to copy")
                self.assertIn("The chart shows the wrong week.", text, "the whole list, not its last lines")
                self.assertFalse(MUTATING & {c[0] for c in ops.calls}, phone)
                for approval in (f"{GOOD}\n{GO}", f"{GOOD} {GO}"):
                    ops = FakeOps(ios_built=True)
                    ops.known = (phone,)
                    rc, text = run(ops, approval=approval, go=go)
                    self.assertEqual(rc, 0, text)
                    self.assertIn("The chart shows the wrong week.", text)
        tag = [c for c in ops.calls if c[0] == "tag_and_push"] or [c for c in ops.calls if c[0] == phone]
        self.assertIn("\n\n" + GO, tag[0][-1])
        for bad in (GO.replace("0.85.0", "0.84.0"), GO.replace("go, the chart can wait", "not go, stop it")):
            ops = FakeOps(ios_built=True)
            ops.known = ("phone_gate",)
            self.assertEqual(run(ops, approval=f"{GOOD} {bad}", go=True)[0], 1, bad)

    def test_the_checks_read_the_very_message_the_tag_gets(self):
        ops = FakeOps(ios_built=True)
        self.assertEqual(run(ops, approval=f"{GOOD} {GO}", go=True)[0], 0)
        got = {c[0]: c[-1] for c in ops.calls if c[0] in ("phone_gate", "ios_gate", "tag_and_push")}
        self.assertEqual(len(got), 3)
        self.assertEqual(len(set(got.values())), 1, got)
        env = rel.Ops._gate_env
        saved = os.environ.get("GITHUB_TOKEN")
        os.environ["GITHUB_TOKEN"] = "x"
        self.addCleanup(lambda: os.environ.pop("GITHUB_TOKEN") if saved is None else os.environ.update(GITHUB_TOKEN=saved))
        self.assertEqual(env(rel.Ops(), "S", "the message")["TAG_MESSAGE"], "the message")

    def test_no_whats_new_entry_stops_before_bump(self):
        ops = FakeOps(wn=WN.replace("0.85.0", "0.84.0"))
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 1)
        self.assertIn("has no 0.85.0 entry", text)
        self.assertFalse(MUTATING & {c[0] for c in ops.calls})

    def test_real_run_bumps_only_version_then_tags(self):
        ops = FakeOps()
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 0, text)
        self.assertEqual(ops.files[rel.APP_JSON], APP.replace('"0.84.0"', '"0.85.0"'))
        names = [c[0] for c in ops.calls]
        self.assertLess(names.index("commit_and_push"), names.index("tag_and_push"))
        tag = [c for c in ops.calls if c[0] == "tag_and_push"][0]
        self.assertEqual(tag[2], "b" * 40)
        self.assertIn("20 Dec 2026 21:05", tag[3])

    def test_no_iphone_gate_means_no_testflight(self):
        ops = FakeOps(ios_built=False)
        rc, text = run(ops, go=True)
        self.assertIn("iPhone gate not built yet: blocked", text)
        self.assertNotIn("ios_dispatch", {c[0] for c in ops.calls})
        self.assertIn(("readiness", False), ops.calls)

    def test_iphone_gate_built_dispatches_testflight(self):
        ops = FakeOps(ios_built=True)
        rc, _ = run(ops, go=True)
        self.assertEqual(rc, 0)
        self.assertIn(("ios_dispatch", "0.85.0"), ops.calls)

    def test_version_must_go_up(self):
        lines = []
        rc = rel.run("0.84.0", GOOD, go=True, ops=FakeOps(), out=lines.append)
        self.assertEqual(rc, 1)
        self.assertIn("already exists", "\n".join(lines))

    def test_release_pause_pushed_first_and_removed_after_the_tag(self):
        ops = FakeOps()
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 0, text)
        names = [c[0] for c in ops.calls]
        self.assertEqual(names.count("pause"), 1)
        self.assertEqual(names.count("unpause"), 1)
        self.assertLess(names.index("pause"), names.index("readiness"))
        self.assertLess(names.index("tag_and_push"), names.index("unpause"))
        self.assertEqual([c for c in ops.calls if c[0] == "phone_gate"][0][1], "p" * 40)

    def test_release_pause_removed_when_a_step_stops(self):
        for ops in (FakeOps(ready=False), FakeOps(gate=False)):
            rc, _ = run(ops, go=True)
            self.assertEqual(rc, 1)
            self.assertEqual([c[0] for c in ops.calls].count("unpause"), 1)
            self.assertNotIn("tag_and_push", {c[0] for c in ops.calls})

    def test_dry_run_never_pauses(self):
        ops = FakeOps()
        run(ops)
        self.assertFalse({"pause", "unpause"} & {c[0] for c in ops.calls})

    def test_main_moved_is_said_plainly_and_unpauses(self):
        ops = FakeOps()
        ops.moved = True
        rc, text = run(ops, go=True)
        self.assertEqual(rc, 1)
        self.assertIn("main moved while releasing: run the release again", text)
        self.assertNotIn("rejected", text)
        self.assertNotIn("tag_and_push", {c[0] for c in ops.calls})
        self.assertIn(("unpause", "0.85.0"), ops.calls)

    def test_push_problem_words(self):
        for err in ("! [rejected] HEAD -> main (non-fast-forward)", "Updates were rejected because the remote "
                    "contains work", "! [rejected] HEAD -> main (fetch first)"):
            self.assertEqual(rel.push_problem(err), rel.MAIN_MOVED)
        self.assertTrue(rel.push_problem("fatal: Authentication failed").startswith("could not push to main"))

    def test_bump_text_needs_one_version_line(self):
        with self.assertRaises(rel.Stop):
            rel.bump_text(APP + '"version": "1.0.0"\n', "0.85.0")


# ---------------------------------------------------------------- D1 card readiness: a filled field is not enough

def card(cid="R-901", g4="", g6="", lane="standard", status="active", boundary=("apps/mobile/src/",)):
    gates = {g: {"done": True, "evidence": "x"} for g in cc.GATES}
    gates["G4_build"]["evidence"] = g4
    gates["G6_proven"]["evidence"] = g6
    return {"id": cid, "lane": lane, "status": status, "gates": gates, "file_boundary": list(boundary)}


# history (oldest first): c0 < c1 (card's code) < c2 < c3 (release); x1 is a land-branch commit not on main
ORDER = ["c0", "c1", "c2", "c3"]


def anc(a, b):
    return a in ORDER and b in ORDER and ORDER.index(a) <= ORDER.index(b)


def runs(**kw):
    base = {"40000001": {"conclusion": "success", "head_sha": "c2", "path": ".github/workflows/ci.yml"},
            "40000002": {"conclusion": "failure", "head_sha": "c2", "path": ".github/workflows/ci.yml"},
            "40000003": {"conclusion": "success", "head_sha": "c0", "path": ".github/workflows/ci.yml"},
            "40000004": {"conclusion": "success", "head_sha": "x1", "path": ".github/workflows/ci.yml"},
            "40000005": {"conclusion": "success", "head_sha": "c2", "path": ".github/workflows/qa-device.yml",
                   "display_title": "Device QA (partial u1, api 34, profile owner)"},
            "40000006": {"conclusion": "success", "head_sha": "c2", "path": ".github/workflows/qa-device.yml",
                   "display_title": "Device QA (partial u2,u9, api 34, profile owner)"},
            "40000007": {"conclusion": "success", "head_sha": "c2", "path": ".github/workflows/qa-device.yml",
                   "display_title": "Device QA (owner phone, api 34)"}}
    base.update(kw)
    return lambda rid: base.get(rid, {"error": "not found"})


def probs(c, need=None):
    return cr.card_run_problems("R-901", c, "c1", "c3", runs(), anc, lambda: need if need is not None else {})


class CardRuns(unittest.TestCase):
    def test_green_run_after_the_code_proves_it(self):
        self.assertEqual(probs(card(g4="ci run 40000002 failed, then run 40000001")), [])

    def test_red_old_or_off_main_runs_do_not(self):
        for ev, why in (("40000002", "did not pass"), ("40000003", "older than the card's last code change"),
                        ("40000004", "not the release commit or before it"), ("40000999", "could not be read")):
            c = card(g4="")
            c["gates"]["G4_build"]["evidence"] = f"https://github.com/o/r/actions/runs/{ev}"
            out = cr.card_run_problems("R-901", c, "c1", "c3", lambda rid, ev=ev: runs()(ev), anc, lambda: {})
            self.assertEqual(len(out), 1, ev)
            self.assertIn(why, out[0])

    def test_green_only_on_a_rerun_does_not_count(self):
        rerun = {"conclusion": "success", "head_sha": "c2", "path": ".github/workflows/ci.yml", "run_attempt": 2}
        out = cr.card_run_problems("R-901", card(g4="run 40000001"), "c1", "c3", lambda rid: rerun, anc, lambda: {})
        self.assertTrue(out and "re-run attempt 2" in out[0], out)
        first = dict(rerun, run_attempt=1)
        self.assertEqual(cr.card_run_problems("R-901", card(g4="run 40000001"), "c1", "c3", lambda rid: first, anc,
                                              lambda: {}), [])

    def test_rebased_land_commit_counts_only_with_identical_card_files(self):
        c = card(g4="run 40000004")  # r4 tested x1, a land-branch commit rebased away (not on main)
        asked = []

        def same(a, b):
            asked.append((a, b))
            return True
        self.assertEqual(cr.card_run_problems("R-901", c, "c1", "c3", runs(), anc, lambda: {}, same), [])
        self.assertEqual(asked, [("x1", "c1")])  # compared with the card's last code commit on main
        out = cr.card_run_problems("R-901", c, "c1", "c3", runs(), anc, lambda: {}, lambda a, b: False)
        self.assertTrue(out and "not identical" in out[0], out)
        out = cr.card_run_problems("R-901", c, "c1", "c3", runs(), anc, lambda: {})  # no comparison possible
        self.assertTrue(out and "not the release commit or before it" in out[0], out)

    def test_code_paths_leave_out_docs(self):
        self.assertEqual(cr.code_paths({"file_boundary": ["docs/changes/R-901.json", "apps/mobile/src/", "x.md"]}),
                         ["apps/mobile/src"])
        self.assertEqual(cr.code_paths({"file_boundary": ["docs/qa/"]}, ["apps/mobile/src/a.ts", "docs/b.md"]),
                         ["apps/mobile/src/a.ts"])

    def test_g4_must_name_a_run(self):
        out = probs(card(g4=""))
        self.assertTrue(out and "names no run id" in out[0])

    def test_partial_phone_run_must_run_the_cards_own_flows(self):
        need = {"uat-r1.yaml": {"u2"}}
        c = card(g4="40000001")
        for ev, ok in (("40000005", False), ("40000006", True), ("40000007", True)):
            c["gates"]["G6_proven"]["evidence"] = ev
            out = cr.card_run_problems("R-901", c, "c1", "c3", lambda rid, ev=ev: runs()(ev), anc, lambda: need)
            self.assertEqual(out == [], ok, (ev, out))
        c["gates"]["G6_proven"]["evidence"] = "40000005"
        out = cr.card_run_problems("R-901", c, "c1", "c3", lambda rid: runs()("40000005"), anc, lambda: need)
        self.assertIn("uat-r1.yaml", out[0])

    def test_g6_real_check_without_run_is_not_run_checked(self):
        self.assertEqual(probs(card(g4="40000001", g6="owner checked on his phone")), [])

    def test_last_code_commit_skips_docs_and_version_bumps(self):
        cards = {"R-901": card()}
        commits = [("c9", "R-901: version 0.85.0", ["apps/mobile/app.json"]),
                   ("c8", "R-901: card notes", ["docs/changes/R-1.json"]),
                   ("c7", "R-902: other card", ["apps/mobile/src/a.ts"]),
                   ("c6", "R-901: the fix", ["apps/mobile/src/b.ts"])]
        self.assertEqual(cr.last_code_commit("R-901", commits, cards, skip={"c9"}), "c6")
        diff = '--- a/x\n+++ b/x\n@@ -5 +5 @@\n-    "version": "0.84.0",\n+    "version": "0.85.0",\n'
        self.assertEqual(cr.version_bumps(commits, show=lambda sha: diff), {"c9"})

    def test_plain_words(self):
        self.assertEqual(cr.plain("R-901: code is in this release but G4_build, G6_proven not done with evidence"),
                         "R-901: code is in this release but G4 (a green build check, ci.yml), G6 (the proof run: "
                         "tests or UAT) not done with evidence")


# ---------------------------------------------------------------- D2 card fill

class OldRunNumbersOnCards(unittest.TestCase):
    """R-1050 (owner, 30 Dec 2026): 7 cards that named old runs stopped 0.89.0 after its release check had passed."""

    def readiness(self, card_check=()):
        from unittest import mock
        c = card("R-901", g4="run 1")
        fakes = [mock.patch.object(cr, "git", lambda *a, **k: "a" * 40),
                 mock.patch.object(cr, "card_check_lines", lambda *a, **k: (1 if card_check else 0, list(card_check))),
                 mock.patch.object(cc, "load_cards", lambda *a, **k: ({"R-901": c}, [])),
                 mock.patch.object(cc, "last_release_tag_before_head", lambda sha: "v0.84.0"),
                 mock.patch.object(cc, "release_commits", lambda *a: []),
                 mock.patch.object(cc, "release_scope", lambda *a: {"code_ids": {"R-901"}, "dark_ok": []}),
                 mock.patch.object(cc, "files_by_card", lambda *a: {}),
                 mock.patch.object(cr, "last_code_commit", lambda *a: "b" * 40),
                 mock.patch.object(cr, "card_run_problems", lambda cid, *a: [f"{cid}: G4 names run 1, which is older"])]
        for f in fakes:
            f.start()
            self.addCleanup(f.stop)
        return cr.readiness("HEAD", "HEAD", iphone=False, fetch_run=lambda i: None)

    def test_an_old_run_number_is_a_note_and_the_release_goes_on(self):
        r = self.readiness()
        self.assertTrue(r["ok"], r)
        self.assertEqual(r["missing"], [])
        self.assertTrue(any("does not stop the release: R-901: G4 names run 1" in n for n in r["notes"]), r["notes"])

    def test_the_check_that_the_store_build_makes_still_stops(self):
        r = self.readiness(card_check=["R-901: gate G5_review is empty"])
        self.assertFalse(r["ok"])
        self.assertTrue(any("R-901" in m for m in r["missing"]), r["missing"])


class CardFill(unittest.TestCase):
    def test_picks_first_green_run_at_or_after_the_code_never_overwrites(self):
        cards = {"R-901": card(g4=""), "R-902": card("R-902", g4="ci.yml run 47000000001 green"),
                 "R-903": card("R-903", g4="", status="done")}
        commits = [("c3", "R-902: x", ["apps/mobile/src/c.ts"]), ("c1", "R-901: fix", ["apps/mobile/src/a.ts"])]
        green = {"c2": 222, "c3": 333}  # c1 itself has no green run; the newest (c3) must NOT be picked
        todo = cf.plan(cards, commits, lambda last: ["c1", "c2", "c3"], green.get)
        self.assertEqual(todo, [("R-901", "222", "c2", "c1")])

    def test_first_attempt_green_skips_reruns_and_other_commits(self):
        runs_ = [{"id": 5, "conclusion": "success", "head_sha": "c2", "run_attempt": 2},
                 {"id": 7, "conclusion": "success", "head_sha": "c2", "run_attempt": 1},
                 {"id": 9, "conclusion": "success", "head_sha": "c2"},
                 {"id": 3, "conclusion": "success", "head_sha": "c9", "run_attempt": 1},
                 {"id": 4, "conclusion": "failure", "head_sha": "c2", "run_attempt": 1}]
        self.assertEqual(cf.first_attempt_green(runs_, "c2"), 7)
        self.assertIsNone(cf.first_attempt_green(runs_[:1], "c2"))

    def test_apply_writes_only_empty_g4_and_marks_done_only_when_checks_filled(self):
        c = card(g4="")
        c["gates"]["G4_build"]["done"] = False
        c["gates"]["G4_build"]["checks"] = {"iphone_build": "n/a: tag none"}
        before = {g: dict(v) for g, v in c["gates"].items() if g != "G4_build"}
        self.assertTrue(cf.apply(c, "222", "c2" * 6, "c1" * 6))
        self.assertTrue(c["gates"]["G4_build"]["done"])
        self.assertIn("run 222", c["gates"]["G4_build"]["evidence"])
        self.assertEqual({g: v for g, v in c["gates"].items() if g != "G4_build"}, before)
        self.assertFalse(cf.apply(c, "999", "c3", "c1"))
        self.assertIn("run 222", c["gates"]["G4_build"]["evidence"])
        open_ = card(g4="")
        open_["gates"]["G4_build"].update(done=False, checks={"iphone_build": ""})
        cf.apply(open_, "222", "c2", "c1")
        self.assertFalse(open_["gates"]["G4_build"]["done"])


if __name__ == "__main__":
    unittest.main()
