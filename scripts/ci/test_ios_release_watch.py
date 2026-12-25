"""R-1275: ios-release.yml writes the run number as the build number, reads it back, and else stays the normal upload
(openspec/changes/apple-watch-first-test-build, tasks 1.2 and 2.6). Reads the workflow only; needs pyyaml."""
import os
import unittest

import yaml

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
FILE = os.path.join(ROOT, ".github", "workflows", "ios-release.yml")
KEY = "env.HAS_KEY == 'true'"
PREBUILD = "Make the iPhone project (expo prebuild, CI only)"
WRITE = "The build number is the run number (R-1275)"
ARCHIVE = "Archive (ad hoc signed; App Store signing happens at upload)"
READ = "The archive has this build number (R-1275)"
UPLOAD = "Upload to App Store Connect (TestFlight)"
# The steps of 25 Dec 2026, in their order, each with its condition. A step of another change may stand between them.
# F444 replaces the step of the push entitlement, so both of its names are good.
STEPS = [
    (("Stop here until the Apple key exists",), "env.HAS_KEY != 'true'"),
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


if __name__ == "__main__":
    unittest.main()
