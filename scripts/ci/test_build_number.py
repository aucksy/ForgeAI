"""R-1275: build_number.py writes the run number into each Info.plist of the iPhone project and reads it back from the
archive (openspec/changes/apple-watch-first-test-build, design 2a). Made-up folders, no network, no Mac."""
import contextlib
import io
import os
import plistlib
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_number as bn  # noqa: E402

APP = "INFOPLIST_FILE = MettleUp/Info.plist;"
WATCH = 'GENERATE_INFOPLIST_FILE = YES;\n INFOPLIST_FILE = "../targets/watch/Info.plist";'


def put(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data if isinstance(data, bytes) else plistlib.dumps(data, sort_keys=False))


def get(path):
    with open(path, "rb") as f:
        return plistlib.load(f)


class Case(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = tmp.name

    def run_it(self, *argv):
        """(exit code, all that was printed)."""
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            try:
                code = bn.main([str(a) for a in argv])
            except SystemExit as e:
                code = e.code
        return code, out.getvalue()


class Write(Case):
    def project(self, *settings, name="MettleUp"):
        self.ios = os.path.join(self.root, "ios")
        put(os.path.join(self.ios, name + ".xcodeproj", "project.pbxproj"), "\n".join(settings).encode())

    def plist(self, path, **keys):
        full = os.path.join(self.ios, path)
        put(full, keys)
        return full

    def write(self, n="57"):
        return self.run_it("write", self.ios, n)

    def refused(self, words, n="57"):
        code, out = self.write(n)
        self.assertEqual(code, 1, out)
        self.assertIn("::error::", out)
        self.assertIn(words, out)

    def test_one_app(self):
        self.project(APP)
        p = self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        code, out = self.write()
        self.assertEqual(code, 0, out)
        self.assertEqual(get(p)["CFBundleVersion"], "57")
        self.assertIn("MettleUp/Info.plist: 1 -> 57", out)

    def test_every_other_key_stays(self):
        self.project(APP)
        p = self.plist("MettleUp/Info.plist", CFBundleShortVersionString="0.87.0", CFBundleVersion="1",
                       CFBundleURLTypes=[{"CFBundleURLSchemes": ["mettleup"]}], UIRequiresFullScreen=False,
                       CFBundleName="$(PRODUCT_NAME)", NSCameraUsageDescription='Tap "Scan" & go')
        before = get(p)
        self.write()
        after = get(p)
        self.assertEqual(list(after), list(before))
        self.assertEqual({**after, "CFBundleVersion": "1"}, before)

    def test_app_and_extension(self):
        self.project(APP, "INFOPLIST_FILE = Rest/Info.plist;")
        a = self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        b = self.plist("Rest/Info.plist", CFBundleVersion="1")
        self.assertEqual(self.write()[0], 0)
        self.assertEqual([get(a)["CFBundleVersion"], get(b)["CFBundleVersion"]], ["57", "57"])

    def test_app_and_watch_app_without_a_number(self):
        self.project(APP, WATCH)
        self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        w = self.plist("../targets/watch/Info.plist", WKApplication=True)
        code, out = self.write()
        self.assertEqual(code, 0, out)
        self.assertEqual(get(w), {"WKApplication": True, "CFBundleVersion": "57"})
        self.assertIn("../targets/watch/Info.plist: none -> 57", out)

    def test_quotes_srcroot_and_the_same_path_twice(self):
        self.project('INFOPLIST_FILE = "Mettle Up/Info.plist";', 'INFOPLIST_FILE = "$(SRCROOT)/Mettle Up/Info.plist";',
                     'INFOPLIST_FILE = "$(PROJECT_DIR)/Mettle Up/Info.plist";')
        p = self.plist("Mettle Up/Info.plist", CFBundleVersion="1")
        code, out = self.write()
        self.assertEqual(code, 0, out)
        self.assertEqual(get(p)["CFBundleVersion"], "57")
        self.assertEqual(out.count("->"), 1)

    def test_the_project_pods_is_not_read(self):
        self.project(APP)
        self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        put(os.path.join(self.ios, "Pods", "Pods.xcodeproj", "project.pbxproj"), b"INFOPLIST_FILE = gone.plist;")
        self.assertEqual(self.write()[0], 0)

    def test_two_projects(self):
        self.project(APP)
        self.project(APP, name="Other")
        self.refused("2 projects")

    def test_no_project(self):
        self.ios = self.root
        self.refused("0 projects")

    def test_no_plist_named(self):
        self.project("GENERATE_INFOPLIST_FILE = YES;")
        self.refused("No Info.plist is named in MettleUp.xcodeproj")

    def test_a_named_file_is_not_there_and_nothing_is_written(self):
        self.project(APP, "INFOPLIST_FILE = Rest/Info.plist;")
        p = self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        self.refused("Rest/Info.plist")
        self.assertEqual(get(p)["CFBundleVersion"], "1")

    def test_a_broken_file_is_named(self):
        self.project(APP)
        put(os.path.join(self.ios, "MettleUp", "Info.plist"), b"<plist><dict>")
        self.refused("Info.plist is no readable Info.plist")

    def test_another_variable_in_the_path(self):
        self.project('INFOPLIST_FILE = "$(TARGET_NAME)/Info.plist";')
        self.refused("the path $(TARGET_NAME)/Info.plist has a variable")

    def test_the_folder_of_the_project_in_curly_brackets(self):
        self.project('INFOPLIST_FILE = "${SRCROOT}/Rest/Info.plist";', 'INFOPLIST_FILE = "${PROJECT_DIR}/New/Info.plist";')
        a = self.plist("Rest/Info.plist", CFBundleVersion="1")
        b = self.plist("New/Info.plist", CFBundleVersion="1")
        code, out = self.write()
        self.assertEqual(code, 0, out)
        self.assertEqual([get(a)["CFBundleVersion"], get(b)["CFBundleVersion"]], ["57", "57"])

    def test_a_setting_for_one_system(self):
        self.project(APP, '"INFOPLIST_FILE[sdk=iphoneos*]" = "Rest/Info.plist";')
        self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        p = self.plist("Rest/Info.plist", CFBundleVersion="1")
        code, out = self.write()
        self.assertEqual(code, 0, out)
        self.assertEqual(get(p)["CFBundleVersion"], "57")

    def test_a_binary_file_stays_binary(self):
        self.project(APP)
        p = os.path.join(self.ios, "MettleUp", "Info.plist")
        put(p, plistlib.dumps({"CFBundleVersion": "1", "CFBundleName": "x"}, fmt=plistlib.FMT_BINARY))
        code, out = self.write()
        self.assertEqual(code, 0, out)
        with open(p, "rb") as f:
            self.assertTrue(f.read().startswith(b"bplist"))
        self.assertEqual(get(p), {"CFBundleVersion": "57", "CFBundleName": "x"})

    def test_numbers_that_are_refused(self):
        self.project(APP)
        p = self.plist("MettleUp/Info.plist", CFBundleVersion="1")
        for n in ("1", "0", "x", "", "-5", "5.7"):
            with self.subTest(n=n):
                self.refused("whole number over 1", n)
        self.assertEqual(get(p)["CFBundleVersion"], "1")


class Read(Case):
    def bundle(self, path, number="57"):
        put(os.path.join(self.root, "M.xcarchive", "Products", "Applications", path, "Info.plist"),
            {"CFBundleVersion": number} if number else {"CFBundleName": "x"})

    def read(self, n="57"):
        return self.run_it("read", os.path.join(self.root, "M.xcarchive"), n)

    def three(self, app="57", rest="57", watch="57"):
        self.bundle("MettleUp.app", app)
        self.bundle("MettleUp.app/PlugIns/Rest.appex", rest)
        self.bundle("MettleUp.app/Watch/MettleUpWatch.app", watch)

    def one_wrong(self, name, found="1"):
        code, out = self.read()
        self.assertEqual(code, 1, out)
        errors = [x for x in out.splitlines() if x.startswith("::error::")]
        self.assertEqual(errors, [f"::error::{name}/Info.plist: build number {found} found, 57 wanted"])

    def test_right_everywhere(self):
        self.three()
        code, out = self.read()
        self.assertEqual(code, 0, out)

    def test_wrong_in_the_app(self):
        self.three(app="1")
        self.one_wrong("MettleUp.app")

    def test_wrong_in_one_extension(self):
        self.three(rest="1")
        self.one_wrong("MettleUp.app/PlugIns/Rest.appex")

    def test_wrong_in_the_watch_app(self):
        self.three(watch="1")
        self.one_wrong("MettleUp.app/Watch/MettleUpWatch.app")

    def test_no_number_at_all(self):
        self.three(watch="")
        self.one_wrong("MettleUp.app/Watch/MettleUpWatch.app", "none")

    def test_a_framework_may_have_another_number(self):
        self.three()
        self.bundle("MettleUp.app/Frameworks/hermes.framework", "1")
        self.assertEqual(self.read()[0], 0)

    def test_a_number_that_only_begins_with_the_wanted_one(self):
        self.three(app="571")
        self.one_wrong("MettleUp.app", "571")

    def test_a_bundle_may_have_another_number(self):
        self.three()
        self.bundle("MettleUp.app/Pictures.bundle", "1")
        self.bundle("MettleUp.app/NoNumber.bundle", "")
        code, out = self.read()
        self.assertEqual(code, 0, out)

    def test_no_app(self):
        os.makedirs(os.path.join(self.root, "M.xcarchive", "Products"))
        code, out = self.read()
        self.assertEqual(code, 1)
        self.assertIn("::error::No Info.plist found in ", out)
        self.assertIn("M.xcarchive", out)

    def test_an_app_folder_without_its_plist(self):
        self.three()
        os.makedirs(os.path.join(self.root, "M.xcarchive", "Products", "Applications", "MettleUp.app", "PlugIns", "New.appex"))
        self.one_wrong("MettleUp.app/PlugIns/New.appex", "none")


if __name__ == "__main__":
    unittest.main()
