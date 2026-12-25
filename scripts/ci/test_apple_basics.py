"""R-716 tests for the Apple basics scripts (docs/designs/R-716.md decisions 1-6, 13, 14).

asc_key.pem_from: the App Store key text rebuilt into a PEM the way ios-key-check.yml proved (run 46369328989).
apple_basics.built_problems: what the built iPhone app must hold (purpose lines, minimum iOS, encryption answer,
  no Face ID line, no default line, no background audio, the privacy manifest, the applinks entitlement).
apple_basics.missing_reasons: every required-reason API a library declares is also declared by the app.
No real key is used: the key text below is made up and only its shape is checked.

Run: python3 -m unittest discover -s scripts/ci -p 'test_apple_basics.py'
"""
import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

BODY = "A" * 150 + "b/+=" * 10  # made-up base64, 190 characters
WANT = {
    "NSCameraUsageDescription": "camera words",
    "NSPhotoLibraryUsageDescription": "photos words",
    "NSPhotoLibraryAddUsageDescription": "add words",
    "NSMicrophoneUsageDescription": "mic words",
    "NSSpeechRecognitionUsageDescription": "speech words",
}


def good_info():
    info = dict(WANT)
    info.update({"MinimumOSVersion": "18.0", "ITSAppUsesNonExemptEncryption": False,
                 "UIBackgroundModes": ["remote-notification"]})
    return info


GOOD_ENT = {"com.apple.developer.associated-domains": ["applinks:app.mettleup.fit", "applinks:forgeai.aakashpahuja.in"]}
HOSTS = ["app.mettleup.fit", "forgeai.aakashpahuja.in"]


def lines_of(pem):
    return pem.strip().split("\n")


class PemFrom(unittest.TestCase):
    def test_shapes_all_give_the_same_pem(self):
        from asc_key import pem_from
        wrapped = "-----BEGIN PRIVATE KEY-----\n" + "\n".join(BODY[i:i + 64] for i in range(0, len(BODY), 64)) + \
            "\n-----END PRIVATE KEY-----\n"
        shapes = [
            BODY,                                          # body only (the stored secret's shape)
            wrapped,                                       # a proper PEM
            wrapped.replace("\n", "\\n"),                  # typed \n
            '"' + wrapped + '"',                           # pasted with quotes
            wrapped.replace("\n", "\r\n"),                 # Windows line ends
            "-----BEGIN PRIVATE KEY-----" + BODY + "-----END PRIVATE KEY-----",  # one line with markers
            "  " + BODY[:50] + " \n " + BODY[50:] + "  ",  # stray spaces
        ]
        for s in shapes:
            self.assertEqual(pem_from(s), wrapped, repr(s[:40]))

    def test_lines_are_64_wide_inside_the_markers(self):
        from asc_key import pem_from
        ls = lines_of(pem_from(BODY))
        self.assertEqual(ls[0], "-----BEGIN PRIVATE KEY-----")
        self.assertEqual(ls[-1], "-----END PRIVATE KEY-----")
        self.assertTrue(all(len(x) == 64 for x in ls[1:-2]))
        self.assertTrue(0 < len(ls[-2]) <= 64)

    def test_empty_key_is_refused_without_printing_it(self):
        from asc_key import pem_from
        with self.assertRaises(ValueError) as e:
            pem_from("  \n ")
        self.assertNotIn(BODY[:10], str(e.exception))


class BuiltApp(unittest.TestCase):
    def test_good_app_has_no_problems(self):
        from apple_basics import built_problems
        self.assertEqual(built_problems(good_info(), GOOD_ENT, True, WANT, HOSTS), [])

    def test_each_fault_is_named(self):
        from apple_basics import built_problems
        cases = {
            "MinimumOSVersion": ("MinimumOSVersion", "16.4"),
            "ITSAppUsesNonExemptEncryption": ("ITSAppUsesNonExemptEncryption", None),
            "NSMicrophoneUsageDescription": ("NSMicrophoneUsageDescription", "Allow $(PRODUCT_NAME) to access your microphone"),
            "NSFaceIDUsageDescription": ("NSFaceIDUsageDescription", "Allow $(PRODUCT_NAME) to use Face ID"),
            "NSLocationAlwaysAndWhenInUseUsageDescription": ("NSLocationAlwaysAndWhenInUseUsageDescription", "location words"),
            "NSLocationAlwaysUsageDescription": ("NSLocationAlwaysUsageDescription", "location words"),
            "'location'": ("UIBackgroundModes", ["location", "remote-notification"]),
            "audio": ("UIBackgroundModes", ["audio", "remote-notification"]),
        }
        for word, (key, value) in cases.items():
            info = good_info()
            if value is None:
                info.pop(key)
            else:
                info[key] = value
            probs = built_problems(info, GOOD_ENT, True, WANT, HOSTS)
            self.assertTrue(any(word in p for p in probs), (word, probs))

    def test_the_location_text_of_app_json_is_wanted(self):
        from apple_basics import want_texts_of
        want = want_texts_of({"plugins": [["expo-location", {"locationWhenInUsePermission": "location words",
                                                              "locationAlwaysPermission": False}]]})
        self.assertEqual(want, {"NSLocationWhenInUseUsageDescription": "location words"})

    def test_missing_manifest_and_links_are_named(self):
        from apple_basics import built_problems
        probs = built_problems(good_info(), {"com.apple.developer.associated-domains": ["applinks:app.mettleup.fit"]},
                               False, WANT, HOSTS)
        self.assertTrue(any("PrivacyInfo" in p for p in probs), probs)
        self.assertTrue(any("forgeai.aakashpahuja.in" in p for p in probs), probs)


class Reasons(unittest.TestCase):
    @staticmethod
    def manifest(*pairs):
        return {"NSPrivacyAccessedAPITypes": [{"NSPrivacyAccessedAPIType": t, "NSPrivacyAccessedAPITypeReasons": list(r)}
                                              for t, r in pairs]}

    def test_union_covered(self):
        from apple_basics import missing_reasons
        app = self.manifest(("NSPrivacyAccessedAPICategoryUserDefaults", ["CA92.1"]),
                            ("NSPrivacyAccessedAPICategoryFileTimestamp", ["C617.1", "0A2A.1"]))
        libs = [self.manifest(("NSPrivacyAccessedAPICategoryUserDefaults", ["CA92.1"])),
                self.manifest(("NSPrivacyAccessedAPICategoryFileTimestamp", ["0A2A.1"]))]
        self.assertEqual(missing_reasons(app, libs), [])

    def test_new_library_reason_is_caught(self):
        from apple_basics import missing_reasons
        app = self.manifest(("NSPrivacyAccessedAPICategoryUserDefaults", ["CA92.1"]))
        libs = [self.manifest(("NSPrivacyAccessedAPICategorySystemBootTime", ["35F9.1"]))]
        self.assertEqual(missing_reasons(app, libs), ["NSPrivacyAccessedAPICategorySystemBootTime 35F9.1"])


if __name__ == "__main__":
    unittest.main()
