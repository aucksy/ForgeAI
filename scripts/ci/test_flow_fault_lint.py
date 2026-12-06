"""Tests for flow_fault_lint.py: each rule fails on the old flow that once turned a release run red (R-886, R-891),
passes on its fix, and the repo's flows pass today."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import flow_fault_lint as F  # noqa: E402

HEAD = "appId: com.mettleup.app\n---\n"

# uat-rel-r358-b-switch.yaml before 9b3290339 (runs 47260707437 / 47260713564).
OLD_R358B = HEAD + '- assertNotVisible: "New record.*"\n- assertNotVisible: ".*1,020 kg.*"\n'
NEW_R358B = HEAD + '- assertNotVisible: ".*in one workout.*1,020 kg.*|.*1,020 kg.*in one workout.*"\n'

# real-workout-w4b.yaml before e5b426f48 (run 47260738605): fast swipes toward the top while a mid-page line is
# out of view, then a bare check.
_W4B_STEP = """- runFlow:
    when:
      notVisible: '(Kg|Lb) lifted in the last 3 months · .*'
    commands:
      - swipe:
          start: 6%, 30%
          end: 6%, 75%
          duration: 600
      - waitForAnimationToEnd:
          timeout: 2000
"""
OLD_W4B = HEAD + _W4B_STEP * 4 + "- assertVisible: '(Kg|Lb) lifted in the last 3 months · .*'\n"
NEW_W4B = HEAD + _W4B_STEP.replace("duration: 600", "duration: 1500") * 2 + _W4B_STEP.replace(
    "start: 6%, 30%\n          end: 6%, 75%", "start: 6%, 75%\n          end: 6%, 30%").replace(
    "duration: 600", "duration: 1500") * 2 + "- assertVisible: '(Kg|Lb) lifted in the last 3 months · .*'\n"

# v0290-l.yaml before e5b426f48: 12 fast swipes down the page, then a bare check.
OLD_V0290L = HEAD + """- repeat:
    times: 12
    while:
      notVisible: "(26\\\\.5|12) × 11"
    commands:
      - swipe:
          start: 12%, 75%
          end: 12%, 35%
          duration: 500
- assertVisible: "(26\\\\.5|12) × 11"
"""

# uat-rel-4-workout.yaml before 199e6bb1e (run 47260726836).
OLD_UAT4 = HEAD + """- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^600.kg done · 960.kg to go$"
# in-view: the same Target box as the line found just above.
- assertVisible: "^Previous total: 1,440.kg · Today's target: 1,560.kg$"
"""
TOP_OF_PAGE = HEAD + "# in-view: the top of the page, brought back just above\n- assertVisible: 'Profile'\n"

# gate-anim.yaml before 299aa049b (runs 47260695427 / 47281418594).
OLD_ANIM = HEAD + """- tapOn:
    text: 'Mark .* set 1 complete'
    index: 0
- runFlow: sub-inuse-close.yaml
- tapOn:
    text: 'Mark .* set 2 complete'
    index: 0
# in-view: a short note that floats over the page and goes in seconds; no time to scroll
- extendedWaitUntil:
    visible: "New record.*"
    timeout: 5000
"""
NEW_ANIM = HEAD + """- tapOn:
    text: 'Mark .* set 1 complete'
- extendedWaitUntil:
    visible: "New record.*"
    timeout: 5000
- tapOn:
    text: 'Mark .* set 2 complete'
