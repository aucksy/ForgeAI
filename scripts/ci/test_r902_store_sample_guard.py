"""R-902: tests for store_sample_guard.py (the sample switch stays in the iPhone simulator test build). Seconds."""
import os
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))

import store_sample_guard as G  # noqa: E402

SIM_STEP = """jobs:
  simulator:
    steps:
      - name: Build for the iPhone simulator
        env:
          EXPO_PUBLIC_IPHONE_STOREKIT_TEST: '1'
          EXPO_PUBLIC_STORE_SAMPLE: '1'
        run: echo build
      - name: Next step
        run: echo {later}
"""


def make_repo(files: dict) -> Path:
    d = Path(tempfile.mkdtemp())
    for rel, text in files.items():
        p = d / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")
    return d


class StoreSampleGuard(unittest.TestCase):
    def setUp(self):
        self._env = os.environ.pop(G.FLAG, None)

    def tearDown(self):
        if self._env is not None:
            os.environ[G.FLAG] = self._env

    def test_this_repo_is_clean(self):
        self.assertEqual(G.problems(ROOT), [])

    def test_the_simulator_build_step_may_set_it(self):
        r = make_repo({".github/workflows/ios.yml": SIM_STEP.format(later="ok"), "apps/mobile/app.json": "{}"})
        self.assertEqual(G.problems(r), [])

    def test_a_later_step_of_ios_yml_may_not(self):
        r = make_repo({".github/workflows/ios.yml": SIM_STEP.format(later="$EXPO_PUBLIC_STORE_SAMPLE")})
        self.assertEqual(len(G.problems(r)), 1)

    def test_the_release_workflow_may_not(self):
        r = make_repo({".github/workflows/ios-release.yml": "env:\n  EXPO_PUBLIC_STORE_SAMPLE: '1'\n"})
        self.assertIn("ios-release.yml", G.problems(r)[0])

    def test_the_release_workflow_may_pin_it_off(self):
        r = make_repo({".github/workflows/ios-release.yml": "env:\n  EXPO_PUBLIC_STORE_SAMPLE: ''\n"})
        self.assertEqual(G.problems(r), [])

    def test_only_the_release_workflow_may_pin_it_off(self):
        r = make_repo({".github/workflows/android-release.yml": "env:\n  EXPO_PUBLIC_STORE_SAMPLE: ''\n"})
        self.assertEqual(len(G.problems(r)), 1)
        r = make_repo({".github/workflows/ios-release.yml": "env:\n  EXPO_PUBLIC_STORE_SAMPLE: '0'\n"})
        self.assertEqual(len(G.problems(r)), 1)

    def test_the_app_config_may_not(self):
        r = make_repo({"apps/mobile/app.json": '{"extra": {"EXPO_PUBLIC_STORE_SAMPLE": "1"}}', "apps/mobile/.env": ""})
        self.assertEqual(len(G.problems(r)), 1)
        r = make_repo({"apps/mobile/.env.production": "EXPO_PUBLIC_STORE_SAMPLE=1\n"})
        self.assertEqual(len(G.problems(r)), 1)

    def test_a_comment_is_fine(self):
        r = make_repo({".github/workflows/ios-release.yml": "# never set EXPO_PUBLIC_STORE_SAMPLE here\n"})
        self.assertEqual(G.problems(r), [])

    def test_the_environment_may_not_have_it(self):
        os.environ[G.FLAG] = "1"
        try:
            r = make_repo({})
            self.assertEqual(len(G.problems(r)), 1)
        finally:
            del os.environ[G.FLAG]


if __name__ == "__main__":
    unittest.main()
