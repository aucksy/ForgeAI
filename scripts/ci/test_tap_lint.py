"""Tap lint: choice labels and shared ids (R-1099 12a A6.3; F438 red 4, R-874). Seconds, no network.

test_r874_test_guards.py and test_r874_button_names.py keep the R-874 cases; this file adds the A6.3 ones.
"""
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import button_names as B  # noqa: E402
import tap_lint as T  # noqa: E402

FIX = HERE / "fixtures" / "selector"


def diff_of(path: str, added: list[str]) -> str:
    return "\n".join([f"diff --git a/{path} b/{path}", f"--- a/{path}", f"+++ b/{path}", f"@@ -0,0 +1,{len(added)} @@",
                      *[f"+{a}" for a in added]]) + "\n"


class Tree:
    """A temp repo root with app files under apps/mobile/src."""

    def __init__(self, files: dict):
        self.root = Path(tempfile.mkdtemp())
        self.src = self.root / "apps" / "mobile" / "src"
        for rel, text in files.items():
            p = self.root / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(text, encoding="utf-8")

    def close(self):
        shutil.rmtree(self.root, ignore_errors=True)


DATA_CARD = """export function DataCard({ busy, go }) {
  return (
    <View>
      <Pressable testID="tracker-tab-bar-remove-demo-data" accessibilityLabel="Remove demo data" onPress={go} />
      <Text>{busy ? 'Removing…' : 'Remove demo data'}</Text>
    </View>
  );
}
"""
SAVE_A = """export function A({ s }) {
  return <Pressable testID="save-button" accessibilityLabel="Save" onPress={s} />;
}
"""
SAVE_B = """export function B({ saving }) {
  return <Text>{saving ? 'Saving…' : 'Save'}</Text>;
}
"""
GYM = """export function Gym({ j }) {
  return <Pressable testID="join-this-gym" accessibilityLabel="Join this gym" onPress={j} />;
}
"""


class ChoiceLabels(unittest.TestCase):
    def tearDown(self):
        T.choice_sides.cache_clear()

    def test_remove_demo_data_is_not_refused_and_gets_no_advice(self):
        """F438 red 4: the choice label and the named control share a file."""
        t = Tree({"apps/mobile/src/components/settings/DataCard.tsx": DATA_CARD})
        try:
            labels = B.named_labels(t.root)
            self.assertEqual(labels["Remove demo data"]["ids"], {"tracker-tab-bar-remove-demo-data"})
            choices = T.choice_sides(str(t.src))
            self.assertEqual(choices["Remove demo data"], {"apps/mobile/src/components/settings/DataCard.tsx"})
            self.assertIn("Removing…", choices)
            for line in ['- tapOn: "Remove demo data"', '- tapOn: "^Remove demo data$"']:
                bad, words = T.check_diff(diff_of("apps/mobile/qa/x.yaml", [line]), labels=labels, choices=choices,
                                          src_root=str(t.src))
                self.assertEqual(bad, [], line)
                self.assertEqual(len(words), 1)
                self.assertNotIn("tracker-tab-bar-remove-demo-data", words[0])
        finally:
            t.close()

    def test_save_stays_refused_when_the_choice_label_is_in_another_file(self):
        """Review find 12, R-874: a common word in a choice label elsewhere never loosens the named control."""
        t = Tree({"apps/mobile/src/A.tsx": SAVE_A, "apps/mobile/src/B.tsx": SAVE_B})
        try:
            labels = B.named_labels(t.root)
            choices = T.choice_sides(str(t.src))
            self.assertEqual(choices["Save"], {"apps/mobile/src/B.tsx"})
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Save"']), labels=labels,
                                  choices=choices, src_root=str(t.src))
            self.assertEqual(len(bad), 1, bad)
            self.assertIn('id: "save-button"', bad[0])
        finally:
            t.close()

    def test_named_labels_gain_files_and_keep_ids_and_unnamed(self):
        t = Tree({"apps/mobile/src/A.tsx": SAVE_A, "apps/mobile/src/C.tsx":
                  'export const C = () => <Pressable accessibilityLabel="Save" onPress={x} />;\n'})
        try:
            e = B.named_labels(t.root)["Save"]
            self.assertEqual(e["ids"], {"save-button"})
            self.assertEqual(e["unnamed"], 1)
            self.assertEqual(e["files"], {"apps/mobile/src/A.tsx", "apps/mobile/src/C.tsx"})
        finally:
            t.close()

    def test_a_named_control_whose_words_are_in_no_choice_label_is_still_refused(self):
        """Still works (R-874)."""
        t = Tree({"apps/mobile/src/Gym.tsx": GYM, "apps/mobile/src/B.tsx": SAVE_B})
        try:
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Join this gym"']),
                                  labels=B.named_labels(t.root), choices=T.choice_sides(str(t.src)),
                                  src_root=str(t.src))
            self.assertEqual(len(bad), 1, bad)
            self.assertIn('id: "join-this-gym"', bad[0])
        finally:
            t.close()


