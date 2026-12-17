#!/usr/bin/env python3
"""Self-tests for the release's phone-test gate (phone_gate.py): which runs count, and that ONE whole
phone run (the default emulator) and the cross-role journeys must have passed. Owner, 4 Dec 2026, "Yes to
both. Go ahead" (R-890): one full phone run per release; the owner-phone profile folds into it.

Run: python3 -m unittest discover -s scripts/ci -p 'test_*.py'   (release-apk.yml runs it)

No network: the GitHub API is replaced by a small table of made-up runs and commits.
"""
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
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

DEFAULT = "Device QA (Android emulator)"
DEFAULT_EXTRA = "Device QA (Android emulator, + mk)"
OWNER = "Device QA (owner phone, api 34)"
OWNER_EXTRA = "Device QA (owner phone, api 34, + mk)"
PARTIAL_OWNER = "Device QA (partial a,b, api 34, profile owner)"
PARTIAL_API = "Device QA (partial whole run, api 36, profile default)"
JOURNEYS = "Cross-role journeys (owner phone, api 34)"


class RunKind(unittest.TestCase):
    def test_whole_default_runs(self):
        self.assertEqual(pg.run_kind(DEFAULT), "default")
        self.assertEqual(pg.run_kind(DEFAULT_EXTRA), "default")

    def test_whole_owner_runs(self):
        self.assertEqual(pg.run_kind(OWNER), "owner")
        self.assertEqual(pg.run_kind(OWNER_EXTRA), "owner")

    def test_partial_runs_never_count(self):
        self.assertIsNone(pg.run_kind(PARTIAL_OWNER))
        self.assertIsNone(pg.run_kind(PARTIAL_API))
        # The old name of a whole owner run (before 16 Oct 2026) was a partial one.
        self.assertIsNone(pg.run_kind("Device QA (partial whole run, api 34, profile owner, + mk)"))


class Gate(unittest.TestCase):
    """main() against a fake API: commits A (tested) <- B (tag)."""

    def setUp(self):
        self.runs = {}      # sha -> [display_title, ...] of passing runs
        self.paper = True   # whether A -> B is paperwork only
        self.saved = (pg.api, pg.only_paperwork, pg.ci_ok, pg.say)
        pg.lines.clear()

        def api(path):
            if "/actions/workflows/" in path and "head_sha=" in path:
                sha = path.split("head_sha=")[1].split("&")[0]
                # Each workflow answers with its own runs only.
                journeys = f"/workflows/{pg.JOURNEY_WORKFLOW}/" in path
                return {"workflow_runs": [
                    {"id": i, "html_url": f"u{i}", "conclusion": "success", "head_sha": sha, "display_title": t}
                    for i, t in enumerate(self.runs.get(sha, []), 1) if pg.journey_run(t) == journeys]}
            if "/commits/" in path:
                sha = path.rsplit("/", 1)[1]
                return {"parents": [{"sha": "A"}]} if sha == "B" else {"parents": []}
            raise AssertionError(path)

        pg.api = api
        pg.only_paperwork = lambda base, head: self.paper
        pg.ci_ok = lambda sha: True
        pg.say = lambda m: pg.lines.append(m)
        # R-1050: no nightly whole runs on main in these older cases, so the older paths decide.
        saved_lanes = pg.lane_runs
        pg.lane_runs = lambda lane: []
        self.addCleanup(setattr, pg, "lane_runs", saved_lanes)
        saved_recheck = pg.owner_recheck
        pg.owner_recheck = lambda sha: None  # G5: the owner-phone recheck has its own tests (OwnerRecheck)
        self.addCleanup(setattr, pg, "owner_recheck", saved_recheck)
        env = {"GITHUB_SHA": "B", "GITHUB_REF_TYPE": "branch", "GITHUB_EVENT_NAME": "push", "SKIP_PHONE_GATE": "false"}
        self.env_before = {k: os.environ.get(k) for k in env}
        os.environ.update(env)

    def tearDown(self):
        pg.api, pg.only_paperwork, pg.ci_ok, pg.say = self.saved
        for k, v in self.env_before.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    TITLE = {"default": DEFAULT, "owner": OWNER_EXTRA}

    def test_every_required_phone_on_the_commit_passes(self):
        self.runs = {"B": [DEFAULT, OWNER, JOURNEYS]}
        self.assertEqual(pg.main(), 0)

    # R-890. Owner, 4 Dec 2026, "Yes to both. Go ahead": ONE full phone run per release on the release build
    # (the owner-phone profile folds into it, so no separate owner full run), plus the journeys once.
    # Until then (16 Oct 2026, audit v2) the owner phone's whole run was required as well.
    def test_one_whole_phone_run_is_required(self):
        self.assertEqual(pg.RELEASE_PHONES, ("default",))
        self.runs = {"B": [DEFAULT, JOURNEYS]}
        self.assertEqual(pg.main(), 0, pg.lines)

    def test_a_whole_owner_run_does_not_stand_in_for_the_default(self):
        self.runs = {"B": [OWNER, JOURNEYS]}
        self.assertEqual(pg.main(), 1)
        self.assertTrue(any("profile` = default" in l for l in pg.lines))

    def test_the_journeys_are_required(self):
        self.assertEqual(pg.REQUIRED, ("default", "journeys"))
        self.runs = {"B": [DEFAULT, OWNER]}
        self.assertEqual(pg.main(), 1)
        self.assertTrue(any(pg.JOURNEY_WORKFLOW in l for l in pg.lines))
        self.assertFalse(any("`profile` =" in l for l in pg.lines))

    def test_a_journeys_run_never_counts_as_a_phone(self):
        self.assertTrue(pg.journey_run(JOURNEYS))
        self.assertFalse(pg.journey_run(OWNER))
        self.runs = {"B": [OWNER, JOURNEYS]}
        self.assertEqual(pg.main(), 1)
        self.assertTrue(any("profile` = default" in l for l in pg.lines))

    def test_the_journeys_may_be_covered_by_a_paperwork_parent(self):
        self.runs = {"B": [DEFAULT], "A": [JOURNEYS]}
        self.assertEqual(pg.main(), 0)

    def test_a_missing_required_phone_blocks(self):
        for kind in pg.RELEASE_PHONES:
            others = [self.TITLE[k] for k in pg.PHONES if k != kind] + [JOURNEYS]
            self.runs = {"B": others}
            pg.lines.clear()
            self.assertEqual(pg.main(), 1, kind)
            self.assertTrue(any(f"profile` = {kind}" in l for l in pg.lines), kind)

    def test_partial_runs_do_not_count(self):
        self.runs = {"B": [PARTIAL_OWNER, PARTIAL_API]}
        self.assertEqual(pg.main(), 1)

    def test_each_phone_may_be_covered_by_a_paperwork_parent(self):
        self.runs = {"B": [JOURNEYS], "A": [DEFAULT]}
        self.assertEqual(pg.main(), 0)

    def test_parent_pass_does_not_cover_an_app_change(self):
        self.runs = {"A": [DEFAULT, OWNER, JOURNEYS]}
        self.paper = False
        self.assertEqual(pg.main(), 1)

    # R-375 (owner, 6 Nov 2026, option A): a fix to a phone-test file after a whole run needs only a
    # partial run of the fixed parts on the release commit, on the release phone (R-890: the default).
    FLOW = ["apps/mobile/qa/real-workout-w1.yaml"]
    P_OWNER = "Device QA (partial w, api 34, profile owner)"
    P_DEFAULT = "Device QA (partial w, api 34, profile default)"

    def test_partial_kind(self):
        self.assertEqual(pg.partial_kind(self.P_OWNER), "owner")
        self.assertEqual(pg.partial_kind(self.P_DEFAULT), "default")
        self.assertIsNone(pg.partial_kind("Device QA (partial w, api 35, profile owner)"))
        self.assertIsNone(pg.partial_kind(OWNER))

    def test_a_test_fix_is_covered_by_partial_runs_on_the_release_commit(self):
        self.runs = {"A": [DEFAULT, OWNER, JOURNEYS], "B": [self.P_OWNER, self.P_DEFAULT]}
        self.paper = self.FLOW
        self.assertEqual(pg.main(), 0)

    def test_a_test_fix_without_its_partial_run_blocks_and_says_how(self):
        pg.PARTIAL_NEEDED.clear()
        self.runs = {"A": [DEFAULT, OWNER, JOURNEYS], "B": [self.P_OWNER]}
        self.paper = self.FLOW
        self.assertEqual(pg.main(), 1)
        self.assertTrue(any("R-375" in l and "profile` = default" in l for l in pg.lines))

    def test_a_shared_sub_flow_change_needs_the_journeys_again(self):
        self.runs = {"A": [DEFAULT, OWNER, JOURNEYS], "B": [self.P_OWNER, self.P_DEFAULT]}
        self.paper = ["apps/mobile/qa/sub-find.yaml"]
        self.assertEqual(pg.main(), 1)

    # 12 Nov 2026: the partial runs must have run every flow the changed files reach.
    def test_partial_parts(self):
        self.assertEqual(pg.partial_parts("Device QA (partial u401,u438, api 34, profile owner)"), {"u401", "u438"})
        self.assertEqual(pg.partial_parts(self.P_OWNER), {"w"})
        self.assertEqual(pg.partial_parts(OWNER), set())

    def test_unproven(self):
        need = {"r336.yaml": {"uat", "uatc"}, "u438.yaml": {"u438"}}
        runs = [{"display_title": "Device QA (partial u438, api 34, profile owner)"}]
        self.assertEqual(pg.unproven(need, runs), ["r336.yaml"])
        runs.append({"display_title": "Device QA (partial uatc, api 34, profile owner)"})
        self.assertEqual(pg.unproven(need, runs), [])

    def test_a_partial_of_the_wrong_part_blocks(self):
        pg.PARTIAL_NEEDED.clear()
        wrong = "Device QA (partial u438, api 34, profile %s)"
        self.runs = {"A": [DEFAULT, OWNER, JOURNEYS], "B": [wrong % "owner", wrong % "default"]}
        self.paper = self.FLOW
        self.assertEqual(pg.main(), 1)
        self.assertTrue(any("real-workout-w1.yaml" in l and "`only` = w" in l for l in pg.lines))

    def test_partial_runs_alone_still_never_count(self):
        self.runs = {"B": [self.P_OWNER, self.P_DEFAULT, JOURNEYS]}
        self.assertEqual(pg.main(), 1)


