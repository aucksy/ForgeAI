"""TF-242: ios.yml's Maestro wrapper gives a do-not-retry flow one new run ONLY when Apple's test tool itself died,
or (TF-248) when the phone's own log proves that the tool dropped its touch during a tap.

Runs the real wrapper text from ios.yml with stand-ins for maestro, xcrun and pkill.
    python3 -m unittest discover -s scripts/ci -p 'test_ios_tool_died.py'
"""
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import textwrap
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
DIED = "<unknown>:0: error: -[x.x testHttpServer] : Failed to get screenshot: Timed out while requesting screenshot."
UP = "2026-12-23 03:16:18.332603+0000  localhost backboardd[1653]: [com.apple.BackBoard:TouchEvents] cancel -- digitizer did disappear:<BKDirectTouchState: 0x10e30d340>\n"
CUT = ("2026-12-23 03:16:%s.333088+0000  localhost backboardd[1653]: [com.apple.BackBoard:TouchEvents] canceling paths contacts: "
       "[pathIndex: 2; touchIdentifier: 15; touching; locked; destinations: ((hitTest))]")
STUB = """#!/bin/bash
n=$(cat "$STATE" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$STATE"
while [ $# -gt 0 ]; do [ "$1" = --debug-output ] && out="$2"; shift; done
if [ "$n" -le "${SILENT:-0}" ]; then mkdir -p "$out/q$n"; echo "Executed 0 tests, with 0 failures" > "$out/q$n/xctest_runner_$n.log"; /bin/sleep 60; exit 1; fi
if [ -n "$SLOW" ]; then mkdir -p "$out/s/flow/logs"; echo "Executed 0 tests" > "$out/s/xctest_runner_1.log"; echo RUNNING > "$out/s/flow/logs/maestro.log"; /bin/sleep 2; echo "Tap on Next... COMPLETED"; exit 0; fi
if [ $n = 1 ] && [ -z "$SILENT" ]; then mkdir -p "$out/1"; echo "$TOOL_LOG" > "$out/1/xctest_runner_1.log"; echo "$PHONE_LOG" > "$out/1/device-simulator.log"; echo "$FIRST"; exit 1; fi
if [ $n = 2 ] && [ -n "$PHONE_LOG2" ]; then mkdir -p "$out/2"; echo "$PHONE_LOG2" > "$out/2/device-simulator.log"; exit 1; fi
echo "Tap on Next... COMPLETED"; exit ${SECOND:-0}
"""


