"""R-1275: watch_archive.py reads the iPhone app with the Apple Watch app inside, before and after Apple signs it
(openspec/changes/apple-watch-first-test-build, design 3). Made-up apps; codesign, security and unzip are doubles."""
import contextlib
import copy
import datetime
import io
import json
import os
import plistlib
import sys
import tempfile
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import watch_archive as wa  # noqa: E402

X = "0.87.0"
PHONE = {"CFBundleIdentifier": "com.mettleup.app", "MettleUpWatchLink": True, "CFBundleShortVersionString": X,
         "CFBundleVersion": "57", "DTPlatformName": "iphoneos"}
WATCH = {"CFBundleIdentifier": "com.mettleup.app.watchkitapp", "WKCompanionAppBundleIdentifier": "com.mettleup.app",
         "WKApplication": True, "CFBundleShortVersionString": X, "CFBundleVersion": "57", "DTPlatformName": "watchos",
         "CFBundleIconName": "AppIcon"}
DOMAINS = ["applinks:app.mettleup.fit", "applinks:forgeai.aakashpahuja.in"]
APP_JSON = {"expo": {"version": X, "ios": {"associatedDomains": DOMAINS},
                     "plugins": ["expo-router", ["expo-notifications", {"color": "#F0662A"}]]}}
PUSH_JSON = {"expo": {**APP_JSON["expo"], "plugins": [["expo-notifications", {"mode": "production"}]]}}
RIGHTS = {"com.apple.developer.associated-domains": DOMAINS,
          "com.apple.developer.usernotifications.time-sensitive": True,
          "com.apple.developer.applesignin": ["Default"]}
TECHNICAL = {"application-identifier": "6LR22K4WZ9.x", "com.apple.developer.team-identifier": "6LR22K4WZ9",
             "get-task-allow": False}


def app(info, car=True):
    return {"info": info, "car": car}


def signed(app_id, rights=None, **profile):
    return {"id": app_id, "rights": rights or {},
            "profile": {"Name": "Store " + app_id, "ExpirationDate": datetime.datetime(2027, 12, 25),
                        "Entitlements": {"application-identifier": "6LR22K4WZ9." + app_id}, **profile}}


class Archive(unittest.TestCase):
    def look(self, phone=None, watch=None, car=True, mode="upload", watches=None):
        w = [app({**WATCH, **(watch or {})}, car)] if watches is None else watches
        return wa.archive_problems(app({**PHONE, **(phone or {})}), w, X, mode)

    def one(self, words, **changed):
        bad, warn = self.look(**changed)
        self.assertEqual((len(bad), warn), (1, []), bad)
        self.assertIn(words, bad[0])

    def test_good(self):
        for mode in ("try", "upload"):
            self.assertEqual(self.look(mode=mode), ([], []))

    def test_iphone_app(self):
        self.one("iPhone app id", phone={"CFBundleIdentifier": "com.other"})
        self.one("MettleUpWatchLink", phone={"MettleUpWatchLink": None})
        self.one("iPhone app version", phone={"CFBundleShortVersionString": "0.86.0"})
        self.one("iPhone app platform", phone={"DTPlatformName": "iphonesimulator"})

    def test_watch_app(self):
        self.one("Watch app id", watch={"CFBundleIdentifier": "com.mettleup.app.watch"})
        self.one("companion", watch={"WKCompanionAppBundleIdentifier": "com.other"})
        self.one("WKApplication", watch={"WKApplication": None})
        self.one("Watch app version", watch={"CFBundleShortVersionString": "0.86.0"})
        self.one("Watch app platform", watch={"DTPlatformName": "watchsimulator"})
        self.one("NSHealthShareUsageDescription", watch={"NSHealthShareUsageDescription": "x"})
        self.one("WKBackgroundModes", watch={"WKBackgroundModes": ["workout-processing"]})

    def test_health_text_in_the_iphone_app(self):
        self.one("NSHealthUpdateUsageDescription", phone={"NSHealthUpdateUsageDescription": "x"})

    def test_none_or_two_watch_apps(self):
        self.one("0 apps in Watch/", watches=[])
        self.one("2 apps in Watch/", watches=[app(WATCH), app(WATCH)])

    def test_the_icon(self):
        for changed in ({"watch": {"CFBundleIconName": None}}, {"car": False}):
            with self.subTest(**changed):
                bad, warn = self.look(mode="try", **changed)
                self.assertEqual((bad, len(warn)), ([], 1))
                self.assertIn("no icon", warn[0])
                bad, warn = self.look(mode="upload", **changed)
                self.assertEqual((len(bad), warn), (1, []))
                self.assertIn("no icon", bad[0])

    def test_the_older_way_to_name_an_icon(self):
        self.assertEqual(self.look(watch={"CFBundleIconName": None, "CFBundleIcons": {"CFBundlePrimaryIcon": {}}}), ([], []))


