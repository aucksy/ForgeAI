#!/usr/bin/env python3
"""Self-tests for the release checks' signing / version logic and the update proof's parsers.

Run: python3 -m unittest discover -s scripts/ci -p 'test_*.py'   (release-apk.yml runs it)

The apksigner / dumpsys outputs below are SYNTHETIC text in the documented formats. The only real
digests are the two public ones: the React Native debug key and the ForgeAI release key's
certificate. Every other digest is an obvious fake (repeated digits).
"""
import os
import struct
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import release_checks as rc  # noqa: E402
import update_proof as up  # noqa: E402

DEBUG = rc.PUBLIC_DEBUG_KEY
NEW = "B2:B0:C2:11:5C:A2:13:62:D4:EB:50:C0:70:97:5C:74:8E:2E:9B:37:93:DC:87:32:53:17:43:B5:2D:85:75:B2"
NEW_HEX = NEW.lower().replace(":", "")
FAKE = "11" * 32  # a key that is neither


def verify_out(signers, v1=True, v2=True, v3=False, v31=False, label="Signer #{n}"):
    lines = ["Verifies",
             f"Verified using v1 scheme (JAR signing): {str(v1).lower()}",
             f"Verified using v2 scheme (APK Signature Scheme v2): {str(v2).lower()}",
             f"Verified using v3 scheme (APK Signature Scheme v3): {str(v3).lower()}",
             f"Verified using v3.1 scheme (APK Signature Scheme v3.1): {str(v31).lower()}",
             "Verified using v4 scheme (APK Signature Scheme v4): false",
             "Verified for SourceStamp: false",
             f"Number of signers: {len(signers)}"]
    for i, d in enumerate(signers, 1):
        name = label.format(n=i)
        lines += [f"{name} certificate DN: CN=Synthetic",
                  f"{name} certificate SHA-256 digest: {d}",
                  f"{name} certificate SHA-1 digest: {'22' * 20}",
                  f"{name} key algorithm: RSA"]
    lines.append("WARNING: META-INF/com/android/build/gradle/app-metadata.properties not protected by signature.")
    return "\n".join(lines) + "\n"


def lineage_out(chain):
    lines = []
    for i, d in enumerate(chain, 1):
        lines += [f"Signer #{i} in lineage certificate DN: CN=Synthetic",
                  f"Signer #{i} in lineage certificate SHA-256 digest: {d}",
                  "Has installed data capability: true"]
    return "\n".join(lines) + "\n"


ROTATED = dict(
    full=verify_out([NEW_HEX], v3=True),
    old_range=verify_out([DEBUG]),
    new_range=verify_out([NEW_HEX], v3=True),
    lineage=lineage_out([DEBUG, NEW_HEX]),
)


def levels(res):
    return [lvl for lvl, _ in res]


