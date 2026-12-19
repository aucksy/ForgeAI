"""F396 (R-1085): tests for live_links_check.py with a fake fetch (no network).

Each test is named after a scenario of "The live files are checked every night"
(openspec/changes/gym-links-open-the-app/specs/app-links/spec.md), plus: a redirect is a problem, --skip-apple asks
Apple nothing, and a problem on the old host alone is caught.
Run: python3 -m unittest discover -s scripts/ci -p 'test_live_links_check.py'
"""
import contextlib
import io
import json
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(__file__))
import live_links_check as llc  # noqa: E402

FP_RELEASE = "B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2"
FP_PLAY = "55:97:BA:38:CA:29:A1:88:37:06:9E:A1:49:70:64:07:93:54:BC:3A:9F:63:9D:58:41:C1:A3:F9:AC:0A:0C:2F"
FP_PREVIEW = "05:E8:88:2B:5B:FD:DF:32:35:2E:F6:4E:AB:0B:E4:C2:3D:62:70:9D:C8:75:A3:7A:3A:F3:F8:C3:66:71:CB:6A"
APP_STATEMENT = {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {"namespace": "android_app", "package_name": "com.mettleup.app", "sha256_cert_fingerprints": [FP_RELEASE, FP_PLAY]},
}
PREVIEW_STATEMENT = {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {"namespace": "android_app", "package_name": "com.mettleup.app.preview", "sha256_cert_fingerprints": [FP_PREVIEW]},
}
ASSET_LINKS = json.dumps([APP_STATEMENT, PREVIEW_STATEMENT])
AASA = json.dumps({"applinks": {"details": [{"appIDs": ["6LR22K4WZ9.com.mettleup.app"], "components": [{"/": "/j/*"}, {"/": "/c/*"}]}]}})
JSON_CT = "application/json"
HTML = (200, "text/html; charset=utf-8", "<!doctype html><html></html>")


def good_world() -> dict:
    """Every URL the check reads, answering as a healthy live server, Google and Apple would."""
    w = {}
    for host in llc.HOSTS:
        w[llc.file_url(host, llc.ANDROID)] = (200, JSON_CT, ASSET_LINKS)
        w[llc.file_url(host, llc.IPHONE)] = (200, JSON_CT, AASA)
        linked = (200, "application/json; charset=UTF-8", json.dumps({"linked": True, "maxAge": "600s"}))
        for fp in (FP_RELEASE, FP_PLAY):
            w[llc.google_url(host, fp)] = linked
        w[llc.google_url(host, FP_PREVIEW, llc.PREVIEW_PACKAGE)] = linked
        w[llc.apple_url(host)] = (200, JSON_CT, AASA)
    return w


def fetch_from(world: dict, asked: list | None = None):
    def fetch(url):
        if asked is not None:
            asked.append(url)
        return world.get(url, (404, "text/plain", "Not Found"))
    return fetch


