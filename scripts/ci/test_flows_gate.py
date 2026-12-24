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


# R-930 (6 Dec 2026): checker-wrong-rule, docs/qa/test-faults.jsonl TF-009 and TF-017. The gate went red on pushes
# that changed no screen words. The fixtures are the real files before and after each push (committed, not ignored).
FIX = Path(__file__).resolve().parent / "fixtures" / "r930"


def fixture(name):
    return (FIX / name).read_text(encoding="utf-8")


def changed(before, after):
    minus, plus = F.text_diff_sides(before, after)
    return F.L.words_in(minus) ^ F.L.words_in(plus), F.L.ids_in(minus) ^ F.L.ids_in(plus)


class R1007SeparateBlocks(unittest.TestCase):
    def test_code_between_two_changed_blocks_is_never_a_word(self):
        # CI 48938952537: "</span>" ending one removed block and "return (" opening the next read as the word "return (".
        before = ("function A() {\n  return (\n    <div>\n      <span style={s}>{shown.line}</span>\n    </div>\n  );\n}\n"
                  "function B() {\n  const k = 1;\n  return (\n    <section>\n      <i />\n    </section>\n  );\n}\n")
        after = "function A() {\n  return (\n    <div>\n    </div>\n  );\n}\nfunction B() {\n  const k = 1;\n  return null;\n}\n"
        words, ids = changed(before, after)
        self.assertEqual((words, ids), (set(), set()))

    def test_real_words_in_a_removed_block_still_count(self):
        before = "export function P() {\n  return <Text>Waiting for you</Text>;\n}\n"
        after = "export function P() {\n  return null;\n}\n"
        words, _ = changed(before, after)
        self.assertEqual(words, {"Waiting for you"})


class R930Comments(unittest.TestCase):
    def test_tf009_a_comment_only_push_changes_no_words(self):
        # 6f4c6cb86: two comment lines with apostrophes (join's ... welcome's) were read as one quoted string.
        words, ids = changed(fixture("tf009-feedbackButton.before.txt"), fixture("tf009-feedbackButton.after.txt"))
        self.assertEqual((words, ids), (set(), set()))

    def test_tf017_comment_lines_are_not_words_but_the_new_lines_are(self):
        words, _ = changed(fixture("tf017-whatsNew.before.txt"), fixture("tf017-whatsNew.after.txt"))
        self.assertIn("Your profile photo now comes back when you install the app again.", words)
        self.assertIn("Rest notification: only -15 s, +15 s and Skip, so you never end a set by mistake.", words)
        self.assertFalse([w for w in words if "OWNER'S PICK" in w or "releaser" in w or "R-910b" in w], words)

    def test_screen_text_still_counts(self):
        before = ('<View>\n  <Text>Check in again</Text>\n  <TextInput placeholder="Type a gym code" />\n'
                  "  <Pressable accessibilityLabel='Open your gym' testID=\"gym-open\" />\n</View>\n")
        after = ('<View>\n  <Text>Check in now</Text>\n  <TextInput placeholder="Type your gym code" />\n'
                 "  <Pressable accessibilityLabel='Open my gym' testID=\"gym-go\" />\n</View>\n")
        words, ids = changed(before, after)
        self.assertEqual(words, {"Check in again", "Check in now", "Type a gym code", "Type your gym code",
                                 "Open your gym", "Open my gym"})
        self.assertEqual(ids, {"gym-open", "gym-go"})

    def test_what_the_stripper_keeps_and_drops(self):
        src = "\n".join([
            "/**",
            " * The join's next step, 'Verify your gym membership': the welcome's step has none.",
            " */",
            "// <Text>Old words here</Text> and it's 'Old quoted words'",
            "{/* <Text>Commented out words</Text> */}",
            "const help = 'See https://mettleup.app for help'; // the user's 'Trailing note words'",
            "<Text>Don't lose your sets</Text> // it's kept: an apostrophe before the slashes",
            r"const r = /^https?:\/\//; const s = 'After the regex words';",
            "const half = a / b; // and 'Division note words'",
            "const t = `Line one words",
            "  // still inside the template words`;",
            "<Text>Shown words here</Text>",
            "// testID=\"old-id\"",
        ])
        out = F.L.strip_comments(src)
        self.assertEqual(out.count("\n"), src.count("\n"))
        words = F.L.words_in(src)
        for w in ("See https://mettleup.app for help", "Don't lose your sets", "After the regex words",
                  "Shown words here"):
            self.assertIn(w, words)
        self.assertTrue(any("still inside the template words" in w for w in words), words)
        for w in ("Verify your gym membership", "Old words here", "Old quoted words", "Commented out words",
                  "Trailing note words", "Division note words"):
            self.assertFalse([x for x in words if w in x], (w, words))
        self.assertEqual(F.L.ids_in(src), set())

    def test_review_cases_regex_slash_star_jsx_slashes_and_a_quoted_backtick(self):
        # G5 review (R-930): each of these lost real words or leaked comment words in the first build.
        src = "\n".join([
            r's = s.replace(/\/*$/, "");',
            "<Text>Your profile photo here</Text>",
            "<Text>It's ready, you're set // or later</Text>",
            "<Text>See example.com//help pages</Text>",
            'const parts = s.split("`"); // the owner\'s \'Leaked note words\'',
            "// and the gym's 'Second leaked words'",
            "const t = `Multi line start words",
            "  end of template` + x; // the user's 'After close words'",
        ])
        words = F.L.words_in(src)
        for w in ("Your profile photo here", "It's ready, you're set // or later", "See example.com//help pages",
                  "Multi line start words\n  end of template"):
            self.assertTrue(any(w in x for x in words), (w, words))
        for w in ("Leaked note words", "Second leaked words", "After close words"):
            self.assertFalse([x for x in words if w in x], (w, words))

    def test_a_hunk_inside_a_comment_that_opened_above_it_is_still_a_comment(self):
        before = "/*\n * first line\n * the gym's 'Old inner words' line\n * the owner's note\n */\nconst x = 1;\n"
        after = before.replace("Old inner words", "New inner words")
        self.assertEqual(changed(before, after), (set(), set()))