class SigningTests(unittest.TestCase):
    allowed = {NEW_HEX}

    def ev(self, full, old_range, new_range, lineage, allowed=None, min_sdk=24, transition=True):
        return rc.evaluate_signing(full, old_range, new_range, lineage,
                                   self.allowed if allowed is None else allowed, min_sdk, transition)

    def test_rotated_apk_passes(self):
        res = self.ev(**ROTATED)
        self.assertNotIn("FAIL", levels(res), res)
        self.assertEqual(levels(res).count("PASS"), 3)

    def test_colon_digests_are_normalised(self):
        res = self.ev(ROTATED["full"], ROTATED["old_range"], verify_out([NEW], v3=True),
                      lineage_out([DEBUG, NEW]))
        self.assertNotIn("FAIL", levels(res), res)

    def test_debug_only_fails_when_release_key_is_expected(self):
        d = verify_out([DEBUG])
        res = self.ev(d, d, d, "")
        self.assertIn("FAIL", levels(res))
        self.assertTrue(any("did not run" in t for _, t in res), res)

    def test_new_key_only_fails_it_would_break_every_installed_copy(self):
        d = verify_out([NEW_HEX], v3=True)
        res = self.ev(d, verify_out([NEW_HEX]), d, "")
        self.assertIn("FAIL", levels(res))
        self.assertTrue(any("NEW key only" in t for _, t in res), res)

    def test_rotation_without_lineage_fails(self):
        res = self.ev(ROTATED["full"], ROTATED["old_range"], ROTATED["new_range"], "")
        self.assertEqual(levels(res), ["FAIL"])

    def test_lineage_must_start_at_the_debug_key(self):
        res = self.ev(ROTATED["full"], ROTATED["old_range"], ROTATED["new_range"], lineage_out([FAKE, NEW_HEX]))
        self.assertIn("FAIL", levels(res))

    def test_unknown_v3_key_fails(self):
        res = self.ev(verify_out([FAKE], v3=True), ROTATED["old_range"], verify_out([FAKE], v3=True),
                      lineage_out([DEBUG, FAKE]))
        self.assertIn("FAIL", levels(res))

    def test_debug_key_in_the_allow_list_does_not_make_debug_only_pass(self):
        d = verify_out([DEBUG])
        res = self.ev(d, d, d, "", allowed={NEW_HEX, DEBUG})
        self.assertIn("FAIL", levels(res))

    def test_both_signers_in_v2_fails(self):
        # Two --next-signer signers WITHOUT a lineage sign v2 with both keys: old phones refuse it.
        res = self.ev(ROTATED["full"], verify_out([DEBUG, NEW_HEX]), ROTATED["new_range"], ROTATED["lineage"])
        self.assertIn("FAIL", levels(res))

    def test_unset_allow_list_only_warns_about_the_debug_key(self):
        d = verify_out([DEBUG])
        res = self.ev(d, d, d, "", allowed=set())
        self.assertNotIn("FAIL", levels(res))
        self.assertIn("WARN", levels(res))
        self.assertTrue(any("rotation did not run" in t for _, t in res), res)

    def test_v31_style_labels_are_filtered_by_api_range(self):
        out = verify_out([DEBUG], label="V3 Signer (minSdkVersion=24, maxSdkVersion=27)") + \
            verify_out([NEW_HEX], label="V3.1 Signer (minSdkVersion=28, maxSdkVersion=2147483647)")
        self.assertEqual(rc.digests_for_range(out, 0, 27), [DEBUG])
        self.assertEqual(rc.digests_for_range(out, 28, 1 << 31), [NEW_HEX])

    def test_min_sdk_28_needs_only_the_allowed_v3_key(self):
        res = self.ev(ROTATED["full"], None, ROTATED["new_range"], ROTATED["lineage"], min_sdk=28)
        self.assertEqual(levels(res), ["PASS"])

    def test_after_the_transition_every_signer_must_be_allowed(self):
        res = self.ev(verify_out([DEBUG, NEW_HEX]), None, ROTATED["new_range"], "", transition=False)
        self.assertEqual(levels(res), ["FAIL"])
        res = self.ev(verify_out([NEW_HEX]), None, verify_out([NEW_HEX]), "", transition=False)
        self.assertEqual(levels(res), ["PASS"])

    def test_schemes_parse(self):
        self.assertEqual(rc.parse_schemes(ROTATED["new_range"])["v3"], True)
        self.assertEqual(rc.parse_schemes(ROTATED["old_range"])["v3"], False)


class VersionCodeTests(unittest.TestCase):
    def test_formula(self):
        self.assertEqual(rc.version_code_for("0.33.0"), 33000)
        self.assertEqual(rc.version_code_for("v0.32.0"), 32000)
        self.assertEqual(rc.version_code_for("1.2.3"), 1002003)
        self.assertEqual(rc.version_code_for("0.32.0-dryrun.46"), 32000)

    def test_new_scheme_is_above_every_run_number_code(self):
        # v0.31.0 was published with versionCode 45 (release workflow run #45).
        self.assertGreater(rc.version_code_for("0.32.0"), rc.LEGACY_MAX_VERSION_CODE)
        self.assertGreater(rc.version_code_for("0.31.1"), rc.LEGACY_MAX_VERSION_CODE)

    def test_order_follows_semver(self):
        vs = ["0.9.9", "0.10.0", "0.10.1", "0.99.999", "1.0.0", "1.0.1", "2.0.0"]
        codes = [rc.version_code_for(v) for v in vs]
        self.assertEqual(codes, sorted(codes))
        self.assertEqual(len(set(codes)), len(codes))

    def test_rejects(self):
        for bad in ("main", "0.1", "0.1000.0", "0.1.1000", "0.33.0-rc1", ""):
            with self.assertRaises(ValueError, msg=bad):
                rc.version_code_for(bad)


