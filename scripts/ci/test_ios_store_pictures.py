"""TF-300: the App Store picture step asks only for the pictures of the flows that ran.

A try-out round skips the store flows that did not change, but the step still wanted all 8 pictures, so
"ios / checks (launch)" went red with no fault in the app (run 51352721241). The step's own script runs here with a
stand-in for Maestro and for sleep. Seconds, no phone, no network.
"""
import os
import re
import shutil
import subprocess
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
IOS_YML = os.path.join(ROOT, ".github", "workflows", "ios.yml")

# Which flow takes which picture, read from the flows themselves by test_the_step_names_the_right_flow.
TAKES = {"ios-store-a1": [], "ios-store-a2": ["ios-s6-up-next"], "ios-store-b": ["ios-s1-logging", "ios-s2-record"],
         "ios-store-c": ["ios-s4-finish"], "ios-store-c2": ["ios-s7-history"], "ios-store-d1": ["ios-s5-muscles"],
         "ios-store-d2": ["ios-s3-chart"], "ios-store-d3": ["ios-s8-gym"]}
ALL = sorted(p for ps in TAKES.values() for p in ps)

STAND_INS = r"""
save_tree() { :; }
sleep() { echo "WAITED $1"; }
xcrun() { echo "$OUT/data"; }
python3() { echo "1320x2868"; }
maestro() {
  local a flow=""; echo "KEPT ${TRYOUT_KEEP:-none}"
  for a in "$@"; do case "$a" in *.yaml) flow=$(basename "$a" .yaml) ;; esac; done
  case " $SKIP " in *" $flow "*) echo "try-out: skipped apps/mobile/qa/$flow.yaml"; return 0 ;; esac
  case "$flow" in
%s
  esac
  return 0
}
"""


def script():
    with open(IOS_YML, encoding="utf-8") as f:
        wf = yaml.safe_load(f)
    for job in wf["jobs"].values():
        for s in job.get("steps", []):
            if s.get("id") == "store_shots":
                return s["run"]
    raise AssertionError("no store_shots step in ios.yml")


def run(skip=(), lost=(), parts=""):
    """The step with some flows skipped by the try-out and some pictures lost by a flow that ran."""
    cases = "\n".join("    %s) for p in %s; do case \" $LOST \" in *\" $p \"*) ;; *) echo x > \"$OUT/shots/$p.png\" ;; "
                      "esac; done ;;" % (f, " ".join(ps)) for f, ps in TAKES.items() if ps)
    with tempfile.TemporaryDirectory() as d:
        out = d.replace("\\", "/")
        os.makedirs(os.path.join(d, "shots"))
        os.makedirs(os.path.join(d, "maestro-store"))
        with open(os.path.join(d, "store-hevy.csv"), "w") as f:
            f.write("x\n")
        with open(os.path.join(d, "save_tree.sh"), "w") as f:
            f.write(":\n")
        path = os.path.join(d, "step.sh")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write(STAND_INS % cases + script())
        env = dict(os.environ, OUT=out, RUNNER_TEMP=out, GITHUB_WORKSPACE=out, HOME=out, UDID="u", STORE_WAIT_MIN="48",
                   STORE_PARTS=parts,
                   SKIP=" ".join(skip), LOST=" ".join(lost), TRYOUT_FLOWS="x" if skip else "")
        r = subprocess.run([shutil.which("bash"), "step.sh"], cwd=d, env=env, capture_output=True, text=True,
                           encoding="utf-8", timeout=60)
        return r.returncode, r.stdout + r.stderr


