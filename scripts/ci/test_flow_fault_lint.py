"""Tests for flow_fault_lint.py: each rule fails on the old flow that once turned a release run red (R-886, R-891),
passes on its fix, and the repo's flows pass today."""
import copy
import json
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


# TF-460 (run 52024725096): the loop of ios-store-c.yaml before and after its repair.
OLD_STORE_C = """- repeat:
    times: 24
    commands:
      - tapOn:
          text: 'Mark .* complete'
          index: 0
          optional: true
"""
NEW_STORE_C = OLD_STORE_C.replace("index: 0", "below: 'This workout so far: .*'")
FIRST_TICK = "- tapOn:\n    text: 'Mark .* set 1 complete'\n"


class TickUnderBar(unittest.TestCase):
    def test_the_old_loop_fails(self):
        found = F.flow_faults(OLD_STORE_C, "ios-store-c.yaml")
        self.assertEqual(len(found), 1)
        self.assertIn("tick-under-bar", found[0])

    def test_its_fix_passes(self):
        self.assertEqual(F.flow_faults(NEW_STORE_C, "ios-store-c.yaml"), [])

    def test_only_the_first_tick_of_a_flow_may_go_without(self):
        self.assertEqual(F.flow_faults(FIRST_TICK, "ios-full-workout.yaml"), [])
        found = F.flow_faults(FIRST_TICK + FIRST_TICK.replace("set 1", "set 2"), "ios-full-workout.yaml")
        self.assertEqual(len(found), 1)
        self.assertIn(":3:", found[0])

    # TF-562 (run 52368243190): the only tick of the flow, tapped by its test name after a look down for another box.
    LOOK = "- runFlow:\n    file: sub-find.yaml\n    env:\n      FIND: '^Incline for set 1$'\n"
    UP = ("- scrollUntilVisible:\n    element:\n      id: 'set-tick-Treadmill Run-set 1'\n    direction: UP\n"
          "    centerElement: true\n")
    BY_ID = "- tapOn: '^Incline for set 1$'\n- inputText: '4'\n- tapOn:\n    id: 'set-tick-Treadmill Run-set 1'\n"

    def test_the_first_tick_after_a_look_down_fails(self):
        found = F.flow_faults(self.LOOK + self.BY_ID, "ios-f420-save-routine.yaml")
        self.assertEqual(len([x for x in found if "tick-under-bar" in x]), 1, found)
        found = F.flow_faults(self.LOOK.replace("^Incline for set 1$", "Mark .* set 1 complete") + FIRST_TICK, "ios-rest-alert.yaml")
        self.assertEqual(len([x for x in found if "tick-under-bar" in x]), 1, found)

    def test_a_centring_up_before_it_passes(self):
        found = F.flow_faults(self.LOOK + self.UP + self.BY_ID, "ios-f420-save-routine.yaml")
        self.assertEqual([x for x in found if "tick-under-bar" in x], [])
        weak = self.UP.replace("    centerElement: true\n", "")
        found = F.flow_faults(self.LOOK + weak + self.BY_ID, "ios-f420-save-routine.yaml")
        self.assertEqual(len([x for x in found if "tick-under-bar" in x]), 1)

    def test_a_reason_or_an_android_flow_passes(self):
        said = OLD_STORE_C.replace("      - tapOn", "      # tick-ok: one row, the page does not scroll\n      - tapOn")
        self.assertEqual(F.flow_faults(said, "ios-store-c.yaml"), [])
        self.assertEqual(F.flow_faults(OLD_STORE_C, "store-b.yaml"), [])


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


# R-1131: the lines that the old "proofs" of F481 (S06) and F483 (S02) rested on, as on main before the change.
OLD_S06 = HEAD + '- launchApp:\n    clearState: true\n- openLink: "mettleup://find-gym?from=iphonecode"\n'
OLD_S02 = HEAD + ('- clearState\n- openLink: "mettleup://qa-referrer?gym=${TCODE}&clickAgoH=${AGO}&installAgoH=0"\n'
                  '- assertVisible: "Gym code .*"\n')
_NEW_PHONE = "- launchApp:\n    clearState: true\n"
_PLAY = '- openLink: "mettleup://qa-referrer?gym=ABC123&hold=1"\n'
_GOOGLE = '- openLink: "mettleup://qa-google?answer=ok"\n'
_ICON = "- stopApp\n- launchApp\n"


