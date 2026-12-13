#!/usr/bin/env python3
"""Self-tests for the release's phone-test gate (phone_gate.py): which runs count, and that ONE whole
phone run (the default emulator) and the cross-role journeys must have passed. Owner, 4 Dec 2026, "Yes to
both. Go ahead" (R-890): one full phone run per release; the owner-phone profile folds into it.

Run: python3 -m unittest discover -s scripts/ci -p 'test_*.py'   (release-apk.yml runs it)

No network: the GitHub API is replaced by a small table of made-up runs and commits.
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import phone_gate as pg  # noqa: E402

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
                    'p9 r", "only": "", "extra": ""}, {"shard": "2-gym-backup", "parts": "br inv invf p7 p0 m uh ur", "only": '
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
SHARD2 = "br inv invf p7 p0 m uh ur"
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
        got = pg.removed_flows(paper, lambda p: p.endswith("uat-kept.yaml"))
        self.assertEqual(got, {"uat-rel-r750-big-text.yaml"})
        self.assertEqual(pg.removed_flows(paper, lambda p: True), set())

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

if __name__ == "__main__":
    unittest.main()
