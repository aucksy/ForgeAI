"""The iPhone side of a try-out round (R-1099 12a A1.4; task 1.10; TF-119, TF-120, F438 reds 3 and 5).

ios.yml can be called by qa-tryout.yml with the tried flows; its maestro wrapper then skips every flow that is neither
tried nor leaned on and runs a tried flow from the softened copy. A flow with no trial name runs in the trial-only name
`ios-tryout`, which a hand dispatch cannot name. With no tried flows nothing changes. Seconds, no network.
"""
import os
import re
import sys
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import flows_to_check as F  # noqa: E402

IOS_YML = os.path.join(ROOT, ".github", "workflows", "ios.yml")

# The 40 trial names (R-1283 added ios-r1283, ios-store-gym and ios-ipad, R-1208 added ios-r1208-near, R-1152 added ios-r1152-photos, R-1157 added ios-boardkg, R-1131 added ios-r1131, ios-r1131-gym and ios-r1131c, R-1132 ios-r1132, R-1140 ios-r1140, R-1142 ios-r1142, R-1134 ios-f580, R-1133 ios-f420-save-routine, R-1136 ios-r1136-gym-change and ios-r1136-undo, R-1145 ios-r1145-words, F444 ios-f444) test_r874_test_guards.py pins (still works).
TRIAL22 = ["ios-first-screens", "ios-full-workout", "ios-save-to-gallery", "ios-rest-alert", "ios-gate-qr",
           "ios-share-r858", "ios-r783-cards", "ios-r862-help", "ios-r878-camera", "ios-r866", "ios-r917", "ios-r942",
           "ios-r951", "ios-r899-plus", "ios-store-shots", "ios-r950", "ios-r1014", "ios-r791", "ios-r998", "ios-r985",
           "ios-r1023", "ios-r1131", "ios-r1132", "ios-r1131-gym", "ios-boardkg", "ios-r1131c", "ios-r1140", "ios-r1142", "ios-f580", "ios-f420-save-routine",
           "ios-r1136-gym-change", "ios-r1283", "ios-store-gym", "ios-ipad", "ios-r1136-undo", "ios-r1145-words", "ios-update", "ios-f444", "ios-r1152-photos", "ios-r1208-near"]


def wf_text():
    with open(IOS_YML, encoding="utf-8") as f:
        return f.read()


def on(wf):
    return wf.get("on", wf.get(True))


def step(text, name):
    i = text.index(f"- name: {name}")
    j = text.find("\n      - name:", i + 1)
    return text[i:j if j > 0 else len(text)]


class Inputs(unittest.TestCase):
    def setUp(self):
        self.text = wf_text()
        self.wf = yaml.safe_load(self.text)

    def test_workflow_call_inputs(self):
        call = on(self.wf)["workflow_call"]
        for k in ("only", "tryout_flows"):
            i = call["inputs"][k]
            self.assertEqual(i["type"], "string", k)
            self.assertFalse(i["required"], k)
            self.assertEqual(i["default"], "", k)

    def test_dispatch_only_keeps_its_meaning(self):
        self.assertIn("only", on(self.wf)["workflow_dispatch"]["inputs"])

    def test_build_and_flows_jobs_read_the_inputs(self):
        for job in ("build", "flows"):
            env = self.wf["jobs"][job]["env"]
            self.assertEqual(env["ONLY_RAW"], "${{ inputs.only || github.event.inputs.only }}", job)
            self.assertEqual(env["TRYOUT_FLOWS"], "${{ inputs.tryout_flows }}", job)

    def test_flows_job_builds_the_copy_and_the_keep_list(self):
        s = step(self.text, "Try-out copy (R-1099)")
        self.assertIn("env.TRYOUT_FLOWS != ''", s)
        self.assertIn('--out "$RUNNER_TEMP/tryout"', s)
        self.assertIn('--manifest "$OUT/tryout-manifest.json"', s)
        self.assertIn("TRYOUT_KEEP=", s)


