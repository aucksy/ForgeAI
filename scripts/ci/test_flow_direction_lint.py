"""R-994: the scroll-direction lint fails the two flow-scroll faults (TF-033, TF-070) and lets the right forms pass."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flow_direction_lint as L  # noqa: E402

HEAD = "appId: com.mettleup.app\n---\n"

# TF-070 before ce57608e7: a sub-see of the row, then a downward centring of it.
TF070 = HEAD + """- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Show my name$"
- scrollUntilVisible:
    element: "^Show my name$"
    centerElement: true
    timeout: 20000
- tapOn: "^Show my name$"
"""

# TF-033 before fd5f8deb2: a sub-see, a picture, then sub-find of the box ABOVE, then the tap.
TF033 = HEAD + """- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Your questions$"
- takeScreenshot: rel-130
- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^Type here$"
- tapOn: "^Type here$"
"""


class DirectionLint(unittest.TestCase):
    def test_tf070_downward_centring_after_a_look_fails(self):
        f = L.findings_in(TF070, "r910.yaml")
        self.assertEqual(len(f), 1)
        self.assertEqual(f[0][1], 7)

    def test_tf033_sub_find_after_a_look_fails(self):
        f = L.findings_in(TF033, "u13.yaml")
        self.assertEqual(len(f), 1)
        self.assertIn("sub-find.yaml", f[0][2])

    def test_the_fixes_pass(self):
        fixed = TF070.replace("    centerElement: true\n", "    direction: UP\n    centerElement: true\n")
        self.assertEqual(L.findings_in(fixed), [])
        marked = TF033.replace("- runFlow:\n    file: sub-find.yaml",
                               "# below: the box sits under the list here\n- runFlow:\n    file: sub-find.yaml")
        self.assertEqual(L.findings_in(marked), [])

    def test_a_bare_below_mark_is_not_enough(self):
        marked = TF033.replace("- runFlow:\n    file: sub-find.yaml", "# below: yes\n- runFlow:\n    file: sub-find.yaml")
        self.assertEqual(len(L.findings_in(marked)), 1)

    def test_a_tap_or_page_change_in_between_resets(self):
        t = TF033.replace("- takeScreenshot: rel-130\n", "- tapOn: \"^Open$\"\n")
        self.assertEqual(L.findings_in(t), [])
        t = TF033.replace("- takeScreenshot: rel-130\n", "- back\n")
        self.assertEqual(L.findings_in(t), [])

    def test_an_up_scroll_is_a_look_too_and_nested_commands_count(self):
        t = HEAD + """- runFlow:
    when:
      visible: "x"
    commands:
      - scrollUntilVisible:
          element: "a"
          direction: UP
      - runFlow:
          file: xc-sub-find.yaml
          env:
            FIND: "b"
"""
        self.assertEqual(len(L.findings_in(t)), 1)

    TICK = HEAD + """- runFlow:
    file: sub-find.yaml
    env:
      FIND: "^Incline for set 1$"
- tapOn: "^Incline for set 1$"
- inputText: "4"
- tapOn:
    id: "set-tick-Treadmill Run-set 1"
"""
    UP = """- scrollUntilVisible:
    element:
      id: "set-tick-Treadmill Run-set 1"
    direction: UP
    centerElement: true
"""

    def test_tf562_a_tick_after_a_downward_look_fails_on_the_iphone(self):
        f = L.findings_in(self.TICK, "ios-f420-save-routine.yaml")
        self.assertEqual([x[1] for x in f], [9])
        self.assertEqual(len(L.findings_in(self.TICK, "step-ios-tick-set.yaml")), 1)
        by_words = self.TICK.replace('    id: "set-tick-Treadmill Run-set 1"', "    text: 'Mark .* set 1 complete'")
        self.assertEqual(len(L.findings_in(by_words, "ios-rest-alert.yaml")), 1)
        self.assertEqual(L.findings_in(self.TICK, "uat-f420-save-routine.yaml"), [])  # Android cuts a row off at the edge of its list

    def test_tf562_the_two_right_forms_pass(self):
        fixed = self.TICK.replace('- tapOn: "^Incline', self.UP + '- tapOn: "^Incline')
        self.assertNotEqual(fixed, self.TICK)
        self.assertEqual(L.findings_in(fixed, "ios-f420-save-routine.yaml"), [])
        guarded = self.TICK.rstrip("\n") + "\n    below: 'This workout so far: .*'\n"
        self.assertEqual(L.findings_in(guarded, "ios-f420-save-routine.yaml"), [])

    def test_tf562_an_up_scroll_without_centring_is_not_enough(self):
        weak = self.TICK.replace('- tapOn: "^Incline', self.UP.replace("    centerElement: true\n", "") + '- tapOn: "^Incline')
        self.assertEqual(len(L.findings_in(weak, "ios-f420-save-routine.yaml")), 1)

    def test_baseline_only_goes_down(self):
        self.assertEqual(L.over_baseline({"a.yaml": 2, "b.yaml": 1}, {"a.yaml": 2}), ["b.yaml"])
        self.assertEqual(L.over_baseline({"a.yaml": 1}, {"a.yaml": 2}), [])

    def test_a_below_word_inside_a_sentence_is_not_a_mark(self):
        marked = TF033.replace("- runFlow:\n    file: sub-find.yaml",
                               "# see below: the next step does it\n- runFlow:\n    file: sub-find.yaml")
        self.assertEqual(len(L.findings_in(marked)), 1)

    def test_ci_runs_it_in_the_quick_part(self):
        ci = open(os.path.join(L.ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8").read()
        self.assertIn("python3 scripts/ci/flow_direction_lint.py", ci)
        self.assertLess(ci.index("flow_direction_lint.py"), ci.index("name: Set up Node"))


if __name__ == "__main__":
    unittest.main()
