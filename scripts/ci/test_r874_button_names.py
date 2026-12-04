"""R-874 phase 2 (owner, 4 Dec 2026): every new or changed button carries a hidden test name, a test uses it,
the iPhone can see it, and a test taps it by that name, not by its words.

Tests for scripts/ci/button_names.py (part 7, the iPhone accessible-parent scan) and the phase 2 rule in
scripts/ci/tap_lint.py. Diff fixtures only: seconds, no device, no network. Written before the build (G3 1, 5, 6).
The app-side tests (G3 2, 3, 4, 7) are apps/mobile/test/r874HiddenNames.test.ts.
"""
import json
import sys
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import button_names as B  # noqa: E402
import tap_lint as T  # noqa: E402

PHONE = "apps/mobile/src/screens/X.tsx"
ADMIN = "apps/dashboard/src/crm/X.tsx"
WATCH = "apps/mobile/android/wear/src/main/java/x/X.kt"


def run(path, text, added=None, corpus="", exempt=None, specs=""):
    """Problems for one file; `added` = the new line numbers (default: every line, a new file)."""
    n = len(text.splitlines())
    lines = set(range(1, n + 1)) if added is None else set(added)
    return B.check_changes({path: text}, {path: lines}, corpus, exempt or {}, specs)


def diff_of(path, minus, plus):
    out = [f"diff --git a/{path} b/{path}", f"--- a/{path}", f"+++ b/{path}", "@@ -1,1 +1,1 @@"]
    out += ["-" + l for l in minus] + ["+" + l for l in plus]
    return "\n".join(out) + "\n"


class PhoneControls(unittest.TestCase):
    def test_new_controls_without_a_name_fail(self):
        for tag in ("<Pressable onPress={go}>\n  <Text>Go</Text>\n</Pressable>",
                    '<PrimaryButton label="Save" onPress={save} />',
                    '<IconButton icon="x" onPress={close} accessibilityLabel="Close" />',
                    "<TouchableOpacity onPress={go}><Text>Go</Text></TouchableOpacity>",
                    '<Row label="Units" onPress={open} />'):
            bad = run(PHONE, tag)
            self.assertEqual(len(bad), 1, (tag, bad))
            self.assertIn("testID=", bad[0])

    def test_new_control_with_a_name_passes(self):
        t = '<PrimaryButton label="Save" testID="save" onPress={save} />'
        self.assertEqual(run(PHONE, t, corpus='id: "save"'), [])

    def test_name_on_a_later_line_of_the_element(self):
        t = ("<Pressable\n  onPress={() => {\n    if (a > b) go();\n  }}\n  accessibilityRole=\"button\"\n"
             "  testID=\"go-button\"\n>\n  <Text>Go</Text>\n</Pressable>")
        self.assertEqual(run(PHONE, t, corpus="go-button"), [])

    def test_changed_onpress_on_an_old_unnamed_element_fails(self):
        t = "<View>\n<Pressable\n  onPress={goElsewhere}\n>\n<Text>Go</Text>\n</Pressable>\n</View>"
        bad = run(PHONE, t, added=[3])
        self.assertEqual(len(bad), 1, bad)
        self.assertIn(":2:", bad[0])

    def test_untouched_old_elements_pass(self):
        t = "<View>\n<Pressable onPress={go}>\n<Text>Go</Text>\n</Pressable>\n<Text>New words</Text>\n</View>"
        self.assertEqual(run(PHONE, t, added=[5]), [])

    def test_a_child_in_an_attribute_is_not_the_parent(self):
        t = '<Sheet title="Finish" footer={<PrimaryButton testID="finish" label="Save" onPress={save} />}>\n</Sheet>'
        cs = B.controls(PHONE, t)
        self.assertEqual([(c["tag"], c["name"]) for c in cs], [("PrimaryButton", "finish")])
        self.assertEqual(run(PHONE, t, corpus="finish"), [])

    def test_comments_are_not_controls(self):
        t = "{/* <Pressable onPress={x}> was here */}\n// <PrimaryButton label=\"x\" onPress={y} />\n<View />"
        self.assertEqual(run(PHONE, t), [])

    def test_test_files_are_not_scanned(self):
        for p in ("apps/mobile/test/x.test.tsx", "apps/mobile/src/x.test.tsx", "apps/dashboard/e2e/x.spec.mjs"):
            self.assertIsNone(B.app_of(p))
        self.assertEqual(B.app_of(PHONE), "phone")
        self.assertEqual(B.app_of("apps/mobile/src/lib/x.ts"), None)

    def test_renamed_file_is_not_new(self):
        d = ("diff --git a/apps/mobile/src/A.tsx b/apps/mobile/src/B.tsx\nsimilarity index 100%\n"
             "rename from apps/mobile/src/A.tsx\nrename to apps/mobile/src/B.tsx\n")
        self.assertEqual(B.added_lines(d), {})

    def test_added_lines_from_a_diff(self):
        d = ("diff --git a/apps/mobile/src/A.tsx b/apps/mobile/src/A.tsx\n--- a/apps/mobile/src/A.tsx\n"
             "+++ b/apps/mobile/src/A.tsx\n@@ -3,0 +4,2 @@\n+one\n+two\n@@ -9 +11 @@\n-old\n+new\n")
        self.assertEqual(B.added_lines(d), {"apps/mobile/src/A.tsx": {4, 5, 11}})


