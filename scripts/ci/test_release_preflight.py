"""Self-test for release_preflight.py (R-895 gate 5). Seconds; no network, no git writes.

Run: python3 -m unittest discover -s scripts/ci -p 'test_release_preflight.py'   (ci.yml runs it)
"""
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import release_preflight as R  # noqa: E402

SHA = "a" * 40


class Stamp(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.TemporaryDirectory()
        self.path = Path(self.dir.name) / "release-preflight.json"

    def tearDown(self):
        self.dir.cleanup()

    def test_fresh_stamp_for_the_same_commit_passes(self):
        R.write_stamp(SHA, self.path, now=1000.0)
        self.assertTrue(R.stamp_ok(SHA, self.path, now=1000.0 + 29 * 60))

    def test_old_stamp_or_another_commit_fails(self):
        R.write_stamp(SHA, self.path, now=1000.0)
        self.assertFalse(R.stamp_ok(SHA, self.path, now=1000.0 + 31 * 60))
        self.assertFalse(R.stamp_ok("b" * 40, self.path, now=1001.0))

    def test_no_or_broken_stamp_fails(self):
        self.assertFalse(R.stamp_ok(SHA, self.path))
        self.path.write_text("{bad", encoding="utf-8")
        self.assertFalse(R.stamp_ok(SHA, self.path))


class Checkout(unittest.TestCase):
    def test_the_checkout_must_be_the_commit_with_clean_cards(self):
        self.assertEqual(R.checkout_problems(SHA, SHA, ""), [])
        self.assertEqual(len(R.checkout_problems(SHA, "b" * 40, "")), 1)
        self.assertEqual(len(R.checkout_problems(SHA, SHA, " M docs/changes/R-883.json")), 1)

    def test_repo_of(self):
        self.assertEqual(R.repo_of("https://github.com/aucksy/ForgeAI.git"), "aucksy/ForgeAI")
        self.assertEqual(R.repo_of("git@github.com:aucksy/ForgeAI.git"), "aucksy/ForgeAI")
        self.assertEqual(R.repo_of("https://example.com/x"), "")


if __name__ == "__main__":
    unittest.main()