# T-13 (R-885, owner 4 Dec 2026: "I just don't want time wasted in incorrect test cases"): a whole run that failed
# ONLY on flows a phone-test-only fix then changed is finished by partial runs of its red and cancelled pieces on
# the release commit. The fixture is the real 0.81.0 owner run 47228675128 on d292f966 (read from the API); since
# R-890 only the default phone is required, so the fixture's failed whole run is named as the default phone's.
REAL_MATRIX_LINE = ('2026-12-03T23:35:40.8743264Z {"include": [{"shard": "0-canary", "parts": "", "only": "u444 u401", '
                    '"extra": ""}, {"shard": "1-history-routines", "parts": "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n '
                    'p9 r", "only": "", "extra": ""}, {"shard": "2-gym-backup", "parts": "br inv invf p0 m uh ur", "only": '
                    '"", "extra": ""}, {"shard": "3-uat-a", "parts": "un ud ue ubk ub uf ua uv ug uk", "only": "", "extra": ""}'
                    ', {"shard": "4-workout", "parts": "w", "only": "", "extra": ""}]}')
REAL_JOBS = [
    {"id": 144689648970, "name": "plan", "conclusion": "success"},
    {"id": 144689649539, "name": "build", "conclusion": "success"},
    {"id": 144697294070, "name": "device-qa (2-gym-backup)", "conclusion": "cancelled"},
    {"id": 144697294108, "name": "device-qa (0-canary)", "conclusion": "success"},
    {"id": 144697294176, "name": "device-qa (4-workout)", "conclusion": "success"},
    {"id": 144697294199, "name": "device-qa (1-history-routines)", "conclusion": "cancelled"},
    {"id": 144697294210, "name": "device-qa (3-uat-a)", "conclusion": "failure"},
    {"id": 144721900889, "name": "report", "conclusion": "failure"},
]
REAL_FAILED_LOG = (
    "2026-12-04T00:37:01.0Z [qa] part ua2 start\n"
    "2026-12-04T00:39:22.4081527Z [qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)\n"
    "2026-12-04T00:39:34.4999252Z [qa] FAIL FAST: a part failed (the FAILED line above); this emulator stops here, "
    "before the next part.\n")