class R930OwnWords(unittest.TestCase):
    def test_an_admin_screen_reads_its_own_words_module_not_a_shared_one(self):
        screen = F.ROOT / "apps/dashboard/src/crm/ui/PhoneLinksCard.tsx"
        names = [p.name for p in F.own_word_modules(screen)]
        self.assertIn("phoneLinks.ts", names)  # title: 'Numbers to confirm' lives here, not in the .tsx
        self.assertNotIn("kit.ts", names)
        self.assertNotIn("store.ts", names)


class R930Anchors(unittest.TestCase):
    LINE = "Your profile photo now comes back when you install the app again."

    def test_tf017_an_anchored_target_does_not_match_inside_a_longer_line(self):
        w = {self.LINE}
        self.assertIsNone(F.matches("^Your profile$", w, {self.LINE.lower(): self.LINE}, loose=True))
        self.assertFalse(F.L.on_scrolling_page("text", "^Your profile$", w, set(), {self.LINE.lower(): self.LINE}))

    def test_an_anchored_target_still_matches_its_own_line(self):
        w = {"Your profile"}
        self.assertEqual(F.matches("^Your profile$", w, {"your profile": "Your profile"}, loose=True), "Your profile")

    def test_an_unanchored_long_target_still_matches_loosely(self):
        w = {self.LINE}
        self.assertEqual(F.matches("Your profile photo", w, {self.LINE.lower(): self.LINE}, loose=True), self.LINE)

    @unittest.skipUnless(F.L.yaml is not None, "pyyaml is not installed")
    def test_tf017_j5_flows_are_not_reached_by_the_whats_new_lines(self):
        words, _ = changed(fixture("tf017-whatsNew.before.txt"), fixture("tf017-whatsNew.after.txt"))
        lower = {w.lower(): w for w in words}
        jmap = F.journey_map()
        for flow in sorted(jmap["J5"]["flows"]):
            p = F.QA / flow
            if not p.is_file():
                continue
            hits = [t for t in F.flow_strings_with_steps(p) if F.matches(t, words, lower, loose=True)]
            self.assertEqual(hits, [], flow)

    @unittest.skipUnless(F.L.yaml is not None, "pyyaml is not installed")
    def test_a_real_journey_word_change_still_reaches_j5(self):
        # 'Edit profile' is a word J5 checks; changing its screen text without J5 must stay red.
        words, _ = changed("<Text>Edit profile</Text>\n", "<Text>Edit your profile</Text>\n")
        lower = {w.lower(): w for w in words}
        flows = [f for f in sorted(F.journey_map()["J5"]["flows"]) if (F.QA / f).is_file()
                 and any(F.matches(t, words, lower, loose=True) for t in F.flow_strings_with_steps(F.QA / f))]
        self.assertTrue(flows)
        hits = {f: ["changed word 'Edit profile' in profile/ProfileScreen.tsx"] for f in flows}
        self.assertIn("J5", F.journeys_reached([], hits))