class WearVersionCodeTests(unittest.TestCase):
    """R-167: the watch's Play bundle needs its own versionCode in the same app (com.mettleup.app)."""

    def test_one_billion_above_the_phone(self):
        self.assertEqual(rc.wear_version_code_for("0.59.0"), 1_000_059_000)
        self.assertEqual(rc.wear_version_code_for("v1.2.3"), 1_001_002_003)

    def test_never_collides_and_always_above(self):
        vs = ["0.0.1", "0.59.0", "0.60.0", "0.999.999", "1.0.0", "9.9.9", "999.999.999"]
        phone = [rc.version_code_for(v) for v in vs]
        wear = [rc.wear_version_code_for(v) for v in vs]
        self.assertFalse(set(phone) & set(wear))
        self.assertTrue(all(w > max(phone) for w in wear))
        self.assertEqual(wear, sorted(wear))
        self.assertLessEqual(max(wear), 2_100_000_000)  # Play's versionCode limit

    def test_rejects_a_major_without_room(self):
        with self.assertRaises(ValueError):
            rc.wear_version_code_for("1000.0.0")


class PhoneAssetTests(unittest.TestCase):
    """v0.46: a release also carries the watch APK; the checks must always take the phone's."""

    def test_watch_apk_listed_first_is_skipped(self):
        assets = [
            {"name": "forgeai-v0.46.0-wear.apk"},
            {"name": "forgeai-v0.46.0.aab"},
            {"name": "forgeai-v0.46.0.apk"},
        ]
        self.assertEqual(rc.phone_apk_asset(assets)["name"], "forgeai-v0.46.0.apk")

    def test_older_release_without_watch(self):
        self.assertEqual(rc.phone_apk_asset([{"name": "forgeai-v0.45.0.apk"}])["name"], "forgeai-v0.45.0.apk")

    def test_only_a_watch_apk_is_no_phone_apk(self):
        self.assertIsNone(rc.phone_apk_asset([{"name": "forgeai-v0.46.0-wear.apk"}]))
        self.assertIsNone(rc.phone_apk_asset([]))
        self.assertIsNone(rc.phone_apk_asset(None))

    def test_mettleup_release_phone_apk(self):
        # 0.56.0 on: the phone APK is mettleup-<tag>.apk; the watch APK keeps its forgeai name.
        assets = [
            {"name": "forgeai-v0.57.0-wear.apk"},
            {"name": "mettleup-v0.57.0.aab"},
            {"name": "mettleup-v0.57.0.apk"},
        ]
        self.assertEqual(rc.phone_apk_asset(assets)["name"], "mettleup-v0.57.0.apk")
        self.assertEqual(rc.phone_apk_name("v0.57.0"), "mettleup-v0.57.0.apk")


class LatestMettleUpReleaseTests(unittest.TestCase):
    """qa-conditions.yml's upgrade test: the old side must be a MettleUp release (same package)."""

    def rel(self, tag, *names, **kw):
        return {"tag_name": tag, "assets": [{"name": n} for n in names], **kw}

    def test_forgeai_releases_never_count(self):
        rels = [self.rel("v0.55.0", "forgeai-v0.55.0.apk", "forgeai-v0.55.0-wear.apk"),
                self.rel("v0.45.0", "forgeai-v0.45.0.apk")]
        self.assertIsNone(rc.latest_mettleup_release(rels))
        self.assertIsNone(rc.latest_mettleup_release([]))
        self.assertIsNone(rc.latest_mettleup_release(None))

    def test_newest_mettleup_release_by_version(self):
        rels = [self.rel("v0.56.0", "mettleup-v0.56.0.apk", "forgeai-v0.56.0-wear.apk"),
                self.rel("v0.100.0", "mettleup-v0.100.0.apk"),
                self.rel("v0.57.0", "mettleup-v0.57.0.apk"),
                self.rel("v0.55.0", "forgeai-v0.55.0.apk")]
        self.assertEqual(rc.latest_mettleup_release(rels)["tag_name"], "v0.100.0")

    def test_drafts_prereleases_and_odd_tags_skipped(self):
        rels = [self.rel("v0.58.0", "mettleup-v0.58.0.apk", draft=True),
                self.rel("v0.59.0", "mettleup-v0.59.0.apk", prerelease=True),
                self.rel("test-lab-1", "mettleup-test-lab-1.apk"),
                self.rel("v0.57.0", "mettleup-v0.57.0.aab"),
                self.rel("v0.56.0", "mettleup-v0.56.0.apk")]
        self.assertEqual(rc.latest_mettleup_release(rels)["tag_name"], "v0.56.0")


ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))


def _read(*parts):
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