REAL_CANCELLED_LOG = "2026-12-04T00:30:00.0Z [qa] part H1D start\n"
FIX = ["apps/mobile/qa/uat-a2.yaml"]
SHARD1 = "a b c d e f g h h3 p1 p2 i link i2 j j2 j3 k l n p9 r"
SHARD2 = "br inv invf p0 m uh ur"
SHARD3 = "un ud ue ubk ub uf ua uv ug uk"


def partial(only, kind="owner", extra=""):
    return f"Device QA (partial {only}, api 34, profile {kind}{extra})"


class TestSourcesArePaperwork(unittest.TestCase):
    """R-897: test-only files never change the installed app; what ships still needs the phone run."""

    def test_android_unit_test_folders_of_any_variant_are_paperwork(self):
        for p in ("apps/mobile/android/wear/src/test/java/com/forgeai/wear/WatchNewsLinesTest.kt",
                  "apps/mobile/android/wear/src/testDebug/java/com/forgeai/wear/WatchNewsResourceTest.kt",
                  "apps/mobile/android/app/src/androidTest/java/X.kt",
                  "apps/mobile/modules/forge-rest/android/src/test/java/Y.kt",
                  "apps/dashboard/test/legal/dataFlowsScan.ts", ".github/workflows/wear-build.yml"):
            self.assertTrue(pg.is_paperwork_path(p), p)

    def test_what_ships_is_never_paperwork(self):
        for p in ("apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchNews.kt",
                  "apps/mobile/android/wear/src/debug/res/values/watch_news_probe.xml",
                  "apps/mobile/android/app/src/main/AndroidManifest.xml",
                  "apps/mobile/android/app/src/testimonials/x.kt", "apps/mobile/src/lib/whatsNew.ts",
                  "apps/dashboard/src/crm/logic/receiptDoc.ts", ".github/workflows/release-apk.yml",
                  ".github/workflows/play-upload.yml", ".github/workflows/ios-release.yml"):
            self.assertFalse(pg.is_paperwork_path(p), p)