class InsideStart(unittest.TestCase):
    """R-1131 (F481, F483): a start of the join from outside the app was "proven" by a flow that starts inside it."""

    def setUp(self):
        self.rows = json.loads(F.STARTS.read_text(encoding="utf-8"))

    def faults(self, row_id, qa=F.QA, **change):
        rows = copy.deepcopy(self.rows)
        row = next(r for r in rows if r["id"] == row_id)
        for k, v in change.items():
            if v is None and k == "waits":
                row.pop(k, None)
            else:
                row[k] = v
        return F.start_table_faults(rows, qa)

    def test_the_real_table_passes(self):
        self.assertEqual([r["id"] for r in self.rows], F.START_IDS)
        self.assertEqual({r["id"] for r in self.rows if r["outside"]}, F.OUTSIDE_IDS)
        self.assertEqual(F.start_file_faults(), [])

    def test_the_old_proofs_of_s06_are_refused_by_name(self):
        for flow in ("ios-gate-qr.yaml", "ios-r1060-door-light.yaml"):
            found = self.faults("S06", proof=["apps/mobile/qa/" + flow])
            self.assertEqual(len(found), 1, found)
            self.assertIn("S06 QR, app not installed", found[0])
            self.assertIn(f"{flow} starts inside the app, so it does not prove this start", found[0])
            self.assertIn("find-gym?from=iphonecode", found[0])

    def test_the_old_proof_of_s02_is_refused_by_name(self):
        found = self.faults("S02", proof=["apps/mobile/qa/uat-rel-r966-referrer.yaml"])
        self.assertEqual(len(found), 1, found)
        self.assertIn("uat-rel-r966-referrer.yaml starts inside the app, so it does not prove this start", found[0])

    def test_the_old_words_themselves(self):
        self.assertEqual(rules(OLD_S06), ["inside-start"])
        self.assertIn("find-gym", F.outside_problem("S06", F.parse(OLD_S06)))
        self.assertIsNotNone(F.outside_problem("S02", F.parse(OLD_S02)))
        # Also from a new phone: the old S02 never closed the app after the link.
        self.assertIn("icon", F.outside_problem("S02", F.parse(HEAD + _NEW_PHONE + _PLAY)))

    def test_a_waiver_passes_the_flow_but_never_makes_it_a_proof(self):
        ok = OLD_S06.replace("- openLink", "# inside-ok: only the look of this form\n- openLink")
        self.assertEqual(rules(ok), [])
        self.assertIsNotNone(F.outside_problem("S06", F.parse(ok)))
        self.assertEqual(rules(OLD_S06.replace("- openLink", "# inside-ok: fine\n- openLink")), ["inside-start"])

    def test_which_links_are_inside(self):
        for link in ("mettleup://j/ABC123?from=door", "forgeai://j/ABC123?then=checkin&from=door",
                     "mettleup://verify-gym?from=gym", "mettleup://c/ABC123?from=x", "mettleup://shop?from=x"):
            self.assertEqual(rules(HEAD + f'- openLink: "{link}"\n'), ["inside-start"], link)
            self.assertEqual(rules(HEAD + f'- openLink:\n    link: "{link}"\n'), ["inside-start"], link)
        for link in ("mettleup://j/ABC123", "mettleup://find-gym", "forgeai://c/ABC123?go=1",
                     "mettleup://qa-plan?find=off&from=x"):
            self.assertEqual(rules(HEAD + f'- openLink: "{link}"\n'), [], link)

    def test_an_inside_link_in_a_sub_flow_is_found(self):
        with tempfile.TemporaryDirectory() as d:
            qa = Path(d)
            (qa / "sub.yaml").write_text(HEAD + '- openLink: "mettleup://find-gym?from=iphonecode"\n', encoding="utf-8")
            (qa / "top.yaml").write_text(HEAD + _NEW_PHONE + "- runFlow: sub.yaml\n", encoding="utf-8")
            self.assertIn("sub.yaml", F.outside_problem("S06", F.inline("top.yaml", qa)))

    def test_s02_is_read_inside_one_new_phone_and_made_up_answers_do_not_count(self):
        def ok(body):
            return F.outside_problem("S02", F.parse(HEAD + body)) is None
        self.assertTrue(ok(_NEW_PHONE + _PLAY + _ICON))
        self.assertTrue(ok(_NEW_PHONE + _PLAY + _ICON + _GOOGLE))
        self.assertTrue(ok(_NEW_PHONE + _PLAY + _ICON + _NEW_PHONE + _PLAY))
        self.assertFalse(ok(_NEW_PHONE + _PLAY + _ICON + _PLAY))
        self.assertFalse(ok(_NEW_PHONE + _PLAY + "- launchApp\n"))
        self.assertFalse(ok(_NEW_PHONE + _PLAY + _NEW_PHONE + _ICON))
        self.assertFalse(ok(_NEW_PHONE + _GOOGLE + _ICON))

    def test_a_row_with_no_proof_fails(self):
        found = self.faults("S05", proof=[])
        self.assertEqual(len(found), 1, found)
        self.assertIn("S05 QR or poster, app installed: no proof", found[0])

    def test_waits_passes_only_with_a_group_named(self):
        for group in ("group B", "group C", "group D"):
            self.assertEqual(self.faults("S05", proof=[], waits=group), [])
        for group in ("", "later", "group", "group A", True):
            self.assertEqual(len(self.faults("S05", proof=[], waits=group)), 1, group)
        self.assertEqual(len(self.faults("S11", waits=None)), 1)
        self.assertIn("remove 'waits'", self.faults("S05", waits="group B")[0])

    def test_a_proof_that_does_not_exist_fails(self):
        self.assertIn("does not exist", self.faults("S19", proof=["apps/mobile/qa/no-such-flow.yaml"])[0])

    def test_a_row_cannot_go_away_or_turn_inside(self):
        self.assertIn("S07 is in the table 0 times", F.start_table_faults([r for r in self.rows if r["id"] != "S07"])[0])
        self.assertEqual(len(self.faults("S16", outside=False)), 1)

    def test_a_store_row_needs_its_real_phone_line(self):
        self.assertIn("real phone", self.faults("S01", realPhone=None)[0])