class ReleaseAssetNameTests(unittest.TestCase):
    """MettleUp 0.56.0 (com.mettleup.app): installed ForgeAI apps (com.forgeai.app) offer the latest
    release's "forgeai-<tag>.apk" as an update. A MettleUp phone APK under that name would install a
    second, empty app, so the release must publish it as mettleup-<tag>.apk, and the new app must
    look for that exact name."""

    @classmethod
    def setUpClass(cls):
        cls.wf = _read(".github", "workflows", "release-apk.yml")
        cls.app = _read("apps", "mobile", "src", "lib", "appUpdate.ts")

    def test_workflow_stages_the_phone_apk_as_mettleup(self):
        self.assertIn('cp "$APK" "mettleup-${GITHUB_REF_NAME}.apk"', self.wf)
        self.assertIn('cp "$AAB" "mettleup-${GITHUB_REF_NAME}.aab"', self.wf)
        self.assertIn('release_checks.py "mettleup-${GITHUB_REF_NAME}.apk"', self.wf)

    def test_no_phone_apk_under_the_old_name(self):
        # The old apps match exactly "forgeai-<tag>.apk": nothing may be written or published as that.
        self.assertNotIn('forgeai-${GITHUB_REF_NAME}.apk', self.wf)
        self.assertNotIn('forgeai-${{ github.ref_name }}.apk', self.wf)
        publish = self.wf[self.wf.index("Publish GitHub Release"):]
        files = [ln.strip() for ln in publish.split("files: |", 1)[1].splitlines()[1:] if ln.strip()]
        files = files[:next((i for i, f in enumerate(files) if ":" in f), len(files))]
        self.assertIn("mettleup-*.apk", files)
        for f in files:
            # Only the watch APK may keep the forgeai prefix (no app looks it up by name).
            if f.startswith(rc.OLD_PHONE_APK_PREFIX):
                self.assertTrue(f.endswith("-wear.apk"), f)

    def test_watch_files_are_mettleup_and_signed(self):
        # R-167: the watch APK and the watch AAB (Play, Wear OS) under MettleUp names; the watch AAB is
        # signed in the same loop as the phone AAB (the same upload key) and built with its own code.
        self.assertIn('cp "$WEAR" "mettleup-${GITHUB_REF_NAME}-wear.apk"', self.wf)
        self.assertIn('cp "$WEAR_AAB" "mettleup-${GITHUB_REF_NAME}-wear.aab"', self.wf)
        self.assertIn('for AAB in "$AAB" "mettleup-${GITHUB_REF_NAME}-wear.aab"; do', self.wf)
        self.assertIn(':wear:bundleRelease', self.wf)
        self.assertIn('-PwearVersionCode="$WEAR_CODE"', self.wf)
        self.assertNotIn("forgeai-${GITHUB_REF_NAME}-wear", self.wf)
        # The phone's own files keep exact names, so no watch file is ever taken for the phone's.
        self.assertIsNone(rc.phone_apk_asset([{"name": "mettleup-v0.60.0-wear.apk"}]))
        self.assertEqual(rc.phone_apk_asset([{"name": "mettleup-v0.60.0-wear.apk"}, {"name": "mettleup-v0.60.0.apk"}])["name"],
                         "mettleup-v0.60.0.apk")

    def test_release_title_says_mettleup(self):
        self.assertIn("name: MettleUp ${{ github.ref_name }}", self.wf)
        self.assertNotIn("name: ForgeAI ${{ github.ref_name }}", self.wf)

    def test_app_looks_for_the_same_name(self):
        self.assertIn("return `mettleup-${tag}.apk`;", self.app)
        self.assertIn("a.name === phoneApkName(tag)", self.app)
        self.assertEqual(rc.PHONE_APK_PREFIX, "mettleup-")
        self.assertNotIn("`forgeai-${tag}.apk`", self.app)


