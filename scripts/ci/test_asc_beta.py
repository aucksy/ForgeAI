"""R-996: the pure parts of asc_beta.py (no network)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asc_beta as ab  # noqa: E402


class AscBetaTest(unittest.TestCase):
    def test_notes_plain_line_ends(self):
        self.assertEqual(ab.read_notes("1. One\r\n2. Two\r\n\r\n"), "1. One\n2. Two")

    def test_notes_empty_refused(self):
        with self.assertRaises(ValueError):
            ab.read_notes(" \n ")

    def test_notes_too_long_refused(self):
        with self.assertRaises(ValueError):
            ab.read_notes("x" * (ab.NOTES_MAX + 1))

    def test_release_notes_file_fits(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        with open(os.path.join(root, "docs", "release", "whats-new-0.83.0.txt"), encoding="utf-8") as f:
            t = ab.read_notes(f.read())
        self.assertTrue(t.endswith("Stability improvements."))
        self.assertEqual(len(t.splitlines()), 6)

    def test_pick_build_newest_not_expired(self):
        b = [{"id": "1", "attributes": {"uploadedDate": "2026-12-11T10:00:00Z"}},
             {"id": "2", "attributes": {"uploadedDate": "2026-12-11T12:00:00Z", "expired": True}},
             {"id": "3", "attributes": {"uploadedDate": "2026-12-11T11:00:00Z"}}]
        self.assertEqual(ab.pick_build(b)["id"], "3")
        self.assertIsNone(ab.pick_build([]))

    def test_pick_group_external_exact_name(self):
        g = [{"id": "i", "attributes": {"name": "Friends test", "isInternalGroup": True}},
             {"id": "x", "attributes": {"name": "Friends test 2", "isInternalGroup": False}},
             {"id": "e", "attributes": {"name": "Friends test", "isInternalGroup": False}}]
        self.assertEqual(ab.pick_group(g, "Friends test")["id"], "e")
        self.assertIsNone(ab.pick_group(g[:2], "Friends test"))


if __name__ == "__main__":
    unittest.main()
