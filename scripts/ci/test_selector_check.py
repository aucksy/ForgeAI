"""Self-test for selector_check.py (R-1099 12a A6.1 and A6.2; TF-034, F438). Seconds, no network.

Fixtures (copied from git, never read live): scripts/ci/fixtures/selector/ holds uat-rel-f438a-pick.yaml and
catalogData.ts at 5dff7fce0, and upNext.ts and DangerLink.tsx at the build base.
"""
import contextlib
import io
import os
import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import yaml

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import selector_check as sc  # noqa: E402
import stale_flow_words as s  # noqa: E402

FIX = HERE / "fixtures" / "selector"


def flow(*steps: str) -> str:
    return "\n".join(["appId: com.mettleup.app", "---", *steps]) + "\n"


HELP_APP = 'export function Help() {\n  return <Pressable testID="other-button" accessibilityLabel="Get help" />;\n}\n'
REMOVE_DIFF = "\n".join([
    "diff --git a/apps/mobile/src/components/Help.tsx b/apps/mobile/src/components/Help.tsx",
    "--- a/apps/mobile/src/components/Help.tsx",
    "+++ b/apps/mobile/src/components/Help.tsx",
    "@@ -2 +1,0 @@",
    '-      <Pressable testID="help-button" accessibilityLabel="Get help">',
    "diff --git a/apps/mobile/src/components/Gym.tsx b/apps/mobile/src/components/Gym.tsx",
    "--- a/apps/mobile/src/components/Gym.tsx",
    "+++ b/apps/mobile/src/components/Gym.tsx",
    "@@ -9 +8,0 @@",
    '-      <PrimaryButton title="Add member" onPress={add} />',
])
CORPUS = s.corpus_words(["Get help Up next Start workout Settings Remove demo data"])


class F438Names(unittest.TestCase):
    """F438 (r): the flow looked for "Barbell Back Squat"; the app shows "Barbell Squat"."""

    def test_line_1093_and_no_other(self):
        cat = sc.load_catalog((FIX / "catalogData.ts").read_text(encoding="utf-8"))
        text = (FIX / "uat-rel-f438a-pick.yaml").read_text(encoding="utf-8")
        bad = sc.name_problems(text, cat, {})
        self.assertEqual([n for n, _ in bad], [1093], bad)
        self.assertEqual(bad[0][1], "Barbell Back Squat")

    def test_aliases_never_count(self):
        cat = sc.load_catalog((FIX / "catalogData.ts").read_text(encoding="utf-8"))
        # "machine crunch" is a search alias of Ab Crunch Machine, never a name the app shows.
        self.assertEqual([n for n, _ in sc.name_problems(flow('- tapOn: "Ab Crunch Machine, Machine"'), cat, {})], [])
        self.assertEqual([x for _, x in sc.name_problems(flow('- tapOn: "Machine crunch, Machine"'), cat, {})],
                         ["Machine crunch"])
        stripped = sc.strip_aliases('{"name": "A", "aliases": ["machine crunch", "x"], "equipment": "machine"}')
        self.assertNotIn("machine crunch", stripped)
        self.assertIn('"equipment"', stripped)

    def test_wrong_gear_and_kept_patterns_only(self):
        cat = {"barbell squat": "barbell"}
        bad = sc.name_problems(flow('- tapOn: "Barbell Squat, Dumbbell"', '- tapOn: "Show how to do Front Lever"',
                                    '- tapOn: "Add Barbell Lunge"', '- tapOn: "QA Towel, .*"'), cat, {})
        self.assertEqual([x for _, x in bad], ["Barbell Squat", "Front Lever"])

    def test_typed_name_and_allow_list_pass(self):
        cat = {"barbell squat": "barbell"}
        text = flow('- inputText: "QA Bench Twin"', '- tapOn: "QA Bench Twin set 1"',
                    '- tapOn: "Equipment, Bodyweight"')
        self.assertEqual(sc.name_problems(text, cat, {"Equipment": "a filter row title in the exercise picker"}), [])


