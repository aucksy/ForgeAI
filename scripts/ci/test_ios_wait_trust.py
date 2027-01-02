"""TF-457: an iPhone test starts only when one secure call works inside the simulator.

Runs the real ios_wait_trust.sh with stand-ins for xcrun, curl, perl and sleep.
    python3 -m unittest discover -s scripts/ci -p 'test_ios_wait_trust.py'
"""
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "ci"))
import qa_label  # noqa: E402

SCRIPT = ROOT / "scripts/ci/ios_wait_trust.sh"
# The n-th secure call prints line n of $D/answers (the last line stays); "HANG" ends as perl's alarm does.
XCRUN = """#!/bin/bash
echo "$*" >> "$D/calls"
case "$*" in
  *swiftc*) [ -n "$NOBUILD" ] && { echo "error: no such module"; exit 1; }
            while [ $# -gt 1 ]; do shift; done; printf '#!/bin/bash\\n' > "$1"; chmod +x "$1" ;;
  *"log show"*) n=$(cat "$D/busy" 2>/dev/null || echo 0)
            [ "$n" -gt 0 ] && { echo $((n-1)) > "$D/busy"; echo "trustd SecKeyVerifySignature"; } ;;
  *ios_net_probe*) k=$(cat "$D/k" 2>/dev/null || echo 0); k=$((k+1)); echo $k > "$D/k"
            a=$(sed -n "${k}p" "$D/answers"); [ -n "$a" ] || a=$(tail -1 "$D/answers")
            [ "$a" = HANG ] && exit 142
            echo "$a"; case "$a" in "NET OK"*) exit 0 ;; *) exit 1 ;; esac ;;
esac
exit 0
"""


@unittest.skipIf(not shutil.which("bash") or (os.name == "nt" and "Git" not in str(shutil.which("bash"))), "needs bash")
class WaitTrust(unittest.TestCase):
    def go(self, answers, busy=0, curl=0, nobuild=""):
        with tempfile.TemporaryDirectory() as t:
            d = pathlib.Path(t)
            (d / "bin").mkdir()
            for name, text in (("xcrun", XCRUN), ("curl", "#!/bin/bash\nexit %d\n" % curl), ("sleep", "#!/bin/bash\n"),
                               ("perl", '#!/bin/bash\nshift 3\nexec "$@"\n')):
                (d / "bin" / name).write_text(text, encoding="utf-8", newline="\n")
                (d / "bin" / name).chmod(0o755)
            (d / "answers").write_text("\n".join(answers) + "\n", encoding="utf-8", newline="\n")
            (d / "busy").write_text(str(busy), encoding="utf-8")
            (d / "log.pid").write_text("999999", encoding="utf-8")
            env = dict(os.environ, D=d.as_posix(), RUNNER_TEMP=d.as_posix(), OUT=d.as_posix(), UDID="PHONE-1", NOBUILD=nobuild,
                       GITHUB_WORKSPACE=ROOT.as_posix())
            # -e, as GitHub runs a step: the wait must never end it.
            r = subprocess.run(["bash", "-e", "-c", 'cd "$D"; export PATH="$PWD/bin:$PATH"; . "%s"; wait_trust PHONE-1; echo STEP GOES ON'
                                % SCRIPT.as_posix()], env=env, capture_output=True, text=True, timeout=120)
            calls = (d / "calls").read_text(encoding="utf-8") if (d / "calls").exists() else ""
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue(r.stdout.rstrip().endswith("STEP GOES ON"), r.stdout + r.stderr)
        return r.stdout, calls

    def test_a_phone_that_is_online_starts_at_once(self):
        out, calls = self.go(["NET OK 200"], busy=2)
        self.assertIn("1 signature checks", out)
        self.assertEqual(calls.count("ios_net_probe https"), 1)
        self.assertNotIn("shutdown", calls)
        self.assertNotIn("::", out)

    def test_an_error_page_is_an_answer(self):
        _, calls = self.go(["NET OK 503"])
        self.assertNotIn("shutdown", calls)

    def test_one_slow_answer_is_no_reason_to_restart(self):
        _, calls = self.go(["NET FAIL -1200", "NET OK 200"])
        self.assertNotIn("shutdown", calls)

    def test_a_stuck_phone_starts_again_one_time(self):
        out, calls = self.go(["NET FAIL -1200"] * 3 + ["NET OK 200"])
        self.assertEqual(calls.count("shutdown PHONE-1"), 1)
        self.assertLess(calls.index("shutdown PHONE-1"), calls.index("simctl boot PHONE-1"))
        self.assertIn("log stream", calls)
        self.assertNotIn("::error::", out)

    def test_a_phone_that_hangs_starts_again(self):
        _, calls = self.go(["HANG", "HANG", "HANG", "NET OK 200"])
        self.assertEqual(calls.count("shutdown PHONE-1"), 1)

    def test_still_stuck_reads_as_a_cloud_fault(self):
        out, calls = self.go(["NET FAIL -1200"])
        self.assertEqual(calls.count("shutdown PHONE-1"), 1)
        line = next(l for l in out.splitlines() if l.startswith("::error::"))
        log = line.replace("::error::", "##[error]") + "\n##[error]ios-gym-tab-join failed (exit 1), see maestro-r1131g.log"
        self.assertEqual(qa_label.label_log(log)["label"], "CLOUD MACHINE")

    def test_the_mac_itself_is_offline(self):
        out, calls = self.go(["NET FAIL -1009"], curl=6)
        self.assertNotIn("shutdown", calls)
        self.assertIn("the Mac itself gets no answer", out)
        self.assertNotIn("::error::", out)

    def test_no_probe_means_the_old_wait(self):
        out, calls = self.go(["NET FAIL -1200"], busy=1, nobuild="1")
        self.assertIn("could not be built", out)
        self.assertNotIn("shutdown", calls)
        out, calls = self.go(["dyld: cannot start this program"])
        self.assertNotIn("shutdown", calls)
        self.assertNotIn("::error::", out)

    def test_ios_yml_has_one_wait_only(self):
        text = (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8")
        self.assertNotIn("wait_trust() {", text, "use scripts/ci/ios_wait_trust.sh, no copy")
        steps = re.split(r"\n      - name: ", text)
        users = [s for s in steps if re.search(r"^\s+wait_trust \"", s, re.M)]
        self.assertGreaterEqual(len(users), 10)
        for s in users:
            self.assertLess(s.find("scripts/ci/ios_wait_trust.sh"), s.find('wait_trust "'), s.splitlines()[0])
            self.assertIn('. "$GITHUB_WORKSPACE/scripts/ci/ios_wait_trust.sh"', s, s.splitlines()[0])

    def test_a_fresh_phone_with_an_online_gym_waits_first(self):
        # TF-674 (run 53101086541, 1 Jan 2027): the try-out step started a new small iPhone and joined an online gym at
        # once. The phone was busy, our server's answer did not come in 15 s, and the flow went red on its first try.
        text = (ROOT / ".github/workflows/ios.yml").read_text(encoding="utf-8")
        steps = [s for s in re.split(r"\n      - name: ", text) if 'boot "$SMALL"' in s and "gym_create_online" in s]
        self.assertGreaterEqual(len(steps), 7)
        for s in steps:
            self.assertRegex(s, r'wait_trust "|process == "trustd"', s.splitlines()[0])


if __name__ == "__main__":
    unittest.main()
