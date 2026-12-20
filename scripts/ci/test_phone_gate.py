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


class RoundLogs(unittest.TestCase):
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


class RoundParts(unittest.TestCase):
    """R-1069 (owner 16 Dec 2026): each part's newest result, read from the runner's own u-part end lines. Real round
    47228675128 (0.81.0): pieces 1 and 2 cancelled, piece 3 failed."""

    PIECE9 = {"shard": "9-uat-f", "parts": "none", "only": "", "extra": "u750 u702 u439 clip"}
    LOG9 = ("2026-12-16T01:00:00.1Z [qa] gate part U750 begins\n"
            "2026-12-16T01:20:00.1Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T01:21:00.1Z [qa] gate part U702 begins\n"
            "2026-12-16T01:40:00.1Z [qa] FLAKY U702: failed on the first try, passed when the whole part ran again\n"
            "2026-12-16T01:41:00.1Z [qa] gate part U439 begins\n"
            "2026-12-16T01:44:00.1Z [qa] PART U439 PASSED on its first try\n"
            "2026-12-16T01:45:00.1Z [qa] gate part CLIP begins\n")
    END9 = ("2026-12-16T02:00:00.1Z [qa] PART CLIP FAILED TWICE (the first try is kept in try1/)\n"
            "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750 clip)\n")
    OUT0 = "2026-12-16T02:01:00.1Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n"

    def setUp(self):
        self.matrix = pg.matrix_from_plan_log(REAL_MATRIX_LINE)

    def test_the_runner_prints_the_green_end_line_the_gate_reads(self):
        import flows_to_check as ftc
        runner = (ftc.QA / "run-device-qa.sh").read_text(encoding="utf-8")
        self.assertIn('then log "PART $up PASSED on its first try"; UPART=""; status=$prev; return 0; fi', runner)
        self.assertIn('log "FLAKY $up: failed on the first try', runner)
        self.assertIn('log "PART $up FAILED TWICE', runner)
        self.assertIn('log "NO RETRY $up: the first try', runner)
        # Critic round 2: A1, the run's end says whether anything outside the u-parts failed (a red u-part keeps the
        # run's own status as it was); A3, a part function the runner cannot find is red, on each try.
        self.assertIn('log "status outside the u-parts: $status (red u-parts:${UPART_REDS:- none})"', runner)
        # R-1099 12a 4.10: the 4th red end is "NO RETRY $up: new or changed flow" (UPART_RED reads it as red).
        self.assertEqual(runner.count('UPART_REDS="$UPART_REDS $n"; status=$prev'), 4)
        self.assertIn('log "NO RETRY $up: new or changed flow"', runner)
        self.assertTrue(pg.UPART_RED.search("[qa] NO RETRY UF438A: new or changed flow"))
        self.assertEqual(runner.count('[ "$rc" != 127 ] || { status=1; log "PART $up FAILED: its function $fn was not '
                                      'found (exit 127)"; }'), 3)
        self.assertIn('log "PART $up PASSED on its first try (it never runs twice)"', runner)
        self.assertIn('log "NO RETRY $up: red on its only try', runner)
        # Critic round 3: a command or function the shell cannot find anywhere leaves a line; the run's end turns red.
        self.assertIn('command_not_found_handle() {\n  echo "[qa] COMMAND NOT FOUND: $1"', runner)
        self.assertIn('if [ -s "$OUT/not-found.txt" ]; then\n  status=1; log "COMMAND NOT FOUND in this run:', runner)
        self.assertLess(runner.index('rm -f "$OUT/not-found.txt"'), runner.index("\nupart() {"))
        self.assertLess(runner.index('if [ -s "$OUT/not-found.txt" ]'), runner.index('log "status outside the u-parts:'))
        line = "2026-12-16T01:00:00.1Z [qa] PART U782B PASSED on its first try\n"
        self.assertEqual(pg.piece_red_parts(["u782b", "u750"], "failure", False, line + self.OUT0), {"u750"})

    def test_round_pieces_of_the_real_round(self):
        why, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        self.assertIsNone(why)
        self.assertEqual(pieces["3-uat-a"], ("failure", False))
        self.assertEqual(pieces["1-history-routines"], ("cancelled", False))
        jobs = [j for j in REAL_JOBS if j["name"] != "device-qa (4-workout)"]
        self.assertEqual(pg.round_pieces(jobs, self.matrix)[1]["4-workout"], ("unknown", False), "critic 4")
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        self.assertIsNotNone(pg.round_pieces(bad, self.matrix)[0])
        self.assertIsNotNone(pg.round_pieces(REAL_JOBS, None)[0])

    def test_only_a_upart_with_its_own_green_end_counts(self):
        listed = sorted(pg.piece_parts(self.PIECE9))
        # u750 red end; u702 FLAKY = passed; u439 green end; clip red end; the runner ended with nothing red outside.
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, self.LOG9 + self.END9), {"u750", "clip"})
        # A1: clip began and the runner stopped (no end-of-run line, so its crash scan never ran): every part again.
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, self.LOG9), set(listed))
        self.assertEqual(pg.piece_red_parts(listed, "success", False, ""), set())
        for concl, again, log in (("cancelled", False, self.LOG9), ("timed_out", False, self.LOG9),
                                  ("failure", True, self.LOG9), ("failure", False, None), ("success", True, "")):
            self.assertEqual(pg.piece_red_parts(listed, concl, again, log), set(listed), (concl, again))
        # A round older than R-1069 prints no green end line: every part of its red piece runs again.
        old = "[qa] gate part U439 begins\n[qa] gate part U702 begins\n[qa] PART U750 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, old), set(listed))
        no_retry = "[qa] gate part U702 begins\n[qa] NO RETRY U702: the first try showed an APP BUG\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, no_retry), {"u702"})
        both = "[qa] PART U702 PASSED on its first try\n[qa] PART U702 FAILED TWICE (x)\n"
        self.assertEqual(pg.piece_red_parts(["u702"], "failure", False, both), {"u702"}, "a red end always wins")

    def test_a_failure_outside_the_uparts_reruns_every_part(self):
        # Critic round 2, A1: upart() judged each part by its own status, so the green end lines held while the piece
        # was red for a reason outside every part. Only the run's own end line says whether that happened.
        listed = ["u439", "u702", "u750"]
        parts = ("Z [qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n"
                 "Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U702 PASSED on its first try\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts + self.OUT0), {"u750"})
        crash = parts + ("Z FATAL EXCEPTION in com.mettleup.app (part-u439/logcat)\n"
                         "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, crash), set(listed), "the end-of-run crash scan")
        profile = ("Z [qa] PROFILE owner FAILED: font scale not set\n" + parts
                   + "Z [qa] status outside the u-parts: 1 (red u-parts: u750)\n")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, profile), set(listed), "the phone set-up")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts), set(listed), "the runner did not finish")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, parts + self.OUT0 + self.OUT0), set(listed),
                         "two end lines are not one finished run")
        gone = parts.replace("PART U439 PASSED", "COMMAND NOT FOUND: tap_helper\nZ [qa] PART U439 PASSED")
        self.assertEqual(pg.piece_red_parts(listed, "failure", False, gone + self.OUT0), set(listed),
                         "critic round 3: a helper the runner could not find inside u439")

    def test_a_red_chain_part_brings_the_whole_chain(self):
        _, pieces = pg.round_pieces(REAL_JOBS, self.matrix)
        need = pg.round_red_parts({"conclusion": "failure"}, pieces, self.matrix, {})
        self.assertTrue(set(SHARD1.split()) <= need and set(SHARD2.split()) <= need and set(SHARD3.split()) <= need)
        one = {e["shard"]: ("success", False) for e in self.matrix}
        one["1-history-routines"] = ("failure", False)
        need = pg.round_red_parts({"conclusion": "failure"}, one, self.matrix, {"1-history-routines": "x"})
        self.assertEqual(need, set(SHARD1.split()), "critic 2: k..r ran on j's broken state")

    def test_a_red_round_with_no_red_piece_needs_a_whole_round(self):
        green = {e["shard"]: ("success", False) for e in self.matrix}
        self.assertIsNone(pg.round_red_parts({"conclusion": "failure"}, green, self.matrix, {}), "critic 1")
        self.assertEqual(pg.round_red_parts({"conclusion": "success"}, green, self.matrix, {}), set())

    def test_the_newest_code_wins_and_a_cancelled_round_adds_the_canary(self):
        def run(i, sha, ts, c="failure"):
            return {"id": i, "head_sha": sha, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}, "created_at": "2026-12-0%dT00:00:00Z" % i}
        old_green = run(1, "A", "2026-12-01T00:00:00Z", "success")
        red = run(2, "B", "2026-12-02T00:00:00Z")
        stopped = run(3, "C", "2026-12-03T00:00:00Z", "cancelled")
        late_on_old = run(4, "A", "2026-12-01T00:00:00Z")  # made last, but on older code
        read = lambda r: (REAL_JOBS, self.matrix, {})
        yes = lambda a, b: True
        base, info, canary, _ = pg.newest_round([old_green, red, stopped, late_on_old], "D", yes, read)
        self.assertEqual((base["id"], canary), (2, {"u444", "u401"}))
        self.assertEqual(pg.newest_round([old_green], "D", yes, read)[:3], (old_green, None, set()))
        self.assertEqual(pg.newest_round([old_green, red], "D", lambda a, b: a != "B", read)[0]["id"], 1)
        bad = [dict(j, conclusion="failure") if j["name"] == "build" else j for j in REAL_JOBS]
        base, _, _, notes = pg.newest_round([old_green, red], "D", yes, lambda r: (bad, self.matrix, {}))
        self.assertEqual(base["id"], 1)
        self.assertTrue(any("build" in n for n in notes))

        def broken(r):
            raise OSError("api down")

        base, info, _, _ = pg.newest_round([old_green, red], "D", yes, broken)
        self.assertEqual(base["id"], 2)
        self.assertIn("api down", info)

    def test_a_partial_run_proves_the_chain_it_ran_minus_what_it_skipped(self):
        self.assertEqual(pg.ran_parts({"c"}, ""), {"c"})  # C starts alone
        self.assertEqual(pg.ran_parts({"d"}, ""), {"a", "b", "c", "d"})  # D brings in A, B and C first
        self.assertEqual(pg.ran_parts({"br", "u750"}, "x [qa] PART BR SKIPPED (partial run): no server\n"), {"u750"})
        self.assertEqual(pg.ran_parts({"invf"}, "x [qa] PART INV-f SKIPPED (partial run): y\n"), set())
        self.assertEqual(pg.ran_parts({"u750"}, "x [qa] PART U9 SKIPPED (partial run): y\n"), set(), "unknown skip")
        self.assertEqual(pg.ran_parts({"u750"}, None), set(), "unreadable log")

    def test_a_upart_counts_from_a_partial_only_with_its_own_green_end_line(self):
        # Critic round 2, A3: a deleted or moved call line runs nothing and the partial run stays green; a part
        # function the runner cannot find ends red (exit 127). Only the part's own green end line proves it ran.
        ups = {"u750", "u702"}
        ok = "Z [qa] gate part U750 begins\nZ [qa] PART U750 PASSED on its first try\n"
        self.assertEqual(pg.ran_parts({"u750", "c"}, ok, ups), {"u750", "c"})
        self.assertEqual(pg.ran_parts({"u750", "c"}, "Z [qa] done, status 0\n", ups), {"c"})
        self.assertEqual(pg.ran_parts({"u702"}, "Z [qa] FLAKY U702: failed on the first try, passed\n", ups), {"u702"})
        missing = "Z [qa] PART U750 FAILED: its function part_u750 was not found (exit 127)\n"
        self.assertEqual(pg.ran_parts({"u750"}, missing, ups), set())
        # Critic round 3: part_uat_core is called straight (no upart), so a missing one shows only this line.
        self.assertEqual(pg.ran_parts({"uatc"}, "Z [qa] COMMAND NOT FOUND: part_uat_core\n", ups), set())
        self.assertEqual(pg.ran_parts({"uatc"}, "Z [qa] done, status 0\n", ups), {"uatc"})
        self.assertTrue({"u750", "u775", "u731", "u344"} <= pg.upart_names(), "the real runner's u-parts")
        self.assertNotIn("a", pg.upart_names(), "a chain part is not a u-part")

    def test_covered_by_counts_what_a_run_proved_and_not_a_retry_for_strict_parts(self):
        r = {"display_title": partial("d", "default"), "proved": {"a", "b", "c", "d"}}
        self.assertEqual(pg.covered_by({"b", "d", "e"}, [r]), ["e"])
        r = {"display_title": partial("br,u750", "default"), "proved": {"u750"}}
        self.assertEqual(pg.covered_by({"br", "u750"}, [r]), ["br"])
        r = {"display_title": partial("u750", "default"), "proved": {"u750"}, "flaky": {"u750"}}
        self.assertEqual(pg.covered_by({"u750"}, [r], strict={"u750"}), ["u750"], "critic 15")
        self.assertEqual(pg.covered_by({"u750"}, [r]), [])

    def test_reruns_pack_into_at_most_three_runs_side_by_side(self):
        self.assertEqual(pg.pack_runs([]), [])
        self.assertEqual(pg.pack_runs(["j", "c", "u750"], k=3), ["c,j", "u750"])
        runs = pg.pack_runs(["uatc", "u725", "u344", "u701", "u942", "w"], k=3)
        self.assertEqual(len(runs), 3)
        self.assertEqual(runs[0], "uatc")  # the longest part opens the first run
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(["uatc", "u725", "u344", "u701", "u942", "w"]))
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        self.assertIsNone(pg.pack_runs(big, k=1), "one run over 240 min: a whole round instead")
        self.assertIsNotNone(pg.pack_runs(big, k=3), "three runs of ~116 min")

    def test_github_pro_allows_six_reruns_per_phone(self):
        # machine-wait (F406 change 10): GitHub Pro runs 40 jobs at once (18 Dec 2026); 6 re-runs per phone keep
        # the share of the account that 3 of 20 had
        self.assertEqual(pg.RERUN_RUNS, 6)
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        runs = pg.pack_runs(big)
        self.assertIsNotNone(runs)
        self.assertTrue(1 <= len(runs) <= 6, runs)
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(big))


