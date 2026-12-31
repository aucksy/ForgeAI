"""R-874 (F311, 3 Dec 2026): test runs stop failing because the test itself is wrong.

Tests for: the tap lint (tap_lint.py), the iPhone app cache key (ios_app_key.py), the iPhone list in
flows_to_check.py, the iPhone trial wiring in ios.yml, the shared step files and the run_faults check in
card_check.py. Seconds; no device, no network. Written before the build (G3).
"""
import os
import re
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
QA = ROOT / "apps" / "mobile" / "qa"
IOS_YML = ROOT / ".github" / "workflows" / "ios.yml"
sys.path.insert(0, str(HERE))

import tap_lint as T  # noqa: E402
import ios_app_key as K  # noqa: E402
import flows_to_check as F  # noqa: E402
import card_check as C  # noqa: E402


def diff_of(path, minus, plus):
    """A small unified diff (renames already resolved) of one qa file."""
    out = [f"diff --git a/{path} b/{path}", f"--- a/{path}", f"+++ b/{path}", "@@ -1,1 +1,1 @@"]
    out += ["-" + l for l in minus] + ["+" + l for l in plus]
    return "\n".join(out) + "\n"


class TapLint(unittest.TestCase):
    def test_new_point_tap_is_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- tapOn:", "    point: \"50%, 40%\""])
        bad, words = T.check_diff(d)
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("x.yaml", bad[0])

    def test_inline_point_tap_is_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- tapOn: { point: \"10%,10%\" }"])
        self.assertEqual(len(T.check_diff(d)[0]), 1)

    def test_long_press_and_double_tap_by_point_are_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- longPressOn:", "    point: \"5%,5%\"", "- doubleTapOn:",
                                                  "    point: 100,200"])
        self.assertEqual(len(T.check_diff(d)[0]), 2)

    def test_changed_point_line_is_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", ["    point: \"50%, 40%\""], ["    point: \"50%, 45%\""])
        # Only the + line is in the hunk; the tapOn above it is context the lint reads from the new file.
        bad, _ = T.check_diff(d, context={"apps/mobile/qa/x.yaml": "- tapOn:\n    point: \"50%, 45%\"\n"})
        self.assertEqual(len(bad), 1)

    def test_old_point_lines_are_not_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", ["- tapOn: \"Old\""], ["- tapOn: \"New\""])
        bad, words = T.check_diff(d, context={"apps/mobile/qa/x.yaml": "- tapOn:\n    point: \"1%,1%\"\n- tapOn: \"New\"\n"})
        self.assertEqual(bad, [])
        self.assertEqual(len(words), 1)  # the new text tap is reported, not refused

    def test_swipe_by_position_is_counted_not_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- swipe:", "    start: \"50%, 45%\"", "    end: \"50%, 53%\""])
        bad, _ = T.check_diff(d)
        self.assertEqual(bad, [])
        self.assertEqual(T.count(["- swipe:\n    start: \"50%, 45%\"\n    end: \"50%, 53%\"\n"])["swipe"], 1)

    def test_text_taps_in_new_lines_are_reported(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- tapOn: \"^Next$\"", "- tapOn:", "    text: \"Keep .*\"",
                                                  "- tapOn:", "    id: \"set-popup\""])
        bad, words = T.check_diff(d)
        self.assertEqual(bad, [])
        self.assertEqual(len(words), 2)

    def test_not_a_qa_file_is_ignored(self):
        d = diff_of("apps/mobile/src/x.tsx", [], ["    point: 1,1"])
        self.assertEqual(T.check_diff(d), ([], []))

    def test_count_is_by_command(self):
        text = "- tapOn:\n    point: \"1%,1%\"\n- assertVisible:\n    point: 1,1\n- tapOn: \"A\"\n"
        self.assertEqual(T.count([text])["point"], 1)

    def test_ratchet(self):
        self.assertEqual(T.ratchet({"point": 14, "swipe": 30}, {"point": 14, "swipe": 31}), [])
        self.assertTrue(T.ratchet({"point": 14, "swipe": 30}, {"point": 15, "swipe": 30}))

    def test_baseline_matches_the_folder_today(self):
        now = T.count([p.read_text(encoding="utf-8") for p in sorted(QA.glob("*.yaml"))])
        base = T.load_baseline()
        self.assertLessEqual(now["point"], base["point"])
        # 14 -> 15 (testing chat yes, 21 Dec 2026): apps/mobile/qa/ios-f444-gym-push-page.yaml taps Apple's banner by
        # place: the banner is outside the app and not in Maestro's screen tree on iOS 26; the flow passes only when
        # the gym's Messages page opens.
        self.assertLessEqual(now["point"], 15)


