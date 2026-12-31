"""R-994: the scroll-direction lint fails the two flow-scroll faults (TF-033, TF-070) and lets the right forms pass."""
import json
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

    def test_baseline_only_goes_down(self):
        self.assertEqual(L.over_baseline({"a.yaml": 2, "b.yaml": 1}, {"a.yaml": 2}), ["b.yaml"])
        self.assertEqual(L.over_baseline({"a.yaml": 1}, {"a.yaml": 2}), [])

    def test_a_below_word_inside_a_sentence_is_not_a_mark(self):
        marked = TF033.replace("- runFlow:\n    file: sub-find.yaml",
                               "# see below: the next step does it\n- runFlow:\n    file: sub-find.yaml")
        self.assertEqual(len(L.findings_in(marked)), 1)

    # TF-615 before its repair: the Gym tab, then a line of the Workout offer, with no tap on "My gym".
    TF615 = HEAD + """- tapOn:
    text: "^Gym$"
    index: 0
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Train ${N} times in ${W} days, get ${D} extra days$"
"""

    def test_tf615_my_gym_words_on_the_shop_part_fail(self):
        f = L.my_gym_findings(self.TF615, "u1422.yaml")
        self.assertEqual([(x[0], x[1]) for x in f], [("u1422.yaml", 6)])
        by_id = HEAD + '- tapOn: "^Gym$"\n- assertVisible:\n    id: "gym-check-in"\n'
        self.assertEqual(len(L.my_gym_findings(by_id)), 1)

    def test_tf615_the_right_forms_pass(self):
        tap = self.TF615.replace("- runFlow:", '- tapOn: "^My gym$"\n- runFlow:')
        self.assertEqual(L.my_gym_findings(tap), [])
        sub = self.TF615.replace('- tapOn:\n    text: "^Gym$"\n    index: 0\n', "- runFlow: sub-my-gym.yaml\n")
        # TF-664 (run 53035075750): seen at the bottom edge, pushed out of view by a late button, then looked for upwards.
        found = L.my_gym_findings(sub)
        self.assertEqual([x[1] for x in found], [4])
        self.assertIn("TF-664", found[0][2])
        self.assertEqual(L.my_gym_findings(sub.replace("sub-see.yaml", "sub-find.yaml")), [])
        marked = self.TF615.replace("- runFlow:", "# no-shop: this gym sells nothing\n- runFlow:")
        self.assertEqual(L.my_gym_findings(marked), [])
        self.assertEqual(len(L.my_gym_findings(self.TF615.replace("- runFlow:", "# no-shop: x\n- runFlow:"))), 1)

    def test_tf615_every_flow_of_the_repository_keeps_it(self):
        self.assertEqual(L.all_my_gym_findings([]), [])

    # The steps of run 52861868741, part uatr1277b: the title was in view, its switch below the edge, and "not on" passed.
    TF632 = """appId: x
---
- runFlow:
    file: sub-see.yaml
    env:
      FIND: "^Share my workouts with my trainers$"
- assertNotVisible:
    text: "^Share my workouts with my trainers$"
    checked: true
"""

    def test_tf632_a_switch_after_a_look_at_its_title(self):
        self.assertEqual([line for _, line, _ in L.switch_findings(self.TF632)], [7])

    def test_tf632_an_up_scroll_or_an_uncentred_scroll_stops_at_the_title_too(self):
        for how in ("    direction: UP\n    centerElement: true\n", "    timeout: 9\n"):
            flow = ("appId: x\n---\n- scrollUntilVisible:\n    element: \"^A$\"\n" + how
                    + "- tapOn:\n    text: \"^A$\"\n    index: 1\n")
            self.assertEqual(len(L.switch_findings(flow)), 1, how)

    def test_tf632_the_good_ways_pass(self):
        centred = self.TF632.replace("sub-see.yaml", "sub-find.yaml")
        self.assertEqual(L.switch_findings(centred), [])
        itself = self.TF632.replace("- assertNotVisible:", "- scrollUntilVisible:\n    element:\n      text: \"^Share my workouts with my trainers$\"\n"
                                    "      checked: true\n    centerElement: true\n- assertNotVisible:")
        self.assertEqual(L.switch_findings(itself), [])
        other = self.TF632.replace("- assertNotVisible:\n    text: \"^Share my workouts with my trainers$\"", "- assertNotVisible:\n    text: \"^Another$\"")
        self.assertEqual(L.switch_findings(other), [])

    def test_tf632_a_mark_with_a_reason_passes(self):
        good = self.TF632.replace("- assertNotVisible:", "# same-thing: the tick box has the words\n- assertNotVisible:")
        self.assertEqual(L.switch_findings(good), [])
        self.assertEqual(len(L.switch_findings(good.replace("the tick box has the words", "yes"))), 1)

    def test_tf632_the_two_flows_of_r1277_keep_it(self):
        for f in ("uat-rel-r1277-offline.yaml", "uat-rel-r1277-online.yaml"):
            self.assertEqual(L.switch_findings((L.QA / f).read_text(encoding="utf-8"), f), [])

    def test_tf632_no_flow_has_more_than_its_old_count(self):
        old = json.loads(L.SWITCH_BASELINE.read_text(encoding="utf-8"))
        self.assertEqual(L.over_baseline(L.counts(L.all_switch_findings([])), old), [])

    def test_ci_runs_it_in_the_quick_part(self):
        ci = open(os.path.join(L.ROOT, ".github", "workflows", "ci.yml"), encoding="utf-8").read()
        self.assertIn("python3 scripts/ci/flow_direction_lint.py", ci)
        self.assertLess(ci.index("flow_direction_lint.py"), ci.index("name: Set up Node"))


if __name__ == "__main__":
    unittest.main()
