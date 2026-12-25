#!/usr/bin/env python3
"""Self-tests for scripts/ci/land.py (R-929, the landing robot). No network: made-up runs, files and diffs, plus the
real .github/workflows folder for the family guard.

Run: python3 -m unittest discover -s scripts/ci -p 'test_land.py'   (ci.yml and land.yml run it)
"""
import os
import json
import time
import sys
import shutil
import subprocess
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import land  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
WF = os.path.join(ROOT, ".github", "workflows")

# landing-train D: land.yml runs this self-test in the same job as the sweep, and a test sweep writes land-rearm.json
# to RUNNER_TEMP. Left in the job's own RUNNER_TEMP, that file would make a sweep that later fails (or a self-test
# that fails) read as "Sweep finished: yes", so every test here writes to a folder of its own.
_JOB_RUNNER_TEMP = os.environ.get("RUNNER_TEMP")


def setUpModule():
    import tempfile
    os.environ["RUNNER_TEMP"] = tempfile.mkdtemp()


def tearDownModule():
    if _JOB_RUNNER_TEMP is None:
        os.environ.pop("RUNNER_TEMP", None)
    else:
        os.environ["RUNNER_TEMP"] = _JOB_RUNNER_TEMP


def run(status="completed", conclusion="success", event="push"):
    return {"status": status, "conclusion": conclusion, "event": event, "id": 1}


class Verdict(unittest.TestCase):
    def test_any_green_passes(self):
        self.assertEqual(land.verdict([run(conclusion="failure"), run()]), "pass")

    def test_running_waits(self):
        self.assertEqual(land.verdict([run(status="in_progress", conclusion=None)]), "wait")

    def test_no_run(self):
        self.assertEqual(land.verdict([]), "none")

    def test_red(self):
        for c in ("failure", "timed_out", "startup_failure"):
            self.assertEqual(land.verdict([run(conclusion=c)]), "fail", c)

    def test_red_beats_cancelled(self):
        self.assertEqual(land.verdict([run(conclusion="cancelled"), run(conclusion="failure")]), "fail")

    def test_only_cancelled(self):
        self.assertEqual(land.verdict([run(conclusion="cancelled")]), "cancelled")

    def test_pull_request_runs_do_not_count(self):
        self.assertEqual(land.verdict([run(event="pull_request")]), "none")


class Decide(unittest.TestCase):
    def d(self, verdict="pass", main_inside=True, paper_drift=False, main_green=True, paused=False, retries=0,
          head_age_s=3600):
        return land.decide(verdict=verdict, main_inside=main_inside, paper_drift=paper_drift, main_green=main_green,
                           paused=paused, retries=retries, head_age_s=head_age_s)

    def test_green_with_main_inside_lands(self):
        self.assertEqual(self.d(), "land")

    def test_green_main_moved_by_code_rebases(self):
        self.assertEqual(self.d(main_inside=False), "rebase")

    def test_green_main_moved_by_paper_lands_after_rebase(self):
        self.assertEqual(self.d(main_inside=False, paper_drift=True), "rebase_land")

    def test_paper_drift_on_a_red_main_reruns(self):
        self.assertEqual(self.d(main_inside=False, paper_drift=True, main_green=False), "rebase")

    def test_red_never_lands(self):
        self.assertEqual(self.d(verdict="fail"), "red")
        self.assertEqual(self.d(verdict="fail", main_inside=False, paper_drift=True), "red")

    def test_running_waits(self):
        self.assertEqual(self.d(verdict="wait"), "wait")

    def test_cancelled_retries_twice_then_red(self):
        self.assertEqual(self.d(verdict="cancelled", retries=0), "retry")
        self.assertEqual(self.d(verdict="cancelled", retries=1), "retry")
        self.assertEqual(self.d(verdict="cancelled", retries=2), "red")

    def test_no_run_kicks_only_after_10_minutes(self):
        self.assertEqual(self.d(verdict="none", head_age_s=120), "wait")
        self.assertEqual(self.d(verdict="none", head_age_s=900), "kick")

    def test_paused_lands_nothing(self):
        self.assertEqual(self.d(paused=True), "paused")
        self.assertEqual(self.d(paused=True, main_inside=False), "paused")

    def test_stale_checks_rebase_first_whatever_the_verdict(self):
        # R-1099 (owner, 19 Dec 2026): a land branch whose test or check files are behind main is never tested or
        # landed as it is: the robot brings main in first, so its CI and phone runs use main's newest checks.
        for v in ("pass", "fail", "wait", "none", "cancelled"):
            self.assertEqual(land.decide(verdict=v, main_inside=False, paper_drift=False, main_green=True, paused=False,
                                         retries=0, head_age_s=3600, stale_checks=True), "rebase", v)
        self.assertEqual(land.decide(verdict="pass", main_inside=False, paper_drift=False, main_green=True,
                                     paused=True, retries=0, head_age_s=3600, stale_checks=True), "paused")


class ReleasePause(unittest.TestCase):
    def test_only_the_release_branch_passes_a_pause(self):
        self.assertTrue(land.is_release_branch("land/release-0.82.0"))
        self.assertFalse(land.is_release_branch("land/r929-trial"))
        self.assertFalse(land.is_release_branch("release/x"))


class Globs(unittest.TestCase):
    def test_github_path_globs(self):
        m = land.path_matches
        self.assertTrue(m("apps/mobile/qa/a/b.yaml", "apps/mobile/qa/**"))
        self.assertTrue(m("apps/mobile/app.json", "apps/mobile/app.json"))
        self.assertFalse(m("apps/mobile/app.jsonx", "apps/mobile/app.json"))
        self.assertTrue(m("apps/mobile/android/wear/src/x/Y.kt", "apps/mobile/android/wear/**"))
        self.assertFalse(m("apps/mobile/android/app/x.kt", "apps/mobile/android/wear/**"))
        self.assertTrue(m("a/b.yml", "a/*.yml"))
        self.assertFalse(m("a/c/b.yml", "a/*.yml"))


class Followups(unittest.TestCase):
    """The family guard: every workflow that reacts to a push on main must still start after a robot landing."""

    def test_every_push_on_main_workflow_is_handled(self):
        wfs = land.push_on_main_workflows(WF)
        names = {w["file"] for w in wfs}
        self.assertIn("qa-autostart.yml", names)
        self.assertIn("wear-build.yml", names)
        self.assertNotIn("release-apk.yml", names)  # tags only
        for w in wfs:
            if w["file"] == land.CI_FILE:
                continue  # ran on the same commit on the land branch
            self.assertTrue(w["dispatch"], f"{w['file']} reacts to a push on main but has no workflow_dispatch")
            missing = set(w["required_inputs"]) - set(land.KNOWN_INPUTS.get(w["file"], {}).keys())
            self.assertFalse(missing, f"{w['file']} needs inputs land.py does not give: {missing}")

    def test_qa_change_starts_qa_autostart_live(self):
        out = land.followups(["apps/mobile/qa/uat-x.yaml"], "a" * 40, "b" * 40, WF)
        self.assertEqual([f for f, _ in out], ["qa-autostart.yml"])
        self.assertEqual(out[0][1], {"before": "a" * 40, "after": "b" * 40, "live": "true"})

    def test_wear_change_starts_wear_build(self):
        out = land.followups(["apps/mobile/android/wear/src/main/X.kt"], "a" * 40, "b" * 40, WF)
        self.assertEqual([f for f, _ in out], ["wear-build.yml"])

    def test_plain_script_change_starts_nothing(self):
        self.assertEqual(land.followups(["scripts/ci/land.py"], "a" * 40, "b" * 40, WF), [])

    def test_ci_is_never_restarted(self):
        self.assertNotIn(land.CI_FILE, [f for f, _ in land.followups(["apps/mobile/src/x.ts"], "a", "b", WF)])

    def test_qa_autostart_has_a_live_switch(self):
        w = next(w for w in land.push_on_main_workflows(WF) if w["file"] == "qa-autostart.yml")
        self.assertIn("live", w["inputs"])

    def test_undispatchable_workflow_fails_loudly(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "x.yml"), "w", encoding="utf-8") as f:
                f.write("on:\n  push:\n    branches: [main]\njobs: {}\n")
            with self.assertRaises(land.LandError):
                land.followups(["a.txt"], "a", "b", d)


class DirectCheck(unittest.TestCase):
    """What may still go straight to main (paperwork); everything else lands through a land/ branch."""

    def test_notes_and_cards_are_paperwork(self):
        self.assertEqual(land.direct_blockers(["docs/CLAUDE-NOTES.md", "PROGRESS.md", "docs/changes/R-1.json",
                                               "apps/mobile/README.md"], app_json_diff=""), [])

    def test_code_is_not(self):
        self.assertEqual(land.direct_blockers(["scripts/ci/land.py", "docs/x.md"], app_json_diff=""),
                         ["scripts/ci/land.py"])

    def test_docs_read_by_code_are_not(self):
        self.assertEqual(land.direct_blockers(["docs/legal/privacy.md"], app_json_diff=""), ["docs/legal/privacy.md"])

    def test_version_bump_is_paperwork(self):
        diff = '-  "version": "0.81.0",\n+  "version": "0.82.0",\n'
        self.assertEqual(land.direct_blockers(["apps/mobile/app.json", "PROGRESS.md"], app_json_diff=diff), [])

    def test_other_app_json_change_is_not(self):
        diff = '-  "version": "0.81.0",\n+  "version": "0.82.0",\n+  "plugins": [],\n'
        self.assertEqual(land.direct_blockers(["apps/mobile/app.json"], app_json_diff=diff), ["apps/mobile/app.json"])

    def test_emergency_line(self):
        self.assertTrue(land.emergency_reason("Fix\n\nDirect to main because: store outage, R-1\n"))
        self.assertFalse(land.emergency_reason("Fix\n\nDirect to main because:\n"))
        self.assertFalse(land.emergency_reason("Fix"))


class OneBranchNeverStopsTheRobot(unittest.TestCase):
    """R-1067 task 6.2 (17 Dec 2026): GitHub refused a phone start with 422; the robot printed no reason and stopped
    for every land/ branch."""

    def test_a_github_refusal_names_its_reason(self):
        import io
        import urllib.error
        import urllib.request

        def refuse(req, timeout=30):
            raise urllib.error.HTTPError(req.full_url, 422, "Unprocessable Entity", {},
                                         io.BytesIO(b'{"message":"Unexpected inputs provided: key"}'))

        saved = urllib.request.urlopen
        self.addCleanup(setattr, urllib.request, "urlopen", saved)
        urllib.request.urlopen = refuse
        with self.assertRaises(urllib.error.HTTPError) as c:
            land.dispatch("qa-device.yml", "land/x", {"key": "k"})
        self.assertIn("Unexpected inputs provided", str(c.exception))

    def test_a_failed_phone_start_is_that_branchs_alone(self):
        import inspect
        import urllib.error

        def boom(st, lines, budget):
            raise urllib.error.HTTPError("u", 422, "Unprocessable Entity: no ref", {}, None)

        saved = land.start_phones
        self.addCleanup(setattr, land, "start_phones", saved)
        land.start_phones = boom
        lines = []
        self.assertFalse(land.start_phones_safely({"branch": "land/x"}, lines, {"journeys": False}))
        self.assertTrue(any("land/x: the phone tests could not start" in l for l in lines), lines)
        src = inspect.getsource(land._sweep)  # c11-rearm-fix: sweep() wraps _sweep()
        self.assertIn("start_phones_safely(st, lines, budget, start=not low)", src)
        self.assertNotIn("            start_phones(st, lines, budget)", src)


class PhoneGateAcceptsLandRuns(unittest.TestCase):
    """The release gate reads CI by commit, from any branch: a green run on land/x counts for the same commit."""

    def test_ci_runs_has_no_branch_filter(self):
        import phone_gate as pg
        seen = {}

        def fake_api(path):
            seen["path"] = path
            return {"workflow_runs": [{"head_sha": "c" * 40, "head_branch": "land/x", "status": "completed",
                                       "conclusion": "success", "id": 7, "html_url": "u"}]}
        old = pg.api
        pg.api = fake_api
        try:
            runs = pg.ci_runs("c" * 40)
        finally:
            pg.api = old
        self.assertNotIn("branch=", seen["path"])
        self.assertEqual(pg.ci_verdict(runs), "pass")


def frow(i, lock="owed:R-928", date="2026-12-05", cause="flow-scroll"):
    return {"id": f"TF-{i:03d}", "date": date, "cause": cause, "lock": lock, "verdict": "WRONG_TEST"}


