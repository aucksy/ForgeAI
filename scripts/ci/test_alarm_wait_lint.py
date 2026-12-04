"""Self-test for the alarm-wait lint (R-896, 4 Dec 2026). Seconds; no emulator.

Run: python3 -m unittest discover -s scripts/ci -p 'test_alarm_wait_lint.py'   (ci.yml runs it)
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import alarm_wait_lint as A  # noqa: E402

# Part u731 as it was on 0.81.0 (red on slow emulators): a fixed 18 x 10 s = 180 s look for the card's pause.
OLD_U731 = """part_u731() {
  if uat_clock_set $(( t0 + 75 * 60 )); then
    # The card's alarm is inexact (setAndAllowWhileIdle): give it up to 3 minutes.
    for i in $(seq 1 18); do
      adb shell dumpsys notification --noredact > "$OUT/u731-notif.txt" 2>/dev/null
      python3 "$QA_DIR/notif.py" live-paused "$OUT/u731-notif.txt" "Paused · " "Complete set" > "$OUT/u731-check.txt" 2>&1 && break
      sleep 10
    done
  fi
}
"""
NEW_U731 = OLD_U731.replace("seq 1 18", "seq 1 186")
# C6b before R-896: one look 8 s after the rest's end at an alert the step itself says may be late.
OLD_C6B = """    rest_asleep c6b true
    step C6b 4 phone "the alert still comes (perhaps late)" -- phone over-any "$C_OUT/c6b-after.txt" "$DUE"
"""
WAIT_ALERT = """wait_alert() {
  local name=$1 waited=0
  while ! phone over-any "$C_OUT/$name-after.txt" "$DUE" >/dev/null 2>&1; do
    [ "$waited" -ge 900 ] && break
    sleep 30
    waited=$((waited + 30))
  done
  phone over-any "$C_OUT/$name-after.txt" "$DUE"
}
"""
SHORT_FLOW = """appId: com.mettleup.app
---
- extendedWaitUntil:
    visible: 'Paused at .*: no sets for an hour\\. Tick a set to carry on, or finish the workout\\.'
    timeout: 30000
"""


class Runner(unittest.TestCase):
    def test_the_old_u731_wait_fails(self):
        out = A.sh_problems(Path("run-device-qa.sh"), OLD_U731)
        self.assertEqual(len(out), 1)
        self.assertIn("waits 180 s for live-card-idle-pause", out[0])

    def test_the_new_u731_wait_passes(self):
        self.assertEqual(A.sh_problems(Path("run-device-qa.sh"), NEW_U731), [])

    def test_a_single_look_at_a_late_alert_fails(self):
        out = A.sh_problems(Path("run-conditions.sh"), OLD_C6B)
        self.assertEqual(len(out), 1)
        self.assertIn("waits 0 s for rest-alert-may-be-late", out[0])

    def test_a_while_loop_with_a_long_enough_cap_passes(self):
        self.assertEqual(A.sh_problems(Path("run-conditions.sh"), WAIT_ALERT), [])
        self.assertEqual(len(A.sh_problems(Path("run-conditions.sh"), WAIT_ALERT.replace("-ge 900", "-ge 120"))), 2)

    def test_a_comment_is_not_a_look(self):
        self.assertEqual(A.sh_problems(Path("x.sh"), "# notif.py live-paused once\n"), [])


class Flows(unittest.TestCase):
    def test_a_short_maestro_wait_on_the_idle_pause_fails(self):
        out = A.yaml_problems(Path("f.yaml"), SHORT_FLOW)
        self.assertEqual(len(out), 1)
        self.assertEqual(A.yaml_problems(Path("f.yaml"), SHORT_FLOW.replace("30000", "150000")), [])


class Code(unittest.TestCase):
    def test_a_new_inexact_alarm_must_be_listed(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "Nudge.kt"
            p.write_text("object Nudge {\n  fun later(am: AlarmManager) {\n"
                         "    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi)\n  }\n}\n", encoding="utf-8")
            found = A.code_alarms(Path(d))
        self.assertEqual(found, {"Nudge.kt:later": [3]})
        self.assertTrue(any("Nudge.kt:later" in p and "not in ALARMS" in p for p in A.code_problems(found)))

    def test_exact_alarms_are_not_inexact(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "R.kt").write_text("fun a() {\n  am.setAlarmClock(info, pi)\n"
                                          "  am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi)\n}\n",
                                          encoding="utf-8")
            self.assertEqual(A.code_alarms(Path(d)), {})


class Repo(unittest.TestCase):
    def test_the_repo_passes(self):
        self.assertEqual(A.all_problems(), [])


if __name__ == "__main__":
    unittest.main()