PLAIN_LINK = """export function DataCard({ removing, go }) {
  return <PlainLink label={removing ? 'Removing…' : 'Remove demo data'} onPress={go} />;
}
"""
TAB_BAR = """export function TrackerTabBar({ busy, go }) {
  return (
    <Pressable testID="tracker-tab-bar-remove-demo-data" accessibilityLabel="Remove demo data" onPress={go}>
      <Text>{busy ? 'Removing…' : 'Remove'}</Text>
    </Pressable>
  );
}
"""


class TapChoiceLabels(unittest.TestCase):
    """Open from build (7), DECIDED 19 Dec 2026: a choice label that is a tap control's label or its words counts
    as an UNNAMED control with those words in named_labels(), so R-874's own rule clears the tap."""

    def tearDown(self):
        T.choice_sides.cache_clear()

    def test_a_tap_controls_choice_label_counts_as_unnamed_in_another_file(self):
        t = Tree({"apps/mobile/src/tracker/components/TrackerTabBar.tsx": TAB_BAR,
                  "apps/mobile/src/components/settings/DataCard.tsx": PLAIN_LINK})
        try:
            labels = B.named_labels(t.root)
            e = labels["Remove demo data"]
            self.assertEqual(e["ids"], {"tracker-tab-bar-remove-demo-data"})
            self.assertEqual(e["unnamed"], 1)
            self.assertIn("apps/mobile/src/components/settings/DataCard.tsx", e["files"])
            self.assertEqual(labels["Removing…"]["unnamed"], 1)
            # The control with its own literal accessibilityLabel keeps that label; its inner choice words do not
            # count (the screen reader and Maestro see the accessibilityLabel).
            self.assertNotIn("Remove", labels)
            for choices in (None, T.choice_sides(str(t.src))):
                bad, words = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Remove demo data"']),
                                          labels=labels, choices=choices, src_root=str(t.src))
                self.assertEqual(bad, [], choices)
                self.assertEqual(len(words), 1)
        finally:
            t.close()

    def test_inner_choice_words_of_a_tap_control_count_as_unnamed(self):
        t = Tree({"apps/mobile/src/A.tsx": SAVE_A, "apps/mobile/src/D.tsx":
                  "export function D({ saving, s }) {\n  return (\n    <Pressable onPress={s}>\n"
                  "      <Text>{saving ? 'Saving…' : 'Save'}</Text>\n    </Pressable>\n  );\n}\n"})
        try:
            labels = B.named_labels(t.root)
            self.assertEqual(labels["Save"]["unnamed"], 1)
            self.assertEqual(labels["Save"]["ids"], {"save-button"})
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Save"']), labels=labels,
                                  src_root=str(t.src))
            self.assertEqual(bad, [])
        finally:
            t.close()

    def test_save_stays_refused_when_no_tap_control_shows_it_through_a_choice_label(self):
        """R-874: a choice label on a plain Text, or on a non-tap tag's label, is not a control."""
        t = Tree({"apps/mobile/src/A.tsx": SAVE_A, "apps/mobile/src/B.tsx": SAVE_B, "apps/mobile/src/E.tsx":
                  "export const E = ({ saving }) => <Text accessibilityLabel={saving ? 'Saving…' : 'Save'} />;\n"})
        try:
            labels = B.named_labels(t.root)
            self.assertEqual(labels["Save"]["unnamed"], 0)
            self.assertNotIn("Saving…", labels)
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Save"']), labels=labels,
                                  choices=T.choice_sides(str(t.src)), src_root=str(t.src))
            self.assertEqual(len(bad), 1, bad)
            self.assertIn('id: "save-button"', bad[0])
        finally:
            t.close()

    def test_real_f438_red_4_tap_is_not_refused_on_the_real_app(self):
        """The real code, not a fixture: F438 red 4 tapped "Remove demo data" and was advised the Workout-tab id."""
        labels = B.named_labels()
        e = labels["Remove demo data"]
        self.assertIn("apps/mobile/src/components/settings/DataCard.tsx", e["files"])
        self.assertGreaterEqual(e["unnamed"], 1)
        for choices in (None, T.choice_sides()):
            self.assertEqual(T.named_hit('- tapOn: "Remove demo data"', labels, choices), [])


