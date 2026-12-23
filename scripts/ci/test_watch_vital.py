#!/usr/bin/env python3
"""Self-tests for watch_vital.py (R-1173, F378: the heart rate and the steps read from the watch's rest screen).
Run: python3 -m unittest discover -s scripts/ci -p 'test_watch_vital.py'

The places are those of the real tree of the small round watch (384 px), run 51435896022, 24 Dec 2026: the box of a number
lies 7 px over its name, and the tap area of the orange line cuts the box of "Previous workout" to 3 px."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_vital as wv  # noqa: E402

BRIGHT = [
    ("8:56", (162, 37, 222, 78)),
    ("Bench Press", (139, 81, 246, 108)),
    ("14:41", (130, 113, 254, 188)),
    ("−15s", (58, 137, 106, 167)),
    ("+15s", (279, 137, 328, 167)),
    ("Previous workout 60 kg × 8", (93, 197, 292, 200)),
    ("Next: set 3 of 4, 62.5 kg × 8 ›", (326, 219, 328, 248)),
    ("", (57, 200, 326, 256)),  # the tap area: only a description
    ("145", (100, 256, 157, 298)),
    ("bpm", (121, 291, 155, 314)),
    ("6,420", (211, 256, 294, 298)),
    ("steps", (241, 291, 283, 314)),
]
# Dim there is no tap area, so the whole line stands over the numbers.
DIM = [(t, b) if not t.startswith("Next") else ("Next: set 3 of 4, 62.5 kg × 8", (69, 219, 316, 248)) for t, b in BRIGHT if t]


def views(rows):
    return [{"text": t, "box": b} for t, b in rows]


def said(rows, word):
    found = wv.above(views(rows), word)
    return found["text"] if found else None


class Above(unittest.TestCase):
    def test_bright_the_number_and_not_the_line_over_it(self):
        self.assertEqual(said(BRIGHT, "bpm"), "145")
        self.assertEqual(said(BRIGHT, "steps"), "6,420")

    def test_dim_the_same_numbers(self):
        self.assertEqual(said(DIM, "bpm"), "145")
        self.assertEqual(said(DIM, "steps"), "6,420")

    def test_words_in_the_place_of_the_number(self):
        rows = [("Check strap", (75, 256, 182, 298)) if t == "145" else (t, b) for t, b in BRIGHT]
        self.assertEqual(said(rows, "bpm"), "Check strap")

    def test_no_number_is_never_another_line(self):
        rows = [(t, b) for t, b in DIM if t != "145"]
        self.assertIsNone(said(rows, "bpm"))

    def test_no_name_no_answer(self):
        self.assertIsNone(said([(t, b) for t, b in BRIGHT if t != "steps"], "steps"))


if __name__ == "__main__":
    unittest.main()
