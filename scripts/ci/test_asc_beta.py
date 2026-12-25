"""R-996: the pure parts of asc_beta.py (no network)."""
import json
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

    # R-1275: an Apple Watch test build is only for the owner; Apple marks it "internal only".
    WATCH = {"id": "w", "attributes": {"uploadedDate": "2026-12-27T10:00:00Z", "buildAudienceType": "INTERNAL_ONLY"}}

    def test_pick_build_passes_over_a_newer_internal_only_build(self):
        normal = {"id": "n", "attributes": {"uploadedDate": "2026-12-26T10:00:00Z", "buildAudienceType": "APP_STORE_ELIGIBLE"}}
        self.assertEqual(ab.pick_build([self.WATCH, normal])["id"], "n")

    def test_pick_build_none_when_all_are_internal_only(self):
        self.assertIsNone(ab.pick_build([self.WATCH, {**self.WATCH, "id": "w2"}]))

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