class R985UnitTests(unittest.TestCase):
    """R-993 (test-expects-old-words, TF-016 TF-028 TF-060): unit, Worker and source-reading tests that still expect
    words or lines the push removed fail BEFORE push (the R-895 gate runs in prepush_fast), not after a cloud round."""

    def test_tf016_a_unit_test_that_still_expects_removed_words_fails(self):
        texts = {"apps/mobile/test/progression.test.ts": "expect(note).toContain('Try the harder version next');"}
        out = F.stale_checks({"Try the harder version next": "engine/notes.ts"}, {}, F.positive_only(texts), set())
        self.assertEqual(len(out), 1)

    def test_a_line_that_checks_the_words_are_gone_is_fine(self):
        texts = {"apps/mobile/test/a.test.ts": "expect(note).not.toContain('Try the harder version next');\n"
                                               "expect(queryByText('Try the harder version next')).toBeNull();"}
        self.assertEqual(F.stale_checks({"Try the harder version next": "x.ts"}, {}, F.positive_only(texts), set()), [])

    def test_tf028_a_source_test_pinning_a_removed_line_fails(self):
        test = {"apps/mobile/test/tracker/r705.test.ts":
                "const routine = read('app/routines/add-exercise.tsx');\n"
                "expect(routine).toMatch(/paddingTop: space\\.sm, paddingBottom: Math\\.max\\(insets\\.bottom, space\\.md\\)/);"}
        changed = {"apps/mobile/src/app/routines/add-exercise.tsx": (
            "  paddingTop: space.sm, paddingBottom: Math.max(insets.bottom, space.md),",
            "const x = 1;\n  paddingTop: space.sm, paddingBottom: Math.max(bottomInset, space.md),")}
        out = F.source_pins(changed, test)
        self.assertEqual(len(out), 1)
        self.assertIn("r705.test.ts", out[0])

    def test_tf133_a_header_comment_quoting_a_removed_line_is_a_pin(self):
        # TF-133 (R-1081, run 50102507455): 7d7174722 removed the 'Used MettleUp before?' link; the new test that
        # proves it is gone quoted the whole old line in its header, so it pinned the removed line. This gate runs
        # before every push since 98cabf2d4 (prepush_fast MUST_RUN), so the push stops on the laptop, not on main.
        test = {"apps/mobile/test/onboarding/noReturningLink.test.ts":
                "/**\n * onboarding-signup-fixes task 1.10: the welcome shows no\n"
                " * \"Used MettleUp before? Bring back your workouts\" link. Google and Apple sign-in bring workouts back\n"
                " */\n    const words = read('onboarding/phoneSignIn.ts');\n"
                "      expect(src).not.toContain('Used MettleUp before');\n"}
        changed = {"apps/mobile/src/onboarding/phoneSignIn.ts": (
            "  returning: 'Used MettleUp before? Bring back your workouts',",
            "export const SIGN_IN = {\n  button: 'Continue with your phone number',\n};\n")}
        out = F.source_pins(changed, test)
        self.assertEqual(len(out), 1)
        self.assertIn("noReturningLink.test.ts: pins a line removed from onboarding/phoneSignIn.ts", out[0])
        # The fix (b5586e94b): the header names the link without quoting its line.
        fixed = {k: v.replace("\"Used MettleUp before? Bring back your workouts\" link",
                              "returning-member link (its words began with Used MettleUp before)") for k, v in test.items()}
        self.assertEqual(F.source_pins(changed, fixed), [])

    def test_a_source_test_whose_pin_still_matches_or_names_another_file_is_fine(self):
        test = {"apps/mobile/test/a.test.ts": "read('app/routines/add-exercise.tsx'); expect(f).toContain('paddingTop: space.sm');"}
        changed = {"apps/mobile/src/app/routines/add-exercise.tsx": ("paddingTop: space.sm, old", "paddingTop: space.sm, new")}
        self.assertEqual(F.source_pins(changed, test), [])
        other = {"apps/mobile/test/b.test.ts": "read('app/other.tsx'); expect(f).toContain('paddingTop: space.sm, old');"}
        self.assertEqual(F.source_pins(changed, other), [])

    def test_code_that_moved_to_another_file_is_not_a_stale_pin(self):
        # 9a76c3528 (R-957): BOX_TITLE.toUpperCase() moved from ExerciseLogCard.tsx to TotalHead.tsx; the test reads
        # TotalHead.tsx and also names ExerciseLogCard.tsx elsewhere.
        test = {"apps/mobile/test/r957.test.ts": "read('tracker/components/ExerciseLogCard.tsx');\n"
                                                 "expect(read('x', '')).toContain('BOX_TITLE.toUpperCase()');"}
        changed = {"apps/mobile/src/tracker/components/ExerciseLogCard.tsx": ("{BOX_TITLE.toUpperCase()}", "<TotalHead />")}
        self.assertEqual(len(F.source_pins(changed, test)), 1)
        self.assertEqual(F.source_pins(changed, test, everywhere="<Text>{BOX_TITLE.toUpperCase()}</Text>"), [])

    def test_unit_and_worker_tests_are_read(self):
        names = F.unit_test_paths()
        self.assertTrue(any(n.startswith("apps/mobile/test/") for n in names))
        self.assertTrue(any(n.startswith("deploy/") and n.endswith(".test.mjs") for n in names))


