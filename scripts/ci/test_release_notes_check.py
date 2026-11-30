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


if __name__ == "__main__":
    unittest.main()
