"""The watch walk-through scripts ask again when an answer of the watch breaks off (TF-447, run 51896284018).
A pretend adb gives the answers of a list, one for each question; the real watch_ask.sh reads them."""
import os, re, stat, subprocess, tempfile, unittest

HERE = os.path.dirname(os.path.abspath(__file__))
SCRIPTS = ("watch_dim_aod_off_uat.sh", "watch_dim_uat.sh", "watch_keep_screen_uat.sh")


def run(answers, line):
    """Run one line of bash after watch_ask.sh; question number n gets answers[n] (the last one for every later one)."""
    with tempfile.TemporaryDirectory() as d:
        d = d.replace("\\", "/")
        for i, a in enumerate(answers):
            with open(f"{d}/a{i}", "w", newline="\n") as f:
                f.write(a)
        adb = f"{d}/adb"
        with open(adb, "w", newline="\n") as f:
            f.write('#!/usr/bin/env bash\nD="$(dirname "$0")"\nn=$(cat "$D/n" 2>/dev/null || echo 0)\n'
                    f'echo $((n + 1)) > "$D/n"\n[ "$n" -gt {len(answers) - 1} ] && n={len(answers) - 1}\ncat "$D/a$n"\n')
        os.chmod(adb, os.stat(adb).st_mode | stat.S_IEXEC)
        with open(f"{HERE}/watch_ask.sh", encoding="utf-8") as f:
            code = f.read()
        with open(f"{d}/go.sh", "w", newline="\n", encoding="utf-8") as f:
            f.write('set -uo pipefail\nPATH="$(cd "$(dirname "$0")" && pwd):$PATH"\nASK_WAIT=0\n' + code + "\n" + line + '\necho "asked=$(cat "$(dirname "$0")/n")"\n')
        p = subprocess.run(["bash", f"{d}/go.sh"], capture_output=True, text=True, timeout=60)
        return p.stdout.strip()


AWAKE = "Power Manager State:\r\n  mWakefulness=Awake\r\n  mWakefulnessChanging=false\r\n"
DOZING = AWAKE.replace("=Awake", "=Dozing")


class WatchAsk(unittest.TestCase):
    def test_a_broken_answer_is_asked_again(self):
        self.assertEqual(run(["", AWAKE], "screen_state"), "Awake\nasked=2")
        self.assertEqual(run(["Power Manager State:\r\n", "", DOZING], "screen_state"), "Dozing\nasked=3")

    def test_a_whole_answer_is_asked_once(self):
        self.assertEqual(run([DOZING], "screen_state"), "Dozing\nasked=1")

    def test_no_answer_is_never_off(self):
        self.assertEqual(run([""], 'w="$(screen_state)"; echo "$w"; is_off "$w" && echo off || echo "not off"'), "NoAnswer\nnot off\nasked=4")

    def test_only_a_sleeping_state_is_off(self):
        self.assertEqual(run([""], 'for w in Dozing Asleep Dreaming Awake NoAnswer ""; do is_off "$w" && echo "$w"; done; ask x y >/dev/null'), "Dozing\nAsleep\nDreaming\nasked=4")

    def test_the_scripts_use_it(self):
        for s in SCRIPTS:
            with open(f"{HERE}/{s}", encoding="utf-8") as f:
                t = f.read()
            self.assertIn("/watch_ask.sh", t, s)
            self.assertEqual(re.findall(r'!= "Awake"', t), [], f"{s}: use is_off, an empty answer is not 'off'")
            self.assertEqual(re.findall(r"dumpsys (?:power|window)[^\n]*grep -m1[^\n]*mWakefulness", t), [], s)


if __name__ == "__main__":
    unittest.main()