class Rights(unittest.TestCase):
    def one(self, words, phone, watch=None, app_json=APP_JSON):
        bad = wa.rights_problems(phone, watch or {}, app_json)
        self.assertEqual(len(bad), 1, bad)
        self.assertIn(words, bad[0])

    def test_good(self):
        self.assertEqual(wa.rights_problems(RIGHTS, {}, APP_JSON), [])

    def test_the_order_of_the_domains_does_not_matter(self):
        self.assertEqual(wa.rights_problems({**RIGHTS, "com.apple.developer.associated-domains": DOMAINS[::-1]}, {},
                                            APP_JSON), [])

    def test_the_technical_rights_are_not_counted(self):
        self.assertEqual(wa.rights_problems({**RIGHTS, **TECHNICAL}, TECHNICAL, APP_JSON), [])

    def test_the_watch_app_has_no_right(self):
        self.one("Watch app has com.apple.developer.healthkit", RIGHTS, {"com.apple.developer.healthkit": True})

    def test_one_too_many_in_the_iphone_app(self):
        self.one("com.apple.security.application-groups", {**RIGHTS, "com.apple.security.application-groups": ["g"]})

    def test_each_missing_right_is_named(self):
        for name in RIGHTS:
            with self.subTest(name=name):
                self.one(name, {k: v for k, v in RIGHTS.items() if k != name})

    def test_another_domain(self):
        self.one("associated-domains", {**RIGHTS, "com.apple.developer.associated-domains": DOMAINS[:1]})

    def test_push(self):
        push = {**RIGHTS, "aps-environment": "production"}
        self.assertEqual(wa.rights_problems(push, {}, PUSH_JSON), [])
        self.one("aps-environment", push)
        self.one("aps-environment", RIGHTS, app_json=PUSH_JSON)
        self.one("aps-environment", {**RIGHTS, "aps-environment": "development"}, app_json=PUSH_JSON)


class Export(unittest.TestCase):
    PHONE = signed("com.mettleup.app", RIGHTS)
    WATCH = signed("com.mettleup.app.watchkitapp")

    def one(self, words, phone=None, watch=None):
        bad = wa.export_problems(phone or self.PHONE, watch or self.WATCH, APP_JSON)
        self.assertEqual(len(bad), 1, bad)
        self.assertIn(words, bad[0])

    def test_good(self):
        self.assertEqual(wa.export_problems(self.PHONE, self.WATCH, APP_JSON), [])

    def test_the_right_that_apple_adds_for_testflight(self):
        phone = signed("com.mettleup.app", {**RIGHTS, "beta-reports-active": True})
        self.assertEqual(wa.export_problems(phone, signed("com.mettleup.app.watchkitapp", {"beta-reports-active": True}),
                                            APP_JSON), [])

    def test_no_profile(self):
        self.one("Watch app has no profile", watch={**self.WATCH, "profile": None})
        self.one("iPhone app has no profile", phone={**self.PHONE, "profile": None})

    def test_wrong_team_or_a_profile_for_all_apps(self):
        for name in ("AAAAAAAAAA.com.mettleup.app.watchkitapp", "6LR22K4WZ9.*"):
            self.one(name, watch=signed("com.mettleup.app.watchkitapp", Entitlements={"application-identifier": name}))

    def test_a_profile_for_named_devices(self):
        self.one("ProvisionedDevices", watch=signed("com.mettleup.app.watchkitapp", ProvisionedDevices=["x"]))

    def test_a_right_too_many(self):
        self.one("healthkit", watch=signed("com.mettleup.app.watchkitapp", {"com.apple.developer.healthkit": True}))