@unittest.skipIf(os.name == "nt" or not shutil.which("bash"), "needs a Unix bash; runs in CI")
class ToolDied(unittest.TestCase):
    def run_flow(self, first, tool_log, name="ios-rest-alert", second="0", phone_log="", flow=None, phone_log2="", keep="0", final="", silent="", slow=""):
        text = (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8")
        m = re.search(r"mwrap/maestro\" <<'WRAP'\n(.*?)\n\s*WRAP\n", text, re.S)
        self.assertIsNotNone(m, "the wrapper is not in ios.yml")
        no_retry = re.search(r'IOS_NO_RETRY: "([^"]+)"', text).group(1)
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / ".maestro/bin").mkdir(parents=True)
            (d / "bin").mkdir()
            files = {d / "wrap": textwrap.dedent(m.group(1)) + "\n", d / ".maestro/bin/maestro": STUB,
                     d / "bin/xcrun": "#!/bin/bash\necho xcrun $*\n", d / "bin/pkill": "#!/bin/bash\n", d / "bin/sleep": "#!/bin/bash\n/bin/sleep 0.05\n"}
            for p, t in files.items():
                p.write_text(t, encoding="utf-8")
                p.chmod(0o755)
            env = {**os.environ, "HOME": str(d), "RUNNER_TEMP": str(d), "PATH": f"{d / 'bin'}:{os.environ['PATH']}",
                   "GITHUB_WORKSPACE": str(ROOT), "APP": "a.app", "IOS_NO_RETRY": no_retry, "STATE": str(d / "n"),
                   "FIRST": first, "TOOL_LOG": tool_log, "PHONE_LOG": phone_log, "PHONE_LOG2": phone_log2, "KEEP_APP": keep, "FINAL_RED": final, "SECOND": second, "SILENT": silent, "SLOW": slow, "TRYOUT_FLOWS": ""}
            r = subprocess.run(["bash", str(d / "wrap"), "--device", "U", "test", flow or f"qa/{name}.yaml",
                                "--debug-output", str(d / "out")], capture_output=True, text=True, env=env, cwd=d)
            return r.returncode, r.stdout, int((d / "n").read_text())

    def test_a_dead_tool_gets_one_new_run_and_no_flaky_line(self):
        rc, out, runs = self.run_flow("Tap on Next...", DIED)
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("TOOL DIED ios-rest-alert", out)
        self.assertNotIn("FLAKY", out)

    def test_a_test_tool_that_never_comes_is_stopped_and_gets_one_new_run(self):   # TF-512
        rc, out, runs = self.run_flow("", "", silent="1")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("TF-512", out)
        self.assertNotIn("FLAKY", out)

    def test_a_test_tool_that_never_comes_twice_is_red_and_ends(self):
        rc, out, runs = self.run_flow("", "", silent="2")
        self.assertNotEqual(rc, 0, out)
        self.assertEqual(runs, 2, out)

    def test_a_flow_that_has_begun_is_never_cut(self):
        rc, out, runs = self.run_flow("", "", slow="1")
        self.assertEqual((rc, runs), (0, 1), out)
        self.assertNotIn("TF-512", out)

    def test_a_link_the_simulator_did_not_open_gets_one_new_run(self):   # TF-251
        said = "Open forgeai://j/ABC...IllegalStateException\nSimulator device failed to open forgeai://j/ABC.\nOperation timed out"
        rc, out, runs = self.run_flow(said, "all fine", name="ios-gate-qr")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("TOOL DIED ios-gate-qr", out)
        rc, out, runs = self.run_flow(said.replace("Operation timed out", "no app for this link"), "all fine", name="ios-gate-qr")
        self.assertEqual((rc, runs), (1, 1), "a link that no app takes is a real red: " + out)

    def test_a_failed_step_is_never_run_again_even_with_a_dead_tool(self):
        rc, out, runs = self.run_flow('Assert that "Skip rest" is visible... FAILED', DIED)
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_stop_without_the_tools_own_words_is_not_run_again(self):
        rc, out, runs = self.run_flow("Tap on Next...", "all fine")
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_dead_tool_and_a_second_red_stays_red(self):
        rc, out, runs = self.run_flow("Tap on Next...", DIED, second="1")
        self.assertEqual((rc, runs), (1, 2), out)

    RED = 'Assert that "Skip rest" is visible... FAILED'

    def test_a_dropped_touch_gets_one_new_run_with_the_same_app(self):
        flow = str(ROOT / "apps/mobile/qa/ios-rest-alert-closed.yaml")   # it continues the workout of the flow before it
        rc, out, runs = self.run_flow(self.RED, "all fine", name="ios-rest-alert-closed", flow=flow, phone_log=UP + CUT % "18")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("TOUCH LOST ios-rest-alert-closed: the test tool dropped its touch at 2026-12-23 03:16:18", out)
        self.assertNotIn("FLAKY", out)
        self.assertNotIn("uninstall", out)

    def test_a_flow_that_starts_fresh_gets_the_app_installed_again(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", phone_log=UP + CUT % "18")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("simctl uninstall", out)

    def test_a_normal_end_of_a_touch_is_no_proof(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", phone_log=UP)
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_touch_that_iOS_cancelled_for_another_reason_is_no_proof(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", phone_log=UP + CUT % "25")
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_dropped_touch_and_a_second_red_stays_red(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", second="1", phone_log=UP + CUT % "18")
        self.assertEqual((rc, runs), (1, 2), out)
        self.assertIn("FAILED TWICE", out)

    def test_a_touch_dropped_in_the_new_run_too_gets_one_last_run(self):
        # 23 Dec 2026: about 1 tap in 30 on a slow Mac, so a long flow can lose a tap twice
        rc, out, runs = self.run_flow(self.RED, "all fine", phone_log=UP + CUT % "18", phone_log2=UP + CUT % "18")
        self.assertEqual((rc, runs), (0, 3), out)
        self.assertIn("TOUCH LOST ios-rest-alert", out)
        self.assertNotIn("FLAKY", out)

    def test_the_read_half_of_the_update_test_never_installs_the_app_again(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", name="ios-update-b-read", phone_log=UP + CUT % "18", keep="1")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertNotIn("uninstall", out)   # a new install would delete the workout that the test looks for
        rc, out, runs = self.run_flow(self.RED, "all fine", name="ios-update-b-read", keep="1")
        self.assertEqual((rc, runs), (1, 1), "a real red is final: " + out)

    def test_a_missing_saved_workout_is_final_whatever_tap_was_lost(self):
        final = re.search(r'half ios-update-b-read read "\$APP" 1 "([^"]+)"', (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8")).group(1)
        for said, want in (('No visible element found: ".*Wednesday, 23 Dec 2026.*Dips.*"', (1, 1)), ('Assertion is false: "^Profile$" is visible', (0, 2))):
            rc, out, runs = self.run_flow(said, "all fine", name="ios-update-b-read", keep="1", final=final, phone_log=UP + CUT % "18")
            self.assertEqual((rc, runs), want, said + out)

    def test_the_last_run_is_the_last_one(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", second="1", phone_log=UP + CUT % "18", phone_log2=UP + CUT % "18")
        self.assertEqual((rc, runs), (1, 3), out)
        self.assertIn("FAILED TWICE", out)

    def test_a_red_new_run_with_a_normal_touch_end_gets_no_last_run(self):
        rc, out, runs = self.run_flow(self.RED, "all fine", phone_log=UP + CUT % "18", phone_log2=UP)
        self.assertEqual((rc, runs), (1, 2), out)

    def test_an_unprotected_flow_with_a_failed_step_is_still_flaky(self):
        rc, out, runs = self.run_flow("x... FAILED", "all fine", name="ios-first-screens")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("FLAKY ios-first-screens", out)


class OnePhoneAtATime(unittest.TestCase):
    def test_a_step_turns_the_big_iphone_off_before_it_starts_a_small_one(self):
        # TF-248: two phones on one slow Mac, and Apple's driver did not start on the small one (twice in one landing).
        text = (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8").replace("\r\n", "\n")
        steps = [s for s in re.split(r"\n      - name: ", text) if 'simctl boot "$SMALL"' in s]
        self.assertGreater(len(steps), 5)
        for s in steps:
            before = s[:s.index('simctl boot "$SMALL"')]
            self.assertIn('simctl shutdown "$UDID"', before, s.splitlines()[0])
            if s is not steps[-1]:   # after the last one no flow needs the big iPhone
                self.assertIn('simctl boot "$UDID"', s, s.splitlines()[0])


if __name__ == "__main__":
    unittest.main()
