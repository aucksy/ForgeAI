"""TF-242: ios.yml's Maestro wrapper gives a do-not-retry flow one new run ONLY when Apple's test tool itself died.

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
STUB = """#!/bin/bash
n=$(cat "$STATE" 2>/dev/null || echo 0); n=$((n+1)); echo $n > "$STATE"
while [ $# -gt 0 ]; do [ "$1" = --debug-output ] && out="$2"; shift; done
if [ $n = 1 ]; then mkdir -p "$out/1"; echo "$TOOL_LOG" > "$out/1/xctest_runner_1.log"; echo "$FIRST"; exit 1; fi
echo "Tap on Next... COMPLETED"; exit ${SECOND:-0}
"""


@unittest.skipIf(os.name == "nt" or not shutil.which("bash"), "needs a Unix bash; runs in CI")
class ToolDied(unittest.TestCase):
    def run_flow(self, first, tool_log, name="ios-rest-alert", second="0"):
        text = (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8")
        m = re.search(r"mwrap/maestro\" <<'WRAP'\n(.*?)\n\s*WRAP\n", text, re.S)
        self.assertIsNotNone(m, "the wrapper is not in ios.yml")
        no_retry = re.search(r'IOS_NO_RETRY: "([^"]+)"', text).group(1)
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / ".maestro/bin").mkdir(parents=True)
            (d / "bin").mkdir()
            files = {d / "wrap": textwrap.dedent(m.group(1)) + "\n", d / ".maestro/bin/maestro": STUB,
                     d / "bin/xcrun": "#!/bin/bash\n", d / "bin/pkill": "#!/bin/bash\n", d / "bin/sleep": "#!/bin/bash\n/bin/sleep 0.05\n"}
            for p, t in files.items():
                p.write_text(t, encoding="utf-8")
                p.chmod(0o755)
            env = {**os.environ, "HOME": str(d), "RUNNER_TEMP": str(d), "PATH": f"{d / 'bin'}:{os.environ['PATH']}",
                   "GITHUB_WORKSPACE": str(ROOT), "APP": "a.app", "IOS_NO_RETRY": no_retry, "STATE": str(d / "n"),
                   "FIRST": first, "TOOL_LOG": tool_log, "SECOND": second, "TRYOUT_FLOWS": ""}
            r = subprocess.run(["bash", str(d / "wrap"), "--device", "U", "test", f"qa/{name}.yaml",
                                "--debug-output", str(d / "out")], capture_output=True, text=True, env=env, cwd=d)
            return r.returncode, r.stdout, int((d / "n").read_text())

    def test_a_dead_tool_gets_one_new_run_and_no_flaky_line(self):
        rc, out, runs = self.run_flow("Tap on Next...", DIED)
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("TOOL DIED ios-rest-alert", out)
        self.assertNotIn("FLAKY", out)

    def test_a_failed_step_is_never_run_again_even_with_a_dead_tool(self):
        rc, out, runs = self.run_flow('Assert that "Skip rest" is visible... FAILED', DIED)
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_stop_without_the_tools_own_words_is_not_run_again(self):
        rc, out, runs = self.run_flow("Tap on Next...", "all fine")
        self.assertEqual((rc, runs), (1, 1), out)

    def test_a_dead_tool_and_a_second_red_stays_red(self):
        rc, out, runs = self.run_flow("Tap on Next...", DIED, second="1")
        self.assertEqual((rc, runs), (1, 2), out)

    def test_an_unprotected_flow_with_a_failed_step_is_still_flaky(self):
        rc, out, runs = self.run_flow("x... FAILED", "all fine", name="ios-first-screens")
        self.assertEqual((rc, runs), (0, 2), out)
        self.assertIn("FLAKY ios-first-screens", out)


if __name__ == "__main__":
    unittest.main()
