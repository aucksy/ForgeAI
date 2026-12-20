"""Cross-role journeys soft in a try-out round (R-1099 12a A2.4, task 2.6; rows TF-060, TF-081, TF-094).

qa-journeys.yml takes `only` (a list of journeys) and `soft` (a failed step does not stop its journey); with both
empty the nightly run is exactly as before. Runs bash on small pieces of apps/mobile/qa/run-journeys.sh; seconds, no
phone, no network.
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
SCRIPT = os.path.join(ROOT, "apps", "mobile", "qa", "run-journeys.sh")
WF = os.path.join(ROOT, ".github", "workflows", "qa-journeys.yml")
BASH = shutil.which("bash")


def script_text():
    with open(SCRIPT, encoding="utf-8") as f:
        return f.read()


def function(name):
    """The text of one shell function, from `name() {` to its closing `}` at the start of a line."""
    m = re.search(r"^%s\(\) \{.*?^\}\n" % re.escape(name), script_text(), re.S | re.M)
    if not m:
        raise AssertionError("run-journeys.sh has no function %s()" % name)
    return m.group(0)


def journey_lines():
    """The lines that set JOURNEYS (XJ_ONLY, commas, J1 always first with a list)."""
    return [l for l in script_text().splitlines() if "JOURNEYS=" in l and not l.lstrip().startswith("#")]


def run_bash(body, env_extra):
    with tempfile.TemporaryDirectory() as tmp:
        harness = "\n".join([
            "set -u",
            "declare -A JFAIL=() JSOFT=() JSTEPS=()",
            "status=0",
            'J_OUT="%s"' % tmp.replace("\\", "/"),
            'log() { echo "LOG $*"; }',
            "adb() { :; }",
            *journey_lines(),
            function("chosen"),
            function("step"),
            function("blocked"),
            body,
        ])
        env = dict(os.environ)
        env.pop("XJ_SOFT", None)
        env.pop("XJ_ONLY", None)
        env.update(env_extra)
        r = subprocess.run([BASH, "-c", harness], capture_output=True, text=True, timeout=60, env=env)
        if r.returncode != 0:
            raise AssertionError("bash failed (%d): %s" % (r.returncode, r.stderr))
        return r.stdout


TWO_STEPS = "\n".join([
    'step J1 1 admin "first" -- false || true',
    'step J1 2 admin "second" -- true || true',
    'echo "JFAIL=${JFAIL[J1]:-}"',
    'echo "JSOFT=${JSOFT[J1]:-}"',
    'echo "status=$status"',
])


@unittest.skipUnless(BASH, "bash is not on PATH")
class Step(unittest.TestCase):
    def test_soft_keeps_going_after_a_failed_step(self):
        out = run_bash(TWO_STEPS, {"XJ_SOFT": "1"})
        lines = [l for l in out.splitlines() if l.startswith("LOG ")]
        failed = [i for i, l in enumerate(lines) if "J1 step 1 FAILED" in l]
        self.assertTrue(failed, out)
        later = [l for l in lines[failed[0] + 1:] if "J1 step 2" in l]
        self.assertTrue(later, out)
        self.assertNotIn("SKIPPED", out)
        for l in later:
            self.assertTrue(l.endswith(" (after a failed step)"), l)
        self.assertIn("JFAIL=\n", out + "\n")
        self.assertRegex(out, r"JSOFT=step 1 \(admin: first\)")
        self.assertIn("status=1", out)

    def test_hard_skips_as_today(self):
        out = run_bash(TWO_STEPS, {})
        self.assertIn("J1 step 1 FAILED", out)
        self.assertIn("J1 step 2 (admin: second) SKIPPED: the journey already failed at step 1 (admin: first)", out)
        self.assertNotIn("after a failed step", out)
        self.assertIn("JFAIL=step 1 (admin: first)", out)
        self.assertIn("JSOFT=\n", out + "\n")

    def test_soft_lists_every_failed_step(self):
        body = "\n".join([
            'step J2 1 member "a" -- false || true',
            'step J2 2 member "b" -- false || true',
            'step J2 3 member "c" -- true || true',
            'echo "JSOFT=${JSOFT[J2]:-}"',
        ])
        out = run_bash(body, {"XJ_SOFT": "1"})
        self.assertIn("JSOFT=step 1 (member: a); step 2 (member: b)", out)
        self.assertIn("J2 step 3 OK", out)

    def test_a_blocked_journey_stops_even_when_soft(self):
        body = "\n".join([
            'step J3 1 admin "a" -- false || true',
            'blocked J3 2 "the phone did not join"',
            'step J3 3 member "c" -- true || true',
        ])
        out = run_bash(body, {"XJ_SOFT": "1"})
        self.assertIn("J3 step 3 (member: c) SKIPPED", out)


@unittest.skipUnless(BASH, "bash is not on PATH")
class Only(unittest.TestCase):
    def journeys(self, only):
        lines = journey_lines()
        self.assertEqual(len(lines), 3, lines)
        env = {} if only is None else {"XJ_ONLY": only}
        out = run_bash('echo "J=[$JOURNEYS]"', env)
        return re.search(r"J=\[(.*)\]", out).group(1)

    def test_every_journey_by_default(self):
        self.assertEqual(self.journeys(None), "J1 J2 J3 J4 J5 J6")
        self.assertEqual(self.journeys(""), "J1 J2 J3 J4 J5 J6")

    # Task 2.6 decision (20 Dec 2026): J2-J6 lean on J1 step 3, so a list always holds J1, first.
    def test_one_journey_brings_j1(self):
        self.assertEqual(self.journeys("J4"), "J1 J4")

    def test_a_list_with_commas(self):
        self.assertEqual(self.journeys("J2,J4"), "J1 J2 J4")

    def test_j1_named_once(self):
        self.assertEqual(self.journeys("J1,J4"), "J1 J4")
        self.assertEqual(self.journeys("J1"), "J1")

    def test_an_unchosen_journey_does_not_run(self):
        body = "\n".join([
            'step J2 1 member "a" -- false || true',
            'blocked J5 0 "gym B could not be made"',
            'step J4 1 admin "b" -- true || true',
            'echo "JFAIL2=${JFAIL[J2]:-} JFAIL5=${JFAIL[J5]:-}"',
            'echo "status=$status"',
        ])
        out = run_bash(body, {"XJ_ONLY": "J4", "XJ_SOFT": "1"})
        self.assertNotIn("J2 step 1", out)
        self.assertNotIn("J5 step 0", out)
        self.assertIn("J4 step 1 OK", out)
        self.assertIn("JFAIL2= JFAIL5=\n", out + "\n")
        self.assertIn("status=0", out)

    def test_every_journey_runs_with_no_list(self):
        body = "\n".join([
            'step J7 1 admin "ai" -- true || true',
            'step J2 1 member "a" -- true || true',
        ])
        out = run_bash(body, {})
        self.assertIn("J7 step 1 OK", out)
        self.assertIn("J2 step 1 OK", out)

    def test_the_shared_gym_b_step_needs_j5_or_j6(self):
        text = script_text()
        shared = text.find('log "J5+J6 step 3 (member')
        self.assertGreater(shared, 0)
        self.assertIn("if ! chosen J5 && ! chosen J6; then", text[text.rfind("IN_B=0", 0, shared):shared])


class Wiring(unittest.TestCase):
    def test_the_called_workflow_takes_only_and_soft(self):
        with open(WF, encoding="utf-8") as f:
            wf = yaml.safe_load(f)
        on = wf.get("on", wf.get(True))
        inputs = (on.get("workflow_call") or {}).get("inputs") or {}
        self.assertEqual(inputs.get("only", {}).get("type"), "string")
        self.assertEqual(inputs["only"].get("default"), "")
        self.assertEqual(inputs.get("soft", {}).get("type"), "boolean")
        self.assertIs(inputs["soft"].get("default"), False)
        steps = wf["jobs"]["journeys"]["steps"]
        run = [s for s in steps if s.get("name") == "Run the cross-role journeys"][0]
        self.assertEqual(run.get("env", {}).get("XJ_ONLY"), "${{ inputs.only }}")
        self.assertEqual(run.get("env", {}).get("XJ_SOFT"), "${{ inputs.soft && '1' || '' }}")

    def test_soft_rewrites_the_live_specs_once_before_the_first_journey(self):
        text = script_text()
        call = text.find("tryout_soft_specs.py")
        self.assertGreater(call, 0)
        self.assertLess(call, text.find("step J1 1 "))
        self.assertEqual(text.count("tryout_soft_specs.py"), 1)
        line = text[text.rfind("\n", 0, call):text.find("\n", call)]
        self.assertIn("XJ_SOFT", text[text.rfind("\n", 0, text.rfind("\n", 0, call)):call])
        self.assertIn("e2e-live", line)

    def test_the_summary_reads_soft_failures(self):
        self.assertTrue(re.search(r'\$\{JSOFT\[\$j\]:-\}', script_text()), "the summary does not read JSOFT")
        self.assertTrue(re.search(r'JOINED_A=.*JSOFT\[J1\]', script_text()), "JOINED_A does not read JSOFT")


if __name__ == "__main__":
    unittest.main()