class Wrapper(unittest.TestCase):
    def setUp(self):
        t = wf_text()
        i = t.index("cat > \"$RUNNER_TEMP/mwrap/maestro\" <<'WRAP'")
        self.wrap = t[i:t.index("WRAP\n", i + 40)]

    def test_skips_a_flow_neither_tried_nor_leaned_on(self):
        self.assertIn("try-out: skipped", self.wrap)
        self.assertIn("TRYOUT_FLOWS", self.wrap)
        self.assertIn("TRYOUT_KEEP", self.wrap)

    def test_a_tried_flow_runs_from_the_copy(self):
        self.assertIn('$RUNNER_TEMP/tryout/', self.wrap)

    def test_empty_tryout_flows_changes_nothing(self):
        # Every try-out branch sits behind a test of a non-empty TRYOUT_FLOWS.
        self.assertIn('if [ -n "${TRYOUT_FLOWS:-}" ]', self.wrap)


class LeanOn(unittest.TestCase):
    def test_needs_header(self):
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "ios-x-new.yaml")
            with open(p, "w", encoding="utf-8") as f:
                f.write("appId: com.mettleup.app\n# needs: ios-gate-qr.yaml\n---\n- launchApp\n")
            self.assertIn("ios-gate-qr.yaml", F.ios_lean_on(p))

    def test_header_must_be_exact(self):
        text = "#needs: a.yaml\n# needs: b.yml\n  # needs: c.yaml\n- tapOn: \"# needs: d.yaml\"\n# needs: e.yaml\n"
        self.assertEqual(F.ios_needs_lines(text), ["e.yaml"])

    def test_ios_needs_table(self):
        self.assertTrue(set(F.IOS_TRIAL["ios-gate-qr"]) <= set(F.ios_lean_on("ios-r783-cards.yaml", text="")))

    def test_r1060_rule(self):
        got = F.ios_lean_on("ios-r862-help.yaml", text="", with_names=["ios-gate-qr"])
        self.assertTrue(set(F.IOS_TRIAL["ios-share-r858"]) <= set(got))
        self.assertEqual(F.ios_lean_on("ios-r862-help.yaml", text=""), [])

    def test_a_flow_with_none_runs_alone(self):
        self.assertEqual(F.ios_lean_on("ios-first-screens.yaml", text=""), [])


class TrialNames(unittest.TestCase):
    def setUp(self):
        self.text = wf_text()

    def test_still_works_the_22_trial_names(self):
        self.assertEqual(sorted(F.IOS_TRIAL), sorted(TRIAL22))
        for name in TRIAL22:
            for f in F.IOS_TRIAL[name]:
                self.assertEqual(F.ios_trial_name(f), name, f)
        self.assertIsNone(F.ios_trial_name("tryout-samples/good.yaml"))

    def test_trial_names_value_holds_exactly_the_list_and_no_tryout(self):
        m = re.search(r'TRIAL_NAMES="([^"]+)"', self.text)
        names = m.group(1).split()
        self.assertEqual(len(names), 40)
        self.assertEqual(sorted(names), sorted(TRIAL22))
        self.assertNotIn("ios-tryout", names)

    def test_name_check_lets_ios_tryout_through_only_in_a_round(self):
        s = step(self.text, "Trial names (R-874)")
        self.assertIn('if [ "$n" = ios-tryout ] && [ -n "${TRYOUT_FLOWS:-}" ]; then echo "ok      $n (try-out)"; '
                      'continue; fi', s)
        self.assertIn("TRYOUT_FLOWS: ${{ inputs.tryout_flows }}", s)

    def test_ios_tryout_is_in_no_whole_run(self):
        s = step(self.text, "Check groups (R-963)")
        self.assertRegex(s, r'\("tryout", \["ios-tryout"\]\)')
        m = re.search(r"trial_only = \{([^}]*)\}", s)
        self.assertIn('"ios-tryout"', m.group(1))
        self.assertNotIn("ios-tryout", F.IOS_TRIAL)

    def test_ios_tryout_step(self):
        s = step(self.text, "Try-out flows on the big and small iPhone (R-1099)")
        self.assertIn("contains(env.MINE, ',ios-tryout,')", s)
        self.assertIn("-e TAG=big", s)
        self.assertIn("-e TAG=small", s)
        self.assertIn("gym_create_online", s)
        self.assertIn('-e CODE="$code"', s)
        self.assertIn("${CODE}", s)


class Robot(unittest.TestCase):
    def test_tell_robot_holds_the_workflow_ref_guard(self):
        wf = yaml.safe_load(wf_text())
        self.assertIn("contains(github.workflow_ref, '/.github/workflows/ios.yml", wf["jobs"]["tell-robot"]["if"])


if __name__ == "__main__":
    unittest.main()