class LiveLinksCheck(unittest.TestCase):
    def test_a_web_page_instead_of_data_is_caught(self):
        w = good_world()
        w[llc.file_url("app.mettleup.fit", llc.ANDROID)] = HTML
        w[llc.file_url("app.mettleup.fit", llc.IPHONE)] = HTML
        found = llc.problems(fetch_from(w))
        self.assertIn("app.mettleup.fit/.well-known/assetlinks.json: text/html; charset=utf-8, not application/json", found)
        self.assertIn("app.mettleup.fit/.well-known/apple-app-site-association: text/html; charset=utf-8, not application/json", found)

    def test_google_does_not_link_a_fingerprint(self):
        w = good_world()
        w[llc.google_url("app.mettleup.fit", FP_PLAY)] = (200, JSON_CT, json.dumps({"debugString": "no statement"}))
        self.assertEqual(llc.problems(fetch_from(w)), [f"Google does not link it: app.mettleup.fit com.mettleup.app {FP_PLAY}"])

    def test_apple_has_no_copy(self):
        w = good_world()
        del w[llc.apple_url("app.mettleup.fit")]
        w[llc.apple_url("forgeai.aakashpahuja.in")] = (200, JSON_CT, json.dumps({"applinks": {"details": []}}))
        self.assertEqual(llc.problems(fetch_from(w)), [
            "Apple's copy for app.mettleup.fit: HTTP 404",
            "Apple's copy for forgeai.aakashpahuja.in: no appID",
        ])

    def test_all_good(self):
        self.assertEqual(llc.problems(fetch_from(good_world())), [])
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = llc.main([], fetch=fetch_from(good_world()))
        self.assertEqual(code, 0)
        text = out.getvalue()
        self.assertIn("Live app-link files: OK", text)
        self.assertIn(f"read {llc.file_url('app.mettleup.fit', llc.ANDROID)}: HTTP 200, application/json", text)

    def test_a_redirect_is_a_problem(self):
        w = good_world()
        w[llc.file_url("app.mettleup.fit", llc.IPHONE)] = (301, "text/html", "")
        self.assertEqual(llc.problems(fetch_from(w)), ["app.mettleup.fit/.well-known/apple-app-site-association: HTTP 301"])

    def test_skip_apple_asks_apple_nothing(self):
        w = good_world()
        for host in llc.HOSTS:
            del w[llc.apple_url(host)]
        asked: list = []
        self.assertEqual(llc.problems(fetch_from(w, asked), skip_apple=True), [])
        self.assertFalse([u for u in asked if "cdn-apple.com" in u])
        self.assertTrue(any(l.startswith("Apple's copy") for l in llc.problems(fetch_from(w))))

    def test_a_problem_on_the_old_host_only_is_caught(self):
        w = good_world()
        w[llc.file_url("forgeai.aakashpahuja.in", llc.ANDROID)] = (200, JSON_CT, json.dumps([]))
        self.assertEqual(llc.problems(fetch_from(w)), [
            "forgeai.aakashpahuja.in/.well-known/assetlinks.json: no com.mettleup.app",
            "forgeai.aakashpahuja.in/.well-known/assetlinks.json: no com.mettleup.app.preview",
        ])

    def test_the_preview_app_missing_is_caught(self):
        w = good_world()
        w[llc.file_url("app.mettleup.fit", llc.ANDROID)] = (200, JSON_CT, json.dumps([APP_STATEMENT]))
        self.assertEqual(llc.problems(fetch_from(w)), ["app.mettleup.fit/.well-known/assetlinks.json: no com.mettleup.app.preview"])

    def test_google_does_not_link_the_preview_app(self):
        w = good_world()
        w[llc.google_url("app.mettleup.fit", FP_PREVIEW, llc.PREVIEW_PACKAGE)] = (200, JSON_CT, json.dumps({}))
        self.assertEqual(llc.problems(fetch_from(w)), [f"Google does not link it: app.mettleup.fit com.mettleup.app.preview {FP_PREVIEW}"])

    def test_google_is_asked_about_the_right_app(self):
        url = llc.google_url("app.mettleup.fit", FP_PREVIEW, llc.PREVIEW_PACKAGE)
        self.assertIn("target.android_app.package_name=com.mettleup.app.preview", url)
        self.assertIn("target.android_app.package_name=com.mettleup.app&", llc.google_url("app.mettleup.fit", FP_RELEASE))

    def test_not_json_and_failing_exit(self):
        w = good_world()
        w[llc.file_url("app.mettleup.fit", llc.ANDROID)] = (200, JSON_CT, "{not json")
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = llc.main(["--skip-apple"], fetch=fetch_from(w))
        self.assertEqual(code, 1)
        self.assertIn("app.mettleup.fit/.well-known/assetlinks.json: not JSON", out.getvalue())
        self.assertNotIn("Live app-link files: OK", out.getvalue())

    def test_google_and_apple_are_asked_for_both_hosts(self):
        asked: list = []
        llc.problems(fetch_from(good_world(), asked))
        for host in llc.HOSTS:
            self.assertIn(llc.apple_url(host), asked)
            self.assertTrue(any("statements:check" in u and urllib_quote(host) in u for u in asked), host)


def urllib_quote(host: str) -> str:
    return "source.web.site=https%3A%2F%2F" + host


if __name__ == "__main__":
    unittest.main()