class IosRound(unittest.TestCase):
    """R-1069 on the iPhone: the newest finished whole run counts; its red names need a trial on the release."""

    LOG = ("2026-12-16T01:00:00.1234567Z launch ,ios-first-screens,ios-save-to-gallery,ios-rest-alert,\n"
           "2026-12-16T01:00:00.2234567Z gym ,ios-gate-qr,ios-share-r858,ios-r783-cards,ios-r862-help,ios-r878-camera,\n"
           "2026-12-16T01:00:00.3234567Z plus ,ios-r899-plus,\n")

    def jobs(self, **c):
        return [{"name": "build", "conclusion": "success"}] + [
            {"name": f"checks ({g})", "conclusion": c.get(g, "success")} for g in ("launch", "gym", "plus")]

    def test_groups_are_read_from_the_build_log(self):
        g = pg.ios_groups_from_log(self.LOG)
        self.assertEqual(sorted(g), ["gym", "launch", "plus"])
        self.assertEqual(g["plus"], ["ios-r899-plus"])

    def test_a_red_group_reruns_all_its_names(self):
        groups = pg.ios_groups_from_log(self.LOG)
        log = "2026-12-16T02:00:00.1Z - FAILED: ios-share-r858 (step share_r858), log maestro-r858.log\n"
        self.assertEqual(pg.ios_round_red(self.jobs(gym="failure"), groups, {"gym": log}), (None, set(groups["gym"])))
        self.assertEqual(pg.ios_round_red(self.jobs(gym="timed_out"), groups, {"gym": log})[1], set(groups["gym"]))
        jobs = self.jobs()
        jobs[2]["run_attempt"] = 2
        self.assertEqual(pg.ios_round_red(jobs, groups, {})[1], set(groups["gym"]))

    def test_a_failed_build_or_a_missing_group_says_nothing(self):
        groups = pg.ios_groups_from_log(self.LOG)
        jobs = self.jobs()
        jobs[0]["conclusion"] = "failure"
        self.assertIsNotNone(pg.ios_round_red(jobs, groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs()[:2], groups, {})[0])
        self.assertIsNotNone(pg.ios_round_red(self.jobs(), {}, {})[0])

    def test_the_newest_complete_run_is_the_base(self):
        def run(i, ts, c):
            return {"id": i, "head_sha": "S%d" % i, "conclusion": c, "run_attempt": 1, "status": "completed",
                    "head_commit": {"timestamp": ts}}
        groups = pg.ios_groups_from_log(self.LOG)

        def read(r):
            if r["id"] == 3:  # the 15-minute set-up failure
                return [{"name": "build", "conclusion": "failure"}], {}, {}
            return self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-gate-qr (step gate_qr), log x\n"}

        runs = [run(1, "2026-12-01", "success"), run(2, "2026-12-02", "failure"), run(3, "2026-12-03", "failure")]
        base, red, notes = pg.ios_round(runs, "T", lambda a, b: True, read)
        self.assertEqual((base["id"], red), (2, set(groups["gym"])))
        self.assertTrue(any("build" in n for n in notes))
        self.assertEqual(pg.ios_round(runs[:1], "T", lambda a, b: True, read)[:2], (runs[0], set()))

    def test_a_cancelled_build_with_no_log_is_passed_over(self):
        # Build find, 17 Dec 2026 (task 4.3): run 50024339001's build job was cancelled and has no log (HTTP 404
        # "The specified blob does not exist"). Reading it blocked the iPhone check for good ("run the check again"
        # can never help); a build that did not pass says nothing, so its log is never read.
        names = ("run_jobs", "job_log")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        groups = pg.ios_groups_from_log(self.LOG)
        jobs = {3: [{"id": 30, "name": "build", "conclusion": "cancelled"},
                    {"id": 31, "name": "screens", "conclusion": "success"}],
                2: [dict(j, id=20 + i) for i, j in enumerate(self.jobs(gym="failure"))]}
        pg.run_jobs = lambda run_id: jobs[run_id]

        def job_log(job_id):
            if job_id == 30:
                raise OSError("HTTP Error 404: The specified blob does not exist.")
            return self.LOG if job_id == 20 else "- FAILED: ios-gate-qr (step gate_qr), log x\n"
        pg.job_log = job_log
        runs = [{"id": i, "head_sha": "S%d" % i, "conclusion": "failure", "run_attempt": 1, "status": "completed",
                 "head_commit": {"timestamp": "2026-12-0%d" % i}} for i in (2, 3)]
        base, red, notes = pg.ios_round(runs, "T", lambda a, b: True, pg.ios_reader)
        self.assertEqual((base["id"], red), (2, set(groups["gym"])))
        self.assertTrue(any("run 3: its build job did not pass" in n for n in notes), notes)

    def test_a_cancelled_job_with_no_log_counts_as_unread(self):
        # Build find, 17 Dec 2026 (run 49818635680): four check groups cancelled before a runner took them have no
        # log. A cancelled or skipped job's missing log is None (all its names or parts run again); a failed job's
        # missing log still blocks (critic 9: the gate names the round as unreadable).
        import io
        import urllib.error
        saved = pg.job_log
        self.addCleanup(lambda: setattr(pg, "job_log", saved))

        def gone(job_id):
            raise urllib.error.HTTPError("u", 404, "The specified blob does not exist.", {}, io.BytesIO(b""))
        pg.job_log = gone
        self.assertIsNone(pg.job_log_or_none({"id": 1, "conclusion": "cancelled"}))
        self.assertIsNone(pg.job_log_or_none({"id": 1, "conclusion": "skipped"}))
        with self.assertRaises(urllib.error.HTTPError):
            pg.job_log_or_none({"id": 1, "conclusion": "failure"})
        groups = pg.ios_groups_from_log(self.LOG)
        jobs = self.jobs(gym="cancelled")
        self.assertEqual(pg.ios_round_red(jobs, groups, {"gym": None}), (None, set(groups["gym"])))
        self.assertEqual(pg.piece_red_parts(["u1", "u2"], "cancelled", False, None), {"u1", "u2"})

    def test_red_names_need_a_green_first_try_trial(self):
        sc = {"ios_whole": [], "ios": []}
        t = {"display_title": "iPhone trial only=ios-gate-qr,ios-r783-cards", "status": "completed",
             "conclusion": "success", "run_attempt": 1}
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [], {"ios-gate-qr"})[0])
        self.assertTrue(pg.ios_cover(sc, ["R"], [], [t], {"ios-gate-qr"})[0])
        self.assertFalse(pg.ios_cover(sc, ["R"], [], [dict(t, run_attempt=2)], {"ios-gate-qr"})[0])

    def test_ios_gate_asks_for_a_trial_of_the_red_group(self):
        names = ("api", "is_ancestor", "ios_reader", "paperwork_heads", "release_scope_of", "ios_trials", "say")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        said = []
        red = {"id": 2, "head_sha": "B", "conclusion": "failure", "run_attempt": 1, "status": "completed",
               "path": ".github/workflows/ios.yml", "display_title": "iPhone build (simulator)"}
        groups = pg.ios_groups_from_log(self.LOG)
        pg.api = lambda path: {"workflow_runs": [red]}
        pg.is_ancestor = lambda a, b: True
        pg.ios_reader = lambda r: (self.jobs(gym="failure"), groups, {"gym": "- FAILED: ios-r783-cards (step r783)\n"})
        pg.paperwork_heads = lambda sha: [sha]
        pg.release_scope_of = lambda base, sha: {"ios_whole": [], "ios": []}
        pg.ios_trials = lambda heads: []
        pg.say = said.append
        self.assertEqual(pg.ios_gate("R"), 1)
        gym = ",".join(sorted(groups["gym"]))
        self.assertTrue(any("`only` = " + gym in s for s in said), said)
        pg.ios_trials = lambda heads: [{"display_title": "iPhone trial only=" + gym,
                                        "status": "completed", "conclusion": "success", "run_attempt": 1}]
        self.assertEqual(pg.ios_gate("R"), 0)