class Removed(unittest.TestCase):
    def test_removed_id_names_every_flow_waiting_for_it(self):
        """TF-034: the push that removed the help button's id names every flow waiting for it, changed or not."""
        removed = sc.removed_items(REMOVE_DIFF)
        self.assertEqual(removed.get("help-button"), "apps/mobile/src/components/Help.tsx")
        flows = {
            "apps/mobile/qa/changed.yaml": flow('- tapOn:', '    id: "help-button"'),
            "apps/mobile/qa/untouched.yaml": flow('- assertVisible:', '    id: "help-button"'),
            "apps/mobile/qa/other.yaml": flow('- tapOn: "Settings"'),
        }
        self.assertEqual(sc.affected(flows, removed), {"apps/mobile/qa/changed.yaml", "apps/mobile/qa/untouched.yaml"})
        idx = sc.id_index({"apps/mobile/src/components/Help.tsx": HELP_APP})
        bad = sc.check(flows, CORPUS, idx, {}, {}, {}, removed)
        self.assertEqual(len(bad), 2, bad)
        for b, name in zip(sorted(bad), ("changed.yaml", "untouched.yaml")):
            self.assertIn(name, b)
            self.assertIn('looks for "help-button", which the app no longer has', b)
            self.assertIn("(removed by this push in apps/mobile/src/components/Help.tsx)", b)

    def test_removed_word_names_the_flow(self):
        removed = sc.removed_items(REMOVE_DIFF)
        flows = {"apps/mobile/qa/gym.yaml": flow('- tapOn: "Add member"'), "apps/mobile/qa/x.yaml": flow('- tapOn: "Settings"')}
        self.assertEqual(sc.affected(flows, removed), {"apps/mobile/qa/gym.yaml"})
        bad = sc.check(flows, CORPUS, sc.id_index({}), {}, {}, {}, removed)
        self.assertEqual(len(bad), 1, bad)
        self.assertTrue(bad[0].startswith("apps/mobile/qa/gym.yaml:3: "), bad)
        self.assertIn('looks for "Add member", which the app no longer has', bad[0])
        self.assertIn("removed by this push in apps/mobile/src/components/Gym.tsx", bad[0])


class Words(unittest.TestCase):
    def test_a_missing_word_inside_a_when_block_is_refused(self):
        f = flow("- runFlow:", "    when:", '      visible: "Gone banner words"', "    commands:",
                 '      - tapOn: "Settings"')
        bad = sc.check({"apps/mobile/qa/w.yaml": f}, CORPUS, sc.id_index({}), {}, {}, {}, {})
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("w.yaml:5", bad[0])
        self.assertIn("Gone banner words", bad[0])

    def test_an_iphone_flow_with_a_missing_word_is_refused(self):
        bad = sc.check({".maestro/ios/x.yaml": flow('- assertVisible: "Words the app dropped"')}, CORPUS,
                       sc.id_index({}), {}, {}, {}, {})
        self.assertEqual(len(bad), 1, bad)
        self.assertTrue(bad[0].startswith(".maestro/ios/x.yaml:3: "), bad)

    def test_typed_words_and_allow_list_pass(self):
        """Still works: words a flow types itself ("zzz press") and an allow-list text pass."""
        f = flow('- inputText: "zzz press"', '- tapOn: "zzz press"', '- assertVisible: "Share via Nearby"')
        self.assertNotIn(" zzz press ", CORPUS)  # the flow's own inputText is what passes it
        bad = sc.check({"apps/mobile/qa/t.yaml": f}, CORPUS, sc.id_index({}), {},
                       {"Share via Nearby": "Android's own share sheet, not the app"}, {}, {})
        self.assertEqual(bad, [])