# TF-142 (run 50220775975, F438 part A, 18 Dec 2026): the new pick flow tapped the empty-workout link by its words
# although the link has a hidden name. The real app lines (BodyPartCard.tsx at f1ea21116) and the real flow line.
BODY_PART_CARD_F1EA = """function StartEmptyLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Start empty workout"
      testID="body-part-start-empty"
    >
      <Text style={{ fontFamily: type.bodySemi }}>Start empty workout</Text>
    </Pressable>
  );
}
"""


class RealWordTaps(unittest.TestCase):
    def tearDown(self):
        T.choice_sides.cache_clear()

    def test_tf142_the_f438_word_tap_of_a_named_link_is_refused(self):
        t = Tree({"apps/mobile/src/tracker/components/BodyPartCard.tsx": BODY_PART_CARD_F1EA})
        try:
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/uat-rel-f438a-pick.yaml", ['      - tapOn: "Start empty workout"']),
                                  labels=B.named_labels(t.root), choices=T.choice_sides(str(t.src)),
                                  src_root=str(t.src))
            self.assertEqual(len(bad), 1, bad)
            self.assertIn('id: "body-part-start-empty"', bad[0])
        finally:
            t.close()


class SharedIds(unittest.TestCase):
    def test_four_danger_links_share_the_id(self):
        files = {"apps/mobile/src/components/DangerLink.tsx": (FIX / "DangerLink.tsx").read_text(encoding="utf-8")}
        for n in range(4):
            files[f"apps/mobile/src/screens/S{n}.tsx"] = (
                "import { DangerLink } from '../components/DangerLink';\n"
                f"export function S{n}() {{\n  return <DangerLink label=\"Erase {n}\" onPress={{go}} />;\n}}\n")
        files["apps/mobile/src/screens/Own.tsx"] = '<DangerLink label="Own" onPress={go} testID="own-id" />\n'
        t = Tree(files)
        try:
            self.assertEqual(T.shared_count("danger-link-button", str(t.src)), 4)
            labels = {"Erase all": {"ids": {"danger-link-button"}, "unnamed": 0, "files": set()}}
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Erase all"']), labels=labels,
                                  src_root=str(t.src))
            self.assertEqual(len(bad), 1, bad)
            self.assertIn('id: "danger-link-button"` instead (4 controls share this id)', bad[0])
        finally:
            t.close()

    def test_one_control_and_no_component_count_1(self):
        t = Tree({"apps/mobile/src/Gym.tsx": GYM})
        try:
            self.assertEqual(T.shared_count("join-this-gym", str(t.src)), 1)
            self.assertEqual(T.shared_count("no-such-id", str(t.src)), 1)
            bad, _ = T.check_diff(diff_of("apps/mobile/qa/x.yaml", ['- tapOn: "Join this gym"']),
                                  labels=B.named_labels(t.root), src_root=str(t.src))
            self.assertNotIn("share this id", bad[0])
        finally:
            t.close()


class PointAllowed(unittest.TestCase):
    """F444 (21 Dec 2026): the one allowed position tap (Apple's banner, outside the app)."""

    def test_the_f444_banner_tap_passes_and_any_other_point_is_refused(self):
        line = '      point: "50%, 8%"'
        ok, _ = T.check_diff(diff_of("apps/mobile/qa/ios-f444-gym-push-page.yaml", ["- tapOn:", line]))
        self.assertEqual(ok, [])
        bad, _ = T.check_diff(diff_of("apps/mobile/qa/ios-other.yaml", ["- tapOn:", line]))
        self.assertEqual(len(bad), 1)
        bad2, _ = T.check_diff(diff_of("apps/mobile/qa/ios-f444-gym-push-page.yaml", ["- tapOn:", '      point: "50%, 9%"']))
        self.assertEqual(len(bad2), 1)


if __name__ == "__main__":
    unittest.main()
