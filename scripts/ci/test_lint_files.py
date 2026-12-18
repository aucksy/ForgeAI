"""Just the changed flows: `--files` / LINT_FILES for the 7 flow lints (R-1099 12a A5.1 "just the changed files";
TF-026, F438 red 1).

The pre-push hands each flow lint the push's changed flow files, so a lint reads those flows and the sub-flows
they run, not all of apps/mobile/qa. ci.yml sets no LINT_FILES, so CI still lints every flow. Seconds.
"""
import os
import re
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import lint_files  # noqa: E402

LINTS = ["flow_scroll_lint.py", "flow_direction_lint.py", "flow_fault_lint.py", "whole_run_flows.py",
         "stale_flow_words.py", "alarm_wait_lint.py", "tap_lint.py"]
UAT_H = "apps/mobile/qa/uat-h.yaml"


class Pick(unittest.TestCase):
    def test_files_flag_up_to_the_next_flag(self):
        with mock.patch.dict(os.environ, {"LINT_FILES": ""}):
            self.assertEqual(lint_files.pick(["--files", "a.yaml", "b.yaml", "--x"]), ["a.yaml", "b.yaml"])

    def test_env_when_no_flag(self):
        with mock.patch.dict(os.environ, {"LINT_FILES": "a.yaml"}):
            self.assertEqual(lint_files.pick([]), ["a.yaml"])

    def test_neither_gives_none(self):
        with mock.patch.dict(os.environ, {"LINT_FILES": ""}):
            self.assertIsNone(lint_files.pick(["--list"]))
        env = {k: v for k, v in os.environ.items() if k != "LINT_FILES"}
        with mock.patch.dict(os.environ, env, clear=True):
            self.assertIsNone(lint_files.pick([]))


class WithSubflows(unittest.TestCase):
    def test_a_flow_and_the_sub_flow_it_runs(self):
        with tempfile.TemporaryDirectory() as d:
            top, sub = os.path.join(d, "top.yaml"), os.path.join(d, "sub-x.yaml")
            with open(top, "w", encoding="utf-8") as f:
                f.write("appId: x\n---\n- runFlow:\n    file: sub-x.yaml\n- runFlow: sub-x.yaml\n"
                        "- runScript:\n    file: js/a.js\n")
            with open(sub, "w", encoding="utf-8") as f:
                f.write("appId: x\n---\n- tapOn: Go\n")
            got = lint_files.with_subflows([top])
            self.assertEqual(len(got), 2)
            self.assertEqual({os.path.basename(p) for p in got}, {"top.yaml", "sub-x.yaml"})

    def test_uat_h_runs_sub_flows(self):
        names = {os.path.basename(p) for p in lint_files.with_subflows([UAT_H])}
        self.assertIn("uat-h.yaml", names)
        self.assertIn("sub-see.yaml", names)
        self.assertIn("gate-demo.yaml", names)


class EveryLintTakesFiles(unittest.TestCase):
    def test_each_lint_checks_only_the_named_flow_and_its_sub_flows(self):
        qa = os.path.join(ROOT, "apps", "mobile", "qa")
        want = sum(1 for p in lint_files.with_subflows([UAT_H])
                   if os.path.dirname(os.path.abspath(p)) == os.path.abspath(qa))
        self.assertGreaterEqual(want, 2)
        env = {k: v for k, v in os.environ.items() if k != "LINT_FILES"}
        env["PYTHONIOENCODING"] = "utf-8"

        def run(lint):
            return subprocess.run([sys.executable, os.path.join("scripts", "ci", lint), "--files", UAT_H],
                                  cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace",
                                  env=env, timeout=300)

        # 4 at a time (the pre-push's own WORKERS): one after another they take over the pre-push's 120 s limit for
        # a test run alone on a slow laptop.
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(max_workers=4) as ex:
            results = dict(zip(LINTS, ex.map(run, LINTS)))
        for lint in LINTS:
            with self.subTest(lint=lint):
                r = results[lint]
                out = r.stdout + r.stderr
                self.assertEqual(r.returncode, 0, out[-2000:])
                said = re.findall(r"checked (\d+) flow files \(--files\)", out)
                self.assertEqual(said, [str(want)], out[-2000:])


if __name__ == "__main__":
    unittest.main()