class PhonesBeforeLanding(unittest.TestCase):
    """R-1067 (openspec/changes/phones-before-landing): the landing robot's plan and the run names it reads."""
    ROOT = Path(F.ROOT)

    def _text(self, rel):
        return (self.ROOT / rel).read_text(encoding="utf-8")

    def test_every_ios_trial_name_is_mapped(self):
        import re
        lines = self._text(".github/workflows/ios.yml").splitlines()
        i = next(n for n, line in enumerate(lines) if "groups = [" in line)
        names = set()
        for line in lines[i + 1:]:
            if line.strip() == "]":
                break
            names.update(re.findall(r'"(ios-[a-z0-9-]+)"', line))
        names.discard("ios-tryout")  # 12a task 1.10: try-out only, runs the tried flows; never a mapped trial
        self.assertEqual(names, set(F.IOS_TRIAL))

    def test_every_mapped_file_exists(self):
        for name, files in F.IOS_TRIAL.items():
            for f in files:
                self.assertTrue((self.ROOT / "apps/mobile/qa" / f).is_file() or (self.ROOT / ".maestro/ios" / f).is_file(),
                                f"{name}: {f} is in neither apps/mobile/qa nor .maestro/ios")

    def test_every_ios_flow_file_is_mapped(self):
        mapped = {f for files in F.IOS_TRIAL.values() for f in files}
        for p in sorted((self.ROOT / "apps/mobile/qa").glob("ios-*.yaml")):
            if p.name.startswith("ios-sub-") or p.name == "ios-r908-terms.yaml":
                continue
            if p.name.startswith("ios-aw-"):  # R-1166: run by job `pair` of apple-watch.yml, never by ios.yml
                self.assertIn(f'"{p.stem}"', self._text("scripts/ci/apple_watch_pair.py"))
                continue
            self.assertIn(p.name, mapped)

    def test_a_plus_flow_change_reaches_the_plus_trial(self):
        rep = F.report("", "HEAD", files=[".maestro/ios/plus-monthly.yaml"])
        self.assertIn("ios-r899-plus", rep["ios"])
        self.assertNotIn("plus-monthly.yaml", rep["flows"])

    def test_json_prints_the_plan(self):
        import json
        import subprocess
        r = subprocess.run([sys.executable, "scripts/ci/flows_to_check.py", "--json", "--files",
                            "apps/mobile/qa/ios-gate-qr.yaml"], cwd=self.ROOT, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        plan = json.loads(r.stdout.strip().splitlines()[-1])
        # R-1099 12a task 1.3: "flows" and "specs" are added for the try-out plan; the robot's 4 keys stay.
        self.assertEqual(set(plan), {"parts", "broad", "ios", "journeys", "flows", "specs"})
        self.assertIn("ios-gate-qr", plan["ios"])

    def test_flows_root_moves_the_root(self):
        import subprocess
        code = "import flow_scroll_lint as L; print(L.ROOT)"
        with tempfile.TemporaryDirectory() as d:
            out = subprocess.run([sys.executable, "-c", code], cwd=self.ROOT / "scripts" / "ci",
                                 env={**os.environ, "FLOWS_ROOT": d}, capture_output=True, text=True).stdout.strip()
            self.assertEqual(out, str(Path(d).resolve()))
        env = {k: v for k, v in os.environ.items() if k != "FLOWS_ROOT"}
        out = subprocess.run([sys.executable, "-c", code], cwd=self.ROOT / "scripts" / "ci", env=env,
                             capture_output=True, text=True).stdout.strip()
        self.assertEqual(out, str(self.ROOT.resolve()))

    def test_run_names_end_with_the_land_key(self):
        for wf in ("qa-device.yml", "ios.yml", "qa-journeys.yml"):
            t = self._text(f".github/workflows/{wf}")
            self.assertIn("format(' [land {0}]', inputs.key)", t, wf)
            self.assertIn("      key:", t.splitlines(), wf)
        t = self._text(".github/workflows/qa-journeys.yml")
        self.assertIn("    inputs:\n      key:", t)

    def test_land_yml_starts_on_pushes_and_phone_runs(self):
        t = self._text(".github/workflows/land.yml")
        for s in ("branches: ['land/**']", '"Device QA (Android emulator)"', '"iPhone build (simulator)"',
                  '"Cross-role journeys (phone + admin app + server)"', "timeout-minutes: 30"):
            self.assertIn(s, t)

    def test_qa_autostart_skips_the_preflight_the_robot_ran(self):
        t = self._text(".github/workflows/qa-autostart.yml")
        self.assertIn("steps.plan.outputs.mode == 'preflight' && inputs.live != 'true'", t)
        self.assertIn("- name: Pre-flight ran before landing", t)

    def test_release_check_reads_land_run_names(self):
        import phone_gate
        t = phone_gate.IOS_TRIAL_TITLE
        self.assertEqual(t.match("iPhone trial only=ios-gate-qr,ios-r783-cards [land 0123456789ab]").group(1),
                         "ios-gate-qr,ios-r783-cards")
        self.assertEqual(t.match("iPhone trial only=ios-gate-qr").group(1), "ios-gate-qr")
        self.assertEqual(t.match("iPhone trial only=ios-gate-qr, ios-r783-cards").group(1), "ios-gate-qr, ios-r783-cards")
        title = "Device QA (partial a,c, api 34, profile owner) [land 0123456789ab]"
        self.assertEqual(phone_gate.partial_parts(title), {"a", "c"})
        self.assertEqual(phone_gate.partial_kind(title), "owner")
        self.assertEqual(phone_gate.run_kind("Device QA (owner phone, api 34) [land 0123456789ab]"), "owner")

    def test_r862_with_gate_qr_brings_share_r858(self):
        self.assertIn("ios-share-r858", F.ios_list({"ios-gate-qr.yaml": ["x"], "ios-r862-help.yaml": ["x"]}))
        self.assertNotIn("ios-share-r858", F.ios_list({"ios-r862-help.yaml": ["x"]}))


class FasterCheckJourneys(unittest.TestCase):
    """F406 part 3 (faster-check, R-1068): where the landing robot runs the journeys a push reaches, the build check
    lists them; everywhere else (release branches, skip lines, direct pushes to main) the R-895 rule still fails."""

    def test_the_build_check_lists_journeys_but_does_not_fail_on_them(self):
        self.assertEqual(len(F.gate("", "", rep(R687_FILES), [R687_MSG], R687_FILES, gone={})), 2)  # the library
        self.assertEqual(F.gate("", "", rep(R687_FILES), [R687_MSG], R687_FILES, gone={}, journeys=False), [])

    def test_words_still_fail_with_journeys_off(self):
        fstr = {"u1.yaml": ["Old words here"]}
        problems = F.gate("", "", rep([]), [], [], gone={"Old words here": "apps/mobile/src/x.tsx"}, fstr=fstr,
                          spec_texts={}, unit_texts={}, journeys=False)
        self.assertTrue(problems and all(p.startswith("these flows check words") for p in problems), problems)

    def test_the_robot_runs_journeys_only_on_a_clean_land_branch_and_its_main_recheck(self):
        r = F.robot_runs_journeys
        self.assertTrue(r("refs/heads/land/rest-timer", "push", "R-1 Rest timer\n"))
        self.assertTrue(r("refs/heads/land/rest-timer", "workflow_dispatch", "R-1 Rest timer\n"))  # after a rebase
        self.assertTrue(r("refs/heads/main", "workflow_dispatch", "R-1 Rest timer\n"))  # the robot's re-check
        self.assertFalse(r("refs/heads/land/rest-timer", "push", "R-1 x\n\nPhones-skip: the emulator is down today\n"))
        self.assertFalse(r("refs/heads/land/rest-timer", "push", "R-1 x\n\nFixes red: 49861256399\n"))
        self.assertFalse(r("refs/heads/land/release-0.86.0", "push", "Release 0.86.0\n"))
        self.assertFalse(r("refs/heads/main", "push", "R-1 x\n\nDirect to main because: the panel is down\n"))
        self.assertFalse(r("refs/heads/feature-x", "push", "R-1 x\n"))
        self.assertFalse(r("", "", ""))

    def test_a_skip_line_keeps_the_old_fix_text(self):
        txt = F.gate_text(["journey J4 checks what you changed: x"])
        self.assertIn("Journeys-checked: J4 run <run id>", txt)
        self.assertIn("Journeys-checked: J4 unaffected: <why>", txt)
        self.assertNotIn("Journeys that check what you changed:", txt)

    def test_the_note_names_the_journeys_and_the_robot(self):
        txt = F.gate_text([], ["J4", "J5"])
        self.assertIn("Journeys that check what you changed: J4, J5", txt)
        self.assertIn("landing robot runs them", txt)
        self.assertIn("Pass:", txt)
        words = F.gate_text(["these flows check words you changed: x"], ["J4"])
        self.assertIn("Fix: update those flows", words)
        self.assertNotIn("run <run id>", words)

    def test_every_path_that_reaches_a_journey_also_starts_the_robots_phone_tests(self):
        import land
        for prefix in ("apps/mobile/qa/", ".maestro/ios/") + F.APP_DIRS + F.PANEL_DIRS:
            self.assertTrue(prefix.startswith(land.PHONE_DIRS), prefix)

    def test_main_asks_the_robot_rules_before_it_turns_journeys_off(self):
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "flows_to_check.py"), encoding="utf-8") as f:
            src = f.read()
        self.assertIn('robot = robot_runs_journeys(os.environ.get("GITHUB_REF", ""), '
                      'os.environ.get("GITHUB_EVENT_NAME", ""),', src)
        self.assertIn("gate(base, head, rep, msgs, all_files, journeys=not robot)", src)


