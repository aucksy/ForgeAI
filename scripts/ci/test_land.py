#!/usr/bin/env python3
"""Self-tests for scripts/ci/land.py (R-929, the landing robot). No network: made-up runs, files and diffs, plus the
real .github/workflows folder for the family guard.

Run: python3 -m unittest discover -s scripts/ci -p 'test_land.py'   (ci.yml and land.yml run it)
"""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import land  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
WF = os.path.join(ROOT, ".github", "workflows")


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

if __name__ == "__main__":
    unittest.main()