class OwedLocksHoldLanding(unittest.TestCase):
    """R-993 (owner, 11 Dec 2026): a lock owed past 7 days holds every other land branch until it is built."""
    LATE = "2026-12-19"

    def test_nothing_overdue_holds_nothing(self):
        self.assertIsNone(land.owed_hold([frow(1)], [frow(1)], "land/x", "msg", "2026-12-18"))

    def test_overdue_holds_other_work_and_names_the_row(self):
        why = land.owed_hold([frow(1)], [frow(1)], "land/x", "msg", self.LATE)
        self.assertIn("TF-001", why)
        self.assertIn("R-928", why)
        self.assertIn("2026-12-18", why)

    def test_a_branch_that_builds_an_overdue_lock_lands(self):
        self.assertIsNone(land.owed_hold([frow(1), frow(2)], [frow(1, lock="abc1234"), frow(2)], "land/x", "m",
                                         self.LATE))

    def test_a_branch_without_the_row_does_not_count_as_paying(self):
        self.assertIsNotNone(land.owed_hold([frow(1)], [], "land/x", "m", self.LATE))

    def test_release_and_red_main_fixes_are_never_held(self):
        self.assertIsNone(land.owed_hold([frow(1)], [frow(1)], "land/release-0.84.0", "m", self.LATE))
        self.assertIsNone(land.owed_hold([frow(1)], [frow(1)], "land/x", "fix\n\nFixes red: 4812345", self.LATE))


class OwedLocksHoldOnlyTheOwner(unittest.TestCase):
    """Owner order (20 Dec 2026, "Anything that's blocking it, please fix it ... don't stop ... just holding the work"):
    on 20-21 Dec two overdue locks (TF-088 owed:R-1043, TF-097 owed:R-1048) held 9 app land branches, the onboarding
    and workout journeys among them, for about a day. An overdue lock now holds only a branch whose own commits name
    the card that owes it."""
    LATE = "2026-12-19"

    def hold(self, messages, rows=None):
        rows = rows or [frow(1, lock="owed:R-928")]
        return land.owed_hold(rows, rows, "land/x", "m", self.LATE, ["apps/mobile/src/a.tsx"], messages)

    def test_a_branch_of_another_card_is_not_held(self):
        self.assertIsNone(self.hold("R-1103 F438: body parts first\n\nR-1081 1a: sign-up fixes\n"))

    def test_the_branch_that_owes_the_lock_is_held_and_named(self):
        why = self.hold("R-928: the card's own work\n")
        self.assertIn("TF-001", why)
        self.assertIn("R-928", why)

    def test_a_longer_card_number_is_not_the_owing_card(self):
        self.assertIsNone(self.hold("R-9281: another card\n"))

    def test_a_journey_branch_is_never_held_only_warned(self):
        # owner order 20 Dec 2026: nothing holds the onboarding and workout journeys
        for lock, branch, msgs in (("owed:R-1082", "land/x", "R-1082 1b: desk fix\n"),
                                   ("owed:R-1081", "land/x", "R-1081 1a: sign-up\n"),
                                   ("owed:R-1099", "land/x", "R-1099 F438: body parts first\n"),
                                   ("owed:R-1099", "land/f438-routines", "R-1099: a flow fix\n"),
                                   ("owed:R-1082", "preview/onboarding-1a-1b", "R-1082 merge\n")):
            rows = [frow(1, lock=lock)]
            why = land.owed_hold(rows, rows, branch, "m", self.LATE, ["apps/mobile/src/a.tsx"], msgs)
            self.assertTrue(why and why.startswith("WARNING, not held"), (branch, msgs, why))
            self.assertIn("TF-001", why)

    def test_a_non_journey_owing_branch_is_still_held(self):
        rows = [frow(1, lock="owed:R-1043")]
        why = land.owed_hold(rows, rows, "land/r1043-x", "m", self.LATE, ["apps/mobile/src/a.tsx"], "R-1043: x\n")
        self.assertTrue(why.startswith("held:"))

    def test_messages_not_known_hold_as_before(self):
        self.assertIsNotNone(self.hold(None))


class OwedLocksHoldOnlyWhatTheyTouch(unittest.TestCase):
    """wait-guard (R-1073, F406, 17 Dec 2026): an overdue lock holds only a land branch whose own files touch the area
    its fault comes back through. On 19 Dec 2026 the old rule would have held every waiting branch for TF-070/071."""
    LATE = "2026-12-19"
    PHONE_FILES = ("apps/mobile/src/app/a.tsx", "apps/dashboard/src/x.tsx", "apps/dashboard/e2e-live/support.mjs",
                   "apps/mobile/qa/uat-x.yaml", ".maestro/ios/ios-x.yaml", "apps/mobile/qa/run-device-qa.sh")
    OTHER_FILES = (["scripts/ci/land.py", "scripts/ci/test_land.py"], [".github/workflows/ci.yml"],
                   ["deploy/panel/worker.js"], ["docs/x.md", "docs/changes/R-1.json"], ["openspec/changes/x/tasks.md"],
                   [])

    def row(self, i=1, cause="flow-scroll", workflow="qa-device.yml"):
        return dict(frow(i, cause=cause), workflow=workflow)

    def hold(self, rows, paths, branch_rows=None):
        return land.owed_hold(rows, rows if branch_rows is None else branch_rows, "land/x", "m", self.LATE, paths)

    def test_a_phone_test_lock_holds_a_branch_that_changes_app_code_or_phone_tests(self):
        for p in self.PHONE_FILES:
            why = self.hold([self.row()], ["docs/x.md", p])
            self.assertIn("TF-001", why or "", p)
            self.assertIn("app code or phone tests", why)
            self.assertIn("2026-12-18", why)

    def test_a_phone_test_lock_lets_other_work_land(self):
        for paths in self.OTHER_FILES:
            self.assertIsNone(self.hold([self.row()], paths), paths)

    def test_the_phone_area_covers_every_folder_the_robot_runs_phone_tests_for(self):
        import test_faults as tf
        for d in land.PHONE_DIRS:
            self.assertTrue(tf.in_area("phone", d + "x.yaml"), d)

    def test_an_iphone_row_holds_both_phone_test_folders(self):
        r = self.row(cause="flow-timing", workflow="ios.yml")  # TF-119: its fix changed the iPhone and Android twins
        self.assertIsNotNone(self.hold([r], ["apps/mobile/qa/sub-inuse-close.yaml"]))
        self.assertIsNotNone(self.hold([r], [".maestro/ios/sub-ios-inuse-close.yaml"]))

    def test_a_unit_test_lock_holds_branches_that_change_app_server_or_test_code(self):
        r = self.row(cause="fixture-fixed-date", workflow="ci.yml")  # TF-097: pay.js read the clock, its test a date
        for p in ("deploy/panel/payBudget.test.mjs", "deploy/panel/pay.js", "apps/mobile/src/a.ts",
                  "apps/mobile/test/x.test.ts", "supabase/migrations/1.sql", "packages/x/y.ts", "tools/x.test.mjs"):
            self.assertIsNotNone(self.hold([r], [p]), p)
        for paths in (["scripts/ci/land.py", "scripts/ci/test_land.py"], [".github/workflows/ci.yml"], ["docs/x.md"],
                      ["openspec/changes/x/a.md"]):
            self.assertIsNone(self.hold([r], paths), paths)

    def test_a_card_lock_holds_branches_that_change_a_card(self):
        r = self.row(cause="card-paperwork", workflow="ios-release.yml")  # TF-099, TF-100
        self.assertIsNotNone(self.hold([r], ["docs/changes/R-1.json"]))
        self.assertIsNone(self.hold([r], ["scripts/ci/x.py"]))
        self.assertIsNone(self.hold([r], ["apps/mobile/src/a.ts"]))

    def test_a_checker_lock_holds_branches_that_change_checks(self):
        r = self.row(cause="checker-wrong-rule", workflow="ci.yml")
        for p in ("scripts/ci/tap_lint.py", ".github/workflows/ci.yml", "apps/mobile/qa/r705_narrow.py"):
            self.assertIsNotNone(self.hold([r], [p]), p)
        for paths in (["apps/mobile/src/a.ts"], ["docs/qa/test-faults.jsonl"], ["docs/x.md"]):
            self.assertIsNone(self.hold([r], paths), paths)

    def test_a_cause_with_no_area_still_holds_every_branch(self):
        for cause in ("lint-not-run-before-push", "doc-list-missing-row", "app-bug", "unknown"):
            self.assertIsNotNone(self.hold([self.row(cause=cause, workflow="ci.yml")], ["docs/notes.md"]), cause)

    def test_files_not_known_hold_as_the_old_rule(self):
        self.assertIsNotNone(land.owed_hold([self.row()], [self.row()], "land/x", "m", self.LATE, None))
        self.assertIsNotNone(land.owed_hold([self.row()], [self.row()], "land/x", "m", self.LATE))

    def test_only_the_rows_that_touch_the_branch_are_named(self):
        rows = [self.row(1), self.row(2, cause="card-paperwork", workflow="ios-release.yml")]
        why = self.hold(rows, ["apps/mobile/qa/u.yaml"])
        self.assertIn("TF-001", why)
        self.assertNotIn("TF-002", why)
        self.assertIn("1 fault-log lock", why)

    def test_building_any_overdue_lock_still_lands(self):
        rows = [self.row(1), self.row(2)]
        self.assertIsNone(self.hold(rows, ["apps/mobile/qa/u.yaml"], [dict(rows[0], lock="abc1234"), rows[1]]))

    def test_release_branches_and_red_main_fixes_still_land(self):
        p = ["apps/mobile/qa/u.yaml"]
        self.assertIsNone(land.owed_hold([self.row()], [self.row()], "land/release-0.86.0", "m", self.LATE, p))
        self.assertIsNone(land.owed_hold([self.row()], [self.row()], "land/x", "f\n\nFixes red: 4812345", self.LATE, p))

    def state_paths(self, diff_fails, merge_base="b" * 40, own_files=lambda a: "apps/mobile/qa/u.yaml\ndocs/x.md"):
        """The files state() hands to owed_hold (its 6th argument), with git and the robot's reads faked.
        merge_base: what `git merge-base` answers ("" = no merge base); own_files(args): what the branch's own-files
        `git diff --name-only` call answers for those arguments."""
        from unittest import mock
        seen = {}

        def fake_git(*a, **k):
            if a and a[0] == "merge-base" and "--is-ancestor" not in a:
                return merge_base
            b = tuple(x for x in a if x != "--no-renames")  # machine-wait: the same call with or without it
            if b == ("diff", "--name-only", "b" * 40, "h" * 40):
                if diff_fails:
                    raise land.LandError("git diff failed")
                return own_files(a)
            if b[:2] == ("diff", "--name-only"):
                return "apps/mobile/qa/u.yaml\ndocs/x.md"
            if a[:2] == ("log", "--format=%B") and a[2:] == ("b" * 40 + ".." + "h" * 40,):
                return "R-1081 1a: own work\n"
            return "1700000000" if "--format=%ct" in a else ""

        def fake_hold(*a, **k):
            seen["args"] = a
            return "held: test"

        green = [{"status": "completed", "conclusion": "success", "event": "push"}]
        none = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}
        with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: True), \
                mock.patch.object(land, "ci_runs", lambda *a, **k: green), \
                mock.patch.object(land, "log_at", lambda *a, **k: []), \
                mock.patch.object(land, "owed_hold", fake_hold), \
                mock.patch.object(land, "phones_state", mock.Mock(return_value=none)):
            st = land.state("land/x", "h" * 40, "m" * 40, False, 1700000600)
        self.assertEqual(st["action"], "held")
        self.seen_messages = seen["args"][6]
        return seen["args"][5]

    def test_state_hands_the_branch_own_commit_messages_to_the_hold(self):
        # owner order 20 Dec 2026: the hold reads which card the branch's own commits name
        self.state_paths(False)
        self.assertEqual(self.seen_messages, "R-1081 1a: own work\n")

    def test_state_hands_the_branch_own_files_to_the_hold(self):
        self.assertEqual(self.state_paths(False), ["apps/mobile/qa/u.yaml", "docs/x.md"])

    def test_state_with_no_merge_base_keeps_the_old_rule(self):
        # machine-wait (change 8 verify): no merge base, no own-file list, so every overdue lock holds (the old rule)
        self.assertIsNone(self.state_paths(False, merge_base=""))

    def test_state_lists_both_paths_of_a_renamed_file(self):
        # machine-wait (change 8 verify): --no-renames, so a renamed file counts under its old and its new path
        def renamed(a):
            return "tests/old_test.py\ntests/new_test.py" if "--no-renames" in a else "tests/new_test.py"
        self.assertEqual(self.state_paths(False, own_files=renamed), ["tests/old_test.py", "tests/new_test.py"])

    def test_a_failed_file_list_holds_as_the_old_rule(self):
        self.assertIsNone(self.state_paths(True))