RUNNER_OLD = """#!/bin/bash
log() {
  echo "[qa] $*"
}
install_app() {
  adb install app.apk
}
upart() {  # $1 = u-part name, $2 = its function
  local n="$1" fn="${2:-part_$1}"
  "$fn"
}
OLD_PARTS="a b"
GATE_PARTS="u461 u702 uat"
part_u461() {
  log "u461 starts"
  u461_helper
}
u461_helper() {
  log "u461 helper"
}
part_u702() {
  log "u702"
}
part_uat() {
  part_u702
}
install_app
if qa_runs a; then
  log "part a"
fi
qa_runs u461 && ! qa_runs uat && { upart u461 part_u461; }
qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }
qa_runs uat && part_uat
"""


class RunnerScope(unittest.TestCase):
    """R-1069 D15 (owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again
    and again. So let's ensure that's not happening"): a runner edit re-runs only the parts its lines belong to."""

    def scope(self, new, old=RUNNER_OLD):
        import difflib
        import release_scope as rs
        patch = "\n".join(difflib.unified_diff(old.splitlines(), new.splitlines(), "a", "b", n=0, lineterm=""))
        return rs.runner_scope(patch, old, new)

    def test_a_new_part_reruns_only_that_part(self):
        new = RUNNER_OLD.replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 u1051 uat"').replace(
            "install_app\n", 'part_u1051() {\n  log "u1051"\n}\ninstall_app\n').replace(
            "qa_runs uat && part_uat", "qa_runs u1051 && ! qa_runs uat && { upart u1051 part_u1051; }\n"
                                       "qa_runs uat && part_uat")
        r = self.scope(new)
        self.assertEqual((r["parts"], r["shared"]), ({"u1051"}, []))
        self.assertGreaterEqual(r["part_only"], 1)

    def test_one_parts_lines_rerun_only_that_part(self):
        r = self.scope(RUNNER_OLD.replace('log "u461 starts"', 'log "u461 starts again"'))
        self.assertEqual((r["parts"], r["shared"], r["part_only"], r["shared_n"]), ({"u461"}, [], 1, 0))

    def test_a_helper_only_one_part_calls_counts_as_that_part(self):
        self.assertEqual(self.scope(RUNNER_OLD.replace('log "u461 helper"', 'log "u461 helper 2"'))["parts"], {"u461"})

    def test_a_uat_chain_call_line_is_the_part_it_calls(self):
        new = RUNNER_OLD.replace("part_uat() {\n  part_u702\n}", "part_uat() {\n  part_u702\n  part_u461\n}")
        self.assertEqual(self.scope(new)["parts"], {"u461"}, "never the whole uat chain")

    def test_a_changed_or_removed_start_line_is_shared(self):
        # Critic round 2, A3: each of these can stop a part from running while every partial run of it stays green;
        # only a whole round's part check shows it. ("! qa_runs uat" is not part uat: the new-part test above.)
        for old, new in (("{ upart u702 part_u702; }", "{ upart u702 part_u702 || true; }"),
                         ("qa_runs u702 && ! qa_runs uat && { upart u702 part_u702; }\n", ""),
                         ("if qa_runs a; then", 'if qa_runs a && [ -n "${X:-}" ]; then'),
                         ("part_u461() {", "part_u461b() {")):  # renamed: its call finds no function (exit 127)
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new or old)
            self.assertEqual(r["shared_n"], 1, new or old)

    def test_the_uat_chain_is_asked_as_uatc_never_uat(self):
        # Critic round 2, B1: only=uat runs the chain AND every u-part (hours); a whole round runs the chain as uatc.
        old = (RUNNER_OLD.replace("part_uat() {\n  part_u702\n}",
                                  'part_uat() {\n  part_uat_core\n  part_u702\n}\npart_uat_core() {\n  core_helper\n}\n'
                                  'core_helper() {\n  log "core"\n}')
               .replace('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u461 u702 uat uatc"')
               .replace("qa_runs uat && part_uat", 'qa_runs uat && part_uat\n'
                        'qa_runs uatc && ! qa_runs uat && { log "gate part UATC begins"; part_uat_core; }'))
        for a, b in (('log "core"', 'log "core 2"'),
                     ("part_uat() {\n  part_uat_core\n", "part_uat() {\n  log x\n  part_uat_core\n")):
            r = self.scope(old.replace(a, b), old)
            self.assertEqual((r["parts"], r["shared"]), ({"uatc"}, []), b)

    def test_a_runner_diff_git_could_not_give_is_shared(self):
        # Critic round 2, B4: release_scope.git() returns "" on an error; no diff must never mean "no change".
        import release_scope as rs
        for patch, old, new in (("", RUNNER_OLD, RUNNER_OLD + "x\n"), ("@@ -1 +1 @@\n-a\n+b\n", "", RUNNER_OLD),
                                ("@@ -1 +1 @@\n-a\n+b\n", RUNNER_OLD, "")):
            self.assertTrue(rs.runner_scope(patch, old, new)["shared"], (patch, len(old), len(new)))

    def test_shared_lines_need_the_whole_round_and_name_them(self):
        for old, new in (("adb install app.apk", "adb install -r app.apk"),            # install (shared)
                         ("install_app\nif", "install_app\nsleep 5\nif"),               # a top-level wait
                         ('GATE_PARTS="u461 u702 uat"', 'GATE_PARTS="u702 u461 uat"')):  # list order moved
            r = self.scope(RUNNER_OLD.replace(old, new))
            self.assertTrue(r["shared"], new)
            self.assertEqual(r["shared_n"], 1, new)
        # A helper a few parts call counts for each of them (the real upart() has more than RUNNER_PARTS_MAX callers).
        r = self.scope(RUNNER_OLD.replace('local n="$1" fn="${2:-part_$1}"', 'local n="$1" fn="$2"'))
        self.assertEqual((r["parts"], r["shared"]), ({"u461", "u702"}, []))

    def test_a_function_nothing_calls_and_a_helper_many_parts_call_are_shared(self):
        self.assertTrue(self.scope(RUNNER_OLD.replace("install_app\n", 'orphan() {\n  log x\n}\ninstall_app\n',
                                                      1))["shared"], "only a name built at run time reaches it")
        many = "".join(f'part_u9{i:02d}() {{\n  common\n}}\nqa_runs u9{i:02d} && {{ upart u9{i:02d} part_u9{i:02d}; }}\n'
                       for i in range(13))
        old = RUNNER_OLD + 'common() {\n  log "c"\n}\n' + many
        import release_scope as rs
        self.assertGreater(13, rs.RUNNER_PARTS_MAX)
        self.assertTrue(self.scope(old.replace('log "c"', 'log "c2"'), old)["shared"])

    def test_comments_and_blank_lines_change_nothing(self):
        r = self.scope(RUNNER_OLD.replace("install_app\n", "# a note\n\ninstall_app\n", 1))
        self.assertEqual((r["parts"], r["shared"], r["comments"]), (set(), [], 1))

    def test_the_real_runner_reads(self):
        import flows_to_check as ftc
        import release_scope as rs
        text = (ftc.QA / "run-device-qa.sh").read_bytes().decode("utf-8")  # no newline translation (_lines)
        regions = rs.runner_regions(text)
        lines = rs._lines(text)
        self.assertEqual(len(regions), len(lines))
        self.assertEqual(len(lines), text.count("\n"))
        uparts = [i for i, l in enumerate(lines) if l.startswith("qa_runs u") and "{ upart " in l]
        self.assertGreater(len(uparts), 30)
        for i in uparts:
            self.assertEqual(regions[i][0], "part", lines[i])
            self.assertNotIn("uat", regions[i][1], lines[i])
        names = rs.runner_part_names(text)
        self.assertTrue({p.lower() for p in ftc.expected_order()} <= names)

    def test_lines_are_counted_as_git_counts_them(self):
        # Replay of 9a76c3528 (17 Dec 2026): a literal CR inside a line split it in two, so a changed line further
        # down was read one line off per CR and could land in the part before it.
        import difflib
        import release_scope as rs
        old = RUNNER_OLD.replace('log "u461 helper"', "x=$(echo a | tr -d '\r') y=$(echo b | tr -d '\r')")
        new = old.replace('log "u702"', 'log "u702 b"')
        patch = "\n".join(difflib.unified_diff(old.split("\n"), new.split("\n"), "a", "b", n=0, lineterm=""))
        self.assertEqual(rs.runner_scope(patch, old, new)["parts"], {"u702"})

    def test_decide_asks_only_for_the_parts_and_never_for_journeys_or_iphone(self):
        import release_scope as rs
        cfg, rep = rs.load_areas(), {"parts": [], "flows": {}, "broad": [], "unmapped": [], "ios": []}
        part_only = self.scope(RUNNER_OLD.replace('log "u702"', 'log "u702 b"'))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=part_only)
        self.assertEqual((d["whole"], d["parts"], d["journeys"], d["ios_whole"]), ([], ["u702"], [], []))
        self.assertEqual(d["runner"]["parts"], ["u702"])
        shared = self.scope(RUNNER_OLD.replace("adb install app.apk", "adb install -r app.apk"))
        d = rs.decide([rs.RUNNER], cfg, rep, {}, runner=shared)
        self.assertTrue(d["whole"] and rs.RUNNER in d["whole"][0])
        self.assertEqual((d["journeys"], d["ios_whole"]), ([], []))
        self.assertTrue(rs.decide([rs.RUNNER], cfg, rep, {})["whole"], "no runner scope: a whole run, as before")
        self.assertTrue(rs.decide(["apps/mobile/src/db/repos/sets.ts"], cfg, rep, {})["whole"], "still works")