class Ids(unittest.TestCase):
    APP = {
        "apps/mobile/src/a.tsx": "<X testID=\"a\" /><X testID='b' /><X testID={\"c\"} /><X testID={`d`} />"
                                 "<X testID={`row-${i}`} /><X testID={id} />",
    }

    def ids_bad(self, *steps, allow_ids=None):
        return sc.check({"apps/mobile/qa/i.yaml": flow(*steps)}, CORPUS, sc.id_index(self.APP), {}, {},
                        allow_ids or {}, {})

    def test_four_literal_forms_pass(self):
        self.assertEqual(self.ids_bad(*[f'- tapOn: {{id: "{x}"}}' for x in "abcd"]), [])

    def test_template_start_is_a_prefix(self):
        self.assertEqual(self.ids_bad('- tapOn: {id: "row-3"}'), [])
        bad = self.ids_bad('- tapOn: {id: "rowx"}')
        self.assertEqual(len(bad), 1)
        self.assertIn('"rowx"', bad[0])

    def test_regex_id(self):
        self.assertEqual(self.ids_bad('- tapOn: {id: "row-.*"}', '- tapOn: {id: "a.*"}'), [])

    def test_system_ids_are_skipped(self):
        self.assertEqual(self.ids_bad('- tapOn: {id: "android:id/button1"}',
                                      '- tapOn: {id: "com.android.systemui:id/clock"}',
                                      '- tapOn: {id: "com.google.android.apps.x"}'), [])

    def test_nested_id_is_read(self):
        f = flow("- scrollUntilVisible:", "    element:", '      id: "gone-row"')
        self.assertEqual(sc.flow_ids(f), [(5, "gone-row")])
        self.assertEqual(len(self.ids_bad("- scrollUntilVisible:", "    element:", '      id: "gone-row"')), 1)

    def test_ids_in_when_blocks_and_commands_are_read(self):
        f = flow("- runFlow:", "    when:", "      visible:", '        id: "w-id"', "    commands:",
                 "      - tapOn:", '          id: "c-id"')
        self.assertEqual([i for _, i in sc.flow_ids(f)], ["w-id", "c-id"])

    def test_allow_list_ids_pass(self):
        self.assertEqual(self.ids_bad('- tapOn: {id: "built-id"}',
                                      allow_ids={"built-id": "testID built in x.tsx:1; found by 12a A6.1"}), [])

    def test_load_allow_ids(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "allow.json"
            p.write_text('{"texts": {"T": "a reason of length"}, "ids": {"i": "a reason of length"}}', encoding="utf-8")
            self.assertEqual(sc.load_allow_ids(p), {"i": "a reason of length"})
            self.assertEqual(s.load_allow(p), {"T": "a reason of length"})


class UsesAndSkip(unittest.TestCase):
    def test_uses_prints_only_the_flow_that_looks_for_it(self):
        flows = {"apps/mobile/qa/one.yaml": flow('- assertVisible: "Up next: .*"'),
                 "apps/mobile/qa/two.yaml": flow('- tapOn: "Settings"')}
        self.assertEqual(sc.uses(flows, "Up next"), ["apps/mobile/qa/one.yaml"])

    def test_planted_samples_are_never_checked(self):
        self.assertEqual(sc.SKIP_PATH, "/tryout-samples/")
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            q = root / "apps" / "mobile" / "qa"
            (q / "tryout-samples").mkdir(parents=True)
            (q / "tryout-samples" / "x.yaml").write_text(
                flow('- tapOn: {id: "no-such-id"}', '- assertVisible: "Words nobody has"'), encoding="utf-8")
            (q / "fine.yaml").write_text(flow('- tapOn: "Settings"'), encoding="utf-8")
            self.assertEqual(sc.all_flows(root), ["apps/mobile/qa/fine.yaml"])


class Variants(unittest.TestCase):
    """A6.2, F438 red 7: "Up next" is one of 2 variants."""

    def setUp(self):
        self.up = (FIX / "upNext.ts").read_text(encoding="utf-8")
        self.idx = sc.literal_index({"apps/mobile/src/tracker/lib/upNext.ts": self.up})
        self.done_line = next(i for i, ln in enumerate(self.up.splitlines(), 1) if "title: `Done: ${" in ln)

    def test_up_next_has_two_variants(self):
        v = sc.variants_of("Up next: Full Body A", self.idx)
        self.assertEqual([x["fixed"] for x in v], ["Up next: ", "Done: "])
        self.assertEqual(v[1]["when"], "t?.status === 'doneToday'")

    def test_note_line(self):
        f = flow('- assertVisible: "^Up next: Full Body A$"')
        notes, data = sc.notes({"apps/mobile/qa/n.yaml": f}, self.idx)
        self.assertEqual(notes, [f'apps/mobile/qa/n.yaml:3: "Up next" is one of 2 variants: "Done: " when '
                                 f"t?.status === 'doneToday' (upNext.ts line {self.done_line})"])
        self.assertEqual(data, {"apps/mobile/qa/n.yaml": {"3": ["Up next: ", "Done: "]}})

    def test_choice_label(self):
        idx = sc.literal_index({"apps/mobile/src/DataCard.tsx":
                                "<Text>{busy ? 'Removing…' : 'Remove demo data'}</Text>\n"})
        v = sc.variants_of("Remove demo data", idx)
        self.assertEqual([x["fixed"] for x in v], ["Remove demo data", "Removing…"])

    def test_one_form_gives_no_note(self):
        idx = sc.literal_index({"apps/mobile/src/S.tsx": "const t = 'Start workout';\n"})
        self.assertEqual(sc.notes({"apps/mobile/qa/o.yaml": flow('- tapOn: "Start workout"')}, idx), ([], {}))

    def test_notes_never_fail_the_check(self):
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "v.json"
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = sc.run({"apps/mobile/qa/n.yaml": flow('- assertVisible: "Up next: .*"')}, CORPUS,
                              sc.id_index({}), {}, {}, {}, {}, self.idx, str(out))
            self.assertEqual(code, 0, buf.getvalue())
            self.assertIn("variant notes", buf.getvalue().splitlines()[-1])
            self.assertIn('"Up next: "', out.read_text(encoding="utf-8"))


class FastSameAnswer(unittest.TestCase):
    """R-1174: the fast YAML reader answers like the slow one, and the slow one still decides when it cannot."""

    FLOW = (FIX / "uat-rel-f438a-pick.yaml").read_text(encoding="utf-8")

    def slow(self, text):
        with mock.patch.object(yaml, "CSafeLoader", None, create=True):
            return sc.flow_ids(text)

    def test_both_readers_find_the_same_ids(self):
        want = self.slow(self.FLOW)
        self.assertGreater(len(want), 5)
        self.assertEqual(sc.flow_ids(self.FLOW), want)

    def test_a_fast_reader_that_fails_hands_over_to_the_slow_one(self):
        def broken(stream):
            raise RuntimeError("the fast reader stopped")
        want = self.slow(self.FLOW)
        with mock.patch.object(yaml, "CSafeLoader", broken, create=True):
            self.assertEqual(sc.flow_ids(self.FLOW), want)

    def test_the_slow_reader_says_what_is_wrong(self):
        bad = "appId: x\n---\n- tapOn: {id: 'open\n"
        with self.assertRaises(yaml.YAMLError) as slow:
            self.slow(bad)
        with self.assertRaises(yaml.YAMLError) as got:
            sc.flow_ids(bad)
        self.assertEqual(str(got.exception), str(slow.exception))

    def test_the_fast_reader_is_used(self):
        if not hasattr(yaml, "CSafeLoader"):
            self.skipTest("this Python has no fast reader")
        used, real = [], yaml.compose_all

        def spy(text, Loader):
            used.append(Loader)
            return real(text, Loader=Loader)
        with mock.patch.object(yaml, "compose_all", spy):
            sc.flow_ids(self.FLOW)
        self.assertEqual(used, [yaml.CSafeLoader])

    def test_a_broken_iphone_flow_still_stops_here(self):
        """No other check before the push reads the iPhone flows with PyYAML's own reader (review find 1)."""
        for mark in ("\t", " "):
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = sc.run({".maestro/ios/x.yaml": f"appId: com.mettleup.app\n---\n- tapOn:{mark}\"Settings\"\n"},
                              " settings ", sc.id_index({}), {}, {}, {}, {}, {}, None)
            self.assertEqual((code, "could not read its test ids (ScannerError)" in buf.getvalue()),
                             (1, True) if mark == "\t" else (0, False), buf.getvalue())

    def test_a_flow_only_the_slow_reader_refuses_is_refused_by_the_scroll_lint(self):
        """The one exception of design D1, for an Android flow: the scroll lint and the syntax check refuse it."""
        import flow_scroll_lint
        import flow_syntax
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "tab.yaml"
            p.write_text("appId: com.mettleup.app\n---\n- tapOn:\t\"Settings\"\n", encoding="utf-8")
            ok = Path(d) / "fine.yaml"
            ok.write_text(flow('- tapOn: "Settings"'), encoding="utf-8")
            with mock.patch.dict(flow_scroll_lint.BROKEN, clear=True):
                for f in (p, ok):
                    flow_scroll_lint.flow_findings(f, set(), set(), set(), {})
                self.assertEqual(list(flow_scroll_lint.BROKEN), ["tab.yaml"])
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                self.assertNotEqual(flow_syntax.main(["--engine", "python", "--files", str(p)]), 0, buf.getvalue())
                self.assertEqual(flow_syntax.main(["--engine", "python", "--files", str(ok)]), 0, buf.getvalue())


class StillWorks(unittest.TestCase):
    def test_all_on_the_build_branch_exits_0(self):
        buf, reads, real = io.StringIO(), [], sc._read

        def spy(root, dirs, exts):
            reads.append(tuple(dirs))
            return real(root, dirs, exts)
        with contextlib.redirect_stdout(buf), mock.patch.object(sc, "_read", spy):
            code = sc.main(["--all"])
        self.assertEqual(reads, [sc.ID_DIRS])  # R-1174: one read for the test ids and the variant notes
        self.assertEqual(code, 0, "\n".join(buf.getvalue().splitlines()[-30:]))
        self.assertTrue(re.match(r"selector check: \d+ flows, 0 missing, \d+ variant notes",
                                 buf.getvalue().splitlines()[-1]), buf.getvalue().splitlines()[-1])


if __name__ == "__main__":
    unittest.main()