- assertNotVisible: "New record.*"
"""

# R-891, run 47265635214: run-device-qa.sh set the stand-in, then the flow restarted the app first.
OLD_SH = """part_u891() {
  if qa_gym shop; then
    inv_open "'mettleup://qa-plan?find=none'"
    uat_flow uatr891b uat-rel-r891-b-phone.yaml -e TCODE="$TCODE" || rc=1
    inv_open "'mettleup://qa-plan?find=off'"
  fi
}
"""
NEW_SH = OLD_SH.replace("    inv_open \"'mettleup://qa-plan?find=none'\"\n", "")
OLD_891_FLOW = HEAD + "- launchApp:\n    stopApp: true\n- openLink: \"mettleup://connect-gym\"\n"
NEW_891_FLOW = HEAD + ("- launchApp:\n    stopApp: true\n- openLink: \"mettleup://qa-plan?find=none\"\n"
                       "- openLink: \"mettleup://connect-gym\"\n")


def rules(text, name="f.yaml"):
    return [f.split(": ", 2)[1] for f in F.flow_faults(text, name)]


class OldMistakesFail(unittest.TestCase):
    def test_loose_negative_number_only(self):
        self.assertEqual(rules(OLD_R358B), ["loose-negative"])
        self.assertEqual(rules(NEW_R358B), [])

    def test_loose_negative_waiver_needs_a_reason(self):
        waived = OLD_R358B.replace('- assertNotVisible: ".*1,020', "# loose-ok: privacy, it must show nowhere\n"
                                   '- assertNotVisible: ".*1,020')
        self.assertEqual(rules(waived), [])
        short = OLD_R358B.replace('- assertNotVisible: ".*1,020', '# loose-ok: fine\n- assertNotVisible: ".*1,020')
        self.assertEqual(rules(short), ["loose-negative"])

    def test_whole_text_and_list_numbers_are_not_loose(self):
        self.assertFalse(F.number_only("^38$"))
        self.assertFalse(F.number_only("765 kg"))
        self.assertFalse(F.number_only("7\\. .*"))
        self.assertTrue(F.number_only(".*\\b38 kg.*"))
        self.assertTrue(F.number_only(".*98765.*"))
        self.assertFalse(F.number_only(".*in one workout.*1,020 kg.*"))

    def test_blind_swipes_w4b_and_v0290l(self):
        self.assertEqual(rules(OLD_W4B), ["blind-swipe"])
        self.assertEqual(rules(OLD_V0290L), ["blind-swipe"])
        self.assertEqual(rules(NEW_W4B), [])

    def test_unguarded_swipes_to_the_top_and_edge_gestures_are_out_of_scope(self):
        top = HEAD + ("- swipe:\n    start: 50%, 30%\n    end: 50%, 80%\n    duration: 400\n" * 3
                      + "- assertVisible: 'Profile'\n")
        self.assertEqual(rules(top), [])
        shade = HEAD + ("- runFlow:\n    when:\n      notVisible: 'Rest .*'\n    commands:\n      - swipe:\n"
                        "          start: 50%, 0%\n          end: 50%, 80%\n          duration: 800\n") * 2 + \
            "- assertVisible: 'Rest .*'\n"
        self.assertEqual(rules(shade), [])

    def test_neighbour_in_view(self):
        self.assertEqual(rules(OLD_UAT4), ["neighbour-in-view"])
        self.assertEqual(rules(TOP_OF_PAGE), [])

    def test_second_record_popup(self):
        self.assertEqual(rules(OLD_ANIM), ["second-record"])
        self.assertEqual(rules(NEW_ANIM), [])
        waived = OLD_ANIM.replace("- extendedWaitUntil:\n    visible: \"New record",
                                  "# first-record: set 1 is lighter than the best, no record\n"
                                  "- extendedWaitUntil:\n    visible: \"New record")
        self.assertEqual(rules(waived), [])

    def test_standin_restart_shell_and_flow(self):
        with tempfile.TemporaryDirectory() as d:
            qa = Path(d)
            (qa / "uat-rel-r891-b-phone.yaml").write_text(OLD_891_FLOW, encoding="utf-8")
            self.assertEqual(len(F.standin_in_shell(OLD_SH, qa)), 1)
            (qa / "uat-rel-r891-b-phone.yaml").write_text(NEW_891_FLOW, encoding="utf-8")
            self.assertEqual(F.standin_in_shell(NEW_SH, qa), [])
        inside = HEAD + "- openLink: \"mettleup://qa-plan?find=none\"\n- launchApp\n- tapOn: 'Verify'\n"
        self.assertEqual(rules(inside), ["standin-restart"])
        self.assertEqual(rules(NEW_891_FLOW), [])

    def test_free_maestro_is_not_an_app_stop(self):
        sh = ("free_maestro() {\n  adb shell am force-stop dev.mobile.maestro >/dev/null 2>&1 || true\n}\n"
              "r78_kill() {\n  adb shell am force-stop \"$PKG\"\n}\n")
        self.assertEqual(F.killers(sh), {"r78_kill"})


class RepoPasses(unittest.TestCase):
    def test_the_repo_flows_pass(self):
        self.assertEqual(F.all_faults(), [])


if __name__ == "__main__":
    unittest.main()