class T13Pure(unittest.TestCase):
    def test_matrix_is_read_from_the_plan_log(self):
        m = pg.matrix_from_plan_log("noise\n" + REAL_MATRIX_LINE + "\nmore noise\n")
        self.assertEqual([e["shard"] for e in m], ["0-canary", "1-history-routines", "2-gym-backup", "3-uat-a", "4-workout"])
        self.assertIsNone(pg.matrix_from_plan_log("no matrix here"))
        self.assertIsNone(pg.matrix_from_plan_log('x {"include": [broken'))

    def test_piece_parts(self):
        self.assertEqual(pg.piece_parts({"parts": "", "only": "u444 u401", "extra": ""}), {"u444", "u401"})
        self.assertEqual(pg.piece_parts({"parts": "none", "only": "", "extra": "u401 u199"}), {"u401", "u199"})

    def test_the_fail_fast_line_is_not_a_failure(self):
        self.assertEqual(pg.failed_lines(REAL_FAILED_LOG),
                         ["[qa] PART UA2 FAILED (uat-a2.yaml: part-ua2.log, ua2-failed.png)"])
        self.assertEqual(pg.failed_lines(REAL_CANCELLED_LOG), [])

    def test_the_retry_summary_line_is_not_a_failure(self):
        # R-1043, 0.84 default run 49088205412: a part that fails, retries and fails again ends with a summary line
        # that names no flow; the per-try lines above it name the flow and stay counted.
        log = ("2026-12-13T12:15:11Z [qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)\n"
               "2026-12-13T12:40:02Z [qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)\n"
               "2026-12-13T12:40:05Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n")
        self.assertEqual(pg.failed_lines(log),
                         ["[qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: part-uatr750b.log)"] * 2)
        # Negative: a plain FAILED line with no flow is still reported (a runner fault is never hidden).
        self.assertEqual(pg.failed_lines("x [qa] PART U9 FAILED\n"), ["[qa] PART U9 FAILED"])

    def test_a_deleted_flow_counts_as_reached_but_a_kept_one_does_not(self):
        paper = ["apps/mobile/qa/uat-rel-r750-big-text.yaml", "apps/mobile/qa/uat-kept.yaml", "apps/mobile/qa/run-device-qa.sh"]
        rec = {"uat-rel-r750-big-text.yaml"}
        got = pg.removed_flows(paper, lambda p: p.endswith("uat-kept.yaml"), rec)
        self.assertEqual(got, {"uat-rel-r750-big-text.yaml"})
        self.assertEqual(pg.removed_flows(paper, lambda p: True, rec), set())

    def test_a_deleted_flow_not_on_record_explains_nothing(self):
        # R-1050 plan review A10: deleting a red flow hides a bug unless the removal list or a card names it.
        paper = ["apps/mobile/qa/uat-rel-r999-money.yaml"]
        self.assertEqual(pg.removed_flows(paper, lambda p: False, {"uat-rel-r750-big-text.yaml"}), set())

    def test_only_the_removal_list_puts_a_deletion_on_record(self):
        # G5 review: a change card naming a .yaml file is NOT a record (141 of 272 cards name one); only
        # docs/qa/large-text-removed.json deleted_files[].path counts.
        import tempfile
        with tempfile.TemporaryDirectory() as root:
            os.makedirs(os.path.join(root, "docs", "qa"))
            os.makedirs(os.path.join(root, "docs", "changes"))
            with open(os.path.join(root, "docs", "changes", "R-1.json"), "w") as f:
                json.dump({"note": "apps/mobile/qa/uat-rel-r999-money.yaml went red"}, f)
            self.assertEqual(pg.removal_record(root), set())  # negative: no list, a card alone is no record
            with open(os.path.join(root, "docs", "qa", "large-text-removed.json"), "w") as f:
                json.dump({"why": "uat-rel-r888-why.yaml", "deleted_files": [
                    {"path": "apps/mobile/qa/phase7-bigtext.yaml", "part": "p7"},
                    {"path": "apps/mobile/test/a11y/x.test.ts"}]}, f)
            self.assertEqual(pg.removal_record(root), {"phase7-bigtext.yaml"})

    def test_a_red_piece_reruns_only_the_failed_part_and_after(self):
        # Owner 13 Dec 2026: re-run the failed test and the ones fail-fast skipped, never the passed ones before it.
        e = {"shard": "1-history-routines", "parts": "a b c", "only": "", "extra": "u701 clip u750 u731 u729 u791"}
        log = "t [qa] PART UATR750B FAILED (uat-rel-r750-big-text.yaml: x)\nt [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
        self.assertEqual(pg.t13_rerun_parts(e, log), {"u750", "u731", "u729", "u791"})
        # Negative: no readable failed part -> the whole piece, as before (never fewer parts by accident).
        self.assertEqual(pg.t13_rerun_parts(e, "no failure line"), {"a", "b", "c", "u701", "clip", "u750", "u731", "u729", "u791"})

    def test_the_real_run_is_red_only_in_pieces_1_2_3(self):
        bad, red = pg.t13_pieces(REAL_JOBS, pg.matrix_from_plan_log(REAL_MATRIX_LINE))
        self.assertIsNone(bad)
        self.assertEqual(red, {"1-history-routines": "cancelled", "2-gym-backup": "cancelled", "3-uat-a": "failure"})

    def test_a_failed_build_or_a_missing_piece_is_not_eligible(self):
        m = pg.matrix_from_plan_log(REAL_MATRIX_LINE)
        jobs = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.t13_pieces(jobs, m)[0])
        jobs = [j for j in REAL_JOBS if j["name"] != "device-qa (4-workout)"]
        self.assertIsNotNone(pg.t13_pieces(jobs, m)[0])
        jobs = [dict(j, conclusion="timed_out") if j["name"] == "device-qa (3-uat-a)" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.t13_pieces(jobs, m)[0])
        jobs = [dict(j, conclusion="cancelled") if j["name"] == "device-qa (3-uat-a)" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.t13_pieces(jobs, m)[0], "no failed piece at all = not a red round")

    def test_failures_must_be_on_changed_flows(self):
        reached = {"uat-a2.yaml", "uat-rel-r731-idle-closed.yaml"}
        red = {"1-history-routines": "cancelled", "3-uat-a": "failure"}
        logs = {"1-history-routines": REAL_CANCELLED_LOG, "3-uat-a": REAL_FAILED_LOG}
        self.assertEqual(pg.t13_failures(red, logs, reached), [])
        self.assertTrue(pg.t13_failures(red, logs, {"other.yaml"}))
        no_line = dict(logs, **{"3-uat-a": "[qa] part ua2 start\nError: emulator did not boot\n"})
        self.assertTrue(pg.t13_failures(red, no_line, reached), "a failed piece with no FAILED line is a runner fault")
        bare = dict(logs, **{"3-uat-a": "[qa] PART A FAILED\n"})
        self.assertTrue(pg.t13_failures(red, bare, reached), "a FAILED line that names no flow cannot be judged")
        also = dict(logs, **{"1-history-routines": "[qa] PART J FAILED (v0280-j.yaml: part-j.log)\n"})
        self.assertTrue(pg.t13_failures(red, also, reached), "a cancelled piece's own failure counts too")
        self.assertTrue(pg.t13_failures(red, {"3-uat-a": REAL_FAILED_LOG}, reached), "an unreadable log blocks")

    def test_each_red_piece_needs_one_partial_with_all_its_parts(self):
        need = {"1": set(SHARD1.split()), "3": set(SHARD3.split())}
        both = [{"display_title": partial(SHARD1)}, {"display_title": partial(SHARD3)}]
        self.assertEqual(pg.t13_left(need, both), [])
        self.assertEqual(pg.t13_left(need, both[:1]), ["3"])
        split = [{"display_title": partial("un ud ue ubk ub")}, {"display_title": partial("uf ua uv ug uk")},
                 {"display_title": partial(SHARD1)}]
        self.assertEqual(pg.t13_left(need, split), ["3"], "a piece split over two emulators does not count")
        skipped = [{"display_title": partial(SHARD1)}, {"display_title": partial(SHARD3), "skipped": True}]
        self.assertEqual(pg.t13_left(need, skipped), ["3"])
        env = [{"display_title": partial(SHARD1)}, {"display_title": partial(SHARD3, extra=", env font=2.0")}]
        self.assertEqual(pg.t13_left(need, env), ["3"])


