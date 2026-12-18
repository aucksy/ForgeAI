"""F408: tests for preview_build.py (standard library only; run by preview.yml's first step)."""
import datetime
import json
import unittest

import preview_build as pb

GOOD_BADGING = "package: name='com.mettleup.app.preview' versionCode='100000012' versionName='0.85.0-preview.12'\napplication-label:'MettleUp Preview'\n"


def cert_lines(sha):
    return "Signer #1 certificate DN: CN=MettleUp Preview\nSigner #1 certificate SHA-256 digest: " + sha + "\n"


class PreviewBuildTest(unittest.TestCase):
    def test_names_come_from_the_branch(self):
        self.assertEqual(pb.asset_name("preview/onb-fix"), "mettleup-preview-onb-fix.apk")
        self.assertEqual(pb.asset_name("main"), "mettleup-preview-main.apk")
        self.assertEqual(pb.asset_name("preview/R-1080 Join_Screen"), "mettleup-preview-r-1080-join-screen.apk")
        self.assertEqual(len(pb.asset_name("preview/" + "a" * 90)), len("mettleup-preview-.apk") + 40)

    def test_an_empty_name_is_refused(self):
        with self.assertRaises(ValueError):
            pb.asset_name("preview/___")

    def test_version_code_always_rises(self):
        self.assertEqual(pb.version_code("12"), 100000012)
        self.assertGreater(pb.version_code(13), pb.version_code(12))
        with self.assertRaises(ValueError):
            pb.version_code(0)

    def test_version_name(self):
        self.assertEqual(pb.version_name("0.85.0", "12"), "0.85.0-preview.12")
        with self.assertRaises(ValueError):
            pb.version_name("0.85", "12")

    def test_mark_sets_only_the_preview_flag(self):
        before = {"expo": {"name": "MettleUp", "version": "0.85.0", "extra": {"distribution": "github"}}}
        after = json.loads(pb.mark(json.dumps(before)))
        self.assertIs(after["expo"]["extra"]["preview"], True)
        self.assertEqual(after["expo"]["extra"]["distribution"], "github")
        self.assertEqual(after["expo"]["version"], "0.85.0")
        no_extra = json.loads(pb.mark(json.dumps({"expo": {"name": "MettleUp"}})))
        self.assertIs(no_extra["expo"]["extra"]["preview"], True)

    def test_badging_passes_only_for_the_preview_app(self):
        self.assertEqual(pb.badging_errors(GOOD_BADGING), [])
        real = GOOD_BADGING.replace("com.mettleup.app.preview", "com.mettleup.app").replace("MettleUp Preview", "MettleUp")
        self.assertEqual(len(pb.badging_errors(real)), 2)

    def test_the_preview_key_is_set(self):
        self.assertRegex(pb.PREVIEW_SHA256, r"^[0-9a-f]{64}$")

    def test_only_the_preview_key_passes(self):
        self.assertEqual(pb.cert_errors(cert_lines(pb.PREVIEW_SHA256)), [])
        self.assertEqual(len(pb.cert_errors(cert_lines("ab" * 32))), 1)
        self.assertEqual(len(pb.cert_errors("nothing")), 1)
        if pb.PREVIEW_SHA256 != pb.DEBUG_SHA256:
            self.assertEqual(len(pb.cert_errors(cert_lines(pb.DEBUG_SHA256))), 1)

    def test_the_bundled_config_must_say_preview(self):
        self.assertEqual(pb.config_errors({"name": "MettleUp", "extra": {"preview": True}}), [])
        self.assertEqual(pb.config_errors({"expo": {"extra": {"preview": True}}}), [])
        self.assertEqual(len(pb.config_errors({"name": "MettleUp", "extra": {}})), 1)
        self.assertEqual(len(pb.config_errors({"name": "MettleUp"})), 1)

    def test_old_files_go_after_60_days(self):
        now = datetime.datetime(2026, 12, 31, tzinfo=datetime.timezone.utc)
        rel = {"assets": [{"id": 1, "updated_at": "2026-10-31T10:00:00Z"}, {"id": 2, "updated_at": "2026-12-16T10:00:00Z"}]}
        self.assertEqual(pb.stale_ids(rel, now), [1])

    def test_link(self):
        self.assertEqual(pb.link("aucksy/ForgeAI", "mettleup-preview-main.apk"),
                         "https://github.com/aucksy/ForgeAI/releases/download/preview/mettleup-preview-main.apk")

    def test_unknown_command(self):
        self.assertEqual(pb.main(["preview_build.py", "nope"]), 2)


if __name__ == "__main__":
    unittest.main()