class Commands(unittest.TestCase):
    """The folders, with the three Mac tools as doubles."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = tmp.name
        self.rights = {"MettleUp.app": RIGHTS, "MettleUpWatch.app": {}}
        self.app_json = self.at("app.json")
        with open(self.app_json, "w", encoding="utf-8") as f:
            json.dump(APP_JSON, f)

    def at(self, *parts):
        return os.path.join(self.root, *parts)

    def put(self, data, *parts):
        os.makedirs(os.path.dirname(self.at(*parts)), exist_ok=True)
        with open(self.at(*parts), "wb") as f:
            f.write(data if isinstance(data, bytes) else plistlib.dumps(data))

    def apps(self, *base, profiles=False):
        self.put(PHONE, *base, "MettleUp.app", "Info.plist")
        self.put(WATCH, *base, "MettleUp.app", "Watch", "MettleUpWatch.app", "Info.plist")
        self.put(b"", *base, "MettleUp.app", "Watch", "MettleUpWatch.app", "Assets.car")
        if profiles:
            self.put(b"", *base, "MettleUp.app", "embedded.mobileprovision")
            self.put(b"", *base, "MettleUp.app", "Watch", "MettleUpWatch.app", "embedded.mobileprovision")

    def tool(self, *args):
        if args[0] == "codesign":
            rights = self.rights[os.path.basename(args[-1])]
            return plistlib.dumps(rights) if rights else b""
        if args[0] == "security":
            name = "com.mettleup.app" + (".watchkitapp" if "Watch" in args[-1] else "")
            return plistlib.dumps(signed(name)["profile"])
        self.assertEqual(args[0], "unzip")
        self.apps(os.path.relpath(args[-1], self.root), "Payload", profiles=True)
        return b""

    def go(self, *argv):
        out = io.StringIO()
        with mock.patch.object(wa, "tool", self.tool), mock.patch.object(wa, "APP_JSON", self.app_json), \
                mock.patch.object(wa.tempfile, "mkdtemp", lambda: self.at("ipa")), contextlib.redirect_stdout(out):
            code = wa.main(list(argv))
        return code, out.getvalue()

    def archive(self, mode="upload", top=None):
        self.put({"ApplicationProperties": {}} if top is None else top, "M.xcarchive", "Info.plist")
        return self.go("archive", self.at("M.xcarchive"), self.app_json, "--mode", mode)

    def test_a_good_archive(self):
        self.apps("M.xcarchive", "Products", "Applications")
        code, out = self.archive()
        self.assertEqual(code, 0, out)
        self.assertNotIn("::error::", out)

    def test_rights_are_read_in_the_archive(self):
        self.apps("M.xcarchive", "Products", "Applications")
        self.rights["MettleUpWatch.app"] = {"com.apple.developer.healthkit": True}
        code, out = self.archive()
        self.assertEqual(code, 1)
        self.assertIn("::error::The Watch app has com.apple.developer.healthkit", out)

    def test_an_archive_that_cannot_be_exported(self):
        self.apps("M.xcarchive", "Products", "Applications")
        code, out = self.archive(top={"Name": "x"})
        self.assertEqual(code, 1)
        self.assertIn("ApplicationProperties", out)

    def test_no_app_and_two_apps(self):
        code, out = self.archive()
        self.assertEqual(code, 1)
        self.assertIn("0 apps in", out)
        self.apps("M.xcarchive", "Products", "Applications")
        self.put(PHONE, "M.xcarchive", "Products", "Applications", "Other.app", "Info.plist")
        code, out = self.archive()
        self.assertEqual(code, 1)
        self.assertIn("2 apps in", out)

    def test_no_watch_app(self):
        self.put(PHONE, "M.xcarchive", "Products", "Applications", "MettleUp.app", "Info.plist")
        code, out = self.archive("try")
        self.assertEqual(code, 1)
        self.assertIn("0 apps in Watch/", out)

    def test_a_missing_icon_warns_in_a_try(self):
        self.apps("M.xcarchive", "Products", "Applications")
        os.remove(self.at("M.xcarchive", "Products", "Applications", "MettleUp.app", "Watch", "MettleUpWatch.app", "Assets.car"))
        code, out = self.archive("try")
        self.assertEqual(code, 0)
        self.assertIn("::warning::", out)
        self.assertEqual(self.archive("upload")[0], 1)

    def test_a_good_export_names_both_apps(self):
        self.put(b"", "export", "MettleUp.ipa")
        code, out = self.go("export", self.at("export"), "--summary", self.at("s.md"))
        self.assertEqual(code, 0, out)
        with open(self.at("s.md"), encoding="utf-8") as f:
            summary = f.read()
        for text in (out, summary):
            for word in ("com.mettleup.app ", "com.mettleup.app.watchkitapp", X, "57", "Store com.mettleup.app.watchkitapp",
                         "2027-12-25"):
                self.assertIn(word, text)

    def test_a_fault_in_what_apple_signed_is_red(self):
        self.put(b"", "export", "MettleUp.ipa")
        self.rights["MettleUpWatch.app"] = {"com.apple.developer.healthkit": True}
        code, out = self.go("export", self.at("export"))
        self.assertEqual(code, 1, out)
        self.assertIn("::error::The Watch app has com.apple.developer.healthkit", out)

    def test_no_ipa(self):
        os.makedirs(self.at("export"))
        code, out = self.go("export", self.at("export"))
        self.assertEqual(code, 1)
        self.assertIn("0 files *.ipa", out)

    def test_the_made_up_app_json_is_like_the_real_one(self):
        with open(wa.APP_JSON, encoding="utf-8") as f:
            real = json.load(f)
        self.assertEqual(real["expo"]["ios"]["associatedDomains"], DOMAINS)
        want = copy.deepcopy(RIGHTS)
        if wa.has_push(real):
            want["aps-environment"] = "production"
        self.assertEqual(wa.rights_problems(want, {}, real), [])


class Why(unittest.TestCase):
    """After a red export: the reason, and nothing that a public log must not hold."""

    def test_the_reason_without_a_name_an_address_or_a_token(self):
        text = "\n".join((
            "2026-12-25 Unable to parse empty data. ipatool-json-filepath.x4u",
            "all is well",
            "error: signed with Apple Distribution: Some One (6LR22K4WZ9) for some.one+x@example.com",
            "error: Authorization: Bearer eyJhbGciOiJFUzI1NiJ9.eyJpc3MiOiJ4In0.abc",
            'error: {"teamName" : "Some One", "code": 7}',
            "error: " + "QUJD" * 40,
            "2026-12-25 Unable to parse empty data. ipatool-json-filepath.x4u"))
        lines = wa.reasons(text)
        self.assertEqual(len(lines), 5, lines)
        self.assertEqual(lines[0], "2026-12-25 Unable to parse empty data. ipatool-json-filepath.x4u")
        self.assertIn("Apple Distribution: (name) (6LR22K4WZ9)", lines[1])
        for word in ("Some", "example", "eyJ", "QUJDQUJD", "all is well"):
            self.assertNotIn(word, "\n".join(lines))

    def test_the_newest_log_is_read_and_no_log_is_not_red(self):
        with tempfile.TemporaryDirectory() as tmp:
            for age, words in ((9, "error: old"), (1, "error: new")):
                folder = os.path.join(tmp, f"MettleUp_{age}.xcdistributionlogs")
                os.makedirs(folder)
                with open(os.path.join(folder, "IDEDistribution.standard.log"), "w", encoding="utf-8") as f:
                    f.write(words)
                os.utime(folder, (1000 - age, 1000 - age))
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(wa.main(["why", tmp]), 0)
            self.assertIn("error: new", out.getvalue())
            self.assertNotIn("error: old", out.getvalue())
            with contextlib.redirect_stdout(out):
                self.assertEqual(wa.main(["why", os.path.join(tmp, "nothing")]), 0)


if __name__ == "__main__":
    unittest.main()