class LocksFollowARebase(unittest.TestCase):
    """R-993 review: a lock commit built on a land branch gets a new id when the robot rebases it; the log must follow."""

    def test_remap_rewrites_only_replaced_ids_and_keeps_their_length(self):
        old, new = "a" * 40, "b" * 40
        text = ('{"id": "TF-001", "fix": "aaaaaaaaa", "lock": "aaaaaaaaa"}\n'
                '{"id": "TF-002", "fix": "ccccccccc", "lock": "owed:R-1"}\n')
        out = land.remap_locks(text, {old: new})
        self.assertIn('"lock": "bbbbbbbbb"', out)
        self.assertIn('"fix": "bbbbbbbbb"', out)
        self.assertEqual(out.splitlines()[1], text.splitlines()[1])

    def test_nothing_replaced_returns_the_same_text(self):
        text = '{"id": "TF-001", "lock": "ccccccccc"}\n'
        self.assertIs(land.remap_locks(text, {"a" * 40: "b" * 40}), text)

K = "0123456789ab"
PLAN_AC = {"parts": ["a", "c"], "broad": [], "ios": [], "journeys": []}


class PhonesBeforeLanding(unittest.TestCase):
    """R-1067 (openspec/changes/phones-before-landing): the phone tests a land branch touches run before it lands."""

    def item(self):
        return land.phone_items(PLAN_AC, K)[0]

    def test_a_branch_without_app_files_needs_no_phones(self):
        self.assertFalse(land.needs_phones("land/x", ["scripts/ci/land.py", "docs/LANDING.md"]))
        self.assertTrue(land.needs_phones("land/x", ["apps/mobile/src/app/settings/about.tsx"]))
        self.assertTrue(land.needs_phones("land/x", [".maestro/ios/plus-monthly.yaml"]))

    # F406 (18 Dec 2026): changes 10 and 11 rewrote the phone-test tools and landed with "phones: none needed"
    C10 = ["apps/mobile/qa/run-device-qa.sh", "scripts/ci/qa_label.py", "scripts/ci/test_qa_label.py"]
    C11 = ["apps/mobile/qa/qa_report.py", "scripts/ci/qa_label.py", "scripts/ci/test_qa_label.py",
           "scripts/ci/land.py", "docs/LANDING.md"]
    EMPTY = {"parts": [], "broad": [], "ios": [], "journeys": []}

    def tool_line(self, paths):
        items = land.phone_items(self.EMPTY, K, paths) if land.needs_phones("land/x", paths) else []
        return items, land.phone_line({"key": K, "items": items, "results": {i["id"]: ("wait", None) for i in items}})

    def test_phone_tool_edits_get_one_whole_android_run(self):
        for paths in (self.C10, self.C11, [".github/workflows/qa-device.yml"], ["scripts/ci/qa_label.py"]):
            items, line = self.tool_line(paths)
            self.assertEqual([(i["id"], i["workflow"], i["inputs"], i["title"]) for i in items],
                             [("android-default", "qa-device.yml", {"api": "34", "profile": "default", "key": K},
                               "Device QA (Android emulator) [land 0123456789ab]")], paths)
            self.assertNotEqual(line, "phones: none needed", paths)

    def test_robot_or_docs_edits_still_need_no_phones(self):
        for paths in (["scripts/ci/land.py", "scripts/ci/test_land.py"], ["docs/LANDING.md"],
                      ["apps/mobile/qa/README.md", "openspec/specs/test-trust/spec.md"]):
            self.assertEqual(self.tool_line(paths), ([], "phones: none needed"), paths)
        self.assertFalse(land.is_phone_tool("apps/mobile/qa/fixtures/qa-hevy.csv"))
        self.assertFalse(land.is_phone_tool("apps/mobile/qa/brand-theme.yaml"))

    def test_a_tool_edit_with_android_parts_adds_no_extra_run(self):
        items = land.phone_items(PLAN_AC, K, self.C10)
        self.assertEqual([i["id"] for i in items], ["android-default", "android-owner"])
        self.assertTrue(all(i["inputs"].get("only") == "a,c" for i in items))

    def test_a_release_branch_needs_no_phones(self):
        self.assertFalse(land.needs_phones("land/release-0.86.0", ["apps/mobile/src/app/settings/about.tsx"]))

    def test_partial_items_on_both_phones(self):
        items = land.phone_items(PLAN_AC, K)
        self.assertEqual([i["title"] for i in items],
                         ["Device QA (partial a,c, api 34, profile default) [land 0123456789ab]",
                          "Device QA (partial a,c, api 34, profile owner) [land 0123456789ab]"])
        self.assertEqual([i["inputs"] for i in items],
                         [{"only": "a,c", "api": "34", "profile": "default", "key": K},
                          {"only": "a,c", "api": "34", "profile": "owner", "key": K}])

    def test_broad_or_many_parts_make_whole_runs(self):
        for plan in ({"parts": [], "broad": ["x"], "ios": [], "journeys": []},
                     {"parts": [f"p{n}" for n in range(13)], "broad": [], "ios": [], "journeys": []}):
            items = land.phone_items(plan, K)
            self.assertEqual([i["title"] for i in items], ["Device QA (Android emulator) [land 0123456789ab]",
                                                           "Device QA (owner phone, api 34) [land 0123456789ab]"])
            self.assertTrue(all("only" not in i["inputs"] for i in items))

    def test_iphone_items_alone_and_no_store_pictures(self):
        items = land.phone_items({"parts": [], "broad": [], "ios": ["ios-gate-qr", "ios-r950", "ios-store-shots"],
                                  "journeys": []}, K)
        self.assertEqual([i["title"] for i in items], ["iPhone trial only=ios-gate-qr [land 0123456789ab]",
                                                       "iPhone trial only=ios-r950 [land 0123456789ab]"])

    def test_a_landing_never_starts_the_iphone_films(self):
        # R-1287: ios-uload runs only by its name; flows_to_check.ios_list leaves it out too.
        items = land.phone_items({"parts": [], "broad": [], "ios": ["ios-uload", "ios-r950"], "journeys": []}, K)
        self.assertEqual([i["title"] for i in items], ["iPhone trial only=ios-r950 [land 0123456789ab]"])
        self.assertEqual(land.phone_items({"ios": ["ios-uload"]}, K), [])

    def test_journeys_item(self):
        items = land.phone_items({"journeys": ["J4"]}, K)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["workflow"], "qa-journeys.yml")
        self.assertEqual(items[0]["inputs"], {"key": K})
        self.assertEqual(items[0]["title"], "Cross-role journeys (owner phone, api 34) [land 0123456789ab]")

    def test_item_results(self):
        it = self.item()
        t = it["title"]
        r = lambda **k: {"id": 1, "display_title": t, "status": "completed", "conclusion": "success", **k}  # noqa: E731
        self.assertEqual(land.item_result(it, [r()])[0], "pass")
        self.assertEqual(land.item_result(it, [r(status="in_progress", conclusion=None)])[0], "wait")
        self.assertEqual(land.item_result(it, [r(conclusion="failure")])[0], "fail")
        self.assertEqual(land.item_result(it, [r(conclusion="cancelled")])[0], "retry")
        self.assertEqual(land.item_result(it, [r(conclusion="cancelled"), r(id=2, conclusion="cancelled")])[0], "fail")
        self.assertEqual(land.item_result(it, []), ("missing", None))
        other = r(display_title=t.replace(K, "fedcba987654"))
        self.assertEqual(land.item_result(it, [other]), ("missing", None))

    def test_phones_verdict(self):
        r = {"id": 1}
        self.assertEqual(land.phones_verdict({"a": ("pass", r), "b": ("wait", r)}), "wait")
        self.assertEqual(land.phones_verdict({"a": ("pass", r), "b": ("fail", r)}), "fail")
        self.assertEqual(land.phones_verdict({"a": ("pass", r), "b": ("pass", r)}), "pass")
        self.assertEqual(land.phones_verdict({}), "pass")
        self.assertEqual(land.phones_verdict({"a": ("pass", r), "b": ("missing", None)}), "wait")
        self.assertEqual(land.phones_verdict({"a": ("retry", r)}), "wait")

    def test_gate_phones(self):
        g = land.gate_phones
        self.assertEqual(g("land", "wait"), "phones_wait")
        self.assertEqual(g("rebase_land", "wait"), "phones_wait")
        self.assertEqual(g("rebase", "wait"), "rebase")
        self.assertEqual(g("land", "fail"), "phones_red")
        self.assertEqual(g("rebase", "fail"), "phones_red")
        self.assertEqual(g("land", "pass"), "land")
        self.assertEqual(g("red", "wait"), "red")
        self.assertEqual(g("land", "none"), "land")

    def test_stale_runs(self):
        base = "Device QA (partial a,c, api 34, profile default)"
        old = {"id": 1, "display_title": f"{base} [land fedcba987654]", "status": "in_progress"}
        self.assertEqual(land.stale_runs([old], K), [old])
        self.assertEqual(land.stale_runs([{**old, "status": "completed"}], K), [])
        self.assertEqual(land.stale_runs([{**old, "display_title": f"{base} [land {K}]"}], K), [])
        self.assertEqual(land.stale_runs([{**old, "display_title": base}], K), [])

    def _git(self, d, *a):
        import subprocess
        return subprocess.run(["git", *a], cwd=d, capture_output=True, text=True, check=True).stdout.strip()

    def _repo(self, d, text):
        g = lambda *a: self._git(d, *a)  # noqa: E731
        g("init", "-q", "-b", "main")
        g("config", "user.name", "t")
        g("config", "user.email", "t@example.com")
        g("config", "commit.gpgsign", "false")
        with open(os.path.join(d, "a.txt"), "w", newline="\n") as f:
            f.write(text)
        g("add", "a.txt")
        g("commit", "-q", "-m", "base")
        return g, g("rev-parse", "HEAD")

    def _write(self, d, name, text):
        os.makedirs(os.path.dirname(os.path.join(d, name)) or d, exist_ok=True)
        with open(os.path.join(d, name), "w", newline="\n") as f:
            f.write(text)

    def test_a_clean_rebase_keeps_the_change_key(self):
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            g, base = self._repo(d, "1\n2\n3\n")
            g("checkout", "-q", "-b", "land/x")
            self._write(d, "a.txt", "1\n2\nthree\n")
            g("commit", "-q", "-am", "head1")
            head1 = g("rev-parse", "HEAD")
            g("checkout", "-q", "main")
            self._write(d, "b.txt", "b\n")
            g("add", "b.txt")
            g("commit", "-q", "-m", "main2")
            main2 = g("rev-parse", "HEAD")
            g("checkout", "-q", "land/x")
            g("rebase", "-q", "main")
            head2 = g("rev-parse", "HEAD")
            k1 = land.change_key(base, head1, cwd=d)
            self.assertEqual(k1, land.change_key(main2, head2, cwd=d))
            self.assertEqual(len(k1), 12)
            self._write(d, "a.txt", "one\n2\nthree\n")
            g("commit", "-q", "-am", "head3")
            self.assertNotEqual(k1, land.change_key(main2, g("rev-parse", "HEAD"), cwd=d))
            self.assertIsNone(land.change_key(head1, head1, cwd=d))
        with tempfile.TemporaryDirectory() as d:
            g, base = self._repo(d, "1\n2\n3\n4\n5\n6\n7\n")
            g("checkout", "-q", "-b", "land/x")
            self._write(d, "a.txt", "1\n2\n3\n4\nfive\n6\n7\n")
            g("commit", "-q", "-am", "head1")
            head1 = g("rev-parse", "HEAD")
            k1 = land.change_key(base, head1, cwd=d)
            g("checkout", "-q", "main")
            self._write(d, "a.txt", "1\ntwo\n3\n4\n5\n6\n7\n")
            g("commit", "-q", "-am", "main2")
            main2 = g("rev-parse", "HEAD")
            g("checkout", "-q", "land/x")
            g("rebase", "-q", "main")
            head2 = g("rev-parse", "HEAD")
            self.assertEqual(k1, land.change_key(main2, head2, cwd=d))
            self._write(d, "docs/notes.md", "notes\n")
            g("add", "docs/notes.md")
            g("commit", "-q", "-m", "docs")
            self.assertEqual(k1, land.change_key(main2, g("rev-parse", "HEAD"), cwd=d))

    def _state_patches(self, phones, runs, tip="t"):
        from unittest import mock

        def fake_git(*a, **k):
            return "1700000000" if "--format=%ct" in a else ""
        return [mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: True),
                mock.patch.object(land, "ci_runs", lambda *a, **k: runs),
                mock.patch.object(land, "log_at", lambda *a, **k: []),
                mock.patch.object(land, "owed_hold", lambda *a, **k: None),
                mock.patch.object(land, "phones_state", mock.Mock(return_value=phones))]

    def _with(self, patches, fn):
        from contextlib import ExitStack
        with ExitStack() as st:
            for p in patches:
                st.enter_context(p)
            return fn()

    def test_state_waits_for_phones_before_landing(self):
        green = [{"status": "completed", "conclusion": "success", "event": "push"}]
        for verdict, action in (("wait", "phones_wait"), ("fail", "phones_red")):
            ph = {"key": K, "items": [self.item()], "results": {"android-default": ("wait", None)}, "verdict": verdict,
                  "stale": []}
            st = self._with(self._state_patches(ph, green),
                            lambda: land.state("land/x", "h" * 40, "m" * 40, False, 1700000600))
            self.assertEqual(st["action"], action)

    def test_phones_state_lists_both_paths_of_a_renamed_flow(self):
        # machine-wait (change 8 verify): phones_state's file list uses --no-renames, so a renamed phone flow counts
        # under its old and its new path; the fake git records every "diff" call
        from unittest import mock
        diffs = []

        def fake_git(*a, **k):
            if a and a[0] == "merge-base":
                return "m" * 40
            if a and a[0] == "diff":
                diffs.append(a)
                return ("apps/mobile/qa/old-flow.yaml\napps/mobile/qa/new-flow.yaml" if "--no-renames" in a
                        else "apps/mobile/qa/new-flow.yaml")
            return ""
        needs = mock.Mock(return_value=False)
        with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "needs_phones", needs):
            ph = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual(ph["verdict"], "pass")
        self.assertEqual(len(diffs), 1, diffs)
        self.assertIn("--name-only", diffs[0])
        self.assertIn("--no-renames", diffs[0])
        needs.assert_called_once_with("land/x", ["apps/mobile/qa/old-flow.yaml", "apps/mobile/qa/new-flow.yaml"])

    def test_state_without_phone_files_lands_as_before(self):
        green = [{"status": "completed", "conclusion": "success", "event": "push"}]
        none = {"key": None, "items": [], "results": {}, "verdict": "pass", "stale": []}
        st = self._with(self._state_patches(none, green),
                        lambda: land.state("land/x", "h" * 40, "m" * 40, False, 1700000600))
        self.assertEqual(st["action"], "land")
        patches = self._state_patches(none, [])
        mock_ps = patches[-1].new

        st = self._with(patches, lambda: land.state("land/x", "h" * 40, "m" * 40, False, 1700000300))
        mock_ps.assert_not_called()
        self.assertEqual(st["action"], "wait")

    def test_sweep_starts_missing_items_and_names_phones_red(self):
        from unittest import mock
        it = self.item()

        def fake_git(*a, **k):
            return "m" * 40 if "rev-parse" in a else ""

        def go(st, dry=False):
            disp = mock.Mock()
            with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: False), \
                    mock.patch.object(land, "branches", lambda *a, **k: [("land/x", "h" * 40)]), \
                    mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                    mock.patch.object(land, "api", lambda *a, **k: {"workflow_runs": []}), \
                    mock.patch.object(land, "dispatch", disp), mock.patch.object(land, "state", lambda *a, **k: st):
                return land.sweep(dry=dry), disp
        st = {"branch": "land/x", "head": "h" * 40, "verdict": "pass", "action": "phones_wait", "age": 10, "retries": 0,
              "red_run": None, "hold": None,
              "phones": {"key": K, "items": [it], "results": {"android-default": ("missing", None)}, "verdict": "wait",
                         "stale": []}}
        _, disp = go(st)
        disp.assert_called_once_with("qa-device.yml", "land/x", it["inputs"])
        _, disp = go(st, dry=True)
        disp.assert_not_called()
        red = {**st, "action": "phones_red",
               "phones": {**st["phones"], "verdict": "fail",
                          "results": {"android-default": ("fail", {"id": 7, "html_url": "u", "conclusion": "failure"})}}}
        lines, disp = go(red)
        text = "\n".join(lines)
        self.assertIn("**land/x: PHONES RED**", text)
        self.assertIn("run 7", text)
        disp.assert_not_called()

    def test_fixes_red_and_phones_skip_pass_the_gate(self):
        from unittest import mock
        for tip, skip in (("Phones-skip: needs the new server function", "needs the new server function"),
                          ("Fixes red: #12", True), ("Phones-skip: x", None)):
            def fake_git(*a, **k):
                if "merge-base" in a:
                    return "m" * 40
                if "--name-only" in a:
                    return "apps/mobile/src/app/settings/about.tsx"
                if "--format=%B" in a:
                    return tip
                return ""
            plan = mock.Mock(return_value={"parts": [], "broad": [], "ios": [], "journeys": []})
            with mock.patch.object(land, "git", fake_git), mock.patch.object(land, "phone_plan", plan), \
                    mock.patch.object(land, "change_key", lambda *a, **k: None):
                ph = land.phones_state("land/x", "h" * 40, "m" * 40)
            if skip is None:
                self.assertNotIn("skip", ph, tip)
                continue
            self.assertEqual(ph["verdict"], "pass")
            self.assertTrue(ph.get("skip"))
            if isinstance(skip, str):
                self.assertEqual(ph["skip"], skip)
            self.assertEqual(ph["items"], [])
            plan.assert_not_called()

    def test_a_red_canary_is_red_not_a_cancel(self):
        it = self.item()
        runs = [{"id": 9, "display_title": it["title"], "status": "completed", "conclusion": "cancelled"}]
        self.assertEqual(land.item_result(it, runs), ("retry", runs[0]))
        self.assertEqual(land.item_result(it, runs, {9}), ("fail", runs[0]))

    def test_a_pass_on_a_rerun_is_logged_flaky(self):
        it = self.item()
        ph = lambda n: {"key": K, "items": [it], "results": {it["id"]: ("pass", {"id": 3, "run_attempt": n})}}  # noqa: E731
        self.assertIn("FLAKY", land.phone_line(ph(2)))
        self.assertNotIn("FLAKY", land.phone_line(ph(1)))


