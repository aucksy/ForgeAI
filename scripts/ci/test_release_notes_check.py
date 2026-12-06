#!/usr/bin/env python3
"""Self-tests for release_notes_check.py (R-722 + R-723).
Run: python3 -m unittest discover -s scripts/ci -p 'test_release_notes_check.py'"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from play_upload import whats_new_lines  # noqa: E402

import release_notes_check as rc  # noqa: E402
from play_upload import STABILITY_LINE  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
WHATS_NEW = os.path.normpath(os.path.join(HERE, "..", "..", "apps", "mobile", "src", "lib", "whatsNew.ts"))


def log(version, lines, stability=False):
    body = "\n".join(f"      {{ text: '{t}' }}," for t in lines)
    flag = "    stability: true,\n" if stability else ""
    return (
        "export const WHATS_NEW_LOG: readonly WhatsNewEntry[] = withStability([\n"
        f"  {{\n    version: '{version}',\n    date: '1 Dec 2026',\n{flag}    lines: [\n{body}\n    ],\n  }},\n]);\n"
    )


FIVE = ["One thing.", "Two things.", "Three things.", "Four things.", "Five things."]
WATCH = "On your watch, the rest timer has bigger text."


class Count(unittest.TestCase):
    def test_five_lines_pass(self):
        self.assertEqual(rc.problems(log("1.0.0", FIVE), "1.0.0", watch_changed=False), [])

    def test_six_hand_lines_fail(self):
        p = rc.problems(log("1.0.0", FIVE + ["Six things."]), "1.0.0", watch_changed=False)
        self.assertTrue(any("6 lines" in x for x in p), p)

    def test_five_plus_the_stability_flag_pass_and_read_six(self):
        src = log("1.0.0", FIVE, stability=True)
        self.assertEqual(rc.problems(src, "1.0.0", watch_changed=False), [])
        self.assertEqual(whats_new_lines(src, "1.0.0")[-1], STABILITY_LINE)
        self.assertEqual(len(whats_new_lines(src, "1.0.0")), 6)

    def test_a_hand_typed_stability_line_fails(self):
        p = rc.problems(log("1.0.0", ["One thing.", "Stability improvements."]), "1.0.0", watch_changed=False)
        self.assertTrue(any("stability: true" in x for x in p), p)

    def test_no_lines_fail(self):
        self.assertTrue(rc.problems(log("1.0.0", FIVE), "2.0.0", watch_changed=False))


class Play(unittest.TestCase):
    def test_lines_that_do_not_fit_500_letters_fail(self):
        long = ["x" * 120 + "." for _ in range(5)]
        p = rc.problems(log("1.0.0", long), "1.0.0", watch_changed=False)
        self.assertTrue(any("500" in x for x in p), p)


class Watch(unittest.TestCase):
    def test_a_watch_change_with_no_watch_line_fails(self):
        p = rc.problems(log("1.0.0", FIVE), "1.0.0", watch_changed=True)
        self.assertTrue(any("watch" in x.lower() for x in p), p)

    def test_a_watch_change_with_a_watch_line_passes(self):
        self.assertEqual(rc.problems(log("1.0.0", FIVE[:4] + [WATCH]), "1.0.0", watch_changed=True), [])

    def test_a_watch_line_over_90_as_shown_fails(self):
        long = "On your watch, " + "a" * 91 + "."
        p = rc.problems(log("1.0.0", [long]), "1.0.0", watch_changed=True)
        self.assertTrue(any("90" in x for x in p), p)

    def test_which_paths_count_as_a_watch_change(self):
        self.assertTrue(rc.watch_changed(["apps/mobile/android/wear/src/main/java/com/forgeai/wear/MainActivity.kt"]))
        self.assertTrue(rc.watch_changed(["apps/mobile/android/wear/build.gradle"]))
        self.assertFalse(rc.watch_changed(["apps/mobile/android/wear/src/test/java/com/forgeai/wear/X.kt"]))
        self.assertFalse(rc.watch_changed(["apps/mobile/android/wear/src/main/res/values/watch_news.xml"]))
        self.assertFalse(rc.watch_changed(["apps/mobile/src/lib/whatsNew.ts", ""]))


class Review(unittest.TestCase):
    """Review G5 fixes (B1 last tag by version, B4 blank lines)."""

    def test_last_release_tag_is_by_version_not_history(self):
        tags = ["v0.77.0", "v0.80.0", "v0.81.0", "v0.80.1-rc", "junk", " v0.79.0 "]
        self.assertEqual(rc.last_release_tag(tags, "0.81.0"), "v0.80.0")
        self.assertEqual(rc.last_release_tag(tags, "0.82.0"), "v0.81.0")
        self.assertIsNone(rc.last_release_tag(tags, "0.70.0"))
        self.assertIsNone(rc.last_release_tag([], "1.0.0"))

    def test_blank_lines_never_count(self):
        self.assertEqual(rc.problems(log("1.0.0", FIVE + ["", "  "]), "1.0.0", watch_changed=False), [])


class RealFile(unittest.TestCase):
    def test_versions_from_0_81_0_keep_the_rules(self):
        # 0.80.0 and older are history (R-722: their texts are not rewritten); 0.81.0 was trimmed to the rules on the
        # owner's decision A1 (30 Nov 2026), and every later entry keeps them.
        with open(WHATS_NEW, encoding="utf-8") as f:
            src = f.read()
        for v in rc.versions(src):
            if rc.newer(v, "0.80.0"):
                self.assertEqual(rc.problems(src, v, watch_changed=False), [], v)

    def test_0_81_0_passes_the_strict_release_check_with_the_watch_changed(self):
        # The watch app changed after v0.80.0 (R-636, R-674, R-689, R-723), so the v0.81.0 tag's strict check owes a
        # watch line too; this is the same call the release run makes.
        with open(WHATS_NEW, encoding="utf-8") as f:
            src = f.read()
        self.assertEqual(rc.problems(src, "0.81.0", watch_changed=True), [])
        lines = [t for t in whats_new_lines(src, "0.81.0") if t.strip()]
        self.assertEqual(lines[-1], "Stability improvements.")
        self.assertLessEqual(len(lines), 6)


class WatchLineNotOwed(unittest.TestCase):
    """R-924: a version listed in WATCH_LINE_NOT_OWED (with its reason) owes no watch line; no other version."""

    def test_0_82_0_with_the_watch_changed_and_no_watch_line_passes(self):
        self.assertEqual(rc.problems(log("0.82.0", FIVE), "0.82.0", watch_changed=True), [])

    def test_a_version_not_listed_still_fails(self):
        p = rc.problems(log("0.83.0", FIVE), "0.83.0", watch_changed=True)
        self.assertTrue(any("no line is about the watch" in x for x in p), p)

    def test_every_listed_version_names_its_reason(self):
        for v, why in rc.WATCH_LINE_NOT_OWED.items():
            self.assertGreater(len(why.strip()), 40, v)

    def test_the_real_0_82_0_entry_passes_the_strict_release_check(self):
        with open(WHATS_NEW, encoding="utf-8") as f:
            src = f.read()
        self.assertEqual(rc.problems(src, "0.82.0", watch_changed=True), [])


ADMIN_NEWS = os.path.normpath(os.path.join(HERE, "..", "..", "apps", "dashboard", "src", "crm", "logic", "whatsNew.ts"))
PROOF = "proof: { device: 'OPPO A78 (owner)', date: '2 Dec 2026', what: 'Rest is over rang with the screen off' }"
FIX = "On some phones, gym messages made no sound. Now they do."


def log_objs(version, objs):
    """A WHATS_NEW_LOG with the given line objects, as source text."""
    body = "\n".join(f"      {o}," for o in objs)
    return (
        "export const WHATS_NEW_LOG: readonly WhatsNewEntry[] = provenLinesOnly(withStability([\n"
        f"  {{\n    version: '{version}',\n    date: '1 Dec 2026',\n    lines: [\n{body}\n    ],\n  }},\n]));\n"
    )


class PhoneProof(unittest.TestCase):
    """R-765 (A-62): a line about a fix for one kind of phone needs a real test on that kind of phone, recorded beside
    it, before the release that carries it (Play's notes do not pass through the app's filter)."""

    def test_which_lines_name_a_kind_of_phone(self):
        for t in [FIX, "On OPPO and OnePlus phones the timer now rings.", "On iPhone, rest keeps time.",
                  "Fixed on Android 14: the alarm rings.", "On phones that block alarms, rest now rings."]:
            self.assertTrue(rc.names_phone_kind(t), t)
        for t in ["Signing in with your phone number now also keeps your workouts safe.",
                  "Have a Wear OS watch? Start a workout.", "On your watch, the workout stays open on your phone.",
                  "Bar charts now show month names along the bottom."]:
            self.assertFalse(rc.names_phone_kind(t), t)

    def test_an_unproven_phone_fix_stops_the_release(self):
        src = log_objs("1.0.0", [f"{{ text: '{FIX}', deviceFix: {{ on: 'OPPO and OnePlus phones' }} }}", "{ text: 'B.' }"])
        p = rc.problems(src, "1.0.0", watch_changed=False)
        self.assertTrue(any("real" in x and "OPPO" in x for x in p), p)

    def test_a_phone_kind_line_with_no_tag_stops_the_release(self):
        p = rc.problems(log_objs("1.0.0", ["{ text: 'On iPhone, rest keeps time.' }"]), "1.0.0", watch_changed=False)
        self.assertTrue(any("deviceFix" in x for x in p), p)

    def test_a_proven_phone_fix_passes(self):
        src = log_objs("1.0.0", [f"{{ text: '{FIX}', deviceFix: {{ on: 'OPPO and OnePlus phones', {PROOF} }} }}"])
        self.assertEqual(rc.problems(src, "1.0.0", watch_changed=False), [])

    def test_a_proof_on_another_phone_or_without_year_or_test_fails(self):
        for proof in ["proof: { device: 'Pixel 8 cloud emulator', date: '2 Dec 2026', what: 'rang' }",
                      "proof: { device: 'OPPO A78', date: '2 Dec', what: 'rang' }",
                      "proof: { device: 'OPPO A78', date: '2 Dec 2026', what: '' }"]:
            src = log_objs("1.0.0", [f"{{ text: '{FIX}', deviceFix: {{ on: 'OPPO phones', {proof} }} }}"])
            self.assertTrue(rc.problems(src, "1.0.0", watch_changed=False), proof)

    def test_review_fixes_android_version_proof_vague_kind_and_plain_words(self):
        # Code review G5: "Android 14" must be provable; a vague kind ("some phones") can never be, so it is refused
        # at once; ordinary words about a phone or other devices are not a kind of phone.
        ok = "proof: { device: 'Pixel 7 on Android 14', date: '2 Dec 2026', what: 'rang' }"
        src = log_objs("1.0.0", [f"{{ text: 'Fixed on Android 14: the alarm rings.', deviceFix: {{ on: 'Android 14', {ok} }} }}"])
        self.assertEqual(rc.problems(src, "1.0.0", watch_changed=False), [])
        bad = "proof: { device: 'Pixel 7 on Android 13', date: '2 Dec 2026', what: 'rang' }"
        src = log_objs("1.0.0", [f"{{ text: 'Fixed on Android 14: the alarm rings.', deviceFix: {{ on: 'Android 14', {bad} }} }}"])
        self.assertTrue(rc.problems(src, "1.0.0", watch_changed=False))
        vague = log_objs("1.0.0", [f"{{ text: '{FIX}', deviceFix: {{ on: 'some phones' }} }}"])
        self.assertTrue(any("names no phone" in x for x in rc.problems(vague, "1.0.0", watch_changed=False)))
        self.assertTrue(rc.untagged_phone_lines(vague))
        for t in ["Your backup stays on the phone where you made it.", "Signing out now also signs you out on other devices.",
                  "Thanks for your honor code."]:
            self.assertFalse(rc.names_phone_kind(t), t)

    def test_a_line_with_a_go_button_and_no_phone_words_is_untouched(self):
        src = log_objs("1.0.0", ["{ text: 'Open it.', go: { label: 'Open Profile', href: '/profile' }, feature: true }"])
        self.assertEqual(rc.problems(src, "1.0.0", watch_changed=False), [])


class PhoneProofRealFiles(unittest.TestCase):
    """The family guard on every push: in the member app AND the admin panel, every line naming a kind of phone
    carries deviceFix (so the app's filter hides it until proven) and any proof is complete."""

    def test_every_phone_kind_line_is_tagged_in_both_apps(self):
        for path in (WHATS_NEW, ADMIN_NEWS):
            with open(path, encoding="utf-8") as f:
                src = f.read()
            found = rc.untagged_phone_lines(src)
            self.assertEqual(found, [], path)

    def test_the_three_copies_of_the_phone_words_agree(self):
        for path in (WHATS_NEW, ADMIN_NEWS):
            with open(path, encoding="utf-8") as f:
                self.assertEqual(rc.ts_phone_words(f.read()), rc.PHONE_KIND_WORDS, path)


if __name__ == "__main__":
    unittest.main()