# R-1099 (19 Dec 2026, TF-155 / TF-168): 5346e6704 moved every way out of sign-up from the Gym tab to the Workout tab;
# phone flows that waited for the Gym tab's words right after sign-in, without tapping the Gym tab, went red in the
# cloud (parts u917, u1023, unight). The fixtures are the real files: the push's -U0 diff of the 3 app files that moved
# the landing, a diff of a file of the same push that moved none, and the flows as they were before the push.
LANDING = Path(__file__).resolve().parent / "fixtures" / "r1099"
TABS = ["coach", "profile", "progress", "shop", "workout"]
TITLES = {"workout": "Workout", "shop": "Gym", "profile": "Profile"}


def landing_sides(diff_name):
    """path -> (removed lines, added lines) of a real -U0 diff, file by file (as flows_to_check.file_diff_sides)."""
    out = {}
    for part in (LANDING / diff_name).read_text(encoding="utf-8").split("diff --git ")[1:]:
        path = part.split("\n", 1)[0].split(" b/", 1)[1].strip()
        out[path] = F.diff_sides(part)
    return out


class LandingScreen(unittest.TestCase):
    def setUp(self):
        import landing_flows as LF
        self.LF = LF
        self.min_flows = LF.MIN_FLOWS
        LF.MIN_FLOWS = 1  # the fixture keeps ONE real flow that opens the Gym tab and waits for "^My gym$"
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        for p in (LANDING / "flows").glob("*.yaml"):
            (self.dir / p.name).write_text(p.read_text(encoding="utf-8"), encoding="utf-8")

    def tearDown(self):
        self.LF.MIN_FLOWS = self.min_flows
        self.tmp.cleanup()

    def flagged(self, diff_name="5346e6704-landing.diff"):
        lines = F.landing_problems(landing_sides(diff_name), dirs=[self.dir], routes=TABS, titles=TITLES)
        return {l.split(": ", 1)[1].split(" ", 1)[0] for l in lines}

    def edit(self, name, old, new):
        p = self.dir / name
        text = p.read_text(encoding="utf-8")
        self.assertIn(old, text)
        p.write_text(text.replace(old, new, 1), encoding="utf-8")
        F._DOCS.pop(str(p), None)  # the gate parses each flow once per run

    def test_the_real_5346_push_moves_the_landing_off_the_gym_tab(self):
        old = self.LF.old_landing_tabs(landing_sides("5346e6704-landing.diff"), TABS)
        self.assertEqual(sorted(old), ["shop"])
        self.assertEqual(old["shop"], ["apps/mobile/src/app/_layout.tsx", "apps/mobile/src/onboarding/connectGym.ts",
                                       "apps/mobile/src/shop/InviteScreen.tsx"])

    def test_the_real_5346_push_flags_the_found_flow(self):
        # TF-155: "^My gym$" straight after "Join and verify with WhatsApp", with no tap on the Gym tab. The other
        # flows here are not flagged: uat-rel-r878-d-checkin.yaml taps the Gym tab before "^My gym$".
        self.assertEqual(self.flagged(), {"uat-rel-r917-found.yaml"})

    def test_tf168_the_old_1a_signup_flow_is_flagged_the_fixed_one_is_not(self):
        # TF-168 (run 50486342414, part u1023): uat-1a-signup.yaml step 5 taps Back on the join screen (Verify later)
        # and then waits for "^Join ${TGYM}$|^Join your gym$" on the Gym tab; the app now lands on the Workout tab.
        # fixtures/r1099/tf168 holds the flow before e6a7c95ea and the fixed one (taps the Gym tab first).
        tf = LANDING / "tf168"
        fixed = "uat-1a-signup-e6a7c95ea.yaml"
        (self.dir / fixed).write_text((tf / fixed).read_text(encoding="utf-8"), encoding="utf-8")
        self.assertNotIn(fixed, self.flagged())
        (self.dir / "uat-1a-signup.yaml").write_text((tf / "uat-1a-signup.yaml").read_text(encoding="utf-8"),
                                                     encoding="utf-8")
        got = self.flagged()
        self.assertIn("uat-1a-signup.yaml", got)
        self.assertNotIn(fixed, got)

    def test_a_flow_that_taps_the_gym_tab_first_is_not_flagged(self):
        self.assertIn("uat-rel-r917-found.yaml", self.flagged())
        self.edit("uat-rel-r917-found.yaml", "- runFlow:\n    file: sub-see.yaml\n    env:\n      FIND: \"^${TGYM}$\"",
                  "- tapOn:\n    text: \"^Gym$\"\n    index: 0\n- runFlow:\n    file: sub-see.yaml\n    env:\n"
                  "      FIND: \"^${TGYM}$\"")
        got = self.flagged()
        self.assertNotIn("uat-rel-r917-found.yaml", got)
        # Its own tab tap now teaches "^${TGYM}$" as a Gym tab word: the none path waits for it after "Skip for now".
        self.assertEqual(got, {"uat-rel-r1023-b-none.yaml"})

    def test_the_still_right_line_lets_a_flow_pass(self):
        self.edit("uat-rel-r917-found.yaml", "appId:", "# still right because:\nappId:")  # no reason = no pass
        self.assertIn("uat-rel-r917-found.yaml", self.flagged())
        self.edit("uat-rel-r917-found.yaml", "appId:", "# still right because: this build still opens the Gym tab\nappId:")
        self.assertNotIn("uat-rel-r917-found.yaml", self.flagged())

    def test_the_still_right_line_in_a_calling_flow_counts_too(self):
        self.edit("uat-rel-r917-a-welcome-join.yaml", "appId:", "# Still right because: the found path is proven elsewhere\nappId:")
        self.assertEqual(self.flagged(), set())

    def test_a_push_that_moves_no_landing_flags_nothing(self):
        self.assertTrue(self.flagged())  # the same flows ARE flagged by the landing push
        self.assertEqual(self.LF.old_landing_tabs(landing_sides("5346e6704-no-landing.diff"), TABS), {})
        self.assertEqual(self.flagged("5346e6704-no-landing.diff"), set())

    def test_a_landing_moved_onto_a_tab_is_not_a_move_off_it(self):
        sides = {"apps/mobile/src/x.ts": ("router.replace('/workout');", "router.replace('/shop');"),
                 "apps/mobile/test/x.test.ts": ("router.replace('/shop');", "")}
        self.assertEqual(self.LF.old_landing_tabs(sides, TABS), {"workout": ["apps/mobile/src/x.ts"]})
        self.assertEqual(self.LF.old_landing_tabs({"apps/mobile/src/x.ts": ("// router.replace('/shop');", "")}, TABS), {})

    def test_the_gate_fails_on_a_landing_problem(self):
        lines = F.landing_problems(landing_sides("5346e6704-landing.diff"), dirs=[self.dir], routes=TABS, titles=TITLES)
        self.assertTrue(lines)
        got = F.gate("", "", {"files": [], "flows": {}}, [], [], jmap={}, steps={}, gone={}, fstr={}, spec_texts={},
                     unit_texts={}, landing=lines)
        self.assertEqual(got, lines)
        self.assertTrue(all(l.startswith("a flow still waits for the screen the app used to land on (R-1099): ")
                            for l in got))
        self.assertIn("`# still right because: <reason>`", F.gate_text(got))


if __name__ == "__main__":
    unittest.main()
