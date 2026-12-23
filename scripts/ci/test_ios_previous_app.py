"""R-1099 (faster-release-check D14, task 2.8): the previous release's iPhone app for the trial ios-update. Seconds:
    python3 -m unittest discover -s scripts/ci -p 'test_ios_previous_app.py'
"""
import os
import re
import sys
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import flows_to_check as F  # noqa: E402
import ios_previous_app as P  # noqa: E402

QA = os.path.join(ROOT, "apps", "mobile", "qa")


def read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


def rel(tag, **kw):
    return {"tag_name": tag, "assets": [], **kw}


class Pick(unittest.TestCase):
    commits = {"v0.85.0": "c85", "v0.86.0": "c86", "v0.87.0": "c87"}

    def test_newest_release_when_main_still_carries_its_version(self):
        self.assertEqual(P.pick([rel("v0.86.0"), rel("v0.85.0")], self.commits, "main", "0.86.0"), ("v0.86.0", False))

    def test_the_release_commit_itself_is_never_its_own_previous(self):
        rs = [rel("v0.87.0"), rel("v0.86.0")]
        self.assertEqual(P.pick(rs, self.commits, "c87", "0.87.0"), ("v0.86.0", False))

    def test_a_newer_release_than_this_app_is_not_a_previous_one(self):
        rs = [rel("v0.87.0"), rel("v0.86.0")]
        self.assertEqual(P.pick(rs, self.commits, "old-branch", "0.86.0")[0], "v0.86.0")

    def test_drafts_prereleases_and_other_tags_do_not_count(self):
        rs = [rel("v0.87.0", draft=True), rel("v0.86.0", prerelease=True), rel("wear-v9.0.0"), rel("v0.86.0-lab"),
              rel("v0.85.0")]
        self.assertEqual(P.pick(rs, self.commits, "x", "0.90.0")[0], "v0.85.0")

    def test_versions_sort_as_numbers(self):
        self.assertEqual(P.pick([rel("v0.9.0"), rel("v0.10.0")], {}, "x", "0.11.0")[0], "v0.10.0")

    def test_a_kept_file_is_seen_only_when_its_upload_ended(self):
        name = P.asset_name("v0.86.0")
        for state, want in (("uploaded", True), ("starter", False)):
            rs = [rel("v0.86.0", assets=[{"name": name, "state": state}])]
            self.assertEqual(P.pick(rs, {}, "x", "0.86.0"), ("v0.86.0", want))

    def test_nothing_before(self):
        self.assertEqual(P.pick([rel("v0.86.0")], {}, "x", "0.85.0"), (None, False))

    def test_annotated_tags_give_their_commit(self):
        out = P.tag_commits("aaa\trefs/tags/v0.86.0\nbbb\trefs/tags/v0.86.0^{}\nccc\trefs/tags/v0.81.0\n")
        self.assertEqual(out, {"v0.86.0": "bbb", "v0.81.0": "ccc"})


class Build(unittest.TestCase):
    def test_todays_workflow_still_has_every_build_step(self):
        """The next release's tag is built from its own ios.yml: a renamed step must be renamed in STEPS too."""
        wf = yaml.safe_load(read(".github", "workflows", "ios.yml"))
        action = yaml.safe_load(read(".github", "actions", "exercise-pictures", "action.yml"))
        steps = P.build_steps(wf, action)
        self.assertEqual(list(dict.fromkeys(s["name"] for s in steps)), P.STEPS)
        last = steps[-1]
        self.assertIn("xcodebuild", last["run"])
        self.assertEqual(last["cwd"], "apps/mobile/ios")
        self.assertEqual(last["env"]["EXPO_PUBLIC_IPHONE_STOREKIT_TEST"], "1")

    def test_a_missing_step_stops(self):
        with self.assertRaises(SystemExit):
            P.build_steps({"jobs": {"build": {"steps": [{"name": P.STEPS[0], "run": "npm ci"}]}}}, {"runs": {"steps": []}})

    def test_env_lines(self):
        self.assertEqual(P.env_lines("A=1\nAPP=/x/M.app\n"), {"A": "1", "APP": "/x/M.app"})


class Trial(unittest.TestCase):
    wf = read(".github", "workflows", "ios.yml")

    def step(self, name):
        i = self.wf.index(f"      - name: {name}")
        j = re.compile(r"\n      - name: |\n  [a-z]").search(self.wf, i + 1)
        return self.wf[i:j.start()]

    def test_today_is_installed_over_the_previous_app(self):
        s = self.step("Update over the previous release on iPhone (Maestro, R-1099)")
        a = s.index('half ios-update-a-save save "$PREV_APP"')
        new = s.index('simctl install "$UDID" "$APP"')
        b = s.index('half ios-update-b-read read "$APP" 1')
        self.assertTrue(a < new < b)
        self.assertNotIn("uninstall", s[a:b])
        self.assertLess(s.index('simctl install "$UDID" "$PREV_APP"'), a)

    def test_the_second_half_keeps_the_data(self):
        with open(os.path.join(QA, "ios-update-b-read.yaml"), encoding="utf-8") as f:
            steps = list(yaml.safe_load_all(f))[1]
        self.assertEqual(steps[0], {"launchApp": {"clearState": False}})
        self.assertIn({"runFlow": "ios-sub-update-read.yaml"}, steps)

    def test_both_halves_read_the_sets_the_save_typed(self):
        with open(os.path.join(QA, "ios-share-r858-a.yaml"), encoding="utf-8") as f:
            typed = re.findall(r'REPS: "(\d+)"', f.read())
        with open(os.path.join(QA, "ios-sub-update-read.yaml"), encoding="utf-8") as f:
            seen = re.findall(r"assertVisible: 'Set \d: (\d+) reps", f.read())
        self.assertEqual(typed, seen)

    def test_the_deleted_workout_run_never_counts(self):
        s = self.step("Update over the previous release on iPhone (Maestro, R-1099)")
        self.assertRegex(s, r'if \[ "\$DROP_WORKOUT" = 1 \]; then\n\s+if \[ \$rc -eq 0 \][^\n]*\n\s+else [^\n]*; fi\n\s+exit 1')
        self.assertIn("inputs.update_without_workout && 'iPhone proof (must end red) only={0}'", self.wf)

    def test_never_in_a_whole_run(self):
        self.assertRegex(self.wf, r'trial_only = \{[^}]*"ios-update"')
        self.assertIn("ios-update-a-save.yaml", F.ios_lean_on("ios-update-b-read.yaml",
                                                              read("apps", "mobile", "qa", "ios-update-b-read.yaml")))


if __name__ == "__main__":
    unittest.main()
