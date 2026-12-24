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


class TheWordsCheckIsThreeSteps(unittest.TestCase):
    """R-1174: the self-tests of the phone-run tools stand in two steps of their own, so they run beside the words check
    and beside each other. All start after the same changes, and no line is lost or runs twice."""

    WORDS = "Phone-test words still in the app (TF-031)"
    TOOLS = ("Phone-run tools self-tests (R-1174)", "Phone-run tools self-tests, part 2 (R-1174)")

    def test_same_reads_same_if_and_no_line_twice(self):
        steps = {s["name"]: s for s in quick_run_steps(CI)}
        words, one, two = (steps[n] for n in (self.WORDS, *self.TOOLS))
        for x in (one, two):
            self.assertEqual(words["env"]["READS"], x["env"]["READS"])
            self.assertEqual(words["if"], x["if"])
        a, b, c = ([ln.strip() for ln in x["run"].splitlines() if ln.strip().startswith("python3 ")] for x in (words, one, two))
        self.assertEqual(len(a + b + c), len(set(a + b + c)), "a line stands twice")
        self.assertIn("python3 scripts/ci/selector_check.py --all", a)
        self.assertGreaterEqual(len(a + b + c), 27, "a self-test is lost")
        self.assertGreaterEqual(len(b + c), 21, "a self-test of the phone-run tools is lost")
        self.assertGreater(min(len(b), len(c)), 5, "one half has nearly all of them again")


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


class PushRunsTheCheckThatCaughtIt(unittest.TestCase):
    """Fault-log locks (R-1099, 21 Dec 2026), cause lint-not-run-before-push: for each real push that went red on a
    quick check of ci.yml, the pre-push (prepush_fast.py) picks that same check from what the push changed, so the
    fault stops on the laptop. Each list is the real push's changed files (git diff --name-only of its commits)."""

    @classmethod
    def setUpClass(cls):
        import sys
        sys.path.insert(0, HERE)
        import prepush_fast
        cls.pf = prepush_fast
        cls.steps = prepush_fast.quick_steps(CI)

    def picked(self, files):
        todo, _, _ = self.pf.pick_steps(self.steps, "", files)
        return [s["name"] for s in todo]

    def test_tf142_a_new_flow_runs_the_tap_lint(self):
        # Run 50220775975 (f78d2c54d + f1ea21116, F438 part A): the tap lint refused two word taps in the new flow.
        files = ["apps/mobile/qa/uat-rel-f438a-pick.yaml", "apps/mobile/qa/scrollable-screens.yaml",
                 "apps/mobile/qa/run-device-qa.sh", "scripts/ci/flows_to_check.py", "scripts/ci/qa_shards.py"]
        self.assertIn("Phone-test tap lint (R-874)", self.picked(files))
        self.assertIn("Phone-test tap lint (R-874)", self.pf.MUST_RUN)  # never "over 60 s here; land CI runs it"
        self.assertIn("apps/mobile/qa/uat-rel-f438a-pick.yaml", self.pf.lint_files(files).split())


    def test_tf166_tf167_a_changed_flow_runs_the_scroll_lint(self):
        # Run 50488458132 (5ba74431e, 1a) and run 50489333267 (c54b57ad7, the merge into the combined test app): a
        # bare wait in uat-1a-signup.yaml (test_flow_tools.RealBareWaits has the line).
        for files in (["apps/mobile/qa/uat-1a-signup.yaml", "apps/mobile/test/onboarding/oneTermsBox.test.ts",
                       "apps/mobile/test/onboarding/welcomeIntro.test.ts"],
                      ["apps/mobile/qa/uat-1a-signup.yaml", "apps/mobile/test/onboarding/oneTermsBox.test.ts"]):
            self.assertIn("Phone-test scroll lint", self.picked(files))
            self.assertEqual(self.pf.lint_files(files), "apps/mobile/qa/uat-1a-signup.yaml")
        self.assertIn("Phone-test scroll lint", self.pf.MUST_RUN)

    def test_tf159_the_fault_log_tests_fail_on_the_real_rows(self):
        # TF-159 stays owed: the unit test below catches the real rows, but the pre-push leaves it to land CI on a
        # push that changes no scripts/ci file ("self-test left to land CI"), which is how 276c86f8c went red on main.
        import json
        import sys
        sys.path.insert(0, HERE)
        import test_test_faults as ttf
        base = {"date": "2026-12-19", "workflow": "qa-device.yml", "verdict": "WRONG_TEST", "lock": "owed:R-1082"}
        rows = [dict(base, id="TF-155", signature="part unight: \"^QA Test Gym$\" is visible",
                     runs=[50453876826, 50455661816, 50455645846], cause="test-expects-old-words",
                     what="The shared found-member flow still expected the Gym tab.", fix="451dd938b"),
                dict(base, id="TF-156", signature="part uf438a (uat-rel-f438a-pick.yaml step q): \"^Close$\"",
                     runs=[50455645846, 50459667111], cause="new-test-not-run-alone",
                     what="The new F438 pick flow taps Close index 0.", fix="7413f5839")]
        d = tempfile.mkdtemp(prefix="tf159-")
        old = ttf.LOG
        try:
            ttf.LOG = os.path.join(d, "test-faults.jsonl")
            with open(ttf.LOG, "w", encoding="utf-8") as f:
                f.write("".join(json.dumps(r) + "\n" for r in rows))
            res = unittest.TestResult()
            ttf.CommittedLog("test_the_committed_log_is_valid").run(res)
            self.assertEqual(len(res.failures), 1, res.errors)  # the run in two rows
            rows[1]["runs"] = [50459667111]  # the fix (32622f997): the run stays only in TF-155
            with open(ttf.LOG, "w", encoding="utf-8") as f:
                f.write("".join(json.dumps(r) + "\n" for r in rows))
            res = unittest.TestResult()
            ttf.CommittedLog("test_the_committed_log_is_valid").run(res)
            self.assertTrue(res.wasSuccessful(), res.failures + res.errors)
        finally:
            ttf.LOG = old
            shutil.rmtree(d, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