class RerunLine(unittest.TestCase):
    """landing-train G5: a going re-run (attempt 2 or more) says who started it."""

    def ph(self, res, n, login=None):
        run = {"id": 7, "run_attempt": n}
        if login:
            run["triggering_actor"] = {"login": login}
        return {"key": K, "items": [{"id": "a"}], "results": {"a": (res, run)}}

    def test_the_bot_rerun_says_by_itself(self):
        self.assertIn("a: re-running its red jobs by itself (attempt 2) (run 7)",
                      land.phone_line(self.ph("wait", 2, "github-actions[bot]")))

    def test_a_person_rerun_says_who(self):
        line = land.phone_line(self.ph("wait", 2, "aucksy"))
        self.assertIn("a: re-running its red jobs (attempt 2, started by aucksy) (run 7)", line)
        self.assertNotIn("by itself", line)

    def test_a_first_attempt_keeps_the_old_line(self):
        self.assertIn("a wait (run 7)", land.phone_line(self.ph("wait", 1, "github-actions[bot]")))

    def test_still_works_a_pass_on_a_rerun_is_flaky(self):
        self.assertIn("FLAKY: passed on re-run attempt 2", land.phone_line(self.ph("pass", 2, "github-actions[bot]")))


from unittest import mock  # noqa: E402 (test_land.py imports mock only inside functions)


def _jb_st(b):
    return {"branch": b, "phones": {"stale": [], "results": {"journeys": ("missing", "")},
            "items": [{"id": "journeys", "workflow": "qa-journeys.yml", "inputs": {}, "title": "journeys"}]}}


class JourneysBusy(unittest.TestCase):
    """R-1067 scenario "Journeys busy" (verify.md FAIL, planning answer 17 Dec 2026)."""

    def test_a_running_journeys_run_makes_the_branch_wait(self):
        disp, lines = mock.Mock(), []
        with mock.patch.object(land, "journeys_busy", lambda: True), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/a"), lines, {"journeys": False})
        disp.assert_not_called()
        self.assertTrue(any("land/a: journeys wait" in l for l in lines), lines)

    def test_two_branches_in_one_robot_run_start_the_journeys_once(self):
        disp, lines, budget = mock.Mock(), [], {"journeys": False}
        with mock.patch.object(land, "journeys_busy", lambda: False), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/a"), lines, budget)
            land.start_phones(_jb_st("land/b"), lines, budget)
        self.assertEqual(disp.call_count, 1)
        self.assertEqual(disp.call_args[0][1], "land/a")
        self.assertTrue(any("land/b: journeys wait" in l for l in lines), lines)

    def test_a_later_robot_run_starts_them_once_none_is_running(self):
        disp, lines = mock.Mock(), []
        with mock.patch.object(land, "journeys_busy", lambda: False), mock.patch.object(land, "dispatch", disp):
            land.start_phones(_jb_st("land/b"), lines, {"journeys": False})
        disp.assert_called_once()
        self.assertEqual(disp.call_args[0][1], "land/b")