class T13Gate(unittest.TestCase):
    """main() on the real 0.81.0 case: tested commit A (owner run 47228675128 red) <- B (release, uat-a2 fixed)."""

    def setUp(self):
        self.green = {"A": [OWNER, JOURNEYS]}       # sha -> titles of passing runs
        self.red = {"A": [(47228675128, DEFAULT)]}  # sha -> (id, title) of failed whole runs
        self.jobs = list(REAL_JOBS)
        self.logs = {144689648970: REAL_MATRIX_LINE, 144697294210: REAL_FAILED_LOG,
                     144697294199: REAL_CANCELLED_LOG, 144697294070: REAL_CANCELLED_LOG}
        self.paper = list(FIX)
        self.saved = (pg.api, pg.only_paperwork, pg.ci_ok, pg.say, pg.job_log)
        pg.lines.clear()
        pg.PARTIAL_NEEDED.clear()

        def api(path):
            if "/actions/workflows/" in path and "head_sha=" in path:
                sha = path.split("head_sha=")[1].split("&")[0]
                journeys = f"/workflows/{pg.JOURNEY_WORKFLOW}/" in path
                if "status=failure" in path:
                    return {"workflow_runs": [] if journeys else [
                        {"id": i, "html_url": f"r{i}", "conclusion": "failure", "head_sha": sha, "display_title": t}
                        for i, t in self.red.get(sha, [])]}
                return {"workflow_runs": [
                    {"id": 1000 + i, "html_url": f"u{i}", "conclusion": "success", "head_sha": sha, "display_title": t}
                    for i, t in enumerate(self.green.get(sha, []), 1) if pg.journey_run(t) == journeys]}
            if "/actions/runs/" in path and path.split("?")[0].endswith("/jobs"):
                rid = int(path.split("/actions/runs/")[1].split("/")[0])
                if rid == 47228675128:
                    return {"jobs": self.jobs}
                return {"jobs": [{"id": rid * 10, "name": "device-qa (partial)", "conclusion": "success"}]}
            if "/commits/" in path:
                sha = path.rsplit("/", 1)[1]
                return {"parents": [{"sha": "A"}]} if sha == "B" else {"parents": []}
            raise AssertionError(path)

        def job_log(job_id):
            if job_id in self.logs:
                return self.logs[job_id]
            return self.partial_logs.get(job_id, "[qa] part x start\n")

        self.partial_logs = {}
        pg.api = api
        pg.job_log = job_log
        pg.only_paperwork = lambda base, head: self.paper
        pg.ci_ok = lambda sha: True
        pg.say = lambda m: pg.lines.append(m)
        # R-1050: no nightly whole runs on main in these older cases, so the older paths decide.
        saved_lanes = pg.lane_runs
        pg.lane_runs = lambda lane: []
        self.addCleanup(setattr, pg, "lane_runs", saved_lanes)
        saved_recheck = pg.owner_recheck
        pg.owner_recheck = lambda sha: None  # G5: the owner-phone recheck has its own tests (OwnerRecheck)
        self.addCleanup(setattr, pg, "owner_recheck", saved_recheck)
        env = {"GITHUB_SHA": "B", "GITHUB_REF_TYPE": "branch", "GITHUB_EVENT_NAME": "push", "SKIP_PHONE_GATE": "false"}
        self.env_before = {k: os.environ.get(k) for k in env}
        os.environ.update(env)

    def tearDown(self):
        pg.api, pg.only_paperwork, pg.ci_ok, pg.say, pg.job_log = self.saved
        for k, v in self.env_before.items():
            if v is None:
                os.environ.pop(k, None)
            else:
                os.environ[k] = v

    def finish(self, *onlys):
        """Green default-phone partial runs on B (an owner one for the fixed flow too, which must not count)."""
        self.green["B"] = [partial(o, "default") for o in onlys] + [partial("u731", "owner")]

    def test_last_nights_round_is_finished_by_partial_runs(self):
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.assertEqual(pg.main(), 0, pg.lines)
        self.assertTrue(any("T-13" in l and "47228675128" in l for l in pg.lines))

    def test_without_the_partial_runs_it_blocks_and_names_them(self):
        self.finish()
        self.assertEqual(pg.main(), 1)
        msg = pg.PARTIAL_NEEDED["default"]
        for piece in (SHARD1, SHARD2, SHARD3):
            self.assertIn("`only` = " + piece.replace(" ", ","), msg)
        self.assertIn("u731", msg)
        self.assertTrue(any("Or, quicker" in l and "T-13" in l for l in pg.lines))

    def test_a_cancelled_piece_must_run_again(self):
        self.finish(SHARD1, SHARD3, "u731")
        self.assertEqual(pg.main(), 1)
        self.assertIn(SHARD2.replace(" ", ","), pg.PARTIAL_NEEDED["default"])

    def test_the_changed_flow_must_run_too(self):
        self.finish(SHARD1, SHARD2, SHARD3)
        self.assertEqual(pg.main(), 1)
        self.assertIn("u731", pg.PARTIAL_NEEDED["default"])

    def test_a_rerun_attempt_that_went_green_needs_only_the_red_piece(self):
        self.jobs = [dict(j, conclusion="success") if j["name"].startswith("device-qa (1") or j["name"].startswith("device-qa (2")
                     else j for j in REAL_JOBS]
        self.finish(SHARD3, "u731")
        self.assertEqual(pg.main(), 0, pg.lines)

    def test_a_failure_on_a_flow_the_fix_did_not_touch_blocks(self):
        self.logs[144697294210] = "[qa] PART UV FAILED (uat-v.yaml: part-uv.log)\n"
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.assertEqual(pg.main(), 1)

    def test_an_app_change_after_the_run_blocks(self):
        self.paper = False
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.assertEqual(pg.main(), 1)

    def test_no_test_fix_no_t13(self):
        self.paper = True
        self.finish(SHARD1, SHARD2, SHARD3)
        self.assertEqual(pg.main(), 1)

    def test_a_partial_that_skipped_a_part_does_not_count(self):
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.partial_logs = {(1000 + 3) * 10: "[qa] PART UK SKIPPED (partial run): server function missing\n"}
        self.assertEqual(pg.main(), 1)

    def test_a_red_canary_must_run_again(self):
        self.jobs = [dict(j, conclusion="cancelled") if j["name"] == "device-qa (0-canary)" else j for j in REAL_JOBS]
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.assertEqual(pg.main(), 1)
        self.finish(SHARD1, SHARD2, SHARD3, "u731", "u444 u401")
        pg.lines.clear()
        self.assertEqual(pg.main(), 0, pg.lines)

    def test_a_green_whole_run_still_wins(self):
        self.green = {"A": [DEFAULT, JOURNEYS, OWNER]}
        self.green["B"] = [partial("u731", "default"), partial("u731", "owner")]
        self.assertEqual(pg.main(), 0)

    def test_the_journeys_rule_is_unchanged(self):
        self.green["A"] = [OWNER]
        self.finish(SHARD1, SHARD2, SHARD3, "u731")
        self.assertEqual(pg.main(), 1)


