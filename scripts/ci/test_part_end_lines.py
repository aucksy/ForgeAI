#!/usr/bin/env python3
"""R-1099 (faster-release-check, D2 and D5): every part of the phone test writes its own end line, and every piece one
scan line, in the exact words the release check reads (scripts/ci/phone_gate.py UPART_GREEN and its red form)."""
import importlib.util
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_label  # noqa: E402
import qa_shards  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
QA = os.path.join(ROOT, "apps", "mobile", "qa")
spec = importlib.util.spec_from_file_location("qa_report", os.path.join(QA, "qa_report.py"))
qa_report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qa_report)


def text_of(name):
    with open(os.path.join(QA, name), encoding="utf-8") as f:
        return f.read()


RUNNER = text_of("run-device-qa.sh")
BOTH = "\n".join(ln for ln in (RUNNER + text_of("uat-wp4b.sh")).splitlines() if not ln.lstrip().startswith("#")
                 and "log \"OLD PART FAILED" not in ln)


def names(var):
    return re.search(rf'^{var}="([^"]*)"', RUNNER, re.M).group(1).split()


class EveryPartHasAnEndLine(unittest.TestCase):
    def test_every_part_runs_through_upart_or_between_begin_and_end(self):
        every = set(names("OLD_PARTS") + names("UAT_PARTS") + names("GATE_PARTS"))
        upart = set(re.findall(r"\bupart (\w+) part_", BOTH))
        begin = re.findall(r"\boldpart_begin (\w+)", BOTH)
        end = re.findall(r"\boldpart_end (\w+)", BOTH)
        self.assertEqual(sorted(begin), sorted(set(begin)), "a part begins twice")
        self.assertEqual(sorted(begin), sorted(end))
        self.assertEqual(sorted(every - upart - set(begin)), [], "these parts would write no end line")
        self.assertEqual(sorted(upart & set(begin)), [])

    def test_the_whole_rounds_parts_are_covered(self):
        whole = {p for _, parts in qa_shards.SHARDS for p in parts.split() if p != "none"}
        for split in (qa_shards.UAT_SPLIT, qa_shards.GATE_SPLIT):
            whole |= {p for parts in split.values() for p in parts.split()}
        have = set(re.findall(r"\b(?:upart|oldpart_begin) (\w+)", BOTH))
        self.assertEqual(sorted(whole - have), [])

    def test_begin_and_end_take_turns(self):
        seen = re.findall(r"\boldpart_(begin|end) (\w+)", BOTH)
        for (a, x), (b, y) in zip(seen[::2], seen[1::2]):
            self.assertEqual((a, b, x), ("begin", "end", y))

    def test_the_red_list_is_made_once_before_the_first_part(self):
        self.assertEqual(RUNNER.count('\nUPART_REDS=""'), 1, "a second one would forget the red old parts")
        self.assertLess(RUNNER.index('\nUPART_REDS=""'), RUNNER.index("oldpart_begin a\n"))


class OldPartInBash(unittest.TestCase):
    """The two functions of the runner itself, run by bash."""

    def run_parts(self, body):
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        i = RUNNER.index('UPART_REDS=""')
        fn = RUNNER[i:RUNNER.index("\n}\n", RUNNER.index("oldpart_end() {")) + 3]
        j = RUNNER.index("qa_server_missing() {")
        fn += RUNNER[j:RUNNER.index("\n}\n", j) + 3]
        script = "\n".join(["set -u", "OUT=.", "status=0", 'QA_ONLY_LIST="br"', "qa_failfast() { :; }",
                            'log() { echo "[qa] $*"; }', fn, body,
                            'echo "status outside: $status reds:$UPART_REDS"', ""])
        with open(os.path.join(t, "run.sh"), "w", encoding="utf-8", newline="\n") as f:
            f.write(script)
        r = subprocess.run([bash, "run.sh"], cwd=t, capture_output=True, text=True, timeout=60)
        return (r.stdout + r.stderr).splitlines()

    def test_green(self):
        self.assertEqual(self.run_parts("oldpart_begin m\n:\noldpart_end m"),
                         ["[qa] PART M PASSED on its first try", "status outside: 0 reds:"])

    def test_one_red_step_of_several_is_red_and_the_next_part_is_judged_alone(self):
        got = self.run_parts("oldpart_begin h\nstatus=1\n:\noldpart_end h\noldpart_begin h3\n:\noldpart_end h3")
        self.assertEqual(got, ["[qa] PART H FAILED", "[qa] PART H3 PASSED on its first try", "status outside: 0 reds: h"])

    def test_a_red_from_before_the_part_stays_outside(self):
        got = self.run_parts("status=1\noldpart_begin a\noldpart_end a")
        self.assertEqual(got, ["[qa] PART A PASSED on its first try", "status outside: 1 reds:"])

    def test_a_skipped_part_gets_no_end_line(self):
        got = self.run_parts("oldpart_begin br\nqa_server_missing BR 'no server'\noldpart_end br")
        self.assertEqual(got, ["[qa] PART BR SKIPPED (partial run): no server", "status outside: 0 reds:"])

    def test_a_missing_command_inside_the_part_is_red(self):
        got = self.run_parts("oldpart_begin uatc\necho part_uat_core >> not-found.txt\noldpart_end uatc")
        self.assertEqual(got, ["[qa] PART UATC FAILED", "status outside: 0 reds: uatc"])