class FasterCheckRobot(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): the robot stays inside GitHub's API budget."""

    def tearDown(self):  # plan review C8: no memo or count leaks into the next test
        land._GET_MEMO.clear()
        land.API.update(calls=0, left=None)

    def fake_urlopen(self, lists, left="900"):
        from unittest import mock
        seen = []

        class Resp:
            def __init__(self, url):
                self.url, self.headers = url, {"X-RateLimit-Remaining": left}

            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self):
                body = next((v for k, v in lists.items() if k in self.url), {})
                return json.dumps(body).encode()

        def opener(req, timeout=30):
            seen.append(req.full_url)
            return Resp(req.full_url)
        land._GET_MEMO.clear()
        land.API.update(calls=0, left=None)
        return mock.patch.object(land.urllib.request, "urlopen", opener), seen

    def test_a_get_is_read_once_per_robot_run_and_a_write_clears_it(self):
        p, seen = self.fake_urlopen({"/x": {"a": 1}})
        with p:
            self.assertEqual(land.api("/x"), {"a": 1})
            land.api("/x")
            self.assertEqual((land.API["calls"], land.API["left"]), (1, 900))
            land.api("/y", {"k": 1})
            land.api("/x")
        self.assertEqual(land.API["calls"], 3)
        self.assertEqual(len(seen), 3)

    def test_one_runs_list_serves_every_branch(self):
        runs = {"workflow_runs": [{"id": 1, "head_branch": "land/a"}, {"id": 2, "head_branch": "land/b"}]}
        p, seen = self.fake_urlopen({"qa-device.yml/runs?per_page=100": runs})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/a", land.QA_WF)], [1])
            self.assertEqual([r["id"] for r in land.branch_runs("land/b", land.QA_WF)], [2])
        self.assertEqual(len(seen), 1, seen)

    def test_a_branch_missing_from_the_list_is_asked_for_alone(self):
        p, seen = self.fake_urlopen({"runs?branch=land%2Fc": {"workflow_runs": [{"id": 9, "head_branch": "land/c"}]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/a"}]}})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/c", land.QA_WF)], [9])
        self.assertEqual(len(seen), 2)
        self.assertIn("branch=land%2Fc", seen[1])

    def test_a_branch_asked_for_alone_skips_the_shared_list(self):
        p, seen = self.fake_urlopen({"runs?branch=land%2Fa": {"workflow_runs": [{"id": 7, "head_branch": "land/a"}]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/a"}]}})
        with p:
            self.assertEqual([r["id"] for r in land.branch_runs("land/a", land.QA_WF, alone=True)], [7])
        self.assertEqual(len(seen), 1)

    def test_an_item_to_start_is_checked_against_the_branchs_own_runs_first(self):
        from unittest import mock
        key = "k" * 12
        it = {"id": "android-default", "workflow": land.QA_WF, "title": f"t [land {key}]", "inputs": {}}
        mine = {"id": 7, "head_branch": "land/x", "display_title": it["title"], "status": "completed",
                "conclusion": "success", "created_at": "2026-12-17T00:00:00Z"}
        p, seen = self.fake_urlopen({"runs?branch=land%2Fx": {"workflow_runs": [mine]},
                                     "runs?per_page=100": {"workflow_runs": [{"id": 1, "head_branch": "land/x",
                                                                              "display_title": "other"}]}})

        def fake_git(*a, **k):
            if a[0] == "merge-base":
                return "b" * 40
            if a[0] == "diff":
                return "apps/mobile/src/x.tsx"
            return "R-1 x"
        with p, mock.patch.object(land, "git", fake_git), mock.patch.object(land, "change_key", lambda *a: key), \
                mock.patch.object(land, "phone_plan", lambda *a: {}), \
                mock.patch.object(land, "phone_items", lambda *a: [it]):
            ph = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual(ph["results"]["android-default"][0], "pass")
        self.assertTrue(any("branch=land%2Fx" in u for u in seen), seen)

    def test_the_journeys_check_reads_github_fresh(self):
        p, seen = self.fake_urlopen({"qa-journeys.yml/runs?per_page=30": {"workflow_runs": [{"status": "completed"}]}})
        with p:
            land.journeys_busy()
            land.journeys_busy()
        self.assertEqual(len(seen), 2)

    def test_parked_branches(self):
        old, low = land.PARK_AFTER_S, land.PARK_BELOW_LEFT - 1
        self.assertTrue(land.parked("land/x", old, "workflow_run", low))
        self.assertTrue(land.parked("land/x", old, "push", low))
        self.assertFalse(land.parked("land/x", old, "workflow_run", land.PARK_BELOW_LEFT))  # calls to spare
        self.assertFalse(land.parked("land/x", old, "workflow_run", None))  # nothing read yet
        self.assertFalse(land.parked("land/x", old, "schedule", low))  # the timer reads every branch
        self.assertFalse(land.parked("land/release-0.86.0", old * 3, "push", low))  # a release branch never waits
        self.assertFalse(land.parked("land/x", old - 1, "push", low))

    def test_low_budget(self):
        for left, low in ((None, False), (land.LOW_API_LEFT, False), (land.LOW_API_LEFT - 1, True), (0, True)):
            land.API["left"] = left
            self.assertIs(land.api_budget_low(), low, left)
        land.API["left"] = None

    def test_sweep_parks_an_old_branch_only_on_a_low_budget_and_never_on_the_timer(self):
        from unittest import mock

        def fake_git(*a, **k):
            if "rev-parse" in a:
                return "m" * 40
            if "--format=%ct" in a:
                return str(int(time.time()) - 4 * 86400)
            return ""
        for event, left, parks in (("workflow_run", 50, True), ("schedule", 50, False), ("workflow_run", 900, False)):
            read = []

            def st(b, *a, **k):
                read.append(b)
                land.API["left"] = left  # the first branch's reads tell how many calls are left
                return {"branch": b, "head": "h" * 40, "verdict": "fail", "action": "red", "age": 4 * 86400,
                        "retries": 0, "red_run": None, "hold": None, "phones": None}
            with mock.patch.dict(os.environ, {"GITHUB_EVENT_NAME": event}), \
                    mock.patch.object(land, "git", fake_git), mock.patch.object(land, "git_ok", lambda *a, **k: False), \
                    mock.patch.object(land, "branches", lambda *a, **k: [("land/a", "h" * 40), ("land/old", "h" * 40)]), \
                    mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                    mock.patch.object(land, "failed_jobs", lambda *a, **k: []), \
                    mock.patch.object(land, "state", st):
                text = "\n".join(land.sweep())
            self.assertEqual(read, ["land/a"] if parks else ["land/a", "land/old"], (event, left))
            self.assertEqual("Parked (no push for 72 h" in text, parks, text)
            self.assertIn("GitHub API: 0 calls in this robot run", text)

    def test_low_budget_starts_no_phone_run_but_still_cancels_old_ones(self):
        from unittest import mock
        it = {"id": "android-default", "workflow": "qa-device.yml", "title": "t", "inputs": {}}
        st = {"branch": "land/x", "head": "h" * 40, "verdict": "pass", "action": "phones_wait", "age": 10, "retries": 0,
              "red_run": None, "hold": None,
              "phones": {"key": "k" * 12, "items": [it], "results": {"android-default": ("missing", None)},
                         "verdict": "wait", "stale": []}}
        sp = mock.Mock()

        def fake_api(*a, **k):
            land.API["left"] = 5
            return {}
        with mock.patch.object(land, "git", lambda *a, **k: "m" * 40 if "rev-parse" in a else ""), \
                mock.patch.object(land, "git_ok", lambda *a, **k: False), \
                mock.patch.object(land, "branches", lambda *a, **k: [("land/x", "h" * 40)]), \
                mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                mock.patch.object(land, "state", lambda *a, **k: (fake_api(), st)[1]), \
                mock.patch.object(land, "start_phones", sp):
            text = "\n".join(land.sweep())
        self.assertEqual(sp.call_args.kwargs, {"start": False})  # old runs are still cancelled (plan review C6)
        self.assertIn("GitHub API budget low (5 calls left this hour)", text)


def _rrun(n, attempt=1, status="completed", conclusion="success", actor=None):
    r = {"id": n, "run_attempt": attempt, "status": status, "conclusion": conclusion}
    if actor:
        r["triggering_actor"] = {"login": actor}
    return r


# landing-train D: design.md's robot table, phone verdict rows x the 3 action columns. Each cell: (action, re-arms).
ROBOT_TABLE = {
    "passed": ({"a": ("pass", _rrun(1))},
               [("land", False), ("rebase", True), ("wait", True)]),
    "going": ({"a": ("wait", _rrun(2, 1, "in_progress", None))},
              [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "missing": ({"a": ("missing", None)},
                [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "red": ({"a": ("fail", _rrun(3, 1, "completed", "failure"))},
            [("phones_red", False), ("phones_red", False), ("wait", True)]),
    "re-running bot": ({"a": ("wait", _rrun(4, 2, "in_progress", None, "github-actions[bot]"))},
                       [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "re-running person": ({"a": ("wait", _rrun(5, 2, "in_progress", None, "aucksy"))},
                          [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "cancelled with a name": ({"a": ("cancelled", _rrun(6, 1, "completed", "cancelled"))},
                              [("phones_wait", False), ("rebase", True), ("wait", True)]),
    "cancelled with no name first": ({"a": ("retry", _rrun(7, 1, "completed", "cancelled"))},
                                     [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "cancelled with no name second": ({"a": ("fail", _rrun(8, 1, "completed", "cancelled"))},
                                      [("phones_red", False), ("phones_red", False), ("wait", True)]),
    "stale key": ({"a": ("missing", None)},
                  [("phones_wait", True), ("rebase", True), ("wait", True)]),
    "no phone tests": ({},
                       [("land", False), ("rebase", True), ("wait", True)]),
}
ROBOT_COLUMNS = (("CI pass, main inside", "land"), ("CI pass, main moved by code", "rebase"), ("CI going", "wait"))


class RobotTable(unittest.TestCase):
    """landing-train D (design.md "Decision tables", robot): one subTest per cell; the action and whether it re-arms."""

    def test_every_cell(self):
        self.assertEqual(len(ROBOT_TABLE), 11)
        for row, (results, cells) in ROBOT_TABLE.items():
            for (col, base), (want, rearms) in zip(ROBOT_COLUMNS, cells):
                with self.subTest(f"{row} / {col}"):
                    a = land.gate_phones(base, land.phones_verdict(results))
                    self.assertEqual(a, want)
                    st = {"branch": "land/x", "phones": {"key": K, "items": [{"id": i} for i in results],
                                                         "results": results}}
                    waits = []
                    land.note_wait(waits, "land/x", a, st)
                    self.assertEqual(bool(waits), rearms, waits)
                    if base == "wait":
                        self.assertEqual(waits, [("land/x", "CI or main's check is going")])

    def test_reasons(self):
        self.assertEqual(land.wait_reason("kick", {}), "ci.yml started")
        self.assertEqual(land.wait_reason("retry", {}), "ci.yml started")
        self.assertEqual(land.wait_reason("rebase", {}), "rebased, CI started")
        self.assertEqual(land.wait_reason("rebase_land", {}), "rebased, CI started")
        self.assertEqual(land.wait_reason("land", {"land_failed": True}), "main moved while landing")
        self.assertEqual(land.wait_reason("phones_wait", {"phones": {"later": True, "results": {}}}),
                         "phone tests going or due")
        self.assertEqual(land.wait_reason("phones_wait", {"phones": {"results": {"a": ("missing", None)}}}),
                         "phone tests going or due")

    def test_paused_held_and_red_never_rearm(self):
        for a in ("paused", "held", "red", "phones_red"):
            with self.subTest(a):
                self.assertIsNone(land.wait_reason(a, {}))
        waits = []
        land.note_wait(waits, "land/x", "paused", {})
        self.assertEqual(waits, [])

    def test_rearm_plan(self):
        self.assertEqual(land.rearm_plan([("land/x", "ci.yml started"), ("land/y", "CI or main's check is going")]),
                         {"wanted": True, "why": "land/x: ci.yml started; land/y: CI or main's check is going",
                          "sleep_minutes": 28})
        self.assertEqual(land.rearm_plan([]), {"wanted": False, "why": "", "sleep_minutes": 28})

    def test_a_rearm_run_reads_like_a_timer_run(self):
        self.assertEqual(land.sweep_event({"REARM_RUN": "5", "GITHUB_EVENT_NAME": "workflow_dispatch"}), "schedule")
        self.assertEqual(land.sweep_event({"GITHUB_EVENT_NAME": "push"}), "push")
        self.assertEqual(land.sweep_event({"REARM_RUN": "", "GITHUB_EVENT_NAME": "push"}), "push")



class SelfTestFolder(unittest.TestCase):
    """landing-train D (build find): no test sweep writes land-rearm.json into the land.yml job's RUNNER_TEMP."""

    def test_sweep_tests_write_to_a_folder_of_their_own(self):
        self.assertTrue(os.environ.get("RUNNER_TEMP"))
        self.assertNotEqual(os.environ["RUNNER_TEMP"], _JOB_RUNNER_TEMP)


def _st(b, action, age, **kw):
    return {"branch": b, "head": "h" * 40, "verdict": "pass", "action": action, "age": age, "retries": 0,
            "red_run": None, "hold": None, "phones": None, **kw}


class SweepRearm(unittest.TestCase):
    """landing-train D (task 6.2): the sweep leaves a wait file only when it finished; dry sweeps leave none."""

    def setUp(self):
        import tempfile
        self.tmp = tempfile.mkdtemp()
        env = mock.patch.dict(os.environ, {"RUNNER_TEMP": self.tmp, "GITHUB_RUN_ID": "99"})
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("GITHUB_STEP_SUMMARY", None)
        os.environ.pop("REARM_RUN", None)

    def go(self, states, dry=False, do_land=None):
        """states: {branch: st or an exception to raise from state()}; the older branch (bigger age) comes first."""
        def fake_state(b, *a, **k):
            v = states[b]
            if isinstance(v, Exception):
                raise v
            return v
        patches = [mock.patch.object(land, "git", lambda *a, **k: "m" * 40 if "rev-parse" in a else ""),
                   mock.patch.object(land, "git_ok", lambda *a, **k: False),
                   mock.patch.object(land, "branches", lambda *a, **k: [(b, "h" * 40) for b in states]),
                   mock.patch.object(land, "write_summary", lambda *a, **k: None),
                   mock.patch.object(land, "api", lambda *a, **k: {"workflow_runs": []}),
                   mock.patch.object(land, "dispatch", mock.Mock()),
                   mock.patch.object(land, "state", fake_state)]
        if do_land:
            patches.append(mock.patch.object(land, "do_land", do_land))
        for pt in patches:
            pt.start()
            self.addCleanup(pt.stop)
        return land.sweep(dry=dry)

    def plan(self):
        with open(land.rearm_path(), encoding="utf-8") as f:
            return json.load(f)

    def test_a_a_branch_waiting_on_ci_arms(self):
        self.go({"land/x": _st("land/x", "wait", 10)})
        self.assertEqual(self.plan(), {"wanted": True, "why": "land/x: CI or main's check is going",
                                       "sleep_minutes": 28})

    def test_b_a_conflict_a_deleted_or_a_landed_rebase_waits_on_nothing(self):
        for k in ("conflict", "deleted", "landed"):
            with self.subTest(k):
                self.assertIsNone(land.wait_reason("rebase", {k: True}))
        self.assertIsNone(land.wait_reason("land", {}))

    def test_c_a_state_that_could_not_be_read_arms(self):
        self.go({"land/y": RuntimeError("no answer")})
        self.assertEqual(self.plan(), {"wanted": True, "why": "land/y: its state could not be read",
                                       "sleep_minutes": 28, "unread_only": True})

    def test_c2_an_unreadable_branch_next_to_real_work_is_not_unread_only(self):
        # part 10 review fix 4 (negative): another branch's real wait keeps the plan an ordinary one
        self.go({"land/x": _st("land/x", "wait", 10), "land/y": RuntimeError("no answer")})
        self.assertNotIn("unread_only", self.plan())

    def test_d_a_dry_sweep_writes_no_file(self):
        self.go({"land/x": _st("land/x", "wait", 10), "land/y": RuntimeError("no answer")}, dry=True)
        self.assertFalse(os.path.exists(land.rearm_path()))

    def test_e_a_robot_error_leaves_no_file_and_rearm_counts_it(self):
        import io
        from contextlib import redirect_stdout

        def boom(st, main_sha, lines):
            raise land.LandError("git push failed")
        with self.assertRaises(land.LandError):
            self.go({"land/x": _st("land/x", "wait", 100), "land/y": _st("land/y", "land", 10)}, do_land=boom)
        self.assertFalse(os.path.exists(land.rearm_path()))
        start = mock.Mock()
        out = io.StringIO()
        with redirect_stdout(out):
            self.assertEqual(land.rearm(start=start, gh=lambda path: {"workflow_runs": []}), 0)
        self.assertEqual(start.call_count, 1)
        self.assertIn("re-arm by run 99: the sweep did not finish (1 in a row)", out.getvalue())

    def test_f_a_red_branch_arms_nothing(self):
        self.go({"land/x": _st("land/x", "red", 10)})
        self.assertEqual(self.plan(), {"wanted": False, "why": "", "sleep_minutes": 28})

    def test_the_action_functions_mark_their_outcome(self):
        lines = []
        st = _st("land/x", "land", 10)
        with mock.patch.object(land, "git_ok", lambda *a, **k: False):
            land.do_land(st, "m" * 40, lines)
        self.assertTrue(st["land_failed"])
        self.assertEqual(land.wait_reason("land", st), "main moved while landing")
        st = _st("land/x", "rebase", 10)
        with mock.patch.object(land, "git", lambda *a, **k: ""), \
                mock.patch.object(land, "git_ok", lambda *a, **k: True), \
                mock.patch.object(land.subprocess, "run", lambda *a, **k: mock.Mock(returncode=1)):
            land.do_rebase(st, "m" * 40, lines, land_now=False)
        self.assertTrue(st["conflict"])
        self.assertIsNone(land.wait_reason("rebase", st))


class JoinedBranch(unittest.TestCase):
    """25 Dec 2026 (Mobile's find): a branch that joins two branches with a solved clash, then main moves by a paper."""

    def setUp(self):
        self.home = os.getcwd()
        self.dir = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.addCleanup(os.chdir, self.home)
        self.run_git("init", "--quiet", "--bare", os.path.join(self.dir, "origin.git"))
        self.run_git("init", "--quiet", "-b", "main", os.path.join(self.dir, "work"))
        os.chdir(os.path.join(self.dir, "work"))
        for k, v in (("user.name", "t"), ("user.email", "t@example.com"), ("core.autocrlf", "false")):
            self.run_git("config", k, v)
        self.run_git("remote", "add", "origin", os.path.join(self.dir, "origin.git"))
        self.save("list.txt", "base\n", "start")
        self.base = self.rev("HEAD")

    def run_git(self, *a, ok=True):
        p = subprocess.run(["git", *a], capture_output=True, text=True)
        if ok and p.returncode:
            raise AssertionError(f"git {a}: {p.stderr}")
        return p.stdout.strip()

    def rev(self, r):
        return self.run_git("rev-parse", r)

    def save(self, path, text, msg):
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        self.run_git("add", path)
        self.run_git("commit", "--quiet", "-m", msg)

    def branch(self, join):
        self.run_git("checkout", "--quiet", "-b", "one", self.base)
        self.save("list.txt", "one\n", "one")
        if join:
            self.run_git("checkout", "--quiet", "-b", "two", self.base)
            self.save("list.txt", "two\n", "two")
            self.run_git("checkout", "--quiet", "one")
            self.run_git("merge", "two", ok=False)
            self.save("list.txt", "one\ntwo\n", "both\n\nPhones-skip: a test")
        head = self.rev("HEAD")
        self.run_git("push", "--quiet", "origin", f"{head}:refs/heads/land/x")
        self.run_git("checkout", "--quiet", "main")
        self.save("paper.md", "a paper\n", "Fix-me list")
        self.run_git("push", "--quiet", "origin", "main")
        return head

    def move(self, head):
        st, lines = {"branch": "land/x", "head": head}, []
        with mock.patch.object(land, "dispatch", lambda *a, **k: None):
            land.do_rebase(st, self.rev("main"), lines, land_now=False)
        return st, lines, self.run_git("ls-remote", "origin", "refs/heads/land/x").split()[0]

    def test_a_branch_with_a_solved_clash_is_joined_with_main(self):
        head = self.branch(join=True)
        st, lines, there = self.move(head)
        self.assertNotIn("conflict", st, lines)
        self.assertEqual(self.run_git("show", f"{there}:list.txt"), "one\ntwo")
        self.assertEqual(self.run_git("show", f"{there}:paper.md"), "a paper")
        self.assertEqual(self.run_git("merge-base", there, "main"), self.rev("main"))
        self.assertIn("Phones-skip: a test", self.run_git("log", "-1", "--format=%B", there))

    def test_still_works_a_branch_with_no_join_is_rebased(self):
        head = self.branch(join=False)
        st, lines, there = self.move(head)
        self.assertNotIn("conflict", st, lines)
        self.assertEqual(self.run_git("rev-list", "--merges", f"main..{there}"), "")
        self.assertEqual(self.run_git("rev-list", "--count", f"main..{there}"), "1")



ARM = "Arm the next sweep (land-train D)"


def _job(kind, job_id=None):
    """One earlier land.yml run's jobs: finished | unfinished | dry | skipped job | unread (finished, but only branches
    whose state could not be read waited: its job carries the UNREAD_MARK warning, part 10 review fix 4)."""
    if kind == "skipped job":
        return [{"name": "land", "conclusion": "skipped", "steps": []}]
    land_step = "success" if kind in ("finished", "dry", "unread") else "failure"
    arm = "skipped" if kind == "dry" else "success"
    return [{"id": job_id, "name": "land", "conclusion": "success" if land_step == "success" else "failure",
             "steps": [{"name": "Robot self-test (seconds)", "conclusion": "success"},
                       {"name": "Land what is green", "conclusion": land_step},
                       {"name": ARM, "conclusion": arm}]}]


class FakeGh:
    """GitHub's list of earlier land.yml runs, newest first, and each run's jobs."""

    def __init__(self, kinds, ids=None, list_error=None):
        self.ids = ids or [98 - i for i in range(len(kinds))]
        self.kinds = dict(zip(self.ids, kinds))
        self.list_error = list_error
        self.calls = []

    def __call__(self, path):
        self.calls.append(path)
        if path == "/repos/aucksy/ForgeAI/actions/workflows/land.yml/runs?status=completed&per_page=20":
            if self.list_error:
                raise self.list_error
            return {"workflow_runs": [{"id": i, "event": ("push", "schedule")[n % 2]} for n, i in enumerate(self.ids)]}
        for i, kind in self.kinds.items():
            if path == f"/repos/aucksy/ForgeAI/actions/runs/{i}/jobs":
                return {"jobs": _job(kind, job_id=i * 10)}
            if path == f"/repos/aucksy/ForgeAI/check-runs/{i * 10}/annotations?per_page=100":
                return ([{"annotation_level": "warning", "message": land.UNREAD_MARK + " (2 in a row)"}]
                        if kind == "unread" else [])
        raise AssertionError(path)


class RearmCommand(unittest.TestCase):
    """landing-train D (task 6.3): land.py rearm."""

    def setUp(self):
        import tempfile
        from datetime import datetime, timezone
        self.tmp = tempfile.mkdtemp()
        self.now = datetime(2026, 12, 18, 10, 5, tzinfo=timezone.utc)
        self.summary = os.path.join(self.tmp, "summary.md")

    def go(self, plan=None, gh=None, start=None, raw=None, summary=False):
        """plan: dict written as the wait file; None = no file. Returns (start mock, printed text, return code)."""
        import io
        from contextlib import redirect_stdout
        path = os.path.join(self.tmp, "land-rearm.json")
        if plan is not None or raw is not None:
            with open(path, "w", encoding="utf-8") as f:
                f.write(raw if raw is not None else json.dumps(plan))
        start = start or mock.Mock()
        env = {"GITHUB_RUN_ID": "99", **({"GITHUB_STEP_SUMMARY": self.summary} if summary else {})}
        out = io.StringIO()
        with redirect_stdout(out):
            rc = land.rearm(path=path, now=self.now, start=start, gh=gh, env=env)
        return start, out.getvalue(), rc

    def never(self, path):
        raise AssertionError("gh read " + path)

    def test_a_wanted_file_arms_one_sweep(self):
        start, out, rc = self.go({"wanted": True, "why": "land/x: ci.yml started", "sleep_minutes": 28}, gh=self.never)
        start.assert_called_once_with("land-rearm.yml", "main", {"armed_by": "99", "sleep_minutes": "28"})
        self.assertIn("Next sweep armed for 10:33 UTC (re-arm by run 99: land/x: ci.yml started)", out)
        self.assertIn("Sweep finished: yes", out)
        self.assertEqual(rc, 0)

    def test_no_file_after_a_finished_sweep_is_one_in_a_row(self):
        start, out, _ = self.go(gh=FakeGh(["finished"]))
        self.assertEqual(start.call_count, 1)
        self.assertIn("(re-arm by run 99: the sweep did not finish (1 in a row))", out)
        self.assertIn("Sweep finished: no (did not finish 1 in a row)", out)

    def test_unreadable_json_counts_as_no_file(self):
        start, out, _ = self.go(raw="{not json", gh=FakeGh(["finished"]))
        self.assertEqual(start.call_count, 1)
        self.assertIn("the sweep did not finish (1 in a row)", out)

    def test_the_count_reads_earlier_runs_whatever_woke_them(self):
        gh = FakeGh(["unfinished"] * 4 + ["finished"])  # their events are push and schedule, not a re-arm chain
        start, out, _ = self.go(gh=gh)
        self.assertEqual(start.call_count, 1)
        self.assertIn("the sweep did not finish (5 in a row)", out)
        self.assertEqual(land.unfinished_before("99", gh), 4)

    def test_the_6th_unfinished_in_a_row_stops_rearming(self):
        gh = FakeGh(["unfinished", "dry", "unfinished", "skipped job", "unfinished", "unfinished", "unfinished"])
        self.assertEqual(land.unfinished_before("99", gh), 5)
        start, out, rc = self.go(gh=gh, summary=True)
        start.assert_not_called()
        stop = "::warning::The landing robot did not finish 6 sweeps in a row; re-arming stopped."
        self.assertIn(stop, out)
        self.assertIn('Look at the step "Robot self-test (seconds)" or "Land what is green" of run 99.', out)
        with open(self.summary, encoding="utf-8") as f:
            self.assertIn(stop, f.read())
        self.assertEqual(rc, 0)

    def test_unread_only_sweeps_count_toward_the_6_in_a_row_stop(self):
        # part 10 review fix 4: one branch whose state can never be read stops waking the robot after 6 runs
        plan = {"wanted": True, "why": "land/y: its state could not be read", "sleep_minutes": 28, "unread_only": True}
        gh = FakeGh(["unread", "unfinished", "unread", "unread", "unread", "finished"])
        self.assertEqual(land.unfinished_before("99", gh), 5)
        start, out, rc = self.go(plan, gh=gh)
        start.assert_not_called()
        self.assertIn("::warning::" + land.UNREAD_MARK + " (6 in a row)", out)
        self.assertIn("::warning::The landing robot did not finish 6 sweeps in a row; re-arming stopped.", out)
        self.assertEqual(rc, 0)

    def test_an_unread_only_sweep_under_6_still_rearms(self):
        plan = {"wanted": True, "why": "land/y: its state could not be read", "sleep_minutes": 28, "unread_only": True}
        start, out, _ = self.go(plan, gh=FakeGh(["unread", "finished"]))
        self.assertEqual(start.call_count, 1)
        self.assertIn("::warning::" + land.UNREAD_MARK + " (2 in a row)", out)
        self.assertIn("Sweep finished: yes", out)

    def test_still_works_a_finished_sweep_without_the_mark_breaks_the_chain(self):
        self.assertEqual(land.unfinished_before("99", FakeGh(["unfinished", "finished", "unread", "unread"])), 1)

    def test_a_finished_sweep_resets_the_count(self):
        start, out, _ = self.go({"wanted": True, "why": "land/x: ci.yml started", "sleep_minutes": 28},
                                gh=self.never)
        self.assertEqual(start.call_count, 1)

    def test_runs_that_cannot_be_read_still_rearm(self):
        import urllib.error
        start, out, _ = self.go(gh=FakeGh([], list_error=urllib.error.URLError("no answer")))
        self.assertIn("::warning::Could not read earlier robot runs", out)
        self.assertIn("the sweep did not finish (1 in a row)", out)
        self.assertEqual(start.call_count, 1)

    def test_this_run_is_not_counted(self):
        gh = FakeGh(["unfinished", "finished"], ids=[99, 98])
        self.assertEqual(land.unfinished_before("99", gh), 0)
        start, out, _ = self.go(gh=gh)
        self.assertIn("the sweep did not finish (1 in a row)", out)

    def test_not_wanted_arms_nothing(self):
        start, out, rc = self.go({"wanted": False, "why": "", "sleep_minutes": 28}, gh=self.never)
        start.assert_not_called()
        self.assertIn("No re-arm: nothing waits that the robot can move on by itself.", out)
        self.assertEqual(rc, 0)

    def test_a_refused_start_warns_and_ends_well(self):
        import urllib.error
        start = mock.Mock(side_effect=urllib.error.URLError("refused"))
        _, out, rc = self.go({"wanted": True, "why": "land/x: ci.yml started", "sleep_minutes": 28}, start=start,
                             gh=self.never)
        self.assertIn("::warning::Re-arm not started", out)
        self.assertNotIn("Next sweep armed", out)
        self.assertEqual(rc, 0)

    def test_the_command_is_known(self):
        with mock.patch.object(land, "rearm", lambda: 0):
            self.assertEqual(land.main(["rearm"]), 0)
        self.assertIn("  rearm                    land.yml's last step: start land-rearm.yml when a sweep left work",
                      land.__doc__)

    def test_land_job(self):
        normal = _job("finished")[0]
        for name, jobs, want in (("skipped job", _job("skipped job"), None),
                                 ("skipped re-arm step", _job("dry"), None),
                                 ("missing re-arm step", [{**normal, "steps": normal["steps"][:2]}], None),
                                 ("normal", [{"name": "tell-robot", "conclusion": "success", "steps": []}, normal],
                                  normal)):
            with self.subTest(name):
                self.assertEqual(land.land_job(jobs), want)

    def test_sweep_finished(self):
        for c, want in (("success", True), ("failure", False), ("skipped", False), ("cancelled", False)):
            with self.subTest(c):
                self.assertEqual(land.sweep_finished({"steps": [{"name": "Land what is green", "conclusion": c}]}),
                                 want)



class SweepEndsOnItsOwnCommit(unittest.TestCase):
    """c11-rearm-fix (robot runs 50261980639 .. 50292322956): a sweep that rebased a waiting branch and landed nothing
    left the job on that branch, so land.yml's next step ran the branch's older land.py ("unknown command rearm").
    Real git in a temp folder (seconds): after the sweep, the work tree holds main's scripts/ci/land.py again."""

    def g(self, *a, cwd=None):
        import subprocess
        r = subprocess.run(["git", *a], cwd=cwd or self.work, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.strip()

    def put(self, path, text, msg):
        full = os.path.join(self.work, path)
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        self.g("add", path)
        self.g("commit", "--quiet", "-m", msg)
        return self.g("rev-parse", "HEAD")

    def setUp(self):
        import shutil
        import tempfile
        root = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, root, True)
        ident = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.com", "GIT_COMMITTER_NAME": "t",
                 "GIT_COMMITTER_EMAIL": "t@example.com", "GIT_CONFIG_NOSYSTEM": "1", "RUNNER_TEMP": root,
                 "GITHUB_RUN_ID": "99", "HOME": root}
        env = mock.patch.dict(os.environ, ident)
        env.start()
        self.addCleanup(env.stop)
        os.environ.pop("GITHUB_STEP_SUMMARY", None)
        os.environ.pop("REARM_RUN", None)
        origin, self.work = os.path.join(root, "origin.git"), os.path.join(root, "work")
        self.g("init", "--quiet", "--bare", origin, cwd=root)
        self.g("init", "--quiet", self.work, cwd=root)
        self.g("config", "core.autocrlf", "false")
        self.g("remote", "add", "origin", origin)
        self.base = self.put("scripts/ci/land.py", "OLD robot: no rearm\n", "base")
        self.g("push", "--quiet", "origin", "HEAD:refs/heads/main")
        cwd = os.getcwd()
        os.chdir(self.work)
        self.addCleanup(os.chdir, cwd)

    def sweep_with(self, branch_head):
        """main gets the NEW land.py; the waiting branch (made earlier, off the old main) is rebased, not landed."""
        self.g("checkout", "--quiet", "--detach", self.base)
        self.main = self.put("scripts/ci/land.py", "NEW robot: has rearm\n", "main: new robot")
        self.g("push", "--quiet", "origin", "HEAD:refs/heads/main")
        self.g("push", "--quiet", "origin", f"{branch_head}:refs/heads/land/x")
        self.g("checkout", "--quiet", "--detach", self.main)  # what actions/checkout (ref: main) leaves
        st = _st("land/x", "rebase", 10, head=branch_head)
        with mock.patch.object(land, "state", lambda *a, **k: st), \
                mock.patch.object(land, "write_summary", lambda *a, **k: None), \
                mock.patch.object(land, "api", lambda *a, **k: {"workflow_runs": []}), \
                mock.patch.object(land, "dispatch", mock.Mock()):
            land.sweep()
        with open(os.path.join(self.work, "scripts", "ci", "land.py"), encoding="utf-8") as f:
            return st, f.read()

    def test_a_conflict_leaves_main_checked_out(self):
        self.g("checkout", "--quiet", "--detach", self.base)
        head = self.put("scripts/ci/land.py", "BRANCH robot: older edit\n", "branch edits the robot")
        st, text = self.sweep_with(head)
        self.assertTrue(st.get("conflict"))
        self.assertEqual(text, "NEW robot: has rearm\n")
        self.assertEqual(self.g("rev-parse", "HEAD"), self.main)

    def test_a_clean_rebase_that_did_not_land_leaves_main_checked_out(self):
        self.g("checkout", "--quiet", "--detach", self.base)
        head = self.put("docs/note.md", "x\n", "branch adds a note")
        st, text = self.sweep_with(head)
        self.assertFalse(st.get("conflict") or st.get("landed"))
        moved = self.g("ls-remote", "origin", "refs/heads/land/x")[:40]
        self.assertNotEqual(moved, head)  # it really was rebased and pushed
        self.assertEqual(self.g("rev-parse", "refs/remotes/origin/main"), self.main)  # and nothing landed
        self.assertEqual(text, "NEW robot: has rearm\n")
        self.assertEqual(self.g("rev-parse", "HEAD"), self.main)


class RearmWorkflows(unittest.TestCase):
    """landing-train D (tasks 6.4 and 6.5): land.yml arms its next sweep; land-rearm.yml sleeps, then starts it."""

    def read(self, name):
        with open(os.path.join(WF, name), encoding="utf-8") as f:
            return f.read()

    def test_ci_yml_runs_the_landing_train_tests_each_on_its_own_line(self):
        # landing-train E (decided fix, 18 Dec 2026): the cancel command's tests run in CI, each file on its own
        # line (a line joined with "&&" hides the second file when the first is red)
        lines = [ln.strip() for ln in self.read("ci.yml").splitlines()]
        for f in ("test_sweep_gaps.py", "test_cancel_run.py"):
            self.assertTrue(f"python3 -m unittest discover -s scripts/ci -p '{f}'" in lines, f"ci.yml does not run {f}")
            self.assertFalse([ln for ln in lines if f in ln and "&&" in ln], f)

    def test_land_yml_can_read_its_runs_annotations(self):
        # part 10 review fix 4: unfinished_before reads earlier runs' UNREAD_MARK warnings through the check-runs
        # annotations API, which a GITHUB_TOKEN reads only with "checks: read" (without it every read is refused and
        # an unreadable branch would wake the robot for ever)
        import yaml
        perms = yaml.safe_load(self.read("land.yml"))["permissions"]
        self.assertEqual(perms.get("checks"), "read")
        self.assertEqual((perms.get("contents"), perms.get("actions")), ("write", "write"))

    def test_land_yml_arms_its_next_sweep(self):
        import yaml
        t = self.read("land.yml")
        for s in ("Arm the next sweep (land-train D)", "always() && inputs.dry != 'true'",
                  "python3 scripts/ci/land.py rearm", "REARM_RUN: ${{ inputs.rearm_run }}", "group: land",
                  "cancel-in-progress: false", "timeout-minutes: 30"):
            self.assertIn(s, t)
        self.assertNotIn("REARM_UNFINISHED", t)
        self.assertNotIn("unfinished", t)
        # c11-rearm-fix: every step after the sweep that runs scripts/ci/*.py first checks out the robot's own commit
        # (noted right after actions/checkout), and none of them soft-fails ("unknown command rearm" was hidden)
        steps = yaml.safe_load(t)["jobs"]["land"]["steps"]
        names = [st.get("name") for st in steps]
        self.assertEqual(names.index("Note the robot's own commit"), 1)
        self.assertIn("ROBOT_SHA=$(git rev-parse HEAD)", steps[1]["run"])
        after = steps[names.index("Land what is green") + 1:]
        self.assertTrue(after)
        for st in after:
            if "scripts/ci/" in st.get("run", ""):
                first = st["run"].strip().splitlines()[0]
                self.assertEqual(first, 'git checkout --quiet --force --detach "$ROBOT_SHA"', st.get("name"))
                self.assertNotIn("continue-on-error", st, st.get("name"))
        doc = yaml.safe_load(t)
        on = doc.get("on", doc.get(True))
        self.assertIn("rearm_run", on["workflow_dispatch"]["inputs"])
        self.assertEqual(set(on), {"push", "workflow_run", "schedule", "workflow_dispatch"})
        self.assertNotIn("paths", on["push"])

    def test_land_rearm_yml_sleeps_then_starts_the_robot(self):
        import yaml
        t = self.read("land-rearm.yml")
        for s in ("group: land-rearm", "cancel-in-progress: true", "timeout-minutes: 40",
                  "gh workflow run land.yml --ref main -f rearm_run=", "actions: write",
                  "if: github.event_name == 'workflow_dispatch'", "Land robot re-arm (pause file changed)"):
            self.assertIn(s, t)
        self.assertNotIn("unfinished", t)
        doc = yaml.safe_load(t)
        on = doc.get("on", doc.get(True))
        self.assertEqual(on["push"]["branches"], ["main"])
        self.assertEqual(on["push"]["paths"], ["docs/LAND-PAUSED.md"])
        self.assertEqual(set(on["workflow_dispatch"]["inputs"]), {"armed_by", "sleep_minutes"})
        self.assertEqual(land.PAUSE_FILE, "docs/LAND-PAUSED.md")

    # Task 6.5 answer: armed_by is optional with default "" (a run with no input = the pause file was removed), so the
    # family guard above passes as it is and a landed pause-file change starts land-rearm.yml with no inputs.
    def test_land_rearm_armed_by_is_optional_and_empty_means_pause_file_removed(self):
        import yaml
        doc = yaml.safe_load(self.read("land-rearm.yml"))
        on = doc.get("on", doc.get(True))
        armed_by = on["workflow_dispatch"]["inputs"]["armed_by"]
        self.assertFalse(armed_by.get("required"))
        self.assertEqual(armed_by.get("default"), "")
        w = [w for w in land.push_on_main_workflows(WF) if w["file"] == "land-rearm.yml"]
        self.assertEqual(len(w), 1)
        self.assertEqual(w[0]["required_inputs"], [])
        out = land.followups([land.PAUSE_FILE], "a" * 40, "b" * 40, WF)
        self.assertIn(("land-rearm.yml", {}), out)

    def _run_start_step(self, armed_by):
        """Runs the step "Start the landing robot" with a fake gh; returns (log, summary, gh calls)."""
        import shutil
        import subprocess
        import tempfile
        import yaml
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash")
        doc = yaml.safe_load(self.read("land-rearm.yml"))
        step = [s for s in doc["jobs"]["rearm"]["steps"] if s["name"] == "Start the landing robot"][0]
        self.assertEqual(step["env"]["ARMED_BY"], "${{ inputs.armed_by }}")
        tmp = tempfile.mkdtemp()
        fake = os.path.join(tmp, "gh")
        with open(fake, "w", newline="\n") as f:
            f.write('#!/bin/sh\necho "gh $*" >> "$GH_CALLS"\n')
        os.chmod(fake, 0o755)
        env = dict(os.environ, ARMED_BY=armed_by, GITHUB_RUN_ID="777", PATH=tmp + os.pathsep + os.environ["PATH"],
                   GITHUB_STEP_SUMMARY=os.path.join(tmp, "summary.md"), GH_CALLS=os.path.join(tmp, "calls.txt"))
        p = subprocess.run([bash, "-e", "-c", step["run"]], env=env, capture_output=True, text=True, timeout=30)
        self.assertEqual(p.returncode, 0, p.stderr)

        def text(name):
            path = os.path.join(tmp, name)
            return open(path, encoding="utf-8").read() if os.path.exists(path) else ""
        return p.stdout, text("summary.md"), text("calls.txt")

    def test_land_rearm_empty_armed_by_reads_pause_file_removed(self):
        log, summary, calls = self._run_start_step("")
        self.assertIn("pause file removed", log)
        self.assertIn("pause file removed", summary)
        self.assertNotIn("armed by run", log + summary)
        self.assertIn("gh workflow run land.yml --ref main -f rearm_run=777", calls)

    def test_land_rearm_given_armed_by_names_the_arming_run(self):
        log, summary, calls = self._run_start_step("123")
        self.assertIn("armed by run 123", log)
        self.assertIn("armed by run 123", summary)
        self.assertNotIn("pause file removed", log + summary)
        self.assertIn("gh workflow run land.yml --ref main -f rearm_run=777", calls)


def _rec(run_id, attempt, who="owner", why="wrong key, pushing a fix", login="aucksy"):
    return {"body": f"Robot record: cancelled run {run_id} attempt {attempt}\nWho: {who}\nWhy: {why}\n"
                    "Workflow: .github/workflows/qa-device.yml\nBranch: land/x", "user": {"login": login}}


class NamedCancel(unittest.TestCase):
    """landing-train E (tasks 7.2, 7.3): a run cancelled with cancel_run.py waits; an unnamed cancel restarts once."""

    def item(self):
        return land.phone_items(PLAN_AC, K)[0]

    def cancelled(self, run_id, created):
        return {"id": run_id, "display_title": self.item()["title"], "status": "completed", "conclusion": "cancelled",
                "created_at": created, "run_attempt": 1}

    def test_record_in_finds_the_record_of_the_run_and_attempt(self):
        comments = [{"body": "a person's note"}, _rec(4, 1, "owner", "older"), _rec(5, 1)]
        self.assertEqual(land.record_in(comments, 5, 1), ("owner", "wrong key, pushing a fix"))

    def test_record_in_a_record_for_another_attempt_is_not_this_cancel(self):
        self.assertIsNone(land.record_in([_rec(5, 1)], 5, 2))
        self.assertIsNone(land.record_in([{"body": "x Robot record: cancelled run 5 attempt 1"}], 5, 1))
        self.assertIsNone(land.record_in([_rec(55, 1)], 5, 1))

    def test_record_in_a_record_from_anyone_else_is_ignored(self):
        # part 10 review fix 3: only github-actions[bot] (cancel_run.py in a workflow) or aucksy (his laptop) may name
        # a cancel; anyone who can comment on a commit could otherwise stop the robot re-starting a phone run
        self.assertIsNone(land.record_in([_rec(5, 1, login="someone-else")], 5, 1))
        self.assertIsNone(land.record_in([{"body": _rec(5, 1)["body"]}], 5, 1))
        self.assertEqual(land.record_in([_rec(5, 1, "x", "y", login="someone-else"), _rec(5, 1)], 5, 1),
                         ("owner", "wrong key, pushing a fix"))

    def test_record_in_still_works_for_the_bot_and_the_owner(self):
        self.assertEqual(land.record_in([_rec(5, 1, login="github-actions[bot]")], 5, 1), ("owner", "wrong key, pushing a fix"))
        self.assertEqual(land.record_in([_rec(5, 1, login="aucksy")], 5, 1), ("owner", "wrong key, pushing a fix"))

    def test_cancel_record_reads_the_commit_comments_and_a_network_error_is_none(self):
        import urllib.error
        run = {"id": 5, "run_attempt": 1, "head_sha": "s" * 40}
        seen = []

        def fake_api(path, *a, **k):
            seen.append(path)
            return [_rec(5, 1)]
        with mock.patch.object(land, "api", fake_api):
            self.assertEqual(land.cancel_record(run), ("owner", "wrong key, pushing a fix"))
        self.assertEqual(seen, [f"/repos/{land.REPO}/commits/{'s' * 40}/comments?per_page=100"])

        def down(*a, **k):
            raise urllib.error.URLError("no network")
        with mock.patch.object(land, "api", down):
            self.assertIsNone(land.cancel_record(run))

    def test_a_named_cancel_waits(self):
        r = self.cancelled(5, "2026-12-18T10:00:00Z")
        self.assertEqual(land.item_result(self.item(), [r], (), {5: ("owner", "x")}), ("cancelled", r))

    def test_an_unnamed_cancel_restarts_once_then_is_red(self):
        older, newer = self.cancelled(4, "2026-12-18T09:00:00Z"), self.cancelled(5, "2026-12-18T10:00:00Z")
        self.assertEqual(land.item_result(self.item(), [newer]), ("retry", newer))
        self.assertEqual(land.item_result(self.item(), [older, newer], (), {}), ("fail", newer))

    def test_a_named_cancel_beside_an_older_unnamed_one_waits(self):
        older, newer = self.cancelled(4, "2026-12-18T09:00:00Z"), self.cancelled(5, "2026-12-18T10:00:00Z")
        self.assertEqual(land.item_result(self.item(), [older, newer], (), {5: ("owner", "x")}), ("cancelled", newer))

    def test_named_runs_do_not_count_toward_cancelled_twice(self):
        older, newer = self.cancelled(4, "2026-12-18T09:00:00Z"), self.cancelled(5, "2026-12-18T10:00:00Z")
        self.assertEqual(land.item_result(self.item(), [older, newer], (), {4: ("owner", "x")}), ("retry", newer))

    def test_a_failed_job_wins_over_a_record(self):
        r = self.cancelled(5, "2026-12-18T10:00:00Z")
        self.assertEqual(land.item_result(self.item(), [r], {5}, {5: ("owner", "x")}), ("fail", r))

    def test_a_named_cancel_is_a_wait_for_the_verdict(self):
        self.assertEqual(land.phones_verdict({"a": ("cancelled", {"id": 5}), "b": ("pass", {"id": 6})}), "wait")
        self.assertEqual(land.phones_verdict({"a": ("cancelled", {"id": 5}), "b": ("fail", {"id": 6})}), "fail")

    def test_phones_state_names_only_this_keys_cancels_with_no_failed_job(self):
        it, owner = land.phone_items(PLAN_AC, K)
        named_run = self.cancelled(5, "2026-12-18T10:00:00Z")
        red_run = {**self.cancelled(3, "2026-12-18T08:00:00Z"), "display_title": owner["title"]}
        other_key = {**self.cancelled(2, "2026-12-18T07:00:00Z"), "display_title": "Device QA [land ffffffffffff]"}
        runs = [named_run, red_run, other_key]
        asked = []

        def fake_git(*a, **k):
            if "merge-base" in a:
                return "m" * 40
            if "--name-only" in a:
                return "apps/mobile/src/app/settings/about.tsx"
            return ""

        def record(run):
            asked.append(run["id"])
            return ("owner", "testing") if run["id"] in (5, 3, 2) else None
        with mock.patch.object(land, "git", fake_git), \
                mock.patch.object(land, "phone_plan", lambda *a, **k: PLAN_AC), \
                mock.patch.object(land, "change_key", lambda *a, **k: K), \
                mock.patch.object(land, "branch_runs", lambda b, wf, alone=False: runs if wf == it["workflow"] else []), \
                mock.patch.object(land, "workflow_runs", lambda wf: []), \
                mock.patch.object(land, "failed_jobs", lambda rid: ["canary"] if rid == 3 else []), \
                mock.patch.object(land, "cancel_record", record):
            ph = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual(ph["named"], {5: ("owner", "testing")})
        self.assertNotIn(3, asked)
        self.assertNotIn(2, asked)
        self.assertEqual(ph["results"][it["id"]], ("cancelled", named_run))
        self.assertEqual(ph["results"][owner["id"]], ("fail", red_run))
        self.assertEqual(ph["verdict"], "fail")

    def ph(self, res, run, named=None):
        return {"key": K, "items": [{"id": "a"}], "results": {"a": (res, run)}, "named": named or {}}

    def test_the_named_line_says_who_why_and_how_to_start_it_again(self):
        line = land.phone_line(self.ph("cancelled", {"id": 5, "conclusion": "cancelled"},
                                       {5: ("owner", "wrong key, pushing a fix")}))
        self.assertIn("a: cancelled by owner: wrong key, pushing a fix. It starts again after a new push, or re-run "
                      "it: gh run rerun 5", line)

    def test_an_unnamed_cancel_says_no_name_was_given(self):
        self.assertIn("a retry (run 5) cancelled with no name given",
                      land.phone_line(self.ph("retry", {"id": 5, "conclusion": "cancelled"})))
        self.assertIn("a fail (run 5) cancelled with no name given",
                      land.phone_line(self.ph("fail", {"id": 5, "conclusion": "cancelled"})))

    def test_a_run_its_red_canary_stopped_says_so_and_is_red(self):
        # decided fix (18 Dec 2026): qa-device.yml's "A red canary stops the round" cancels its own run; the run has
        # a failed canary job, so it is red and never "cancelled with no name given"
        ph = {**self.ph("fail", {"id": 5, "conclusion": "cancelled"}), "canary": {5}}
        line = land.phone_line(ph)
        self.assertIn("a fail (run 5) stopped by its red canary", line)
        self.assertNotIn("no name given", line)

    def test_a_real_nameless_cancel_keeps_the_old_words_when_another_run_had_a_red_canary(self):
        ph = {**self.ph("retry", {"id": 5, "conclusion": "cancelled"}), "canary": {6}}
        line = land.phone_line(ph)
        self.assertIn("a retry (run 5) cancelled with no name given", line)
        self.assertNotIn("red canary", line)

    def test_phones_state_finds_the_red_canary_from_the_runs_jobs(self):
        it, owner = land.phone_items(PLAN_AC, K)
        canary_run = self.cancelled(3, "2026-12-18T08:00:00Z")
        other_red = {**self.cancelled(4, "2026-12-18T09:00:00Z"), "display_title": owner["title"]}
        nameless = {**self.cancelled(5, "2026-12-18T10:00:00Z"), "display_title": owner["title"]}
        runs = [canary_run, other_red, nameless]
        jobs = {3: ["device-qa (0-canary)"], 4: ["device-qa (2-uat)"]}

        def fake_git(*a, **k):
            if "merge-base" in a:
                return "m" * 40
            if "--name-only" in a:
                return "apps/mobile/src/app/settings/about.tsx"
            return ""
        with mock.patch.object(land, "git", fake_git), \
                mock.patch.object(land, "phone_plan", lambda *a, **k: PLAN_AC), \
                mock.patch.object(land, "change_key", lambda *a, **k: K), \
                mock.patch.object(land, "branch_runs", lambda b, wf, alone=False: runs if wf == it["workflow"] else []), \
                mock.patch.object(land, "workflow_runs", lambda wf: []), \
                mock.patch.object(land, "failed_jobs", lambda rid: jobs.get(rid, [])), \
                mock.patch.object(land, "cancel_record", lambda run: None):
            ph = land.phones_state("land/x", "h" * 40, "m" * 40)
        self.assertEqual(ph["canary"], {3})
        self.assertEqual(ph["results"][it["id"]], ("fail", canary_run))
        self.assertEqual(ph["results"][owner["id"]], ("fail", other_red))
        self.assertEqual(ph["verdict"], "fail")
        line = land.phone_line(ph)
        self.assertIn(f"{it['id']} fail (run 3) stopped by its red canary", line)
        self.assertIn(f"{owner['id']} fail (run 4) cancelled with no name given", line)

    def test_a_red_run_has_no_cancel_words(self):
        line = land.phone_line(self.ph("fail", {"id": 5, "conclusion": "failure"}))
        self.assertIn("a fail (run 5)", line)
        self.assertNotIn("cancelled", line)

    def test_start_phones_never_restarts_a_named_cancel(self):
        disp, lines = mock.Mock(), []
        st = {"branch": "land/x", "phones": {"stale": [], "named": {5: ("owner", "x")},
                                             "results": {"a": ("cancelled", {"id": 5, "conclusion": "cancelled"})},
                                             "items": [{"id": "a", "workflow": "qa-device.yml", "inputs": {},
                                                        "title": "t"}]}}
        with mock.patch.object(land, "dispatch", disp), mock.patch.object(land, "journeys_busy", lambda: False):
            land.start_phones(st, lines, {"journeys": False})
        disp.assert_not_called()


class RobotCommitKeepsTheTipLines(unittest.TestCase):
    """22 Dec 2026: the robot's "lock ids follow the rebase" commit became the tip of a panel-only branch, hid its
    "Phones-skip:" line, and 6 phone and iPhone runs started that nobody needed."""

    def test_the_skip_line_survives_the_robots_commit_twice(self):
        import json
        import subprocess
        import tempfile
        here = os.getcwd()
        with tempfile.TemporaryDirectory() as d:
            os.chdir(d)
            try:
                def g(*a):
                    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], check=True,
                                          capture_output=True, text=True).stdout.strip()

                def commit(name, text, msg):
                    os.makedirs(os.path.dirname(name) or ".", exist_ok=True)
                    with open(name, "w", encoding="utf-8", newline="\n") as f:
                        f.write(text)
                    g("add", name)
                    g("commit", "-qm", msg)
                    return g("rev-parse", "HEAD")

                g("init", "-q")
                g("config", "user.name", "t")
                g("config", "user.email", "t@t")
                base = commit("a.txt", "a", "base")
                fix = commit("panel.txt", "b", "R-1 the fix")
                head = commit(land.FAULT_LOG, json.dumps({"id": "TF-1", "lock": fix[:9]}) + "\n",
                              "R-1 the log\n\nPhones-skip: only the gym panel changes\n")
                for name in ("m1.txt", "m2.txt"):  # main moves twice, so the robot rebases twice
                    g("checkout", "-q", base)
                    onto = commit(name, "m", "main moved")
                    g("checkout", "-q", head)
                    g("rebase", "-q", "--onto", onto, base)
                    new = land.follow_rebase(base, head, g("rev-parse", "HEAD"), onto)
                    tip = g("log", "-1", "--format=%B", new)
                    self.assertTrue(tip.startswith("Land robot: the fault log's lock ids follow"), tip)
                    self.assertEqual(land.PHONES_SKIP_RE.search(tip).group(1), "only the gym panel changes")
                    base, head = onto, new
            finally:
                os.chdir(here)


if __name__ == "__main__":
    unittest.main()