class CentreHurry(unittest.TestCase):
    """TF-443: "Your gym" was in full view near the end of the share sheet, and 15 s was too short for a slow phone."""

    def found(self, more):
        return F.centre_hurries(F.parse(HEAD + '- scrollUntilVisible:\n    element: "^Your gym$"\n' + more), "f.yaml")

    def test_the_real_look_of_tf_443_fails(self):
        self.assertEqual(len(self.found("    centerElement: true\n    timeout: 15000\n")), 1)

    def test_no_time_named_is_maestros_20_s_and_fails(self):
        self.assertEqual(len(self.found("    centerElement: true\n")), 1)

    def test_40_s_passes(self):
        self.assertEqual(self.found("    centerElement: true\n    timeout: 40000\n"), [])

    def test_a_look_in_view_or_an_optional_look_passes(self):
        self.assertEqual(self.found("    timeout: 10000\n"), [])
        self.assertEqual(self.found("    centerElement: true\n    timeout: 15000\n    optional: true\n"), [])


class CentreOnSheet(unittest.TestCase):
    """TF-617: the swipe that brought "Leave gym" to the middle closed the small sheet that held it."""

    ASK = "- extendedWaitUntil:\n    visible: 'Leave .+\\?'\n    timeout: 15000\n"
    LOOK = '- scrollUntilVisible:\n    element: "^Leave gym$"\n    timeout: 40000\n'

    def found(self, body):
        return F.centre_on_sheets(F.parse(HEAD + body), "f.yaml")

    def test_the_real_look_of_tf_617_fails(self):
        self.assertEqual(len(self.found(self.ASK + self.LOOK + "    centerElement: true\n")), 1)

    def test_a_look_without_the_middle_passes(self):
        self.assertEqual(self.found(self.ASK + self.LOOK), [])

    def test_a_page_line_in_the_middle_passes(self):
        page = '- extendedWaitUntil:\n    visible: "^Your profile$"\n'
        self.assertEqual(self.found(page + self.LOOK + "    centerElement: true\n"), [])


_VIDEOS = '- openLink: "mettleup://qa-videos?join=1&workout=1"\n- assertVisible: "^Get stronger every week$"\n'
_PAUSE = '- extendedWaitUntil:\n    visible: "^__never__$"\n    timeout: 5000\n    optional: true\n'