class ReportJob(unittest.TestCase):
    """R-1069 D5 (owner, 17 Dec 2026: "why a whole run is needed when the newest whole run broke only in its final
    report step? ... let's ensure that's not happening"): a failed report job re-runs only the parts it names."""

    M = [{"shard": "8-x", "parts": "u750 u439", "only": "", "extra": ""},
         {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""},
         {"shard": "10-z", "parts": "u344 u355", "only": "", "extra": ""}]
    GREEN = {"8-x": ("success", False), "9-y": ("success", False), "10-z": ("success", False)}
    RED = {"conclusion": "failure"}
    OK = "Z shard check: every shard finished green and ran every part of the whole run (120 parts) and its extras\n"
    # A real report job log (round 49954327954, report job 154086105022, 17 Dec 2026): its two check steps as the jobs
    # API gives them, with the script lines GitHub prints before each step's output (env lines left out).
    REAL = "\n".join([
        "2026-12-17T06:04:59.5824187Z ##[group]Run [ -f qa-labels/labels.json ] || exit 0",
        "2026-12-17T06:04:59.5824669Z \x1b[36;1m[ -f qa-labels/labels.json ] || exit 0\x1b[0m",
        "2026-12-17T06:04:59.5825242Z \x1b[36;1mn=$(python3 -c 'import json; print(json.load(open(\"qa-labels/labels.json\"))"
        ".get(\"resets\", 0))')\x1b[0m",
        "2026-12-17T06:04:59.5825823Z \x1b[36;1mecho \"start-state resets in this round: $n\"\x1b[0m",
        "2026-12-17T06:04:59.5826517Z \x1b[36;1m[ \"$n\" -le 2 ] || { echo \"::error::$n start-state resets in this round "
        "(more than 2): parts keep starting away from the home tabs\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.5859650Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.5860505Z ##[endgroup]",
        "2026-12-17T06:04:59.6117172Z start-state resets in this round: 1",
        "2026-12-17T06:04:59.6177479Z ##[group]Run if [ -n \"\" ]; then",
        "2026-12-17T06:04:59.6177859Z \x1b[36;1mif [ -n \"\" ]; then\x1b[0m",
        "2026-12-17T06:04:59.6178288Z \x1b[36;1m  echo \"Partial run: one piece; its own job decides the result.\"\x1b[0m",
        "2026-12-17T06:04:59.6178744Z \x1b[36;1m  [ \"failure\" = \"success\" ]\x1b[0m",
        "2026-12-17T06:04:59.6179076Z \x1b[36;1melse\x1b[0m",
        "2026-12-17T06:04:59.6179509Z \x1b[36;1m  python3 scripts/ci/qa_shards.py check qa-out \"\" | tee qa-out/shard-check.txt"
        "\x1b[0m",
        "2026-12-17T06:04:59.6180032Z \x1b[36;1m  [ \"${PIPESTATUS[0]}\" -eq 0 ] || exit 1\x1b[0m",
        "2026-12-17T06:04:59.6180560Z \x1b[36;1m  [ \"failure\" = \"success\" ] || { echo \"::error::A shard failed (see its "
        "summary).\"; exit 1; }\x1b[0m",
        "2026-12-17T06:04:59.6181048Z \x1b[36;1mfi\x1b[0m",
        "2026-12-17T06:04:59.6209901Z shell: /usr/bin/bash -e {0}",
        "2026-12-17T06:04:59.6210753Z ##[endgroup]",
        "2026-12-17T06:04:59.6530404Z SHARD CHECK FAILED: shard 8-uat-e ended with a failure (parts=none extra=u482 u709 "
        "u344 u436 u858 u878 u203 u729 u705 upic status=1 stopped=fail-fast)",
        "2026-12-17T06:04:59.6577579Z ##[error]Process completed with exit code 1.", ""])

    def test_a_part_that_never_ran_reruns_only_that_part(self):
        log = "2026-12-17T01:00:00.1Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u702"})

    def test_resets_rerun_every_part_of_each_piece_that_had_one(self):
        log = ("Z start-state resets in this round: 3\n"
               "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n" + self.OK)
        logs = {pg.REPORT_LOG: log, "8-x": "Z [qa] START-STATE RESET 1: f did not begin on the home tabs\n",
                "9-y": "Z [qa] START-STATE RESET 1: g did not begin\nZ [qa] START-STATE RESET 2: h did not begin\n",
                "10-z": "Z [qa] PART U344 PASSED on its first try\n"}
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, logs), {"u750", "u439", "u702", "u461"})
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log.replace(self.OK, "")}),
                          "resets with no part check (an older round): only a whole round can tell")

    def test_a_red_piece_and_a_part_that_never_ran_in_a_green_piece(self):
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        logs = {"8-x": "Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                       "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n",
                pg.REPORT_LOG: "Z ##[error]A shard failed (see its summary).\n"
                               "Z SHARD CHECK FAILED: shard 8-x ended with a failure (status=1)\n"
                               "Z SHARD CHECK FAILED: parts never run: u461\n"}
        self.assertEqual(pg.round_red_parts(self.RED, pieces, self.M, logs), {"u750", "u461"})

    def test_a_green_piece_with_wrong_evidence_reruns_all_its_parts(self):
        log = "Z SHARD CHECK FAILED: shard 10-z has no shard-done.txt (it did not finish, or its evidence is missing)\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), {"u344", "u355"})

    def test_a_red_piece_whose_parts_all_passed_reruns_all_its_parts(self):
        log = ("Z [qa] PART U439 PASSED on its first try\nZ [qa] PART U750 PASSED on its first try\n"
               "Z [qa] START-STATE RESETS FAILED: 3 resets on this emulator (more than 2)\n")
        self.assertEqual(pg.piece_red_parts(["u439", "u750"], "failure", False, log), {"u439", "u750"})

    def test_an_unknown_report_cause_needs_a_whole_round(self):
        for log in ("Z ##[error]Unable to download artifact(s): Artifact not found\n",
                    "Z SHARD CHECK FAILED: part u9 is in more than one shard\n"):
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), log)

    def test_the_printed_step_script_is_not_the_part_check(self):
        # Critic round 2, A2: GitHub prints each step's script in the job log, so "A shard failed (see its summary)"
        # is there whenever the step started; only the part check's own output says it ran.
        m = [{"shard": "8-uat-e", "parts": "none", "only": "", "extra": "u482 u709"},
             {"shard": "9-y", "parts": "u702 u461", "only": "", "extra": ""}]
        pieces = {"8-uat-e": ("failure", False), "9-y": ("success", False)}
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        self.assertEqual(pg.report_red_parts(self.REAL, pieces, m, {pg.REPORT_STEPS: steps}), set(),
                         "the real check ran and named only the red piece (left to piece_red_parts)")
        script_only = "\n".join(l for l in self.REAL.splitlines() if "SHARD CHECK FAILED" not in l)
        self.assertIn("A shard failed (see its summary)", script_only)
        self.assertIsNone(pg.report_red_parts(script_only, pieces, m, {pg.REPORT_STEPS: steps}),
                          "the check printed nothing (Checkout failed, qa_shards.py crashed): a whole round")
        self.assertIsNone(pg.RESETS_RED.search(self.REAL), "the printed '$n start-state resets' is no count")

    def test_evidence_that_did_not_arrive_needs_a_whole_round(self):
        # Critic round 2, B2: after a failed download or gather the check names every shard and every part: no cause.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS}
        one = "Z SHARD CHECK FAILED: parts never run: u702\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: steps}),
                         {"u702"})
        for s in pg.EVIDENCE_STEPS:
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: bad}), s)
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: one, pg.REPORT_STEPS: {}}),
                          "a renamed step: no proof the evidence arrived")
        gone = "".join(f"Z SHARD CHECK FAILED: shard {e['shard']} has no shard-done.txt (it did not finish, or its "
                       "evidence is missing)\n" for e in self.M) + "Z SHARD CHECK FAILED: parts never run: u344 u355\n"
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))
        # Critic round 3: the canary and affected pieces are no shards of the part check: never a shard-done line.
        m0 = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
              {"shard": "0-affected", "parts": "", "only": "u750", "extra": ""}] + self.M
        g0 = dict(self.GREEN, **{"0-canary": ("success", False), "0-affected": ("success", False)})
        self.assertIsNone(pg.round_red_parts(self.RED, g0, m0, {pg.REPORT_LOG: gone, pg.REPORT_STEPS: steps}))

    def test_the_report_job_has_the_steps_the_gate_reads(self):
        import flows_to_check as ftc
        wf = (ftc.QA.parents[2] / ".github" / "workflows" / "qa-device.yml").read_text(encoding="utf-8")
        rep = wf[wf.index("\n  report:"):]
        for s in pg.EVIDENCE_STEPS:
            self.assertIn(f"- name: {s}\n", rep)
        self.assertIn("- name: Every shard green, every part run\n        if: ${{ !cancelled() }}\n", rep, "C3")

    def test_an_upload_failure_after_the_checks_passed_needs_nothing(self):
        log = "Z start-state resets in this round: 1\n" + self.OK + "Z ##[error]Failed to upload the artifact\n"
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M, {pg.REPORT_LOG: log}), set())

    def test_round_reader_reads_the_report_and_every_piece_on_resets(self):
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        jobs = [{"id": 1, "name": "plan", "conclusion": "success"}, {"id": 2, "name": "build", "conclusion": "success"},
                {"id": 3, "name": "device-qa (8-x)", "conclusion": "success"},
                {"id": 4, "name": "device-qa (9-y)", "conclusion": "success"},
                {"id": 5, "name": "report", "conclusion": "failure"}]
        texts = {1: "plan", 3: "[qa] START-STATE RESET 1: f\n", 4: "",
                 5: "##[error]3 start-state resets in this round (more than 2): x\n" + self.OK}
        read = []
        pg._ROUNDS.clear()
        self.addCleanup(pg._ROUNDS.clear)
        pg.run_jobs = lambda rid: jobs
        pg.matrix_from_plan_log = lambda log: self.M[:2]
        pg.job_log = lambda jid: read.append(jid) or texts[jid]
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual(sorted(k for k in logs), sorted([pg.REPORT_LOG, pg.REPORT_STEPS, "8-x", "9-y"]))
        texts[5] = "##[error]A shard failed (see its summary).\n"
        read.clear()
        pg._ROUNDS.clear()
        _, _, logs = pg.round_reader({"id": 9, "conclusion": "failure"})
        self.assertEqual((sorted(logs), sorted(read)), ([pg.REPORT_LOG, pg.REPORT_STEPS], [1, 5]),
                         "no resets: no green piece log")
        jobs[4]["conclusion"] = "success"
        pg._ROUNDS.clear()
        self.assertEqual(pg.round_reader({"id": 9, "conclusion": "success"})[2], {})
        # B5 (critic round 2): the wait's later passes read nothing again; a new attempt is read afresh.
        read.clear()
        pg.round_reader({"id": 9, "conclusion": "success"})
        self.assertEqual(read, [], "same run, same attempt: read once")
        pg.round_reader({"id": 9, "run_attempt": 2, "conclusion": "success"})
        self.assertEqual(read, [1], "'Re-run failed jobs' made attempt 2: read again")

    def test_a_failed_report_step_the_log_does_not_explain_needs_a_whole_round(self):
        # Critic round 3: the reset step can fail before it prints its count (a bad labels.json); the part check's
        # own green line then explains nothing.
        steps = {s: "success" for s in pg.EVIDENCE_STEPS + ("Why the round failed", pg.RESET_STEP) + pg.MAY_FAIL_STEPS}
        logs = {"8-x": "Z [qa] START-STATE RESET 1: f\n", "9-y": "", "10-z": ""}
        count = ("Z start-state resets in this round: 3\n"
                 "Z ##[error]3 start-state resets in this round (more than 2): parts keep starting away\n")
        reset_red = dict(steps, **{pg.RESET_STEP: "failure"})
        self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                            dict(logs, **{pg.REPORT_LOG: count + self.OK, pg.REPORT_STEPS: reset_red})),
                         {"u750", "u439"}, "the reset step failed with its count: its pieces again")
        self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                             dict(logs, **{pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: reset_red})),
                          "the reset step failed with no count line")
        for s in ("Why the round failed", "Set up job", "Complete job"):
            bad = dict(steps, **{s: "failure"})
            self.assertIsNone(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                                 {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: bad}), s)
        for s in pg.MAY_FAIL_STEPS:
            ok = dict(steps, **{s: "failure"})
            self.assertEqual(pg.round_red_parts(self.RED, self.GREEN, self.M,
                                                {pg.REPORT_LOG: self.OK, pg.REPORT_STEPS: ok}), set(), s)

    def test_a_report_job_that_did_not_fail_or_pass_needs_a_whole_round(self):
        # Critic round 3: a report job that timed out, was cancelled or is missing never ran its part check, so a
        # red piece alone does not say which parts never ran.
        saved = {n: getattr(pg, n) for n in ("run_jobs", "job_log", "matrix_from_plan_log")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(pg._ROUNDS.clear)
        pg.matrix_from_plan_log = lambda log: self.M
        red8 = ("Z [qa] PART U750 FAILED TWICE (x)\nZ [qa] PART U439 PASSED on its first try\n"
                "Z [qa] status outside the u-parts: 0 (red u-parts: u750)\n")
        pg.job_log = lambda jid: {1: "plan", 3: red8}.get(jid, "")
        pieces = dict(self.GREEN, **{"8-x": ("failure", False)})
        for i, rep in enumerate(({"conclusion": "timed_out"}, {"conclusion": "cancelled"}, None)):
            jobs = [{"id": 1, "name": "plan", "conclusion": "success"},
                    {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"}]
            if rep is not None:
                jobs.append(dict(rep, id=5, name="report", steps=[{"name": "Checkout", "conclusion": "success"}]))
            pg.run_jobs = lambda rid, jobs=jobs: jobs
            _, matrix, logs = pg.round_reader({"id": 20 + i, "conclusion": "failure"})
            self.assertEqual(logs[pg.REPORT_LOG], "", rep)
            self.assertIsNone(pg.round_red_parts({"conclusion": "failure"}, pieces, matrix, logs), rep)
        pg.run_jobs = lambda rid: [{"id": 1, "name": "plan", "conclusion": "success"},
                                   {"id": 3, "name": "device-qa (8-x)", "conclusion": "failure"},
                                   {"id": 5, "name": "report", "conclusion": "success"}]
        _, matrix, logs = pg.round_reader({"id": 30, "conclusion": "failure"})
        self.assertNotIn(pg.REPORT_LOG, logs, "a green report job: the pieces alone")
        self.assertEqual(pg.round_red_parts({"conclusion": "failure"}, pieces, matrix, logs), {"u750"})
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

    def test_partials_cover_parts_but_env_rows_do_not(self):
        ok = {"display_title": "Device QA (partial a,ulook, api 34, profile owner)"}
        env = {"display_title": "Device QA (partial u401, api 34, profile owner, env monday)"}
        self.assertEqual(pg.covered_by({"a", "ulook", "u401"}, [ok, env]), ["u401"])

    def test_a_protected_flow_red_in_two_runs_blocks_one_retry_is_fine(self):
        self.assertEqual(pg.protected_repeat([{"phase1-a.yaml"}], self.cfg), [])
        self.assertEqual(pg.protected_repeat([{"phase1-a.yaml"}, {"phase1-a.yaml"}], self.cfg), ["phase1-a.yaml"])
        # Negative: an unprotected flow red twice is the fix-me list's business, not this block.
        self.assertEqual(pg.protected_repeat([{"brand-theme.yaml"}, {"brand-theme.yaml"}], self.cfg), [])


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
                                             "paperwork_heads", "proved_parts", "round_reader", "run_jobs")}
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
        # R-1069: a partial proves the parts its name lists (and the chain parts the runner runs first); the newest
        # round is the real 0.81.0 round (piece 3 red, pieces 1 and 2 cancelled) with self.logs as its red pieces' logs.
        pg.proved_parts = lambda run: (pg.ran_parts(pg.partial_parts(run.get("display_title")), ""), set())
        self.logs = {}
        pg.round_reader = lambda run: (REAL_JOBS, pg.matrix_from_plan_log(REAL_MATRIX_LINE), self.logs)
        pg.run_jobs = lambda rid: []
        pg.UNREAD.clear()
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

    def asked(self):
        return [r for r in pg.REPORT["partial"]["default"].split(";") if r]

    def test_a_red_round_needs_its_red_and_cancelled_pieces_again(self):
        import release_scope as rs
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.logs = {"3-uat-a": REAL_FAILED_LOG}  # older than R-1069: no green end line, so all of piece 3 again
        ok, _ = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertTrue(any("round 2 on main is red" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        runs = self.asked()
        self.assertLessEqual(len(runs), pg.RERUN_RUNS)  # machine-wait: the per-phone limit, 6
        self.assertEqual({p for r in runs for p in r.split(",")},
                         (set(SHARD1.split()) | set(SHARD2.split()) | set(SHARD3.split()) | {"ulook"}) - rs.RETIRED_PARTS)
        self.assertNotIn("w", {p for r in runs for p in r.split(",")}, "piece 4 passed: it counts from the round")
        # Negative: the same partial runs on the release commit, green, clear it.
        pg.NIGHT_BLOCK.clear()
        self.green_partials = [{"id": 50 + i, "display_title": partial(r, "default")} for i, r in enumerate(runs)]
        self.assertTrue(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(pg.NIGHT_BLOCK, [])

    def test_only_the_red_part_of_a_failed_piece_runs_again(self):
        matrix = [{"shard": "0-canary", "parts": "", "only": "u444 u401", "extra": ""},
                  {"shard": "9-uat-f", "parts": "", "only": "", "extra": "u750 u702 u439"}]
        jobs = [{"name": "plan", "conclusion": "success"}, {"name": "build", "conclusion": "success"},
                {"name": "device-qa (0-canary)", "conclusion": "success"},
                {"name": "device-qa (9-uat-f)", "conclusion": "failure"}]
        log = ("[qa] PART U750 FAILED TWICE (the first try is kept in try1/)\n[qa] PART U702 PASSED on its first try\n"
               "[qa] FLAKY U439: failed on the first try, passed when the whole part ran again\n"
               "[qa] status outside the u-parts: 0 (red u-parts: u750)\n")
        pg.round_reader = lambda run: (jobs, matrix, {"9-uat-f": log})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(self.asked()), ["u750", "ulook"])

    def test_a_round_red_only_in_its_report_job_needs_a_whole_round(self):
        jobs = [dict(j, conclusion="success") if j["name"].startswith("device-qa") else j for j in REAL_JOBS]
        pg.round_reader = lambda run: (jobs, pg.matrix_from_plan_log(REAL_MATRIX_LINE), {})
        self.lanes["default"] = [dict(self.green(2, "C"), conclusion="failure")]
        ok, why = pg.nightly_lane("D", "default", {}, self.cfg)
        self.assertFalse(ok)
        self.assertIn("whole round", why)
        self.assertEqual(pg.REPORT["partial"]["default"], "")
        self.assertTrue(any("red outside its pieces" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_a_cancelled_newer_round_asks_for_the_canary_again(self):
        self.lanes["default"] = [dict(self.green(3, "C"), conclusion="cancelled"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertEqual(sorted(p for r in self.asked() for p in r.split(",")), ["u401", "u444", "ulook"])
        self.assertTrue(any("cancelled" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)

    def test_an_unreadable_newest_round_blocks_naming_it_and_starts_nothing(self):
        self.lanes["default"] = [dict(self.green(7, "C"), conclusion="failure"), self.green(1)]

        def broken(run):
            raise OSError("api down")

        pg.round_reader = broken
        self.assertFalse(pg.nightly_lane("D", "default", {}, self.cfg)[0])
        self.assertTrue(any("round 7" in b and "could not be read" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        self.assertEqual(pg.UNREAD, ["default"], "critic 9: the report says re-check, not a whole round")

    def test_journeys_lane_takes_the_newest_finished_run(self):
        self.lanes["journeys"] = [dict(self.green(2, "C"), conclusion="failure"), self.green(1)]
        self.assertFalse(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])
        self.assertTrue(any("journeys: run 2" in b for b in pg.NIGHT_BLOCK), pg.NIGHT_BLOCK)
        pg.green_runs = lambda sha, kind: [{"id": 9}] if kind == "journeys" else []
        self.assertTrue(pg.nightly_lane("D", "journeys", {}, self.cfg)[0])

    def fake_gate(self):
        names = ("ci_runs", "owner_recheck", "nightly_path", "summary", "running_runs", "ci_ok", "PHONE_POLL_SECONDS")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(lambda: [x.clear() for x in (pg.NIGHT_LANES, pg.NIGHT_BLOCK, pg.FIXME_BLOCK)])
        pg.ci_runs = lambda sha: [{"id": 1}]
        pg.owner_recheck = lambda sha: None
        pg.summary = lambda ok, headline: None
        pg.ci_ok = lambda sha: True
        pg.PHONE_POLL_SECONDS = 0

    def test_a_blocked_round_names_its_lanes_for_the_release_helper(self):
        self.fake_gate()

        def path(sha):
            pg.NIGHT_LANES[:] = ["default", "journeys"]
            pg.NIGHT_BLOCK[:] = ["default: red"]
            pg.FIXME_BLOCK[:] = ["fix-me: u750 listed 8 days"]
            return False

        pg.nightly_path = path
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(pg.REPORT["missing"], ["default", "journeys", "fix-me list"])

    def test_the_release_waits_for_the_red_parts_partial_runs(self):
        self.fake_gate()
        calls = []

        def path(sha):
            calls.append(sha)
            pg.NIGHT_LANES[:] = [] if len(calls) == 3 else ["default"]
            pg.NIGHT_BLOCK[:] = [] if len(calls) == 3 else ["default: round 2 on main is red in parts u750"]
            return len(calls) == 3

        pg.nightly_path = path
        pg.running_runs = lambda sha, lane: [{"id": 7, "status": "in_progress"}] if lane == "default" else []
        self.assertEqual(pg.gate("B"), 0, "critic 7: it waits, as R-898 waits for whole runs")
        self.assertEqual(len(calls), 3)
        # Negative: nothing running = no wait, the gate blocks at once.
        calls.clear()
        pg.running_runs = lambda sha, lane: []
        self.assertEqual(pg.gate("B"), 1)
        self.assertEqual(len(calls), 1)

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


class FixListKinds(unittest.TestCase):
    """R-1075 (fixlist-per-kind): the Android release reads only the android part of the fix list, the TestFlight
    upload only the iphone part. A test never reads the live list: each test hands fix_me.load its own data."""

    def list_with(self, *kinds):
        import fix_me
        d = fix_me.blank()
        for k in kinds:
            row = {"kind": k, "flow": f"old-{k}.yaml", "part": "p", "first_seen": "2026-11-01", "last_seen": "2026-11-01",
                   "runs": [1], "green_dates": [], "last_flaky_at": "2026-11-01T00:00:00Z"}
            if k == "android":
                row = {"flow": "uat-rel-look.yaml", "part": "ulook", "first_seen": "2026-11-01", "runs": [1],
                       "green_nights": 0, "red_nights": 0}  # a row written before R-1075: no kind = android
            d["entries"].append(row)
        saved = fix_me.load
        self.addCleanup(setattr, fix_me, "load", saved)
        fix_me.load = lambda path=None: d
        return d

    def fake_lanes(self):
        saved = {n: getattr(pg, n) for n in ("nightly_lane", "say")}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        self.addCleanup(lambda: [x.clear() for x in (pg.NIGHT_LANES, pg.NIGHT_BLOCK, pg.FIXME_BLOCK)])
        got = []
        pg.nightly_lane = lambda sha, lane, fixme, cfg: (got.append(dict(fixme)), (True, {}))[1]
        said = []
        pg.say = said.append
        return got, said

    def test_the_android_release_reads_only_the_android_part(self):
        got, said = self.fake_lanes()
        self.list_with("iphone", "panel")
        self.assertTrue(pg.nightly_path("B"), "an old iPhone or panel entry never blocks the Android release")
        self.assertEqual(pg.FIXME_BLOCK, [])
        self.assertTrue(all(f == {} for f in got), got)
        self.assertNotIn("old-iphone.yaml", "\n".join(said))
        self.list_with("iphone", "panel", "android")
        self.assertFalse(pg.nightly_path("B"))
        self.assertEqual(len(pg.FIXME_BLOCK), 1)
        self.assertIn("uat-rel-look.yaml", pg.FIXME_BLOCK[0])
        self.assertEqual(sorted(got[-1]), ["uat-rel-look.yaml"])

    def test_testflight_reads_only_the_iphone_part(self):
        said = []
        saved = pg.say
        self.addCleanup(setattr, pg, "say", saved)
        pg.say = said.append
        self.list_with("android", "panel")
        self.assertEqual(pg.ios_fixme_blocks(), [])
        self.assertIn("iPhone: Fix-me list (iPhone): empty.", said)
        self.list_with("android", "panel", "iphone")
        blocks = pg.ios_fixme_blocks()
        self.assertEqual(len(blocks), 1)
        self.assertIn("old-iphone.yaml", blocks[0])
        self.assertTrue(any(s.startswith("::error::iPhone: fix-me iPhone old-iphone.yaml") for s in said), said)
        self.assertFalse(any(s.startswith("iPhone: BLOCKS:") for s in said), "each block is said once")
        import fix_me
        self.assertEqual(said[-1], "iPhone: " + fix_me.FIX_STEPS, "the stop line says the way out")

    def test_an_old_iphone_entry_stops_the_testflight_upload(self):
        names = ("api", "is_ancestor", "ios_reader", "paperwork_heads", "release_scope_of", "ios_trials", "say")
        saved = {n: getattr(pg, n) for n in names}
        self.addCleanup(lambda: [setattr(pg, n, v) for n, v in saved.items()])
        run = {"id": 2, "head_sha": "B", "conclusion": "success", "run_attempt": 1, "status": "completed",
               "path": ".github/workflows/ios.yml", "display_title": "iPhone build (simulator)"}
        pg.api = lambda path: {"workflow_runs": [run]}
        pg.is_ancestor = lambda a, b: True
        pg.ios_reader = lambda r: ([], {}, {})
        pg.paperwork_heads = lambda sha: [sha]
        pg.release_scope_of = lambda base, sha: {"ios_whole": [], "ios": []}
        pg.ios_trials = lambda heads: []
        pg.say = lambda m: None
        self.list_with("android", "panel")
        self.assertEqual(pg.ios_gate("R"), 0, "a green newest run and no iPhone entry: TestFlight may go")
        self.list_with("iphone")
        self.assertEqual(pg.ios_gate("R"), 1)