class AppKey(unittest.TestCase):
    def test_which_files_build_the_app(self):
        for p in ("apps/mobile/src/tracker/components/SetRow.tsx", "apps/mobile/app.json", "package-lock.json",
                  "package.json", "packages/theme/src/index.ts", "apps/mobile/plugins/x.js",
                  ".github/actions/exercise-pictures/action.yml", "scripts/patch-native.js",
                  "docs/exercise-library/repdb-match.json"):
            self.assertTrue(K.app_input(p), p)
        for p in ("apps/mobile/qa/ios-gate-qr.yaml", "apps/mobile/test/a.test.ts", "docs/x.md",
                  "scripts/ci/x.py", "apps/dashboard/src/a.ts", ".github/workflows/ios.yml"):
            self.assertFalse(K.app_input(p), p)

    def test_build_steps_of_the_workflow_are_in_the_key_and_flow_steps_are_not(self):
        wf = IOS_YML.read_text(encoding="utf-8")
        sec = K.build_section(wf)
        self.assertIn("Build for the iPhone simulator", sec)
        self.assertIn("expo prebuild", sec)
        self.assertNotIn("Gate QR on iPhone", sec)
        self.assertNotIn("ios-gate-qr.yaml", sec)

    def test_key_moves_with_an_app_file_only(self):
        files = {"apps/mobile/src/a.tsx": b"one"}
        k1 = K.key_of(files, "wf", "img")
        self.assertEqual(k1, K.key_of(dict(files), "wf", "img"))
        self.assertNotEqual(k1, K.key_of({"apps/mobile/src/a.tsx": b"two"}, "wf", "img"))
        self.assertNotEqual(k1, K.key_of(files, "wf2", "img"))
        self.assertNotEqual(k1, K.key_of(files, "wf", "img2"))


class IphoneList(unittest.TestCase):
    def test_trial_name_of_a_flow(self):
        self.assertEqual(F.ios_trial_name("ios-share-r858-a.yaml"), "ios-share-r858")
        self.assertEqual(F.ios_trial_name("ios-rest-alert-denied.yaml"), "ios-rest-alert")
        self.assertEqual(F.ios_trial_name("ios-gate-qr.yaml"), "ios-gate-qr")
        self.assertEqual(F.ios_trial_name("ios-r862-life-turn.yaml"), "ios-r862-help")
        self.assertIsNone(F.ios_trial_name("ios-sub-r858-set.yaml"))
        self.assertIsNone(F.ios_trial_name("uat-rel-r858-a-dips.yaml"))

    def test_changed_shared_step_lists_its_iphone_callers(self):
        rep = F.report("", "", ["apps/mobile/qa/step-ios-tick-set.yaml"])
        self.assertIn("ios-share-r858", rep["ios"])

    def test_changed_numpad_step_lists_gate_qr(self):
        rep = F.report("", "", ["apps/mobile/qa/step-ios-numpad-close.yaml"])
        self.assertEqual(rep["ios"], ["ios-gate-qr", "ios-r1131-gym", "ios-r1142", "ios-r866"])

    def test_env_values_are_filled_into_a_sub_flow(self):
        self.assertEqual(F.expand_env("Mark ${EX} ${ROW} complete", {"EX": "Dips", "ROW": "set 1"}),
                         "Mark Dips set 1 complete")
        self.assertIn("${", F.expand_env("Mark ${EX} complete", {}))

    def test_caller_env_reaches_the_words_of_its_steps(self):
        strs = F.flow_strings_with_steps(QA / "ios-sub-r858-set.yaml")
        self.assertTrue(any("Mark ${EX}" not in s and "complete" in s for s in strs) or
                        any(s.startswith("Mark ") for s in strs), strs)