class G5Review(unittest.TestCase):
    """Fresh code review G5 of R-1050 (13 Dec 2026)."""

    def setUp(self):
        import release_scope as rs
        self.cfg = rs.load_areas()
        saved = {n: getattr(pg, n) for n in ("api", "only_paperwork", "say")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        pg.say = lambda m: None
        pg._HEADS.clear()

    def test_covered_by_strict_parts_need_a_first_try_green(self):
        rerun = {"run_attempt": 2, "display_title": "Device QA (partial a,ulook, api 34, profile owner)"}
        self.assertEqual(pg.covered_by({"a", "ulook"}, [rerun], strict={"a"}), ["a"])
        self.assertEqual(pg.covered_by({"a", "ulook"}, [dict(rerun, run_attempt=1)], strict={"a"}), [])

    def test_red_attempts_count_earlier_attempts_and_unreadable_runs(self):
        saved = pg.run_red_flows
        self.addCleanup(setattr, pg, "run_red_flows", saved)
        pg.run_red_flows = lambda r: {1: {"phase1-a.yaml"}, 2: {"phase1-a.yaml"}}.get(r["id"])
        got = pg.red_attempts([{"id": 3}], [{"id": 1, "run_attempt": 2}, {"id": 2, "run_attempt": 1}])
        self.assertEqual(got, [{"?run 3"}, {"phase1-a.yaml"}])
        self.assertEqual(pg.protected_repeat(got, self.cfg), [])
        self.assertEqual(pg.protected_repeat(got + got, self.cfg), ["?run 3", "phase1-a.yaml"])

    def test_paperwork_heads_walk_stops_at_the_first_code_commit(self):
        parents = {"R": "V", "V": "C", "C": "X"}
        pg.api = lambda path: {"parents": [{"sha": parents[path.rsplit("/", 1)[-1]]}]}
        pg.only_paperwork = lambda base, head, build_check=False: build_check and base in ("V",)
        self.assertEqual(pg.paperwork_heads("R"), ["R", "V"])

    def test_a_red_run_with_no_readable_flow_is_unknown_not_empty(self):
        import qa_label
        saved = qa_label.labels_of_run
        self.addCleanup(setattr, qa_label, "labels_of_run", saved)
        for rows in ([], [{"label": "CLOUD MACHINE", "flow": "", "why": "emulator died"}],
                     [{"label": "APP BUG", "flow": "", "why": "no flow named"}]):
            qa_label.labels_of_run = lambda repo, i, tok, rows=rows: {"rows": rows}
            self.assertIsNone(pg.run_red_flows({"id": 1, "conclusion": "failure"}), rows)
        qa_label.labels_of_run = lambda repo, i, tok: {"rows": [{"label": "APP BUG", "flow": "phase1-a.yaml"}]}
        self.assertEqual(pg.run_red_flows({"id": 1, "conclusion": "failure"}), {"phase1-a.yaml"})

    def test_ios_whole_reasons_need_a_whole_iphone_run_on_the_release(self):
        sc = {"ios_whole": ["apps/mobile/src/db/x.ts is shared"], "ios": []}
        good = {"id": 4, "head_sha": "P", "conclusion": "success", "run_attempt": 1}
        self.assertFalse(pg.ios_cover(sc, ["R", "P"], [dict(good, head_sha="OLD")], [])[0])
        self.assertFalse(pg.ios_cover(sc, ["R", "P"], [dict(good, run_attempt=2)], [])[0])
        self.assertTrue(pg.ios_cover(sc, ["R", "P"], [good], [])[0])

    def test_ios_trial_names_the_changes_reach_must_run_green(self):
        sc = {"ios_whole": [], "ios": ["ios-r917", "ios-pay"]}
        t = {"display_title": "iPhone trial only=ios-r917,ios-pay", "status": "completed", "conclusion": "success",
             "run_attempt": 1}
        self.assertTrue(pg.ios_cover(sc, ["R"], [], [t])[0])
        ok, why = pg.ios_cover(sc, ["R"], [], [dict(t, display_title="iPhone trial only=ios-r917")])
        self.assertFalse(ok)
        self.assertIn("ios-pay", why)
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [dict(t, conclusion="failure")])[0])
        self.assertTrue(pg.ios_cover({"ios_whole": [], "ios": []}, ["R"], [], [])[0])

    def test_owner_recheck_waits_for_a_green_owner_nightly_after_the_removal(self):
        pmap = {"uat-rel-r917-a-welcome-join.yaml": {"u917"}, "phase1-a.yaml": {"a"}}
        order = ["OLD", "RM", "N1", "REL"]
        anc = lambda a, b: order.index(a) <= order.index(b)
        tfs = ["TF-032", "TF-083"]
        run = lambda sha, attempt=1: {"head_sha": sha, "status": "completed", "conclusion": "success",
                                      "run_attempt": attempt}
        why = pg.owner_recheck_why(tfs, pmap, [run("OLD")], "RM", "REL", anc)
        self.assertIn("owner phone", why)
        self.assertIn("u917", why)
        self.assertIsNotNone(pg.owner_recheck_why(tfs, pmap, [run("N1", 2)], "RM", "REL", anc))
        self.assertIsNone(pg.owner_recheck_why(tfs, pmap, [run("N1")], "RM", "REL", anc))
        # Negatives: the cover flow left its part; a fault with no named cover; no removal commit.
        self.assertIn("no longer run", pg.owner_recheck_why(tfs, {"phase1-a.yaml": {"a"}}, [run("N1")], "RM", "REL", anc))
        self.assertIn("TF-999", pg.owner_recheck_why(["TF-999"], pmap, [run("N1")], "RM", "REL", anc))
        self.assertIsNotNone(pg.owner_recheck_why(tfs, pmap, [run("N1")], None, "REL", anc))
        self.assertIsNone(pg.owner_recheck_why([], pmap, [], None, "REL", anc))

    def test_the_real_recheck_list_has_a_cover_for_every_fault(self):
        import flows_to_check as ftc
        self.assertIsNone(pg.owner_recheck_why(pg.recheck_list(), ftc.part_map(),
                                               [{"head_sha": "N", "status": "completed", "conclusion": "success"}],
                                               "RM", "REL", lambda a, b: True))