class UsedNames(unittest.TestCase):
    def test_a_new_name_no_test_uses_fails(self):
        bad = run(PHONE, '<PrimaryButton label="Save" testID="save-it" onPress={save} />', corpus="nothing")
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("'save-it'", bad[0])

    def test_used_by_a_flow_spec_or_robolectric(self):
        t = '<PrimaryButton label="Save" testID="save-it" onPress={save} />'
        for c in ('- tapOn:\n    id: "save-it"', "page.getByTestId('save-it')", 'onNodeWithTag("save-it")'):
            self.assertEqual(run(PHONE, t, corpus=c), [], c)

    def test_exempt_with_a_reason(self):
        t = '<PrimaryButton label="Save" testID="save-it" onPress={save} />'
        ex, bad = B.read_exempt("save-it  # named ahead of its flow (R-874 batch 1)\n")
        self.assertEqual(bad, [])
        self.assertEqual(run(PHONE, t, exempt=ex), [])
        ex, _ = B.read_exempt("save-*  # every save button of the batch, flows follow\n")
        self.assertEqual(run(PHONE, t, exempt=ex), [])

    def test_exempt_line_without_a_reason_fails(self):
        for line in ("save-it\n", "save-it  #\n", "save-it # ok\n"):
            _, bad = B.read_exempt(line)
            self.assertEqual(len(bad), 1, line)

    def test_name_built_at_run_time_counts_by_its_fixed_start(self):
        t = "<Pressable testID={`set-tick-${ex}-${row}`} onPress={tick} />"
        self.assertEqual(B.names_in_line(t), ["set-tick-*"])
        self.assertEqual(run(PHONE, t, corpus='id: "set-tick-${EX}-${ROW}"'), [])
        self.assertEqual(len(run(PHONE, t, corpus="set-why-")), 1)

    def test_a_passed_through_name_is_not_a_new_name(self):
        self.assertEqual(B.names_in_line("<PressScale testID={testID} onPress={onPress}>"), [])


class WatchAndAdmin(unittest.TestCase):
    def test_watch_clickable_without_a_tag_fails(self):
        t = "Box(\n  modifier = Modifier.fillMaxSize().clickable { go() }\n) {}\n"
        bad = run(WATCH, t)
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("testTag", bad[0])

    def test_watch_clickable_and_chip_with_a_tag_pass(self):
        t = ('Box(\n  modifier = Modifier.testTag("go").clickable { go() }\n) {}\n'
             'Chip(\n  onClick = { go() },\n  modifier = Modifier.testTag("chip"),\n  label = { Text("Go") }\n)\n')
        self.assertEqual(run(WATCH, t, corpus='onNodeWithTag("go") onNodeWithTag("chip")'), [])

    def test_watch_clickable_inside_then_reads_the_whole_chain(self):
        t = ("Box(\n  Modifier\n    .clip(shape)\n    .then(if (ambient) Modifier else Modifier.clickable(onClick = onOk))\n"
             "    .testTag(\"ok\"),\n) {}\n")
        self.assertEqual(run(WATCH, t, corpus='onNodeWithTag("ok")'), [])
        self.assertEqual(len(run(WATCH, t.replace('    .testTag("ok"),\n', ""))), 1)

    def test_watch_import_line_is_not_a_control(self):
        self.assertEqual(run(WATCH, "import androidx.compose.foundation.clickable\nimport x.Chip\n"), [])

    def test_watch_chip_without_a_tag_fails(self):
        self.assertEqual(len(run(WATCH, 'Chip(\n  onClick = { go() },\n  label = { Text("Go") }\n)\n')), 1)

    def test_admin_button_needs_an_id_or_a_spec(self):
        self.assertEqual(len(run(ADMIN, "<button onClick={save}>Save draft</button>")), 1)
        self.assertEqual(run(ADMIN, '<button data-testid="save-draft" onClick={save}>Save draft</button>',
                             corpus="getByTestId('save-draft')"), [])
        self.assertEqual(run(ADMIN, "<button onClick={save}>Save draft</button>",
                             specs="page.getByRole('button', { name: 'Save draft' })"), [])
        self.assertEqual(run(ADMIN, '<button aria-label="Close the panel" onClick={x}>×</button>',
                             specs='getByRole("button", { name: "Close the panel" })'), [])