class EarlySwipe(unittest.TestCase):
    """TF-444: the look after the last setup tap swiped before the next page was drawn."""

    TAP = '- tapOn: "^Start training$"\n'
    LOOK = '- scrollUntilVisible:\n    element: "Start empty workout"\n    timeout: 15000\n    optional: true\n'

    def found(self, body):
        return F.early_swipes(F.parse(HEAD + body), "f.yaml")

    def test_the_real_step_of_tf_444_fails(self):
        self.assertEqual(len(self.found(self.TAP + self.LOOK)), 1)
        self.assertEqual(len(self.found('- tapOn:\n    id: "welcome-screen-start"\n' + self.LOOK)), 1)

    def test_a_wait_for_the_page_first_passes(self):
        self.assertEqual(self.found(self.TAP + '- extendedWaitUntil:\n    visible: "^Profile$"\n    timeout: 30000\n' + self.LOOK), [])

    def test_a_look_after_another_tap_passes(self):
        self.assertEqual(self.found('- tapOn: "^Next$"\n' + self.LOOK), [])

class SaveHurry(unittest.TestCase):
    """TF-442: the app was closed 0.3 s after a link that saves two video links, so the first page had no video row."""

    def found(self, body):
        return F.save_hurries(F.parse(HEAD + body), (HEAD + body).splitlines(), "f.yaml")

    def test_the_real_restart_of_tf_442_fails(self):
        self.assertEqual(len(self.found(_VIDEOS + "- launchApp:\n    stopApp: true\n")), 1)

    def test_a_pause_of_5_s_passes_and_3_s_does_not(self):
        self.assertEqual(self.found(_VIDEOS + _PAUSE + "- stopApp\n"), [])
        self.assertEqual(len(self.found(_VIDEOS + _PAUSE.replace("5000", "3000") + "- stopApp\n")), 1)

    def test_a_link_that_only_lives_in_memory_or_a_tap_between_passes(self):
        self.assertEqual(self.found('- openLink: "mettleup://qa-plan?find=off"\n- stopApp\n'), [])
        self.assertEqual(self.found(_VIDEOS + '- tapOn: "Next"\n- stopApp\n'), [])

    def test_the_answer_of_the_desk_is_saved_too(self):
        self.assertEqual(len(self.found('- openLink: "mettleup://qa-plan?find=off&deskNext=gone"\n- stopApp\n')), 1)

    def test_a_reason_above_the_link_passes(self):
        self.assertEqual(self.found("# saved-by: the page of the link shows the saved gym\n" + _VIDEOS + "- stopApp\n"), [])


class KeyboardBack(unittest.TestCase):
    """TF-621: hideKeyboard on a page with no keyboard went one page back, and picture 4 showed the Gym tab."""
    OPEN = '- tapOn:\n    id: "join-gym-card-verify"\n- extendedWaitUntil:\n    visible:\n      id: "find-gym-phone"\n    timeout: 30000\n'
    HIDE = "- hideKeyboard\n"

    def found(self, body, file="f.yaml"):
        return F.keyboard_backs(F.parse(HEAD + body), (HEAD + body).splitlines(), file)

    def test_the_real_step_of_tf_621_fails(self):
        self.assertEqual(len(self.found(self.OPEN + self.HIDE)), 1)

    def test_typing_before_it_passes_also_in_a_sub_flow(self):
        self.assertEqual(self.found(self.OPEN + '- inputText: "9876501131"\n' + self.HIDE), [])
        self.assertEqual(self.found("- runFlow: sub-uat-r439-add.yaml\n" + self.HIDE), [])

    def test_typing_long_before_does_not_count(self):
        self.assertEqual(len(self.found('- inputText: "8"\n' + "- takeScreenshot: a\n" * 12 + self.HIDE)), 1)

    def test_a_reason_passes_and_an_iphone_flow_is_not_read(self):
        self.assertEqual(self.found(self.OPEN + "# keyboard-up: its own bar is on the screen\n" + self.HIDE), [])
        self.assertEqual(self.found(self.OPEN + self.HIDE, "ios-f.yaml"), [])


class RepoPasses(unittest.TestCase):
    def test_the_repo_flows_pass(self):
        self.assertEqual(F.all_faults(), [])


if __name__ == "__main__":
    unittest.main()
