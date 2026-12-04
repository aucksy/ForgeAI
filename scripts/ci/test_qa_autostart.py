#!/usr/bin/env python3
"""Self-tests for qa_autostart.py (R-885): what a push to main starts by itself. No network, no git."""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_autostart as qa  # noqa: E402

APP = '{\n  "expo": {\n    "name": "MettleUp",\n    "version": "%s",\n    "android": {"versionCode": 81}\n  }\n}\n'


class Version(unittest.TestCase):
    def test_reads_the_expo_version(self):
        self.assertEqual(qa.version_of(APP % "0.81.0"), "0.81.0")

    def test_unreadable_is_none(self):
        for text in (None, "", "{broken", '{"expo": {}}', '{"expo": {"version": 5}}', "[]"):
            self.assertIsNone(qa.version_of(text), text)


class Decide(unittest.TestCase):
    def test_a_version_bump_starts_the_whole_round(self):
        d = qa.decide("0.81.0", "0.82.0", ["u731"])
        self.assertEqual(d["mode"], "full")
        self.assertEqual(d["parts"], [], "the whole round covers the changed flows; no pre-flight too")

    def test_changed_flows_start_a_preflight(self):
        d = qa.decide("0.81.0", "0.81.0", ["u731", "ua"])
        self.assertEqual((d["mode"], d["parts"]), ("preflight", ["u731", "ua"]))

    def test_nothing_to_run_is_none(self):
        self.assertEqual(qa.decide("0.81.0", "0.81.0", [])["mode"], "none")
        self.assertEqual(qa.decide("0.81.0", "0.81.0", [""])["mode"], "none")

    def test_too_many_parts_is_left_to_the_whole_round(self):
        many = [f"u{i}" for i in range(qa.AFFECTED_MAX + 1)]
        d = qa.decide("0.81.0", "0.81.0", many)
        self.assertEqual(d["mode"], "none")
        self.assertIn("whole round", d["why"])
        self.assertEqual(qa.decide("0.81.0", "0.81.0", many[:-1])["mode"], "preflight")

    def test_an_unreadable_old_version_never_starts_a_round(self):
        self.assertEqual(qa.decide(None, "0.82.0", ["u731"])["mode"], "preflight")
        self.assertEqual(qa.decide("0.81.0", None, [])["mode"], "none")

    def test_the_cap_is_the_rounds_own_affected_limit(self):
        self.assertEqual(qa.AFFECTED_MAX, 12)


if __name__ == "__main__":
    unittest.main()