class UnlockInBash(unittest.TestCase):
    """TF-657: the PIN that part U731 sets goes away for sure. adb is a pretend phone: "$1" says how it answers."""

    PHONE = """
sleep() { :; }
adb() {
  shift
  echo "$*" >> calls.txt
  case "$*" in
    "dumpsys window") [ -e locked ] && echo "  isKeyguardShowing=true" || echo "  isKeyguardShowing=false" ;;
    "locksettings clear --old 1111") [ "$PHONE" = good ] && rm -f pin; [ -e pin ] && echo "not cleared" || echo "Lock credential cleared" ;;
    "wm dismiss-keyguard") [ -e pin ] || rm -f locked ;;
    "input text 1111") touch typed ;;
    "input keyevent KEYCODE_ENTER") [ "$PHONE" = types ] && [ -e typed ] && rm -f locked pin ;;
  esac
  return 0
}
touch locked pin
"""

    def run_unlock(self, phone):
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        i = RUNNER.index("r731_locked() {")
        fn = RUNNER[i:RUNNER.index("\n}\n", RUNNER.index("r731_unlock() {")) + 3]
        script = "\n".join(["set -uo pipefail", "OUT=.", 'log() { echo "[qa] $*"; }', f"PHONE={phone}", self.PHONE, fn,
                            'r731_unlock; echo "rc $?"', ""])
        with open(os.path.join(t, "run.sh"), "w", encoding="utf-8", newline="\n") as f:
            f.write(script)
        r = subprocess.run([bash, "run.sh"], cwd=t, capture_output=True, text=True, timeout=60)
        return (r.stdout + r.stderr).splitlines()

    def test_the_clear_works(self):
        self.assertEqual(self.run_unlock("good"), ["[qa] UAT R731: the phone is unlocked (try 1)", "rc 0"])

    def test_the_clear_does_nothing_then_the_pin_opens_it(self):
        self.assertEqual(self.run_unlock("types"), ["[qa] UAT R731: the phone is unlocked (try 2)", "rc 0"])

    def test_a_phone_that_stays_locked_is_said_and_is_red(self):
        self.assertEqual(self.run_unlock("stuck"),
                         ["[qa] UAT R731: the phone is still locked after 6 tries (u731-unlock.txt)", "rc 1"])

    def test_the_part_unlocks_before_the_app_opens_again_and_at_its_end(self):
        body = RUNNER[RUNNER.index("\npart_u731() {"):]
        body = body[:body.index("\n}\n")]
        self.assertEqual(body.count("r731_unlock"), 2)
        self.assertLess(body.index("r731_unlock"), body.index("uat_flow uatr731 "))
        self.assertGreater(body.rindex("r731_unlock"), body.index("uat_flow uatr731 "))


PKG = "com.mettleup.app"
HEAD = "12-22 10:00:0%d.000  100  200 "
CAUGHT = HEAD % 1 + "W ReactNativeJS: '[ForgeErr] db/open Error: database is locked'"
FALLBACK = (HEAD % 2 + "W ReactNativeJS: '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); "
            "https://forgeai.aakashpahuja.in/sb for 10 minutes'")


