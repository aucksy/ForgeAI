"""R-1275: ios-release.yml writes the run number as the build number, reads it back, and else stays the normal upload
(openspec/changes/apple-watch-first-test-build, tasks 1.2 and 2.6). Reads the workflow only; needs pyyaml."""
import os
import shutil
import subprocess
import unittest

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILE = os.path.join(ROOT, ".github", "workflows", "ios-release.yml")
BETA = os.path.join(ROOT, ".github", "workflows", "ios-beta-review.yml")
KEY = "env.HAS_KEY == 'true'"
STOP = "Stop here until the Apple key exists"
AGAIN = "A re-run sends no build (R-1275)"
PREBUILD = "Make the iPhone project (expo prebuild, CI only)"
WRITE = "The build number is the run number (R-1275)"
ARCHIVE = "Archive (ad hoc signed; App Store signing happens at upload)"
READ = "The archive has this build number (R-1275)"
UPLOAD = "Upload to App Store Connect (TestFlight)"
# The steps of 25 Dec 2026, in their order, each with its condition. A step of another change may stand between them.
# F444 replaces the step of the push entitlement, so both of its names are good.
STEPS = [
    ((STOP,), "env.HAS_KEY != 'true'"),
    (("Checkout",), KEY),
    (("Sample switch is not in this build (R-902)",), KEY),
    (("iPhone release check (R-924, iPhone proof on every card)",), KEY),
    (("Set up Node",), KEY),
    (("Install JS dependencies",), KEY),
    (("Exercise pictures (RepDB, fetched at build time)",), KEY),
    ((PREBUILD,), KEY),
    (("CocoaPods",), KEY),
    (("Write the API key to a temporary file",), KEY),
    (("Drop the unused push entitlement (R-900)", "Show the push entitlement in the project (F444)"), KEY),
    ((ARCHIVE,), KEY),
    (("Check the archive kept the app's entitlements",), KEY),
    ((UPLOAD,), KEY),
    (("Remove the key file",), "always() && " + KEY),
]


def load(path):
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f)


def bash(script, **env):
    """One step's shell part, run for real. -> (exit code, all that was printed)."""
    r = subprocess.run([shutil.which("bash"), "-e", "-o", "pipefail", "-c", script], env={**os.environ, **env},
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    return r.returncode, r.stdout


class BuildNumber(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.steps = load(FILE)["jobs"]["upload"]["steps"]
        cls.names = [s.get("name") for s in cls.steps]

    def step(self, name):
        self.assertEqual(self.names.count(name), 1, name)
        return self.steps[self.names.index(name)]

    def test_the_number_is_written_directly_after_prebuild(self):
        s = self.step(WRITE)
        self.assertEqual(self.names.index(WRITE), self.names.index(PREBUILD) + 1)
        self.assertLess(self.names.index(WRITE), self.names.index("CocoaPods"))
        self.assertEqual(s["if"], KEY)
        self.assertEqual(s["run"].strip(),
                         'python3 scripts/ci/build_number.py write apps/mobile/ios "${{ github.run_number }}"')

    def test_the_number_is_read_back_before_the_upload(self):
        s = self.step(READ)
        self.assertLess(self.names.index(ARCHIVE), self.names.index(READ))
        self.assertLess(self.names.index(READ), self.names.index(UPLOAD))
        self.assertEqual(s["if"], KEY)
        self.assertEqual(s["run"].strip(), 'python3 scripts/ci/build_number.py read "$RUNNER_TEMP/MettleUp.xcarchive" '
                                           '"${{ github.run_number }}"')

    def test_xcodebuild_gets_the_number_too(self):
        # An extension with no number in its own file gets it from here.
        self.assertIn('CURRENT_PROJECT_VERSION="${{ github.run_number }}"', self.step(ARCHIVE)["run"])

    def test_a_re_run_stops_before_the_checkout(self):
        s = self.step(AGAIN)
        self.assertEqual(self.names.index(AGAIN), self.names.index(STOP) + 1)
        self.assertLess(self.names.index(AGAIN), self.names.index("Checkout"))
        self.assertEqual(s["if"], KEY + " && github.run_attempt > 1")
        self.assertNotIn("continue-on-error", s)

    def test_a_re_run_ends_red_and_says_what_to_do(self):
        code, out = bash(self.step(AGAIN)["run"], GITHUB_RUN_NUMBER="57", GITHUB_REF_NAME="v0.87.0")
        self.assertEqual(code, 1, out)
        self.assertEqual(len(out.splitlines()), 1, "GitHub shows only the line that begins with ::error::")
        self.assertTrue(out.startswith("::error::"), out)
        self.assertIn("Look in TestFlight for build 57.", out)
        self.assertIn("gh workflow run ios-release.yml --ref v0.87.0", out)

    def test_a_re_run_of_another_job_is_not_stopped(self):
        # GitHub counts the attempt for the whole run: a step like this in watch-after would stop its re-run too.
        for name, job in load(FILE)["jobs"].items():
            if name != "upload":
                self.assertNotIn("run_attempt", str(job), name)

    def test_a_wrong_number_stops_the_run(self):
        for name in (WRITE, READ):
            self.assertNotIn("continue-on-error", self.step(name))

    def test_the_steps_of_before_stand_in_their_order(self):
        last = -1
        for names, condition in STEPS:
            with self.subTest(step=names[0]):
                there = [n for n in names if n in self.names]
                self.assertEqual(len(there), 1, "exactly one of these steps must be there")
                self.assertEqual(self.step(there[0])["if"], condition)
                self.assertGreater(self.names.index(there[0]), last)
                last = self.names.index(there[0])


class BetaReview(unittest.TestCase):
    """Task 2.6: ios-beta-review.yml waits until the newest watch build is checked."""

    def test_an_unchecked_watch_build_stops_the_beta_review_before_it_sends(self):
        steps = load(BETA)["jobs"]["beta"]["steps"]
        names = [s.get("name") for s in steps]
        at = names.index("No Apple Watch test build is in the way (R-1275)")
        self.assertEqual(steps[at]["run"], "python3 scripts/ci/watch_app_stays.py --settled")
        self.assertNotIn("continue-on-error", steps[at])
        self.assertLess(at, names.index("Notes, group and Beta App Review"))
        # Reading only and the link limit go on without it, as they go on without the iPhone release check.
        check = next(s for s in steps if (s.get("name") or "").startswith("iPhone release check"))
        self.assertEqual(steps[at]["if"], check["if"])
        self.assertEqual(steps[at]["if"], "inputs.read_only != 'true' && inputs.link_limit == ''")


if __name__ == "__main__":
    unittest.main()