class SixteenKbTests(unittest.TestCase):
    """Question 81 = A (his words, 29 Dec 2026 21:08): Google Play takes no update without 16 KB pages from 1 February
    2027, so a build that is not ready for them stops the release."""

    def checked(self, align, zip_ok=True, libs=("libapp.so",)):
        import tempfile
        import zipfile
        head = bytearray(64)
        head[:6] = b"\x7fELF\x02\x01"
        struct.pack_into("<Q", head, 32, 64)  # the program headers start right after this header
        struct.pack_into("<HH", head, 54, 56, 1)
        load = struct.pack("<IIQQQQQQ", 1, 5, 0, 0, 0, 0, 0, align)
        saved = rc.run, rc.build_tool, list(rc.results)
        try:
            rc.run = lambda cmd, *a, **k: (0, "") if zip_ok else (1, "  123 lib/arm64-v8a/libapp.so (BAD - 1)")
            rc.build_tool = lambda name: name
            rc.results.clear()
            with tempfile.TemporaryDirectory() as d:
                apk = os.path.join(d, "a.apk")
                with zipfile.ZipFile(apk, "w") as z:
                    z.writestr("classes.dex", b"")
                    for n in libs:
                        z.writestr("lib/arm64-v8a/" + n, bytes(head) + load)
                rc.check_16k(apk)
            return [lvl for _, lvl, _ in rc.results]
        finally:
            rc.run, rc.build_tool = saved[:2]
            rc.results[:] = saved[2]

    def test_a_ready_build_passes(self):
        self.assertEqual(self.checked(16384), ["PASS", "PASS"])

    def test_each_kind_of_not_ready_stops_the_release(self):
        self.assertEqual(self.checked(4096), ["PASS", "FAIL"])
        self.assertEqual(self.checked(16384, zip_ok=False), ["FAIL", "PASS"])
        self.assertEqual(self.checked(16384, libs=()), ["PASS", "FAIL"])


class ForbiddenPermissionTests(unittest.TestCase):
    """0.56.1: Google Play blocked the closed test over USE_EXACT_ALARM (alarm-clock and calendar
    apps only). It must never come back: not in the APK, not approved, not declared by the phone app
    or its own native modules, and the app manifest strips any library's copy."""

    UEA = "android.permission.USE_EXACT_ALARM"

    def test_use_exact_alarm_is_forbidden(self):
        self.assertIn(self.UEA, rc.FORBIDDEN)
        self.assertEqual([p for p, _ in rc.forbidden_in({self.UEA, "android.permission.VIBRATE"})], [self.UEA])
        self.assertEqual(rc.forbidden_in({"android.permission.SCHEDULE_EXACT_ALARM"}), [])

    def test_not_approved(self):
        self.assertNotIn(self.UEA, rc.approved_list())
        self.assertIn("android.permission.SCHEDULE_EXACT_ALARM", rc.approved_list())

    def test_forbidden_fails_even_when_approved(self):
        orig_perms, orig_list, orig_results = rc.permissions, rc.approved_list, list(rc.results)
        try:
            rc.permissions = lambda apk: {self.UEA, "android.permission.VIBRATE"}
            rc.approved_list = lambda: {self.UEA, "android.permission.VIBRATE"}
            del rc.results[:]
            rc.check_permissions("x.apk", warn_only=False)
            self.assertIn("FAIL", [lvl for chk, lvl, _ in rc.results if chk == "permissions"])
        finally:
            rc.permissions, rc.approved_list = orig_perms, orig_list
            rc.results[:] = orig_results

    def test_phone_manifests_never_declare_it(self):
        import glob
        import re
        mobile = os.path.join(ROOT, "apps", "mobile")
        app = _read("apps", "mobile", "android", "app", "src", "main", "AndroidManifest.xml")
        self.assertRegex(app, r'<uses-permission android:name="android\.permission\.USE_EXACT_ALARM" tools:node="remove"\s*/>')
        mods = glob.glob(os.path.join(mobile, "modules", "*", "android", "src", "main", "AndroidManifest.xml"))
        self.assertTrue(mods)
        decl = re.compile(r'<uses-permission[^>]*USE_EXACT_ALARM(?![^>]*tools:node="remove")')
        for m in mods:
            with open(m, encoding="utf-8") as f:
                self.assertIsNone(decl.search(f.read()), m)
        self.assertIsNone(decl.search(app))
        with open(os.path.join(mobile, "app.json"), encoding="utf-8") as f:
            self.assertNotIn("USE_EXACT_ALARM", f.read())


# ------------------------------------------------------------ update_proof parsers

def _lp(b):
    return struct.pack("<I", len(b)) + b


def _seq(*items):
    return _lp(b"".join(_lp(i) for i in items))


def _v2_signer(cert):
    signed = _seq(b"digest") + _seq(cert) + _lp(b"")
    return _lp(signed) + _seq(b"sig") + _lp(b"pubkey")


def _v3_signer(cert, lo, hi):
    signed = _seq(b"digest") + _seq(cert) + struct.pack("<II", lo, hi) + _lp(b"")
    return _lp(signed) + struct.pack("<II", lo, hi) + _seq(b"sig") + _lp(b"pubkey")