class ScanLines(unittest.TestCase):
    def scan(self, log, final="", dropbox="", timeline=""):
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        if log is not None:
            os.makedirs(os.path.join(t, "part-m"))
            for name, body in ((os.path.join("part-m", "logcat-m.txt"), log), ("logcat.txt", final),
                               ("dropbox.txt", dropbox), ("timeline.txt", timeline)):
                with open(os.path.join(t, name), "w", encoding="utf-8") as f:
                    f.write(body)
        r = subprocess.run([sys.executable, os.path.join(QA, "qa_report.py"), "scan", t], capture_output=True, text=True,
                           encoding="utf-8", env=dict(os.environ, PYTHONIOENCODING="utf-8"))
        lines = [ln for ln in r.stdout.splitlines() if ln.startswith("[qa] SCAN")]
        return r.returncode, lines

    def test_clean(self):
        self.assertEqual(self.scan("nothing\n"), (0, ["[qa] SCAN CLEAN"]))

    def test_no_device_log_is_not_clean(self):
        self.assertEqual(self.scan(None)[1], ["[qa] SCAN NOT DONE: no device log was saved"])

    def test_each_type(self):
        crash = (HEAD % 3 + "E AndroidRuntime: FATAL EXCEPTION: main\n" + HEAD % 3 + f"E AndroidRuntime: Process: {PKG}, PID: 1\n"
                 + HEAD % 3 + "E AndroidRuntime: java.lang.IllegalStateException: x\n")
        rc, lines = self.scan(crash + CAUGHT + "\n", final=HEAD % 4 + f"E ActivityManager: ANR in {PKG}\n")
        self.assertEqual(rc, 1)
        self.assertEqual([ln.split(": ", 1)[0] for ln in lines],
                         ["[qa] SCAN FOUND crash", "[qa] SCAN FOUND anr", "[qa] SCAN FOUND app_error"])
        self.assertIn("IllegalStateException", lines[0])
        self.assertIn("database is locked", lines[2])

    def test_dropbox(self):
        for tag, kind in (("data_app_anr", "anr"), ("data_app_crash", "crash"), ("data_app_native_crash", "crash")):
            drop = f"x\n2026-12-22 10:00:00 {tag} (text, 9 bytes)\nProcess: {PKG}\nPID: 1\n"
            self.assertTrue(self.scan("", dropbox=drop)[1][0].startswith(f"[qa] SCAN FOUND {kind}: DROPBOX REPORT"), tag)

    def test_the_servers_fallback_line_of_a_red_part_is_network(self):
        # part M has no result file here, so it did not pass and its fallback line is a finding
        rc, lines = self.scan(FALLBACK + "\n")
        self.assertEqual((rc, len(lines)), (1, 1))
        self.assertTrue(lines[0].startswith("[qa] SCAN FOUND network: CAUGHT ERROR (M)"), lines)

    def test_every_type_keeps_a_line_when_one_type_is_loud(self):
        finds = [f"JS ERROR (M): line {i}" for i in range(30)] + ["ANR (M): x", "SERVER OR NETWORK DOWN? (M): 3 events",
                                                                 "something new"]
        lines = qa_report.scan_lines(finds)
        kinds = [re.match(r"\[qa\] SCAN FOUND (\w+): ", ln).group(1) for ln in lines]
        self.assertEqual({k: kinds.count(k) for k in kinds}, {"anr": 1, "app_error": 11, "network": 1, "other": 1})
        self.assertIn("app_error: 20 more", " ".join(lines))


class LabellerReadsTheNewLines(unittest.TestCase):
    def rows(self, timeline):
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        with open(os.path.join(t, "timeline.txt"), "w", encoding="utf-8") as f:
            f.write(timeline)
        return [r["why"] for r in qa_label.label_dir(t)["rows"]]

    def test_the_end_line_adds_no_second_row(self):
        got = self.rows("[qa] part M start\n[qa] PART M FAILED (backup survives a reinstall): x\n[qa] PART M FAILED\n"
                        "[qa] SCAN FOUND app_error: JS ERROR (M): FAILED to read\n")
        self.assertEqual(got, ["PART M FAILED (backup survives a reinstall): x"])

    def test_a_part_with_only_its_end_line_keeps_its_row(self):
        got = self.rows("[qa] part M start\n[qa] PART M FAILED (x)\n[qa] PART M FAILED\n[qa] part UH start\n[qa] PART UH FAILED\n")
        self.assertEqual(got, ["PART M FAILED (x)", "PART UH FAILED"])


if __name__ == "__main__":
    unittest.main()