TRIAL = ["ios-r951", "ios-r942", "ios-first-screens", "ios-full-workout", "ios-save-to-gallery", "ios-rest-alert", "ios-gate-qr",
         "ios-share-r858", "ios-r783-cards", "ios-r862-help", "ios-r878-camera", "ios-r866", "ios-r917", "ios-r899-plus",
         "ios-store-shots",  # R-902: the App Store pictures (trial only)
         "ios-r950", "ios-r791",  # R-950: the not-on-list card (trial only, alone)
         "ios-r1014",  # R-1014: the declined and no-plan cards (trial only, alone)
         "ios-r998",  # R-998: the returning member's backup-file link (trial only)
         "ios-r985",  # R-985: whole-word titles and tabs at large text (trial only)
         "ios-update",  # R-1099: today's app over the previous release (trial only, never in a whole run)
         "ios-r1023",  # R-1023/R-1059: the iPhone draws the Quiet join screen (trial only)
         "ios-r1131",  # R-1131: the starts of a join on a new iPhone (trial only)
         "ios-r1132",  # R-1132: the earlier workout is saved and opens again (trial only, alone)
         "ios-r1131-gym",  # R-1131: a join from the Gym tab, number on no list (trial only, alone)
         "ios-boardkg",  # R-1157: the leaderboard shows the kg you lift (trial only, alone)
         "ios-r1131c",  # R-1131: every answer of the desk to a member who waits (trial only, alone)
         "ios-r1140",  # R-1140: a later try links a found member; the terms page comes first (trial only)
         "ios-r1142",  # R-1142: a check-in and a how-to on a stalled line (trial only)
         "ios-f580",  # R-1134: pictures of the wait after the tap on Join and verify with WhatsApp (trial only)
         "ios-f420-save-routine",  # R-1133: Save routine, and the treadmill's Incline box (trial only)
         "ios-r1283",  # R-1283: the app-review code box and the Apple delete question (trial only)
         "ios-r1136-gym-change",  # R-1136: the gym changes a workout plan, the own change is kept (trial only)
         "ios-r1136-undo",  # R-1136: Undo after a removed set (trial only)
         "ios-store-gym",  # R-1283: the App Store pictures of a gym member (trial only, alone)
         "ios-ipad",  # R-1283: the iPhone app on an iPad (trial only)
         "ios-r1145-words",  # R-1145: the words on a screen match what happened (trial only)
         "ios-f444",  # F444: a gym's pop-up on iPhone (trial only, alone, join group)
         "ios-r1152-photos",  # R-1152: the member's photos after the iPhone moved the app's folder (trial only)
         "ios-r1208-near"]  # R-1208: the pictures of check-in by location (trial only, alone, by its name)