def synthetic_apk(pairs):
    body = b"".join(struct.pack("<QI", len(v) + 4, k) + v for k, v in pairs.items())
    size = len(body) + 8 + 16
    block = struct.pack("<Q", size) + body + struct.pack("<Q", size) + up.APK_SIG_BLOCK_MAGIC
    head = b"PK\x03\x04" + b"\0" * 60
    cd = b"PK\x01\x02" + b"\0" * 42
    cd_off = len(head) + len(block)
    eocd = struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, 1, 1, len(cd), cd_off, 0)
    return head + block + cd + eocd


OLD_CERT, NEW_CERT = b"\x30\x82old-debug-cert", b"\x30\x82new-release-cert\xff\x80"


class UpdateProofTests(unittest.TestCase):
    def test_signing_block_parse_and_cert_choice(self):
        apk = synthetic_apk({
            up.V2_ID: _lp(_lp(_v2_signer(OLD_CERT))),
            up.V3_ID: _lp(_lp(_v3_signer(OLD_CERT, 24, 27)) + _lp(_v3_signer(NEW_CERT, 28, 0x7FFFFFFF))),
        })
        sig = up.signers(apk)
        self.assertEqual([s[0] for s in sig], ["v2", "v3", "v3"])
        self.assertEqual(up.cert_for(apk, 26), ("v2", OLD_CERT))  # Android 8 never reads v3
        self.assertEqual(up.cert_for(apk, 34), ("v3", NEW_CERT))
        self.assertEqual(up.cert_for(apk, 28), ("v3", NEW_CERT))

    def test_apk_without_signing_block(self):
        cd = b"PK\x01\x02" + b"\0" * 42
        eocd = struct.pack("<IHHHHIIH", 0x06054B50, 0, 0, 1, 1, len(cd), 64, 0)
        self.assertEqual(up.signers(b"\0" * 64 + cd + eocd), [])

    def test_java_hash_matches_arrays_hashcode(self):
        # Arrays.hashCode(new byte[]{1, 2, -1}) = ((31 + 1) * 31 + 2) * 31 - 1 = 30813 = 0x785d
        self.assertEqual(up.java_hash_hex(bytes([1, 2, 0xFF])), "785d")

        def ref(b):  # independent signed-int32 implementation
            h = 1
            for x in b:
                x = x - 256 if x > 127 else x
                h = (h * 31 + x)
                h = (h + 2 ** 31) % 2 ** 32 - 2 ** 31
            return format(h & 0xFFFFFFFF, "x")
        for sample in (NEW_CERT, bytes(range(256)) * 7, b"\x80" * 33):
            self.assertEqual(up.java_hash_hex(sample), ref(sample))

    def test_parse_dumpsys(self):
        text = """Packages:
  Package [com.forgeai.app] (a1b2c3):
    userId=10190
    versionCode=33000 minSdk=24 targetSdk=36
    versionName=0.33.0
    signatures=PackageSignatures{9f8e7d version:3, signatures:[1a2b3c4d], past signatures:[5e6f7a8b flags: 17, 1a2b3c4d flags: 17]}
    firstInstallTime=2026-10-11 10:00:00
    lastUpdateTime=2026-10-11 10:05:00
    User 0: ceDataInode=1234 installed=true hidden=false
      firstInstallTime=2026-10-11 10:00:00
"""
        d = up.parse_dumpsys(text)
        self.assertEqual(d["versionName"], "0.33.0")
        self.assertEqual(d["versionCode"], 33000)
        self.assertEqual(d["sigVersion"], 3)
        self.assertEqual(d["signatures"], ["1a2b3c4d"])
        self.assertEqual(d["pastSignatures"], ["5e6f7a8b", "1a2b3c4d"])
        self.assertEqual(d["firstInstallTime"], ["2026-10-11 10:00:00", "2026-10-11 10:00:00"])

    def test_parse_dumpsys_without_history(self):
        text = "    signatures=PackageSignatures{9f8e7d version:2, signatures:[5e6f7a8b], past signatures:[]}\n"
        d = up.parse_dumpsys(text)
        self.assertEqual(d["signatures"], ["5e6f7a8b"])
        self.assertEqual(d["pastSignatures"], [])


