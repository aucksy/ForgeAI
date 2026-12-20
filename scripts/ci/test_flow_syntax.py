"""Self-test for flow_syntax.py (R-1099 12a A5.2, TF-014): the Python engine of the flow syntax check. Seconds, no
network. The Maestro engine is proven by the try-out round (task 5.10)."""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import flow_syntax as fs  # noqa: E402

BAD = "scripts/ci/fixtures/flow_syntax/bad-syntax.yaml"


def run(*files):
    p = subprocess.run([sys.executable, os.path.join(HERE, "flow_syntax.py"), "--engine", "python", "--files", *files],
                       cwd=ROOT, capture_output=True, text=True, encoding="utf-8")
    return p.returncode, p.stdout


class PythonEngine(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def flow(self, name, steps):
        path = os.path.join(self.tmp, name)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write("appId: com.mettleup.app\n---\n- launchApp\n" + steps)
        return path

    def test_bad_indent_names_file_and_line(self):
        code, out = run(BAD)
        self.assertEqual(code, 1, out)
        self.assertTrue(any(line.startswith(BAD + ":5:") for line in out.splitlines()), out)
        self.assertIn("syntax check: 1 files, 1 faults", out)

    def test_a_flow_on_main_passes(self):
        code, out = run("apps/mobile/qa/uat-h.yaml")
        self.assertEqual(code, 0, out)
        self.assertIn("syntax check: 1 files, 0 faults", out)

    def test_unknown_command(self):
        path = self.flow("typo.yaml", '- tapOnn: "x"\n')
        code, out = run(path)
        self.assertEqual(code, 1, out)
        self.assertIn(f'{path}:4: unknown command "tapOnn"', out)

    def test_runflow_file_not_found(self):
        path = self.flow("missing-sub.yaml", "- runFlow: missing.yaml\n")
        code, out = run(path)
        self.assertEqual(code, 1, out)
        self.assertIn(f"{path}:4: runFlow file not found: missing.yaml", out)

    def test_runflow_file_found_relative_to_the_flow(self):
        self.flow("sub.yaml", "")
        path = self.flow("main.yaml", "- runFlow:\n    file: sub.yaml\n")
        self.assertEqual(fs.check_python(path), [])

    def test_known_commands_sorted(self):
        self.assertEqual(list(fs.KNOWN_COMMANDS), sorted(fs.KNOWN_COMMANDS))


if __name__ == "__main__":
    unittest.main()