class PlansArePaperwork(unittest.TestCase):
    """R-1076 (openspec/changes/plans-are-paperwork): a plan saved after a run never asks the release for a new run."""

    def test_a_plan_is_release_paperwork_and_build_paperwork(self):
        for p in ("openspec/changes/x/proposal.md", "openspec/changes/x/.openspec.yaml", "openspec/config.yaml"):
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)

    def test_a_look_alike_is_not_paperwork(self):
        for p in ("openspecs/a.md", "apps/mobile/src/openspec.ts"):
            self.assertFalse(pg.is_paperwork_path(p), p)
            self.assertFalse(pg.is_build_paperwork_path(p), p)

    def test_a_plan_after_the_tested_commit_needs_no_new_run(self):
        saved_api, saved_say = pg.api, pg.say
        self.addCleanup(setattr, pg, "api", saved_api)
        self.addCleanup(setattr, pg, "say", saved_say)
        pg.say = lambda m: None
        files = [{"filename": "openspec/changes/x/tasks.md", "status": "added"},
                 {"filename": "openspec/config.yaml", "status": "modified"}]
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1, "files": files}
        self.assertIs(pg.only_paperwork("A", "B"), True)
        self.assertIs(pg.only_paperwork("A", "B", build_check=True), True)
        pg.api = lambda path: {"status": "ahead", "ahead_by": 1,
                               "files": files + [{"filename": "apps/mobile/src/lib/whatsNew.ts", "status": "modified"}]}
        self.assertIs(pg.only_paperwork("A", "B"), False)  # a plan with app code still needs the run

    def test_a_plan_asks_for_no_phone_run_at_release(self):
        import release_scope as rs
        cfg = rs.load_areas()
        for p in ("openspec/config.yaml", "openspec/changes/x/.openspec.yaml", "openspec/changes/x/tasks.md"):
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertNotEqual(rs.classify("apps/mobile/src/lib/whatsNew.ts", cfg)[0], "skip")

    def test_every_paperwork_folder_is_paperwork_in_every_list(self):
        # R-1076 stage fix (gap type NEW-FOLDER-UNSORTED, critic B8 and B9): a folder the build check calls paperwork is
        # paperwork for the release check, the build-paperwork rule and the release scope too. The path also matches
        # the whole-run list's "*/wear/*".
        import ci_scope as cs
        import release_scope as rs
        cfg = rs.load_areas()
        for d in cs.PAPER_DIRS:
            p = d + "specs/wear/spec.md"
            self.assertTrue(pg.is_paperwork_path(p), p)
            self.assertTrue(pg.is_build_paperwork_path(p), p)
            self.assertEqual(rs.classify(p, cfg)[0], "skip", p)
        self.assertEqual(rs.classify("apps/mobile/android/wear/src/x.kt", cfg)[0], "whole")  # the watch code still is


if __name__ == "__main__":
    unittest.main()


class NightlyPath(unittest.TestCase):
    """R-1050 (owner 13 Dec 2026): release = nightly-green commit + the parts the later changes touch."""

    def setUp(self):
        import release_scope as rs
        self.cfg = rs.load_areas()

    def run_(self, i, sha, conclusion="success", attempt=1, status="completed"):
        return {"id": i, "head_sha": sha, "conclusion": conclusion, "run_attempt": attempt, "status": status,
                "html_url": f"u{i}"}

    def test_base_is_the_newest_plain_green_ancestor_and_reds_after_it_are_listed(self):
        runs = [self.run_(3, "C", "failure"), self.run_(2, "B"), self.run_(1, "A")]
        base, reds = pg.nightly_base(runs, "D", lambda a, b: True)
        self.assertEqual(base["id"], 2)
        self.assertEqual([r["id"] for r in reds], [3])

    def test_a_rerun_green_is_never_plain_green(self):
        # Plan review A8: green after "Re-run failed jobs" is red then green.
        runs = [self.run_(3, "C", "success", attempt=2), self.run_(2, "B")]
        base, reds = pg.nightly_base(runs, "D", lambda a, b: True)
        self.assertEqual(base["id"], 2)
        self.assertEqual([r["id"] for r in reds], [3])

    def test_cancelled_running_and_non_ancestor_runs_say_nothing(self):
        runs = [self.run_(4, "X"), self.run_(3, "C", "cancelled"), self.run_(5, "C", None, status="in_progress"),
                self.run_(2, "B")]
        base, reds = pg.nightly_base(runs, "D", lambda a, b: a != "X")
        self.assertEqual((base["id"], reds), (2, []))
        # Negative: no green at all = no base (the gate falls back to the older paths).
        self.assertEqual(pg.nightly_base([self.run_(1, "A", "failure")], "D", lambda a, b: True)[0], None)

    def test_red_fixme_flow_outside_protected_areas_is_reported_not_required(self):
        pmap = {"uat-rel-look.yaml": {"ulook"}, "phase1-a.yaml": {"a"}}
        parts, rep = pg.need_from_reds({"uat-rel-look.yaml"}, pmap, {"uat-rel-look.yaml": {}}, self.cfg)
        self.assertEqual((parts, rep), (set(), ["uat-rel-look.yaml"]))
        # Negative: a protected flow is required even if someone put it on the list by hand.
        parts, rep = pg.need_from_reds({"phase1-a.yaml"}, pmap, {"phase1-a.yaml": {}}, self.cfg)
        self.assertEqual((parts, rep), ({"a"}, []))

    def test_a_red_flow_no_part_runs_can_never_be_covered(self):
        parts, _ = pg.need_from_reds({"zz-orphan.yaml"}, {}, {}, self.cfg)
        self.assertEqual(pg.covered_by(parts, [{"display_title": "Device QA (partial a, api 34, profile default)"}]),
                         ["?zz-orphan.yaml"])

    def test_partials_cover_parts_but_env_rows_do_not(self):
        ok = {"display_title": "Device QA (partial a,ulook, api 34, profile owner)"}
        env = {"display_title": "Device QA (partial u401, api 34, profile owner, env monday)"}
        self.assertEqual(pg.covered_by({"a", "ulook", "u401"}, [ok, env]), ["u401"])

    def test_a_protected_flow_red_in_two_runs_blocks_one_retry_is_fine(self):
        self.assertEqual(pg.protected_repeat([{"phase1-a.yaml"}], self.cfg), [])
        self.assertEqual(pg.protected_repeat([{"phase1-a.yaml"}, {"phase1-a.yaml"}], self.cfg), ["phase1-a.yaml"])
        # Negative: an unprotected flow red twice is the fix-me list's business, not this block.
        self.assertEqual(pg.protected_repeat([{"brand-theme.yaml"}, {"brand-theme.yaml"}], self.cfg), [])

    def test_large_text_parts_are_never_asked_for(self):
        parts, _ = pg.need_from_reds({"phase7-bigtext.yaml"}, {"phase7-bigtext.yaml": {"p7"}}, {}, self.cfg)
        self.assertEqual(parts, set())


