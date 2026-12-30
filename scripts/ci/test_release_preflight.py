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


class FreshStamp(unittest.TestCase):
    """R-1050 (owner, 30 Dec 2026): scripts/release.py does not do the same long check twice within 30 minutes."""

    def setUp(self):
        d = tempfile.TemporaryDirectory()
        self.addCleanup(d.cleanup)
        self.path = Path(d.name) / "release-preflight.json"

    def test_a_clean_pass_counts_for_30_minutes(self):
        R.write_stamp(SHA, self.path, now=1000.0, known="")
        self.assertEqual(R.fresh_stamp(self.path, now=1000.0 + 29 * 60), SHA)
        self.assertIsNone(R.fresh_stamp(self.path, now=1000.0 + 31 * 60))

    def test_known_problems_or_no_list_means_the_gate_must_run(self):
        """The rehearsal passes with known problems; the tag needs his go for them, and only the gate reads it."""
        for known in ("Known problems in this version: 1.", None):
            R.write_stamp(SHA, self.path, now=1000.0, known=known)
            self.assertIsNone(R.fresh_stamp(self.path, now=1001.0), known)
            self.assertTrue(R.stamp_ok(SHA, self.path, now=1001.0))  # the tag guard's own question does not change

    def test_no_broken_or_old_form_stamp(self):
        self.assertIsNone(R.fresh_stamp(self.path))
        for text in ("{bad", '{"sha": "%s", "passed_at": 1000.0}' % SHA):
            self.path.write_text(text, encoding="utf-8")
            self.assertIsNone(R.fresh_stamp(self.path, now=1001.0), text)

    def test_papers(self):
        for p in ("docs/changes/R-1.json", "docs/qa/test-faults.jsonl", "openspec/changes/x/tasks.md", "notes/x.md"):
            self.assertTrue(R.is_paper(p), p)
        for p in ("docs/legal/privacy.md", "apps/mobile/app.json", "scripts/release.py", "deploy/panel/worker.js",
                  ".github/workflows/ci.yml", "PROGRESS.md"):
            self.assertFalse(R.is_paper(p), p)


class Checkout(unittest.TestCase):
    def test_the_checkout_must_be_the_commit_with_clean_cards(self):
        self.assertEqual(R.checkout_problems(SHA, SHA, ""), [])
        self.assertEqual(len(R.checkout_problems(SHA, "b" * 40, "")), 1)
        self.assertEqual(len(R.checkout_problems(SHA, SHA, " M docs/changes/R-883.json")), 1)

    def test_repo_of(self):
        self.assertEqual(R.repo_of("https://github.com/aucksy/ForgeAI.git"), "aucksy/ForgeAI")
        self.assertEqual(R.repo_of("git@github.com:aucksy/ForgeAI.git"), "aucksy/ForgeAI")
        self.assertEqual(R.repo_of("https://example.com/x"), "")


class IphoneLines(unittest.TestCase):
    """22 Dec 2026: the list of what a release still needs names the iPhone tests too, before anything starts."""

    def test_ready_missing_and_unreadable(self):
        self.assertEqual(R.ios_lines(0, "iPhone: ok"), ["iPhone (TestFlight): ready"])
        out = "iPhone: newest run 1\n::error::iPhone: a whole iPhone run is needed\n::error::iPhone: BLOCKS x\n"
        self.assertEqual(R.ios_lines(1, out), ["STILL MISSING for iPhone (TestFlight): iPhone: a whole iPhone run is needed",
                                               "STILL MISSING for iPhone (TestFlight): iPhone: BLOCKS x"])
        self.assertIn("stopped early", R.ios_lines(1, "")[0])
        self.assertIn("stopped early", R.ios_lines(1, out + "Traceback (most recent call last):\n")[-1])


class FaultLog(unittest.TestCase):
    """R-928: the release stops while a red run that guards main is unsorted, or the runs cannot be read."""

    def setUp(self):
        import test_faults as tf
        self.tf = tf
        self.saved = tf.fetch_runs
        self.addCleanup(setattr, tf, "fetch_runs", self.saved)
        self.runs = [{"id": 11, "path": ".github/workflows/ci.yml", "head_branch": "main", "conclusion": "failure",
                      "created_at": "2026-12-06T01:00:00Z", "sig": ["check: Unit tests (mobile)"],
                      "display_title": "x", "head_sha": "b" * 40}]
        self.row = {"id": "TF-001", "date": "2026-12-06", "workflow": "ci.yml", "signature": "check: Unit tests (mobile)",
                    "runs": [11], "verdict": "WRONG_TEST", "cause": "test-typecheck", "what": "w", "fix": "abc1234",
                    "lock": "owed:R-928"}

    def check(self, rows):
        return R.fault_log_check(self.tf, since="2026-12-05T18:30:00Z", rows=rows)

    def test_an_unsorted_red_fails(self):
        self.tf.fetch_runs = lambda since: list(self.runs)
        ok, lines, _ = self.check([])
        self.assertFalse(ok)
        self.assertTrue(any(l.startswith("UNSORTED:") for l in lines))

    def test_an_unsorted_iphone_red_is_information_an_android_one_stops(self):
        """R-1050: an iPhone run has its own gate (TestFlight) and must not stop the Android release."""
        ios = {**self.runs[0], "id": 12, "path": ".github/workflows/ios.yml", "sig": ["part: ios-r1060-door-light"]}
        self.tf.fetch_runs = lambda since: [ios]
        ok, lines, info = self.check([])
        self.assertTrue(ok, lines)
        self.assertFalse(any(l.startswith("UNSORTED:") for l in lines), lines)
        self.assertTrue(any("does not stop Android: UNSORTED: ios.yml" in l for l in info), info)
        self.tf.fetch_runs = lambda since: [ios, self.runs[0]]
        ok, lines, _ = self.check([])
        self.assertFalse(ok)
        self.assertEqual(len([l for l in lines if l.startswith("UNSORTED:")]), 1)
        self.assertIn("ci.yml", [l for l in lines if l.startswith("UNSORTED:")][0])

    def test_every_red_sorted_passes_and_reports(self):
        self.tf.fetch_runs = lambda since: list(self.runs)
        ok, lines, info = self.check([self.row])
        self.assertTrue(ok)
        self.assertIn("0 unsorted", lines[0])
        self.assertTrue(info and info[0].startswith("Test-fault log"))

    def test_a_pasted_template_row_does_not_count_as_sorted(self):
        self.tf.fetch_runs = lambda since: list(self.runs)
        lazy = {**self.row, "verdict": "?", "cause": "?", "what": "?", "fix": "?", "lock": "?"}
        ok, lines, _ = self.check([lazy])
        self.assertFalse(ok)
        self.assertTrue(any(l.startswith("BAD ROW TF-001") for l in lines))

    def test_an_unreadable_run_list_fails_with_its_own_message(self):
        def boom(since):
            raise RuntimeError("HTTP 502")
        self.tf.fetch_runs = boom
        ok, lines, _ = self.check([self.row])
        self.assertFalse(ok)
        self.assertIn("could not read the runs from GitHub", lines[0])
        self.assertIn("HTTP 502", lines[0])

    def test_a_broken_fault_log_tool_fails(self):
        class Broken:
            @staticmethod
            def scan_lines(since, rows):
                raise ValueError("bad log line")

            @staticmethod
            def row_problems(r):
                return []
        ok, lines, info = R.fault_log_check(Broken, since="x", rows=[])
        self.assertFalse(ok)
        self.assertIn("could not be checked", lines[0])
        self.assertEqual(info, [])


if __name__ == "__main__":
    unittest.main()
