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


# R-998 (run 48864549025): ios-r998-returning.yaml before 3ea92ad11 looked for the backup row's title exactly; the row
# (BringRow: a Pressable with a label and a hint) reads on iPhone as ONE label "A MettleUp backup, <hint>".
R998_WORDS = """export const START_WORDS = {
  fromBackup: 'A MettleUp backup',
  fromBackupHint: 'The file you saved from Settings',
  skip: 'Skip',
};
"""
R998_SCREEN = """export function Start() {
  return (
    <View>
      {/* R-123: the backup file. */}
      <BringRow
        tile="backup"
        label={START_WORDS.fromBackup}
        hint={START_WORDS.fromBackupHint}
        onPress={() => setRestoring(true)}
      />
      <GhostButton label={START_WORDS.skip} onPress={skip} />
      <Pressable onPress={go}>
        <Text>Bring your workouts</Text>
        <Text>From Hevy or Strong</Text>
      </Pressable>
    </View>
  );
}
"""
OLD_R998 = HEAD + """- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^A MettleUp backup$"
"""
NEW_R998 = OLD_R998.replace("^A MettleUp backup$", "^A MettleUp backup.*")


class MergedLabel(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        src = Path(self.tmp.name) / "src"
        (src / "onboarding").mkdir(parents=True)
        (src / "onboarding" / "welcomeStart.ts").write_text(R998_WORDS, encoding="utf-8")
        (src / "onboarding" / "Start.tsx").write_text(R998_SCREEN, encoding="utf-8")
        self.rows = F.merged_rows(src)

    def tearDown(self):
        self.tmp.cleanup()

    def found(self, flow, file="ios-r998-returning.yaml"):
        return F.merged_labels(flow, file, self.rows)

    def test_the_old_r998_line_fails(self):
        out = self.found(OLD_R998)
        self.assertEqual(len(out), 1)
        self.assertIn("merged-label", out[0])
        self.assertIn("Start.tsx", out[0])

    def test_its_fix_passes(self):
        self.assertEqual(self.found(NEW_R998), [])

    def test_a_bare_exact_text_also_fails(self):
        self.assertEqual(len(self.found(HEAD + '- tapOn: "A MettleUp backup"\n')), 1)

    def test_a_pressable_with_two_texts_is_a_row_too(self):
        self.assertEqual(len(self.found(HEAD + '- tapOn: "^Bring your workouts$"\n')), 1)

    def test_a_text_shown_alone_is_never_flagged(self):
        self.assertEqual(self.found(HEAD + '- tapOn: "^Skip$"\n'), [])

    def test_only_iphone_flows(self):
        self.assertEqual(self.found(OLD_R998, "uat-rel-r998.yaml"), [])

    def test_a_reasoned_waiver_passes(self):
        flow = HEAD + '# merged-ok: this sheet sets its own short label\n- tapOn: "^A MettleUp backup$"\n'
        self.assertEqual(self.found(flow), [])
        short = HEAD + '# merged-ok: ok\n- tapOn: "^A MettleUp backup$"\n'
        self.assertEqual(len(self.found(short)), 1)


# uat-rel-r637-card-row.yaml before the R-1099 fix (runs 49954309278 / 50559372884): Skip rest was tapped while the
# 6 s "Rest 3:00 saved" line held the rest bar up; the line went, the bar dropped, the tap hit the gap.
_R637_SEEN = HEAD + """- extendedWaitUntil:
    visible: '^Rest 3:00 saved$'
    timeout: 6000
- assertVisible: "Skip rest"
"""
OLD_R637 = _R637_SEEN + '- tapOn:\n    text: "Skip rest"\n'
NEW_R637 = _R637_SEEN + """- extendedWaitUntil:
    notVisible: '^Rest 3:00 saved$'
    timeout: 10000
- tapOn:
    text: "Skip rest"
"""


class SavedLineTap(unittest.TestCase):
    def test_the_old_r637_tap_fails(self):
        found = F.flow_faults(OLD_R637, "uat-rel-r637-card-row.yaml")
        self.assertEqual(len(found), 1)
        self.assertIn("saved-line-tap", found[0])

    def test_its_fix_passes(self):
        self.assertEqual(F.flow_faults(NEW_R637, "uat-rel-r637-card-row.yaml"), [])

    def test_undo_is_the_tap_the_line_is_for(self):
        flow = _R637_SEEN + "- tapOn:\n    text: '^Undo: Rest 3:00 saved$'\n- tapOn: \"Skip rest\"\n"
        self.assertEqual(F.flow_faults(flow, "f.yaml"), [])

    def test_a_not_saved_heading_is_not_a_timed_line(self):
        flow = HEAD + "- assertVisible: '^Still not saved$'\n- tapOn: '^Try again$'\n"
        self.assertEqual(F.flow_faults(flow, "f.yaml"), [])

    def test_a_reasoned_waiver_passes_and_a_short_one_fails(self):
        ok = _R637_SEEN + "# saved-ok: the header sits at the top\n- tapOn: \"Skip rest\"\n"
        self.assertEqual(F.flow_faults(ok, "f.yaml"), [])
        short = _R637_SEEN + "# saved-ok: fine\n- tapOn: \"Skip rest\"\n"
        self.assertEqual(len(F.flow_faults(short, "f.yaml")), 1)


_INUSE_WAIT = "- extendedWaitUntil:\n    visible: '.*[Ii]n use\\. .*Back in .*'\n    timeout: {ms}\n    optional: true\n"
# sub-ios-inuse-close.yaml: at 9ff3b0185 its look was 5 s (TF-119's first fix); 357fb16e9 put it back to 2 s.
_INUSE_STEP = HEAD + "{wait}- runFlow:\n    when:\n      visible: '.*[Ii]n use\\. .*Back in .*'\n    commands:\n" \
                     "      - tapOn:\n          text: \"I'm back\"\n"
# sub-ios-rest-short.yaml's loop (it races the 90 s rest; run 49940427270).
REST_SHORT = HEAD + """- repeat:
    while:
      notVisible: 'Rest, [0-3]?[0-9] seconds left.*'
    times: 12
    commands:
      - runFlow:
          file: sub-ios-inuse-close.yaml
      - tapOn:
          text: "15 seconds less"
          waitToSettleTimeoutMs: 300
          optional: true
"""
# ios-rest-alert-denied.yaml before 9ff3b0185 (run 49861271417): the step's 2 s look, then the rest bar.
_DENIED_TAIL = """- runFlow: sub-popup-gone.yaml
{wait}- runFlow:
    file: sub-ios-inuse-close.yaml
- extendedWaitUntil:
    visible: "Skip rest"
    timeout: 10000
"""
OLD_DENIED = HEAD + _DENIED_TAIL.format(wait="")
NEW_DENIED = HEAD + _DENIED_TAIL.format(wait=_INUSE_WAIT.format(ms=5000))


class CountdownLoop(unittest.TestCase):
    """TF-120 (R-1066, run 49940427270): TF-119's 5 s look in the shared In use step made each round of the '15 seconds
    less' loop about 15 s long; the 90 s rest ran out before the loop saw 39 s or less."""

    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.qa = Path(self.dir.name)

    def tearDown(self):
        self.dir.cleanup()

    def step(self, ms):
        (self.qa / "sub-ios-inuse-close.yaml").write_text(
            _INUSE_STEP.format(wait=_INUSE_WAIT.format(ms=ms)), encoding="utf-8", newline="\n")

    def test_tf120_the_5s_step_in_the_countdown_loop_fails(self):
        self.step(5000)
        found = F.flow_faults(REST_SHORT, "sub-ios-rest-short.yaml", self.qa)
        self.assertEqual(len(found), 1, found)
        self.assertIn("countdown-loop", found[0])
        self.assertIn("5000 ms", found[0])

    def test_its_fix_passes(self):
        self.step(2000)
        self.assertEqual(F.flow_faults(REST_SHORT, "sub-ios-rest-short.yaml", self.qa), [])

    def test_a_loop_that_races_no_clock_may_wait(self):
        self.step(5000)
        flow = REST_SHORT.replace("'Rest, [0-3]?[0-9] seconds left.*'", '"^You have 7 exercises of your own$"')
        self.assertEqual(F.flow_faults(flow, "f.yaml", self.qa), [])


class InUseLate(unittest.TestCase):
    """TF-119 (R-1066, run 49861271417): In use opened after the close step's 2 s look and covered 'Skip rest'."""

    def test_tf119_the_old_flow_fails(self):
        found = F.inuse_late(F.parse(OLD_DENIED, "ios-rest-alert-denied.yaml"), OLD_DENIED.splitlines(),
                             "ios-rest-alert-denied.yaml", known={})
        self.assertEqual(len(found), 1, found)
        self.assertIn("inuse-late", found[0])

    def test_tf252_the_loop_that_ends_at_its_first_look_fails(self):
        old = HEAD + """- repeat:
    while:
      notVisible: "Skip rest"
    times: 5
    commands:
      - runFlow:
          file: sub-ios-inuse-close.yaml
- tapOn:
    text: "15 seconds more"
"""
        bar = old.replace("tapOn:\n    text: \"15 seconds more\"", "assertVisible: \"Skip rest\"")
        for flow in (old, bar):
            self.assertEqual(len(F.inuse_late(F.parse(flow, "f.yaml"), flow.splitlines(), "f.yaml", known={})), 1, flow)

    def test_its_fix_passes(self):
        self.assertEqual(F.inuse_late(F.parse(NEW_DENIED, "f.yaml"), NEW_DENIED.splitlines(), "f.yaml", known={}), [])

    def test_inside_the_loop_the_short_look_is_on_purpose(self):
        self.assertEqual(F.inuse_late(F.parse(REST_SHORT, "f.yaml"), REST_SHORT.splitlines(), "f.yaml", known={}), [])

    def test_a_reasoned_waiver_and_the_counted_old_flows(self):
        ok = OLD_DENIED.replace("- runFlow:\n    file: sub-ios-inuse-close",
                                "# inuse-ok: this move has no In use screen\n- runFlow:\n    file: sub-ios-inuse-close")
        self.assertEqual(F.inuse_late(F.parse(ok, "f.yaml"), ok.splitlines(), "f.yaml", known={}), [])
        cmds = F.parse(OLD_DENIED, "old.yaml")
        self.assertEqual(F.inuse_late(cmds, OLD_DENIED.splitlines(), "old.yaml", known={"old.yaml": 1}), [])
        twice = OLD_DENIED + _DENIED_TAIL.format(wait="")
        self.assertEqual(len(F.inuse_late(F.parse(twice, "old.yaml"), twice.splitlines(), "old.yaml",
                                          known={"old.yaml": 1})), 2)


class RepoPasses(unittest.TestCase):
    def test_the_repo_flows_pass(self):
        self.assertEqual(F.all_faults(), [])


if __name__ == "__main__":
    unittest.main()
