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


def run_bash(body, env_extra):
    with tempfile.TemporaryDirectory() as tmp:
        harness = "\n".join([
            "set -u",
            "declare -A JFAIL=() JSOFT=() JSTEPS=()",
            "status=0",
            'J_OUT="%s"' % tmp.replace("\\", "/"),
            'log() { echo "LOG $*"; }',
            "adb() { :; }",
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
        lines = [l for l in script_text().splitlines() if l.startswith("JOURNEYS=")]
        self.assertEqual(len(lines), 2, lines)
        env = {} if only is None else {"XJ_ONLY": only}
        out = run_bash("\n".join(lines + ['echo "J=[$JOURNEYS]"']), env)
        return re.search(r"J=\[(.*)\]", out).group(1)

    def test_every_journey_by_default(self):
        self.assertEqual(self.journeys(None), "J1 J2 J3 J4 J5 J6 J8")
        self.assertEqual(self.journeys(""), "J1 J2 J3 J4 J5 J6 J8")

    def test_one_journey(self):
        self.assertEqual(self.journeys("J4"), "J4")

    def test_a_list_with_commas(self):
        self.assertEqual(self.journeys("J2,J4"), "J2 J4")


class PayTheGym(unittest.TestCase):
    """R-1099 task 1.2: journey 8, the amount the gym asks for is the amount the phone shows."""

    def server(self, answer, links=()):
        """check_pay_none against a made-up server: the text it says, or the reason it fails."""
        import importlib.util
        spec = importlib.util.spec_from_file_location("xj_server", os.path.join(os.path.dirname(SCRIPT), "xj_server.py"))
        x = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(x)
        self.decided = []

        def rpc(fn, args):
            if fn == "owner_decide_phone_link":
                self.decided.append(args["p_link"])
            return {"member_join": {"memberKey": "k" * 48}, "owner_phone_links": list(links)}.get(fn, {})
        x.rpc = rpc
        x.pay_api = lambda path, body: answer
        try:
            return "OK " + x.check_pay_none({"joinCode": "ABC123", "key": "o" * 48}, "Rohit Other", "98765 00012")
        except x.Fail as e:
            return "FAILED " + str(e)

    def test_a_linked_member_with_no_request_passes(self):
        links = [{"id": "1", "status": "pending", "memberName": "Rohit Other"},
                 {"id": "2", "status": "pending", "memberName": "Kiran Desk"},
                 {"id": "3", "status": "approved", "memberName": "Rohit Other"}]
        self.assertTrue(self.server({"on": True, "fees": True, "requests": []}, links).startswith("OK "))
        self.assertEqual(self.decided, ["1"])  # only his own waiting number

    def test_another_members_request_fails(self):
        out = self.server({"on": True, "fees": True, "requests": [{"label": "QA Pay plan", "amountP": 123400}]})
        self.assertIn("FAILED 'Rohit Other' sees 1 request(s)", out)

    def test_an_answer_that_proves_nothing_fails(self):
        self.assertIn("not linked", self.server({"on": True, "fees": False, "requests": []}))
        self.assertIn("on=False", self.server({"on": False, "why": "NOT_READY"}))
        self.assertIn("FAILED", self.server({"on": True, "fees": True}))

    def test_the_negative_switch_reaches_only_the_phone(self):
        with open(WF, encoding="utf-8") as f:
            wf = yaml.safe_load(f)
        on = wf.get("on", wf.get(True))
        self.assertEqual(on["workflow_dispatch"]["inputs"]["pay_expect"].get("default"), "")
        run = [s for s in wf["jobs"]["journeys"]["steps"] if s.get("name") == "Run the cross-role journeys"][0]
        self.assertEqual(run["env"].get("XJ_PAY_EXPECT"), "${{ inputs.pay_expect }}")
        lines = [l for l in script_text().splitlines() if l.startswith("step J8 ")]
        self.assertEqual([l for l in lines if "PAY_EXPECT" in l], [lines[-1]])
        self.assertIn("member xj-8-pay", lines[-1])

    def test_the_negative_run_never_counts_as_a_journeys_run(self):
        with open(WF, encoding="utf-8") as f:
            name = yaml.safe_load(f)["run-name"]
        self.assertRegex(name, r"^\$\{\{ inputs\.pay_expect && 'Negative proof")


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