class IphoneHidden(unittest.TestCase):
    def test_name_inside_a_pressable_is_hidden_on_iphone(self):
        t = ('<Pressable onPress={open} testID="row">\n  <View testID="tag" accessible>\n'
             '    <Text>Chest</Text>\n  </View>\n</Pressable>')
        bad = run(PHONE, t, corpus="row tag")
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("'tag'", bad[0])
        self.assertIn("iPhone", bad[0])

    def test_platform_sides_iphone_hides_android_shows(self):
        t = ('<Pressable onPress={open} testID="row">\n  <View testID="tag" accessible>\n'
             '    <Text>Chest</Text>\n  </View>\n</Pressable>')
        ios = [c["name"] for c in B.controls(PHONE, t, platform="ios") if c["ios_hidden"]]
        android = [c["name"] for c in B.controls(PHONE, t, platform="android") if c["ios_hidden"]]
        self.assertEqual(ios, ["tag"])
        self.assertEqual(android, [])

    def test_platform_sides_pass_through_names_the_same_on_both(self):
        t = '<PrimaryButton testID="check-in" label="Check in" onPress={go} />'
        for os_ in ("ios", "android"):
            cs = B.controls(PHONE, t, platform=os_)
            self.assertEqual([(c["name"], c["ios_hidden"]) for c in cs], [("check-in", False)], os_)

    def test_inside_an_accessible_view(self):
        t = '<View accessible>\n  <Pressable testID="inner" onPress={go} />\n</View>'
        self.assertEqual(len(run(PHONE, t, corpus="inner")), 1)

    def test_accessible_false_parent_is_fine(self):
        t = ('<Pressable accessible={false} testID="wrap" onPress={focus}>\n  <TextInput testID="box" />\n</Pressable>\n'
             '<View>\n  <Pressable testID="after" onPress={go} />\n</View>')
        self.assertEqual(run(PHONE, t, corpus="wrap box after"), [])

    def test_siblings_after_a_closed_pressable_are_fine(self):
        t = '<Pressable onPress={a} testID="a" />\n<Pressable onPress={b}>\n</Pressable>\n<Pressable testID="c" onPress={c} />'
        self.assertEqual(run(PHONE, t, corpus="a c", added=[1, 4]), [])

    def test_the_named_controls_are_seen_on_iphone(self):
        for f in ("tracker/components/SetRow.tsx", "onboarding/components/WelcomeScreen.tsx",
                  "onboarding/components/RadioList.tsx", "shop/CheckInScreen.tsx", "shop/InviteScreen.tsx",
                  "app/session/active.tsx", "tracker/components/FinishSheet.tsx",
                  "components/feedback/FeedbackButton.tsx", "components/ui/PrimaryButton.tsx"):
            p = B.ROOT / "apps/mobile/src" / f
            if not p.exists():
                continue  # a partial checkout; CI has every file
            hidden = [c for c in B.controls(f"apps/mobile/src/{f}", p.read_text(encoding="utf-8")) if c["ios_hidden"]]
            self.assertEqual(hidden, [], f)


class Baseline(unittest.TestCase):
    def test_ratchet_only_goes_down(self):
        base = {"phone": 5, "admin": 5, "watch": 5, "iphone_hidden": 1}
        self.assertEqual(B.ratchet(base, dict(base)), [])
        self.assertEqual(B.ratchet(base, {**base, "phone": 4}), [])
        self.assertEqual(len(B.ratchet(base, {**base, "watch": 6})), 1)
        self.assertEqual(len(B.ratchet(base, {**base, "iphone_hidden": 2})), 1)

    def test_baseline_has_every_count(self):
        b = json.loads(B.BASELINE.read_text(encoding="utf-8"))
        self.assertEqual(set(b), {"phone", "admin", "watch", "iphone_hidden"})


class TapLintPhase2(unittest.TestCase):
    LABELS = {"Join this gym": {"ids": {"join-this-gym"}, "unnamed": 0},
              "Next": {"ids": {"onboard-next"}, "unnamed": 2}}

    def test_text_tap_on_a_named_control_fails(self):
        for line in ['- tapOn: "Join this gym"', "- tapOn:\n    text: \"^Join this gym$\""]:
            d = diff_of("apps/mobile/qa/x.yaml", [], line.split("\n"))
            bad, words = T.check_diff(d, labels=self.LABELS)
            self.assertEqual(len(bad), 1, (line, bad))
            self.assertIn('id: "join-this-gym"', bad[0])

    def test_text_tap_where_an_unnamed_control_shares_the_words_is_reported(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ['- tapOn: "^Next$"'])
        bad, words = T.check_diff(d, labels=self.LABELS)
        self.assertEqual(bad, [])
        self.assertEqual(len(words), 1)

    def test_unnamed_words_are_reported_not_refused(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ['- tapOn: "Something else"'])
        self.assertEqual(T.check_diff(d, labels=self.LABELS)[0], [])

    def test_shared_step_words_from_values_are_not_refused(self):
        d = diff_of("apps/mobile/qa/step-x.yaml", [], ["- tapOn:", '    text: "${WORDS}"'])
        self.assertEqual(T.check_diff(d, labels={"${WORDS}": {"ids": {"x"}, "unnamed": 0}})[0], [])

    def test_tap_by_id_is_fine(self):
        d = diff_of("apps/mobile/qa/x.yaml", [], ["- tapOn:", '    id: "join-this-gym"'])
        self.assertEqual(T.check_diff(d, labels=self.LABELS), ([], []))


if __name__ == "__main__":
    unittest.main()
