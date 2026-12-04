"""R-895 (4 Dec 2026): the gate that fails a push when a journey or phone flow checks what the push changed and was not
updated. Owner rule (a-red-test-must-mean-a-real-bug.md): a test fault gets a machine gate that fails on the old
mistake. Seconds; no git, no emulator, no network (the repo's own run-journeys.sh, journey specs and admin-app files).

Run: python3 -m unittest discover -s scripts/ci -p 'test_flows_gate.py'   (ci.yml runs it)
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import flows_to_check as F  # noqa: E402

# R-687 round 5 (112cd5bea, 30 Nov 2026): the desk's Yes in "Numbers to confirm" also checks the member in. No new
# words, no journey file touched; journeys J4 / J5 then failed on 0.81.0 (run 47246558967) until f89af2269.
R687_FILES = [
    "apps/dashboard/e2e/poster-checkin-visit.spec.mjs",
    "apps/dashboard/src/crm/logic/phoneLinks.ts",
    "apps/dashboard/src/crm/ui/PhoneLinksCard.tsx",
    "apps/dashboard/test/crm/phoneLinks.test.ts",
    "apps/mobile/src/tracker/components/DoneSheet.tsx",
    "apps/mobile/src/tracker/components/NameSheet.tsx",
    "apps/mobile/src/tracker/components/RestPickerSheet.tsx",
    "apps/mobile/src/tracker/components/TrackerSheet.tsx",
    "apps/mobile/test/tracker/r637Round4.test.ts",
]
R687_MSG = ("R-637 R-687: the rest picker's Use button stays above the keyboard; the desk's Yes counts today's visit\n\n"
            "\"Numbers to confirm\" answers through it. No new words.")
F89_FILES = ["apps/mobile/qa/run-device-qa.sh", "apps/mobile/qa/xj-4-checkin-done.yaml",
             "apps/mobile/qa/xj-5-checkin-done.yaml", "docs/changes/R-890.json"]


def rep(files):
    return {"files": [f for f in files if f.startswith(F.APP_DIRS + F.PANEL_DIRS)], "flows": {}}


class Journeys(unittest.TestCase):
    def test_the_journey_map_knows_j4_j5_and_their_desk_steps(self):
        jmap = F.journey_map()
        self.assertIn("XJ4c", jmap["J4"]["admin"])
        self.assertIn("xj-4-checkin-done.yaml", jmap["J4"]["flows"])
        self.assertIn("XJ5c", jmap["J5"]["admin"])
        self.assertIn("xj-5-switch.yaml", jmap["J5"]["flows"])  # a member step outside `step`
        steps = F.admin_steps()
        self.assertTrue(steps["XJ4c"][0].endswith("xj-checkin.live.mjs"))
        self.assertIn("Numbers to confirm", steps["XJ4c"][1])  # the helper it calls is part of the step

    def test_r687_fails_naming_j4_and_j5(self):
        problems = F.gate("", "", rep(R687_FILES), [R687_MSG], R687_FILES, gone={})
        names = sorted(p.split()[1] for p in problems)
        self.assertEqual(names, ["J4", "J5"], problems)
        self.assertTrue(all("Numbers to confirm" in p for p in problems))

    def test_the_fix_commit_passes(self):
        self.assertEqual(F.gate("", "", rep(F89_FILES), ["R-890: journeys J4/J5 ..."], F89_FILES, gone={}), [])

    def test_changing_the_journey_in_the_same_push_passes(self):
        files = R687_FILES + ["apps/mobile/qa/xj-4-checkin-done.yaml", "apps/mobile/qa/xj-5-checkin-done.yaml"]
        self.assertEqual(F.gate("", "", rep(files), [R687_MSG], files, gone={}), [])

    def test_a_checked_line_needs_a_run_or_a_reason(self):
        ok = R687_MSG + "\n\nJourneys-checked: J4 J5 run 47246558967"
        self.assertEqual(F.gate("", "", rep(R687_FILES), [ok], R687_FILES, gone={}), [])
        why = R687_MSG + "\n\nJourneys-checked: J4 J5 unaffected: only the card's border colour changed"
        self.assertEqual(F.gate("", "", rep(R687_FILES), [why], R687_FILES, gone={}), [])
        bare = R687_MSG + "\n\nJourneys-checked: J4 J5"
        self.assertEqual(len(F.gate("", "", rep(R687_FILES), [bare], R687_FILES, gone={})), 2)
        one = R687_MSG + "\n\nJourneys-checked: J4 run 47246558967"
        self.assertEqual([p.split()[1] for p in F.gate("", "", rep(R687_FILES), [one], R687_FILES, gone={})], ["J5"])

    def test_a_screen_wide_member_word_does_not_reach_a_journey(self):
        hits = {"xj-4-checkin-done.yaml": ["screen word 'Done' in tracker/components/DoneSheet.tsx"]}
        self.assertEqual(F.journeys_reached([], hits), {})
        hits = {"xj-4-checkin-done.yaml": ["changed word 'Check in again' in shop/CheckInScreen.tsx"]}
        self.assertEqual(list(F.journeys_reached([], hits)), ["J4"])

    def test_specs_are_read_whatever_their_extension(self):
        self.assertIn("*.mjs", F.SPEC_EXTS)  # every e2e spec is .mjs; *.ts alone matched none (before R-895)


OLD_J4 = """appId: com.mettleup.app
---
- assertVisible: 'Checked in at ${GYM} as Kiran\\. Have a good workout\\.'
- assertNotVisible: 'You were told to see the desk'
"""


class Words(unittest.TestCase):
    GONE = {"Checked in at QA Gym as Kiran. Have a good workout.": "shop/checkInWords.ts",
            "You were told to see the desk": "shop/checkInWords.ts"}

    def strings(self, positive=True):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "xj-4-checkin-done.yaml"
            p.write_text(OLD_J4.replace("${GYM}", "QA Gym"), encoding="utf-8", newline="\n")
            return {p.name: F.flow_strings(p, positive)}

    @unittest.skipUnless(F.L.yaml is not None, "pyyaml is not installed")
    def test_a_flow_that_still_expects_removed_words_fails(self):
        out = F.stale_checks(self.GONE, self.strings(), {}, set())
        self.assertEqual(out, ["xj-4-checkin-done.yaml: checks 'Checked in at QA Gym as Kiran. Have a good workout.' "
                               "(removed from shop/checkInWords.ts)"])

    @unittest.skipUnless(F.L.yaml is not None, "pyyaml is not installed")
    def test_a_must_not_show_check_on_removed_words_is_fine(self):
        self.assertEqual(F.stale_checks({"You were told to see the desk": "x.ts"}, self.strings(), {}, set()), [])

    @unittest.skipUnless(F.L.yaml is not None, "pyyaml is not installed")
    def test_words_the_app_still_says_are_fine(self):
        cur = {"Checked in at 0 as 0. Have a good workout."}
        flows = {"f.yaml": ["Checked in at .* as .*\\. Have a good workout\\."]}
        gone = {"Checked in at QA Gym as Kiran. Have a good workout.": "x.ts"}
        self.assertEqual(F.stale_checks(gone, flows, {}, cur), [])
        self.assertEqual(len(F.stale_checks(gone, flows, {}, set())), 1)

    def test_a_spec_that_still_expects_removed_words_fails(self):
        spec = {"apps/dashboard/e2e/x.spec.mjs": "await expect(card).toContainText('Numbers waiting for the desk');"}
        out = F.stale_checks({"Numbers waiting for the desk": "crm/ui/PhoneLinksCard.tsx"}, {}, spec, set())
        self.assertEqual(len(out), 1)

    def test_diff_sides(self):
        self.assertEqual(F.diff_sides("--- a\n+++ b\n-old line\n+new line\n"), ("old line", "new line"))


if __name__ == "__main__":
    unittest.main()