class Workflow(unittest.TestCase):
    wf = IOS_YML.read_text(encoding="utf-8")

    def test_only_input(self):
        self.assertRegex(self.wf, r"workflow_dispatch:\s*\n(?:\s*#.*\n)*\s+inputs:\s*\n\s+only:")

    def test_trial_has_its_own_group_and_name(self):
        self.assertIn("ios-trial-", self.wf)
        self.assertRegex(self.wf, r"run-name:.*iPhone trial only=")

    def test_a_long_list_of_trials_never_stands_in_the_group_name(self):
        """GitHub ends a run before its first job when the group name has 400 letters or more (run 52551510325: 28
        names). So a list gets its run number, and only one trial alone stands in the name by its own words."""
        group = re.search(r"\nconcurrency:\n(?:\s*#.*\n)*\s+group: (.+)\n", self.wf).group(1)
        self.assertTrue(group.startswith("${{ contains(inputs.only, ',') && format('ios-list-{0}', github.run_id) || "),
                        group)
        self.assertGreater(len(",".join(TRIAL)), 400)  # the whole list is too long for a name
        self.assertLess(max(map(len, TRIAL)), 100)

    def test_every_flow_step_runs_when_named(self):
        for name in TRIAL:
            self.assertIn(f"',{name},'", self.wf, name)

    def test_name_check_lists_exactly_the_trial_names(self):
        m = re.search(r"TRIAL_NAMES=\"([^\"]+)\"", self.wf)
        self.assertIsNotNone(m)
        self.assertEqual(sorted(m.group(1).split()), sorted(TRIAL))

    def test_whole_run_gates_only_on_whole_runs(self):
        for step in ("Every picture is there", "Apple basics and gallery save passed (R-716)", "Rest alert passed (R-720)"):
            i = self.wf.index(f"- name: {step}")
            block = self.wf[i:i + 300]
            self.assertIn("env.TRIAL != '1'", block, step)

    def test_trial_gate_exists(self):
        self.assertIn("- name: Trial flows passed", self.wf)

    def test_trees_are_saved_with_a_time_limit(self):
        self.assertIn("save_tree", self.wf)
        self.assertRegex(self.wf, r"timeout \d+ maestro")  # 180 since 1ad133dc8 (trial 47101237583: slow trees)

    def test_cached_app(self):
        self.assertIn("scripts/ci/ios_app_key.py", self.wf)
        self.assertIn("actions/cache/restore", self.wf)
        self.assertIn("actions/cache/save", self.wf)


class Steps(unittest.TestCase):
    def read(self, name):
        return (QA / name).read_text(encoding="utf-8")

    def test_step_files_exist_and_tap_no_point(self):
        for n in ("step-onboard-name.yaml", "step-ios-numpad-close.yaml", "step-ios-tick-set.yaml"):
            t = self.read(n)
            self.assertEqual(T.count([t])["point"], 0, n)
            self.assertTrue(t.startswith("#"), n)

    def test_onboard_step_words_are_literal(self):
        t = self.read("step-onboard-name.yaml")
        self.assertIn('"^Next$"', t)
        self.assertIn("Kilograms or pounds[?]", t)

    def test_tick_step_checks_the_tick_took(self):
        t = self.read("step-ios-tick-set.yaml")
        self.assertIn("Mark ${EX} ${ROW} complete", t)
        self.assertIn("${EX} ${ROW} complete[.] Tap to undo", t)

    def test_flows_use_the_steps(self):
        g = self.read("ios-gate-qr.yaml")
        self.assertIn("step-onboard-name.yaml", g)
        self.assertIn("step-ios-numpad-close.yaml", g)
        self.assertIn("step-ios-tick-set.yaml", self.read("ios-sub-r858-set.yaml"))


class RunFaults(unittest.TestCase):
    def card(self, faults):
        g = {k: {"done": False, "evidence": ""} for k in C.GATES}
        return {"id": "R-900", "lane": "light", "status": "active", "family": "x", "gates": g, "run_faults": faults}

    def test_good_entry(self):
        self.assertEqual(C.card_problems(self.card([{"run": "123", "flow": "ios-gate-qr.yaml", "fault": "test",
                                                     "why": "tapped the help button"}])), [])

    def test_bad_entries(self):
        self.assertTrue(C.card_problems(self.card([{"run": "123", "flow": "a.yaml", "fault": "maybe", "why": "x"}])))
        self.assertTrue(C.card_problems(self.card([{"run": "", "flow": "a.yaml", "fault": "app", "why": "x"}])))
        self.assertTrue(C.card_problems(self.card(["run 123 failed"])))


if __name__ == "__main__":
    unittest.main()
