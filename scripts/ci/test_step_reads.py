"""Every quick step of ci.yml's check job declares what it reads (R-1099 12a A5.1; TF-024, TF-038, TF-133).

The pre-push (prepush_fast.py) runs a quick step when the push changes a path in the step's `env: READS:`, so a
step with no list, or a list naming a path that does not exist, would silently never run before the push.
Seconds, no network.
"""
import glob
import os
import shutil
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CI = os.path.join(ROOT, ".github", "workflows", "ci.yml")


def quick_run_steps(ci_path):
    with open(ci_path, encoding="utf-8") as f:
        steps = yaml.safe_load(f)["jobs"]["check"]["steps"]
    out = []
    for s in steps:
        if s.get("name") == "Set up Node":
            break
        if s.get("run"):
            out.append(s)
    return out


def path_exists(root, p):
    if "*" in p:
        return bool(glob.glob(os.path.join(root, p)))
    return os.path.isdir(os.path.join(root, p)) if p.endswith("/") else os.path.exists(os.path.join(root, p))


def step_reads_problems(ci_path, root=ROOT):
    """One line per problem, each naming its step."""
    out = []
    for s in quick_run_steps(ci_path):
        reads = (s.get("env") or {}).get("READS")
        if not isinstance(reads, str) or not reads.strip():
            out.append(f"step {s['name']!r} declares no READS (env: READS: \"<paths it reads>\")")
            continue
        for p in reads.split():
            if "*" in p.rsplit("/", 1)[0]:
                out.append(f"step {s['name']!r}: READS path {p} has * before its last part")
            elif not path_exists(root, p):
                out.append(f"step {s['name']!r}: READS path {p} does not exist")
    return out


class EveryQuickStepDeclaresItsReads(unittest.TestCase):
    def test_every_quick_step_has_reads_and_every_path_exists(self):
        self.assertTrue(quick_run_steps(CI), "no quick steps found in ci.yml's check job")
        self.assertEqual(step_reads_problems(CI), [])

    def test_a_new_step_with_no_reads_fails_naming_it(self):
        d = tempfile.mkdtemp(prefix="step-reads-")
        try:
            with open(CI, encoding="utf-8") as f:
                text = f.read()
            anchor = "      - name: Set up Node"
            self.assertIn(anchor, text)
            new = ("      - name: A brand new lint\n"
                   "        run: python3 scripts/ci/new_lint.py\n\n")
            path = os.path.join(d, "ci.yml")
            with open(path, "w", encoding="utf-8") as f:
                f.write(text.replace(anchor, new + anchor, 1))
            probs = step_reads_problems(path)
            self.assertEqual(len(probs), 1, probs)
            self.assertIn("A brand new lint", probs[0])
        finally:
            shutil.rmtree(d, ignore_errors=True)

    def test_a_missing_path_fails_naming_the_step(self):
        d = tempfile.mkdtemp(prefix="step-reads-")
        try:
            path = os.path.join(d, "ci.yml")
            with open(path, "w", encoding="utf-8") as f:
                f.write("jobs:\n  check:\n    steps:\n      - name: Lint X\n        env:\n"
                        "          READS: \"scripts/ci/no_such_file.py\"\n        run: echo\n")
            probs = step_reads_problems(path)
            self.assertEqual(len(probs), 1, probs)
            self.assertIn("Lint X", probs[0])
            self.assertIn("no_such_file.py", probs[0])
        finally:
            shutil.rmtree(d, ignore_errors=True)


class FlowSyntaxStep(unittest.TestCase):
    """Task 5.9 (design A5.2, TF-014): the home-made parse step is replaced by the flow syntax check (Python engine)."""

    def setUp(self):
        with open(CI, encoding="utf-8") as f:
            self.text = f.read()
        self.steps = {s.get("name"): s for s in yaml.safe_load(self.text)["jobs"]["check"]["steps"]}

    def test_the_old_parse_step_is_gone(self):
        self.assertNotIn("Phone-test files parse", self.steps)

    def test_the_syntax_step_has_its_reads_and_the_python_engine(self):
        s = self.steps.get("Phone-test files check (flow syntax)")
        self.assertIsNotNone(s, "ci.yml has no step 'Phone-test files check (flow syntax)'")
        self.assertEqual(s["env"]["READS"], "apps/mobile/qa/ .maestro/ scripts/ci/flow_syntax.py")
        self.assertIn("flow_syntax.py --engine python", s["run"])
        self.assertIn("syntax check: no flow changed", s["run"])
        self.assertEqual(s.get("if"), "${{ !cancelled() && steps.checkout.outcome == 'success' }}")

    def test_ci_never_installs_or_runs_maestro_for_it(self):
        # A READS list may name .github/actions/install-maestro/action.yml (the tool-pin test reads it); only a line
        # that is not a READS list counts (task 5.9 build note).
        lines = [ln for ln in self.text.splitlines() if not ln.strip().startswith("READS:")]
        for word in ("install-maestro", "maestro check-syntax", "get.maestro.mobile.dev"):
            self.assertEqual([ln for ln in lines if word in ln], [], word)

    def test_the_self_test_has_its_ci_line(self):
        self.assertIn("python3 -m unittest discover -s scripts/ci -p 'test_flow_syntax.py'", self.text)

    def test_the_push_check_leaves_the_step_to_its_own_syntax_run(self):
        import sys
        sys.path.insert(0, HERE)
        import prepush_fast
        self.assertEqual(prepush_fast.LEFT_OUT.get("Phone-test files check (flow syntax)"),
                         "the pre-push runs the syntax check itself (task 5.4 (e))")


if __name__ == "__main__":
    unittest.main()