class StorePictures(unittest.TestCase):
    def test_a_try_out_does_not_ask_for_pictures_of_skipped_flows(self):
        # Run 51352721241: c2, d1 and d3 did not change.
        rc, log = run(skip=["ios-store-c2", "ios-store-d1", "ios-store-d3"])
        self.assertEqual(rc, 0, log)
        self.assertNotIn("missing picture", log)

    def test_a_flow_that_ran_in_a_try_out_still_owes_its_picture(self):
        rc, log = run(skip=["ios-store-c2", "ios-store-d1", "ios-store-d3"], lost=["ios-s3-chart"])
        self.assertEqual(rc, 1, log)
        self.assertEqual(re.findall(r"missing picture (\S+)", log), ["ios-s3-chart"])

    def test_a_full_run_wants_every_picture_and_waits_for_the_workout(self):
        rc, log = run()
        self.assertEqual(rc, 0, log)
        self.assertIn("WAITED 2880", log)
        rc, log = run(lost=ALL)
        self.assertEqual(rc, 1, log)
        self.assertEqual(sorted(re.findall(r"missing picture (\S+)", log)), ALL)

    def test_no_48_minute_wait_when_no_workout_was_opened(self):
        self.assertNotIn("WAITED", run(skip=["ios-store-b", "ios-store-c"])[1])

    def test_the_chain_runs_whole_in_a_try_out(self):
        # TF-303 (run 51371648266): A2 was unchanged and skipped, so B found an app with no workouts.
        kept = re.findall(r"^KEPT (.*)$", run()[1], re.M)
        self.assertEqual(len(kept), len(TAKES))
        for line in kept:
            self.assertEqual(sorted(line.split()), sorted(f + ".yaml" for f in TAKES))
            self.assertNotIn("none", line)
        with open(IOS_YML, encoding="utf-8") as f:
            self.assertIn('case " ${TRYOUT_KEEP:-} " in', f.read())  # the maestro wrapper reads that list

    def test_a_failed_part_runs_alone_after_the_set_up(self):
        rc, log = run(parts="d2")
        self.assertEqual(rc, 0, log)
        self.assertEqual(re.findall(r"^ok      (ios-store-\S+)", log, re.M), ["ios-store-a1", "ios-store-a2", "ios-store-d2"])
        self.assertNotIn("WAITED", log)
        rc, log = run(parts="d2", lost=["ios-s3-chart"])
        self.assertEqual(rc, 1, log)
        self.assertEqual(re.findall(r"missing picture (\S+)", log), ["ios-s3-chart"])

    def test_c2_brings_the_finish_and_its_wait(self):
        rc, log = run(parts="b, c2")
        self.assertEqual(rc, 0, log)
        self.assertIn("WAITED 2880", log)
        self.assertIn("ok      ios-store-c\n", log)

    def test_a_wrong_or_lonely_part_is_refused(self):
        for parts in ("x", "c", "c2,d1"):
            rc, log = run(parts=parts)
            self.assertEqual(rc, 1, log)
            self.assertNotIn("ok      ios-store-a1", log)

    def test_a_lost_tap_on_a_way_in_gets_one_more_tap(self):
        """TF-334 (run 51723592944): the test tool dropped its touch on "Start", and every later picture was missing.
        The second tap needs the button still there and the next page not open, so it never lands on the next page."""
        for flow, button, next_page in (("ios-store-b", "^Start$", "Minimise workout. It keeps running."),
                                        ("ios-store-a1", "^Bring workouts$", ".*From Hevy, .*")):
            with open(os.path.join(ROOT, "apps", "mobile", "qa", flow + ".yaml"), encoding="utf-8") as f:
                steps = list(yaml.safe_load_all(f))[1]
            i = steps.index({"tapOn": button})
            self.assertEqual(steps[i + 1], {"extendedWaitUntil": {"notVisible": button, "timeout": 3000, "optional": True}})
            self.assertEqual(steps[i + 2], {"runFlow": {"when": {"visible": button, "notVisible": next_page},
                                                        "commands": [{"tapOn": button}]}})

    def test_the_step_names_the_right_flow(self):
        for flow, pics in TAKES.items():
            with open(os.path.join(ROOT, "apps", "mobile", "qa", flow + ".yaml"), encoding="utf-8") as f:
                taken = set(re.findall(r"takeScreenshot: (\S+)", f.read()))
            self.assertEqual([p for p in ALL if p in taken], sorted(pics), flow)


if __name__ == "__main__":
    unittest.main()
