#!/usr/bin/env python3
"""Self-tests for watch_news.py (R-723: the watch's one-time "New on your watch" card).
Run: python3 -m unittest discover -s scripts/ci -p 'test_watch_news.py'"""
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_news as wn  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, "..", ".."))
COMMITTED = os.path.join(REPO, "apps", "mobile", "android", "wear", "src", "main", "res", "values", "watch_news.xml")

SAMPLE = """
export const WHATS_NEW_LOG: readonly WhatsNewEntry[] = [
  {
    version: '0.9.1',
    date: '1 Dec 2026',
    lines: [
      { text: 'A phone-only line.' },
      { text: 'On your watch, the rest timer has bigger text, and "Workout saved" shows when you finish.' },
      // { text: 'Watch: a commented-out line.' },
      { text: 'Watch: bigger -15 and +15 buttons on the rest timer, and long names fit.' },
      { text: 'Your watch keeps its big numbers full size at the largest text size.' },
    ],
  },
  {
    version: '0.9.0',
    date: '1 Nov 2026',
    lines: [{ text: 'Nothing about the watch.' }],
  },
];
"""


class WatchLineRule(unittest.TestCase):
    """The Python twin of watchUpdateCard.ts watchLine, on the same samples as r723WatchNews.test.ts."""

    def test_which_lines_are_watch_lines(self):
        self.assertEqual(wn.watch_line("Watch: bigger buttons."), "Bigger buttons.")
        self.assertEqual(wn.watch_line("Your watch keeps it."), "Your watch keeps it.")
        self.assertEqual(wn.watch_line("On your watch, turn the dial."), "On your watch, turn the dial.")
        self.assertIsNone(wn.watch_line("A phone-only line."))
        self.assertIsNone(wn.watch_line("Have a Wear OS watch? Start a workout."))

    def test_how_the_watch_shows_a_line(self):
        self.assertEqual(wn.watch_shown("On your watch, turn the dial."), "Turn the dial.")
        self.assertEqual(wn.watch_shown("Watch: bigger buttons."), "Bigger buttons.")
        self.assertEqual(wn.watch_shown("Your watch keeps it."), "Your watch keeps it.")
        self.assertIsNone(wn.watch_shown("A phone-only line."))


class Lines(unittest.TestCase):
    def test_two_watch_lines_at_most_in_order_as_the_watch_shows_them(self):
        self.assertEqual(
            wn.watch_news_lines(SAMPLE, "0.9.1"),
            [
                'The rest timer has bigger text, and "Workout saved" shows when you finish.',
                "Bigger -15 and +15 buttons on the rest timer, and long names fit.",
            ],
        )

    def test_no_watch_lines_means_none(self):
        self.assertEqual(wn.watch_news_lines(SAMPLE, "0.9.0"), [])
        self.assertEqual(wn.watch_news_lines(SAMPLE, "2.0.0"), [])


class Xml(unittest.TestCase):
    def test_android_specials_are_escaped(self):
        self.assertEqual(wn.escape_res('Say "hi" & it\'s <ok>'), 'Say \\"hi\\" &amp; it\\\'s &lt;ok&gt;')
        self.assertEqual(wn.escape_res("@home"), "\\@home")
        self.assertEqual(wn.escape_res("?why"), "\\?why")
        self.assertEqual(wn.escape_res("back\\slash"), "back\\\\slash")
        # Review G5 (B3): a % never reads as a format placeholder.
        self.assertEqual(wn.escape_res("Any % of it"), "Any \\% of it")

    def test_the_watch_probe_file_is_written_like_the_release_writes_it(self):
        # B3: the watch test WatchNewsResourceTest reads these lines back through the real resource compiler and
        # checks no backslash shows; this keeps the probe written exactly as escape_res writes a release's lines.
        import re

        probe = os.path.join(REPO, "apps", "mobile", "android", "wear", "src", "debug", "res", "values",
                             "watch_news_probe.xml")
        with open(probe, encoding="utf-8") as f:
            items = re.findall(r"<item>(.*?)</item>", f.read())
        shown = ["Lift up to 10% more, 50% of the time.", 'Say "hi" & it\'s <ok>', "@home and a back\\slash"]
        self.assertEqual(items, [wn.escape_res(t) for t in shown])

    def test_the_file_carries_its_version_and_lines(self):
        xml = wn.render_xml("0.9.1", ['Bigger "Done".'])
        self.assertIn('<string name="watch_news_version" translatable="false">0.9.1</string>', xml)
        self.assertIn("<item>Bigger \\\"Done\\\".</item>", xml)

    def test_the_committed_file_is_empty(self):
        # A file with lines left in the repo would show old lines on every later build.
        with open(COMMITTED, encoding="utf-8") as f:
            self.assertEqual(f.read(), wn.render_xml("", []))

    def test_main_writes_from_a_version_name(self):
        with tempfile.TemporaryDirectory() as d:
            src = os.path.join(d, "w.ts")
            out = os.path.join(d, "watch_news.xml")
            with open(src, "w", encoding="utf-8") as f:
                f.write(SAMPLE)
            self.assertEqual(wn.main(["x", "0.9.1-dryrun.4", src, out]), 0)
            with open(out, encoding="utf-8") as f:
                xml = f.read()
            # The file's version is the build's full name (the watch compares it with its own versionName).
            self.assertIn(">0.9.1-dryrun.4<", xml)
            self.assertEqual(xml.count("<item>"), 2)
            self.assertEqual(wn.main(["x", "latest", src, out]), 2)


if __name__ == "__main__":
    unittest.main()
