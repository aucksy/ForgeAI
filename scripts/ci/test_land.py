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

    def test_red_wins_on_the_land_branch(self):
        self.assertEqual(land.verdict([run(conclusion="failure"), run()], red_wins=True), "fail")
        self.assertEqual(land.verdict([run(conclusion="cancelled"), run()], red_wins=True), "pass")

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
        self.assertFalse(land.is_release_branch("land/releases-x"))


class Refusals(unittest.TestCase):
    def test_workflow_permission_refusal_asks_for_a_hand_landing(self):
        why = ("! [remote rejected] c4a3 -> main (refusing to allow a GitHub App to create or update workflow "
               "`.github/workflows/land.yml` without `workflows` permission)")
        self.assertIn("NEEDS A HAND LANDING", land.refused_text("land/x", "c" * 40, why))

    def test_other_refusal_is_main_moved(self):
        self.assertIn("main moved", land.refused_text("land/x", "c" * 40, "! [rejected] (fetch first)"))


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


class WakeUp(unittest.TestCase):
    """A CI run the robot started itself sends no 'finished' event, so CI's last job on land/ wakes the robot."""

    def test_ci_wakes_the_robot_on_land_branches(self):
        import yaml
        with open(os.path.join(WF, "ci.yml"), encoding="utf-8") as f:
            ci = yaml.safe_load(f)
        job = ci["jobs"]["land-next"]
        self.assertIn("refs/heads/land/", job["if"])
        self.assertIn("always()", job["if"])
        others = set(ci["jobs"]) - {"land-next", "scope", "inherit"}
        self.assertEqual(set(job["needs"]), others, "the wake-up must wait for every check job")
        self.assertIn("gh workflow run land.yml", job["steps"][0]["run"])
        with open(os.path.join(WF, "land.yml"), encoding="utf-8") as f:
            ly = yaml.safe_load(f)
        self.assertIn("after_run", land._on(ly)["workflow_dispatch"]["inputs"])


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


if __name__ == "__main__":
    unittest.main()