SOLOADER_CRASH = """12-22 13:56:47.878  5614  5614 E AndroidRuntime: FATAL EXCEPTION: main
12-22 13:56:47.878  5614  5614 E AndroidRuntime: Process: com.mettleup.app, PID: 5614
12-22 13:56:47.878  5614  5614 E AndroidRuntime: com.facebook.soloader.B: couldn't find DSO to load: libreactnative.so
"""


class UpdateKeepsTheWorkoutTests(unittest.TestCase):
    """R-1099 (faster-release-check D12). The 0.86.0 release run (51067922264) was green while the app did not run once,
    before or after the update: "not running" was a warning, and no workout was ever saved or read."""

    def fails(self, rows):
        return [c for c, lvl, _ in rows if lvl == "FAIL"]

    def test_all_fine(self):
        self.assertEqual(self.fails(up.judge_old(True, None, True) + up.judge_new(True, None, True)), [])

    def test_the_workout_is_missing_after_the_update(self):
        rows = up.judge_new(True, None, False)
        self.assertEqual(self.fails(rows), ["workout"])
        self.assertIn("NOT SHOWN after the update", rows[1][2])

    def test_the_app_is_not_running_after_the_update(self):
        self.assertEqual(self.fails(up.judge_new(False, None, False)), ["launch-new", "workout"])
        # A crash counts even when Android has started the app again.
        self.assertEqual(self.fails(up.judge_new(True, "couldn't find DSO", True)), ["launch-new"])

    def test_no_saved_workout_is_red_and_never_blamed_on_the_new_version(self):
        rows = up.judge_old(True, None, False)
        self.assertEqual(self.fails(rows), ["workout-old"])
        self.assertIn("says nothing about the new version", rows[1][2])
        self.assertEqual(up.judge_new(True, None, None), up.judge_new(True, None, True)[:1])

    def test_the_crash_is_named(self):
        self.assertIn("couldn't find DSO to load: libreactnative.so", up.crash_line(SOLOADER_CRASH, "com.mettleup.app"))
        self.assertIsNone(up.crash_line(SOLOADER_CRASH.replace("com.mettleup.app", "com.android.bluetooth"), "com.mettleup.app"))
        self.assertIsNone(up.crash_line("", "com.mettleup.app"))

    def test_only_another_apps_frozen_box_is_cleared(self):
        # The window list of a phone whose home screen froze over our app (release run 51970145849, TF-463).
        box = "  Window #7 Window{3f1 u0 Application Not Responding: %s}:\n  Window #6 Window{a2 u0 com.mettleup.app/com.forgeai.app.MainActivity}:\n"
        launcher = "com.google.android.apps.nexuslauncher"
        self.assertEqual(up.frozen_other_app(box % launcher, "com.mettleup.app"), launcher)
        self.assertIsNone(up.frozen_other_app(box % "com.mettleup.app", "com.mettleup.app"))  # ours: a finding, it stays
        self.assertIsNone(up.frozen_other_app("  Window #6 Window{a2 u0 com.mettleup.app}:", "com.mettleup.app"))
        self.assertIsNone(up.frozen_other_app(None, "com.mettleup.app"))

    def test_the_box_is_cleared_before_each_try(self):
        import tempfile
        from unittest import mock
        order = []
        ran = mock.Mock(returncode=1, stdout="", stderr="")
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(up, "adb", return_value=(0, "")), \
                mock.patch.object(up, "clear_other_box", side_effect=lambda: order.append("clear")), \
                mock.patch.object(up.subprocess, "run", side_effect=lambda *a, **k: order.append("flow") or ran):
            self.assertFalse(up.flow("x.yaml", tmp, tmp, "save"))
        self.assertEqual(order, ["clear", "flow", "clear", "flow"])

    def test_the_arm_libraries_are_unpacked_only_where_the_emulator_needs_them(self):
        arm = {"armeabi-v7a", "arm64-v8a"}
        self.assertEqual(up.libs_to_unpack(["x86_64", "arm64-v8a"], arm), "arm64-v8a")
        self.assertIsNone(up.libs_to_unpack(["arm64-v8a"], arm))
        self.assertIsNone(up.libs_to_unpack(["x86_64"], arm))
        self.assertIsNone(up.libs_to_unpack(["x86_64"], set()))

    def test_the_old_app_is_driven_by_its_own_flows(self):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            old = os.path.join(tmp, "old")
            os.makedirs(old)
            with open(os.path.join(old, "sub-see.yaml"), "w", encoding="utf-8") as f:
                f.write("old words")
            got = up.old_flow_dir(old, up.QA_DIR, os.path.join(tmp, "a"))
            with open(os.path.join(got, "sub-see.yaml"), encoding="utf-8") as f:
                self.assertEqual(f.read(), "old words")
            self.assertTrue(os.path.exists(os.path.join(got, up.SAVE_FLOW)))  # 0.86.0 has none: ours is used
            with open(os.path.join(old, up.SAVE_FLOW), "w", encoding="utf-8") as f:
                f.write("its own save")
            with open(os.path.join(up.old_flow_dir(old, up.QA_DIR, os.path.join(tmp, "b")), up.SAVE_FLOW), encoding="utf-8") as f:
                self.assertEqual(f.read(), "its own save")
            self.assertEqual(up.old_flow_dir(os.path.join(tmp, "none"), up.QA_DIR, os.path.join(tmp, "c")), up.QA_DIR)

    def test_the_two_flows_agree_and_every_sub_flow_exists(self):
        import re
        seen, todo = set(), [up.SAVE_FLOW, up.READ_FLOW]
        while todo:
            name = todo.pop()
            if name in seen:
                continue
            seen.add(name)
            text = _read("apps", "mobile", "qa", name)
            todo += re.findall(r"(?:runFlow|file): ([\w-]+\.yaml)", text)
        save, read = _read("apps", "mobile", "qa", up.SAVE_FLOW), _read("apps", "mobile", "qa", up.READ_FLOW)
        self.assertIn('WEIGHT: " 62.5"', save)
        self.assertIn('REPS: " 8"', save)
        self.assertIn("(Total kg|Kg) lifted 500", read)  # 62.5 x 8
        self.assertRegex(read, r'- assertVisible: "[^"]*Kg\) lifted 500')

    def fetch(self, answers, ref="refs/tags/v0.88.0"):
        """cmd_fetch with GitHub's answers in order (an exception is raised). -> (exit code, GITHUB_OUTPUT, reads)."""
        import argparse
        import tempfile
        from unittest import mock
        left, reads = list(answers), []

        def previous(_tag):
            reads.append(1)
            a = left.pop(0) if len(left) > 1 else left[0]
            if isinstance(a, Exception):
                raise a
            return a
        with tempfile.TemporaryDirectory() as d:
            out, dest = os.path.join(d, "out"), os.path.join(d, "previous.apk")
            env = {"GITHUB_REF": ref, "GITHUB_REF_NAME": ref.rsplit("/", 1)[-1], "GITHUB_OUTPUT": out}
            with mock.patch.dict(os.environ, env), mock.patch.object(up.time, "sleep"), \
                    mock.patch.object(rc, "previous_release", previous), \
                    mock.patch.object(rc, "download", lambda _u, p: open(p, "wb").close()):
                code = up.cmd_fetch(argparse.Namespace(dest=dest))
            said = ""
            if os.path.exists(out):
                with open(out, encoding="utf-8") as f:
                    said = f.read()
        return code, said, len(reads)

    PREV = {"tag_name": "v0.87.0", "assets": [{"name": "mettleup-v0.87.0.apk", "browser_download_url": "u"}]}

    def test_a_tag_with_no_earlier_release_is_red(self):
        code, said, _ = self.fetch([None])
        self.assertEqual((code, said), (1, ""))
        self.assertEqual(self.fetch([None], ref="refs/heads/main")[:2], (0, "found=false\ntag=\n"))

    def test_a_releases_list_that_cannot_be_read_is_red_after_retries(self):
        for ref in ("refs/tags/v0.88.0", "refs/heads/main"):
            code, said, reads = self.fetch([OSError("HTTP 503")], ref)
            self.assertEqual((code, said), (1, ""))
            self.assertGreater(reads, 1)

    def test_one_bad_read_is_tried_again(self):
        for first in (OSError("HTTP 503"), None):
            self.assertEqual(self.fetch([first, self.PREV])[:2], (0, "found=true\ntag=v0.87.0\n"))

    def test_the_release_run_does_it_and_cannot_soft_fail(self):
        wf = _read(".github", "workflows", "release-apk.yml")
        action = _read(".github", "actions", "update-proof", "action.yml")
        self.assertIn("uses: ./.github/actions/update-proof", wf)
        self.assertNotIn("wipe", wf)
        self.assertNotIn("continue-on-error", wf + action)
        self.assertIn("update_proof.py device", action)
        self.assertIn("uses: ./.github/actions/install-maestro", action)


if __name__ == "__main__":
    unittest.main()
