"""R-996: the pure parts of asc_beta.py (no network)."""
import json
import os
import sys
import unittest
import urllib.error
from unittest import mock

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

    # R-1275: an Apple Watch test build is only for the owner; Apple marks it "internal only".
    WATCH = {"id": "w", "attributes": {"uploadedDate": "2026-12-27T10:00:00Z", "buildAudienceType": "INTERNAL_ONLY"}}

    def test_pick_build_passes_over_a_newer_internal_only_build(self):
        normal = {"id": "n", "attributes": {"uploadedDate": "2026-12-26T10:00:00Z", "buildAudienceType": "APP_STORE_ELIGIBLE"}}
        self.assertEqual(ab.pick_build([self.WATCH, normal])["id"], "n")

    def test_pick_build_none_when_all_are_internal_only(self):
        self.assertIsNone(ab.pick_build([self.WATCH, {**self.WATCH, "id": "w2"}]))

    # R-1275, second review, find 3: the mark can be missing, so the number of the run counts too.
    OLD = {"id": "w57", "attributes": {"version": "57", "uploadedDate": "2026-12-27T10:00:00Z", "processingState": "VALID"}}
    NORMAL = {"id": "n", "attributes": {"version": "50", "uploadedDate": "2026-12-26T10:00:00Z", "processingState": "VALID"}}

    def test_pick_build_passes_over_a_watch_build_without_the_mark(self):
        self.assertEqual(ab.pick_build([self.OLD, self.NORMAL], [60, 57])["id"], "n")
        self.assertIsNone(ab.pick_build([self.OLD], [57]))
        self.assertEqual(ab.pick_build([self.OLD, self.NORMAL], [60, 5])["id"], "w57")

    def find(self, runs):
        """find_build with the runs of ios-release.yml (or an error) from GitHub."""
        def api(path):
            self.assertIn("/workflows/ios-release.yml/runs?", path)
            if isinstance(runs, Exception):
                raise runs
            return {"workflow_runs": runs}
        with mock.patch.object(ab, "call", lambda *a, **k: {"data": [self.OLD, self.NORMAL]}),                 mock.patch.object(ab.was.pg, "api", api):
            return ab.find_build("1", "0.87.0", 0)

    def test_find_build_asks_github_which_builds_are_watch_builds(self):
        for title, found in (("Apple Watch test build for Aakash, upload", "n"), ("iPhone upload to TestFlight", "w57")):
            with self.subTest(title=title):
                self.assertEqual(self.find([{"run_number": 57, "display_title": title}])["id"], found)

    def test_find_build_is_red_when_github_gives_no_list(self):
        for error in (urllib.error.URLError("x"), KeyError("workflow_runs")):
            with self.assertRaisesRegex(SystemExit, "::error::It is not known which builds are Apple Watch test builds"):
                self.find(error)

    def test_a_long_error_ends_at_a_whole_word(self):
        self.assertEqual(ab.short("a b"), "a b")
        self.assertEqual(ab.short("a" * 1490 + " someone.test"), "a" * 1490 + " ...")

    def test_pick_group_external_exact_name(self):
        g = [{"id": "i", "attributes": {"name": "Friends test", "isInternalGroup": True}},
             {"id": "x", "attributes": {"name": "Friends test 2", "isInternalGroup": False}},
             {"id": "e", "attributes": {"name": "Friends test", "isInternalGroup": False}}]
        self.assertEqual(ab.pick_group(g, "Friends test")["id"], "e")
        self.assertIsNone(ab.pick_group(g[:2], "Friends test"))

    # onboarding-signup-fixes task 4.3: the public link's limit
    ON = {"id": "e", "attributes": {"name": "Friends test", "isInternalGroup": False, "publicLinkEnabled": True,
                                    "publicLink": "https://testflight.apple.com/join/x", "publicLinkLimit": 5,
                                    "publicLinkLimitEnabled": True}}

    def test_link_limit_changes_only_the_limit(self):
        body = ab.link_limit_body(self.ON, 1000)
        self.assertEqual(body["data"]["id"], "e")
        self.assertEqual(body["data"]["attributes"], {"publicLinkLimitEnabled": True, "publicLinkLimit": 1000})

    def test_link_limit_refused(self):
        for bad in (0, -1, ab.LINK_LIMIT_MAX + 1):
            with self.assertRaises(ValueError):
                ab.link_limit_body(self.ON, bad)
        with self.assertRaises(ValueError):  # a link that is off stays off
            ab.link_limit_body({"id": "e", "attributes": {"publicLinkEnabled": False}}, 1000)

    def test_link_line(self):
        self.assertIn("enabled = True; link = https://testflight.apple.com/join/x; limit = 5", ab.link_line(self.ON))
        self.assertIn("enabled = False", ab.link_line({"attributes": {}}))

    def _main(self, args, keep=1000):
        calls, group = [], json.loads(json.dumps(self.ON))

        def call(method, path, body=None, params=None):
            calls.append((method, path))
            if method == "PATCH":
                group["attributes"]["publicLinkLimit"] = keep
            return {"data": [group]}
        real, ab.call = ab.call, call
        try:
            return ab.main(args), calls
        finally:
            ab.call = real

    def test_link_limit_run_touches_no_build(self):
        args = ["--app", "1", "--version", "0.86.0", "--link-limit", "1000"]
        code, calls = self._main(args)
        self.assertEqual(code, 0)
        self.assertEqual(calls, [("GET", "/betaGroups"), ("PATCH", "/betaGroups/e"), ("GET", "/betaGroups")])
        with self.assertRaises(SystemExit):  # Apple kept the old number
            self._main(args, keep=5)


if __name__ == "__main__":
    unittest.main()