class NightlyLane(unittest.TestCase):
    """nightly_lane() against a fake API and a fake scope."""

    def setUp(self):
        import release_scope as rs
        self.cfg = rs.load_areas()
        self.lanes = {"default": [], "owner": [], "journeys": []}
        self.green_partials = []
        self.scope = {"whole": [], "parts": ["ulook"], "areas": ["screens"], "protected": [], "journeys": [],
                      "flows": ["uat-rel-look.yaml"]}
        self.red_flows = {}
        saved = {n: getattr(pg, n) for n in ("lane_runs", "is_ancestor", "release_scope_of", "green_partials",
                                             "failed_partials", "run_red_flows", "say", "green_runs",
                                             "paperwork_heads")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        pg.lane_runs = lambda lane: self.lanes[lane]
        pg.is_ancestor = lambda a, b: True
        pg.release_scope_of = lambda base, sha: self.scope
        pg.green_partials = lambda sha, kind: self.green_partials
        pg.failed_partials = lambda sha, kind: []
        pg.run_red_flows = lambda run: self.red_flows.get(run["id"])
        pg.green_runs = lambda sha, kind: []
        pg.paperwork_heads = lambda sha: [sha]
        pg.say = lambda m: None
        pg.NIGHT_BLOCK.clear()
        pg.REPORT["partial"] = {}
        pg.PARTIAL_NEEDED.clear()

    def green(self, i, sha="A"):
        return {"id": i, "head_sha": sha, "conclusion": "success", "run_attempt": 1, "status": "completed"}

    def test_green_base_and_a_partial_of_the_touched_part_passes(self):
        self.lanes["default"] = [self.green(1)]
        self.green_partials = [{"display_title": "Device QA (partial ulook, api 34, profile default)"}]
        ok, _ = pg.nightly_lane("B", "default", {}, self.cfg)
        self.assertTrue(ok)

    def test_no_partial_of_the_touched_part_asks_for_it(self):
        self.lanes["default"] = [self.green(1)]
        ok, why = pg.nightly_lane("B", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertEqual(pg.REPORT["partial"]["default"], "ulook")

    def test_shared_code_needs_the_whole_run(self):
        self.lanes["owner"] = [self.green(1)]
        self.scope = dict(self.scope, whole=["apps/mobile/src/db/x.ts is shared or native code"])
        ok, why = pg.nightly_lane("B", "owner", {}, self.cfg)
        self.assertFalse(ok)
        self.assertIn("whole run", why)

    def test_a_red_nightly_after_the_base_blocks_until_its_flows_rerun_green(self):
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.red_flows = {2: {"phase1-a.yaml"}}
        ok, _ = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertTrue(any("red nightly" in b for b in pg.NIGHT_BLOCK))
        pg.NIGHT_BLOCK.clear()
        self.green_partials = [{"display_title": "Device QA (partial a,ulook, api 34, profile default)"}]
        ok, _ = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertTrue(ok)
        self.assertEqual(pg.NIGHT_BLOCK, [])

    def test_an_unreadable_red_nightly_blocks_naming_the_run(self):
        self.lanes["default"] = [dict(self.green(7, "C"), conclusion="failure"), self.green(1)]
        pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertTrue(any("red run 7" in b for b in pg.NIGHT_BLOCK))

    def test_a_touched_fixme_flow_must_still_run(self):
        self.lanes["default"] = [self.green(1)]
        self.scope = dict(self.scope, parts=[], flows=["uat-rel-look.yaml"])
        import flows_to_check as ftc
        saved = ftc.part_map
        ftc.part_map = lambda: {"uat-rel-look.yaml": {"ulook"}}
        self.addCleanup(setattr, ftc, "part_map", saved)
        ok, _ = pg.nightly_lane("B", "default", {"uat-rel-look.yaml": {}}, self.cfg)
        self.assertFalse(ok)
        self.assertEqual(pg.REPORT["partial"]["default"], "ulook")

    def test_journeys_lane_needs_a_journeys_run_when_the_changes_reach_one(self):
        self.lanes["journeys"] = [self.green(1)]
        self.assertTrue(pg.nightly_lane("B", "journeys", {}, self.cfg)[0])
        self.scope = dict(self.scope, journeys=["journey J4: admin step uses 'Sell membership'"])
        self.assertFalse(pg.nightly_lane("B", "journeys", {}, self.cfg)[0])

    def test_a_partial_on_a_paperwork_only_commit_before_the_release_counts(self):
        # G5 review (2): release.py adds a card fill and a version bump; fix-me.yml commits its list.
        self.lanes["default"] = [self.green(1)]
        pg.paperwork_heads = lambda sha: [sha, "P"]
        pg.green_partials = lambda sha, kind: (
            [{"display_title": "Device QA (partial ulook, api 34, profile default)"}] if sha == "P" else [])
        self.assertTrue(pg.nightly_lane("B", "default", {}, self.cfg)[0])
        # Negative: the same run on a commit that is not a paperwork head does not count.
        pg.paperwork_heads = lambda sha: [sha]
        self.assertFalse(pg.nightly_lane("B", "default", {}, self.cfg)[0])

    def test_protected_red_twice_blocks_even_when_a_whole_run_is_needed(self):
        # G5 review (8): the one-retry rule is checked before the whole-run return.
        self.lanes["owner"] = [self.green(1)]
        self.scope = dict(self.scope, whole=["apps/mobile/src/db/x.ts is shared or native code"])
        pg.failed_partials = lambda sha, kind: [{"id": 5}, {"id": 6}]
        self.red_flows = {5: {"phase1-a.yaml"}, 6: {"phase1-a.yaml"}}
        ok, why = pg.nightly_lane("B", "owner", {}, self.cfg)
        self.assertFalse(ok)
        self.assertIn("red twice", why)
        self.assertTrue(any("protected flow" in b for b in pg.NIGHT_BLOCK))

    def test_a_rerun_green_partial_counts_its_red_attempt_and_is_not_plain_green(self):
        # G5 review (5): run 8 went red on a protected flow, "Re-run failed jobs" made it green; run 9 red again.
        self.lanes["default"] = [self.green(1)]
        self.scope = dict(self.scope, parts=["a"], protected=["workout_logging"], flows=["phase1-a.yaml"])
        rerun = {"id": 8, "run_attempt": 2, "display_title": "Device QA (partial a, api 34, profile default)"}
        self.green_partials = [rerun]
        self.red_flows = {8: {"phase1-a.yaml"}}
        ok, why = pg.nightly_lane("B", "default", {}, self.cfg)
        self.assertFalse(ok)  # the re-run green does not cover the protected part a
        self.assertEqual(pg.REPORT["partial"]["default"], "a")
        pg.failed_partials = lambda sha, kind: [{"id": 9}]
        self.red_flows[9] = {"phase1-a.yaml"}
        ok, why = pg.nightly_lane("B", "default", {}, self.cfg)
        self.assertIn("red twice", why)
