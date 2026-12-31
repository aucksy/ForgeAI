"""TF-334: a crash of Apple's test tool inside our app's process is named by its library; our own crash stays red.

The first report holds the crashing thread of run 51723592944 (MettleUp-2026-12-25-080246.ips), step for step.
Seconds, no phone, no network.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

import ios_crash_owner as O  # noqa: E402
import phone_gate  # noqa: E402
import qa_label  # noqa: E402

APP = "/Users/USER/Library/Developer/CoreSimulator/Devices/X/data/Containers/Bundle/Application/Y/com.mettleup.app.app/"
TOOL_THREAD = [("XCTAutomationSupport", "__66-[XCTAutomationSession initWithAccessibilityFramework:dataSource:]_block_invoke"),
               ("libdispatch.dylib", "_dispatch_call_block_and_release"), ("libdispatch.dylib", "_dispatch_client_callout"),
               ("libdispatch.dylib", "_dispatch_root_queue_drain"), ("libsystem_pthread.dylib", "_pthread_wqthread")]


def report(thread, thrown=None):
    names = sorted({n for n, _ in thread + (thrown or [])})
    images = [{"name": n, "path": APP + n if n in ("MettleUp", "hermes") else "/Volumes/VOLUME/*/" + n} for n in names]
    steps = lambda t: [{"imageIndex": names.index(n), "symbol": s} for n, s in t]  # noqa: E731
    body = {"procName": "MettleUp", "faultingThread": 1, "usedImages": images,
            "threads": [{"frames": steps([("MettleUp", "main")]) if "MettleUp" in names else []}, {"frames": steps(thread)}]}
    if thrown:
        body["lastExceptionBacktrace"] = steps(thrown)
    return json.dumps({"app_name": "MettleUp", "bug_type": "309"}) + "\n" + json.dumps(body, indent=2)


class Owner(unittest.TestCase):
    def test_the_crash_of_the_red_run_is_the_test_tool(self):
        self.assertEqual(O.tool_library(report(TOOL_THREAD)), "XCTAutomationSupport")

    def test_the_tools_library_under_a_system_step(self):
        self.assertEqual(O.tool_library(report([("libobjc.A.dylib", "objc_msgSend")] + TOOL_THREAD)), "XCTAutomationSupport")

    def test_every_other_crash_is_ours(self):
        app = ("MettleUp", "-[RestAlert start]")
        for name, text in {
            "our own code": report([app, ("libdispatch.dylib", "_dispatch_client_callout")]),
            "a library inside our app": report([("hermes", "run")]),
            "the tool asked our code, and our code crashed": report([app] + TOOL_THREAD),
            "our code under the tool's steps": report(TOOL_THREAD + [app]),
            "Apple's screen library, called by the tool": report([("UIKitCore", "-[UIView x]")] + TOOL_THREAD),
            "system steps only": report([("libsystem_kernel.dylib", "__pthread_kill"), ("libsystem_c.dylib", "abort")]),
            "an error thrown by our code": report(TOOL_THREAD, thrown=[("CoreFoundation", "raise"), app]),
            "an error thrown by Apple's screen library": report(TOOL_THREAD, thrown=[("UIKitCore", "raise")]),
            "an empty thread": report([]),
            "not a report": "Process: MettleUp XCTAutomationSupport initWithAccessibilityFramework",
            "cut off": report(TOOL_THREAD)[:300],
            "empty": "",
        }.items():
            self.assertIsNone(O.tool_library(text), name)


class InTheRun(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.d, ignore_errors=True)
        os.makedirs(os.path.join(self.d, "crashes"))

    def put(self, name, text):
        with open(os.path.join(self.d, "crashes", name), "w", encoding="utf-8") as f:
            f.write(text)

    def lines(self):
        """The loop of the "Crash reports and logs" step of ios.yml, run as it stands."""
        with open(os.path.join(ROOT, ".github", "workflows", "ios.yml"), encoding="utf-8") as f:
            steps = yaml.safe_load(f)["jobs"]["flows"]["steps"]
        run = next(s["run"] for s in steps if s.get("name") == "Crash reports and logs")
        loop = run[run.index('for f in "$OUT"/crashes/MettleUp*'):]
        loop = loop[:loop.index("\ndone") + 5]
        path = os.path.join(self.d, "s.sh")
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            f.write('python3() { "$PY" "$@"; }\n' + loop + "\n")
        r = subprocess.run([shutil.which("bash"), path.replace("\\", "/")], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                           env=dict(os.environ, OUT=self.d.replace("\\", "/"), PY=sys.executable.replace("\\", "/")))
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout.replace("::error::", "##[error]").replace("::warning::", "##[warning]").splitlines()

    def test_the_tools_crash_names_its_library_and_is_no_app_crash(self):
        self.put("MettleUp-1.ips", report(TOOL_THREAD))
        got = self.lines()
        self.assertEqual(got, ["##[warning]The test tool crashed, not our app: library XCTAutomationSupport, crash report MettleUp-1.ips"])
        self.assertFalse(any(phone_gate.IOS_CRASH.match(x) for x in got))
        res = qa_label.label_dir(self.d, platform="ios")
        self.assertEqual(res["rows"], [])
        self.assertIn("library XCTAutomationSupport", res["info"][0]["why"])

    def test_our_crash_beside_the_tools_stays_red(self):
        self.put("MettleUp-1.ips", report(TOOL_THREAD))
        self.put("MettleUp-2.ips", report([("MettleUp", "main")]))
        got = self.lines()
        self.assertEqual([x for x in got if phone_gate.IOS_CRASH.match(x)], ["##[error]MettleUp crashed: crash report MettleUp-2.ips"])
        res = qa_label.label_dir(self.d, platform="ios")
        self.assertEqual([(r["label"], r["why"]) for r in res["rows"]],
                         [("APP BUG", "the app crashed on the iPhone: MettleUp-2.ips")])

    def test_no_report_no_line(self):
        self.assertEqual(self.lines(), [])

    def test_app_only_prints_our_reports(self):
        self.put("a.ips", report(TOOL_THREAD))
        self.put("b.ips", report([("MettleUp", "main")]))
        p = [os.path.join(self.d, "crashes", n) for n in ("a.ips", "b.ips")]
        r = subprocess.run([sys.executable, os.path.join(HERE, "ios_crash_owner.py"), "--app-only"] + p,
                           capture_output=True, text=True)
        self.assertEqual(r.stdout.split("\n"), [p[1], ""])


if __name__ == "__main__":
    unittest.main()
