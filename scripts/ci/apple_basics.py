"""R-716: Apple basics for the iPhone app, checked in the iPhone cloud run (ios.yml). Nothing here runs on a laptop.

Two modes:

  scan  <ios dir> <app.json>
      After `pod install`: reads every privacy manifest (PrivacyInfo.xcprivacy) the app's native libraries ship
      (the pods under ios/Pods and every local pod path in ios/Podfile.lock), prints each library's required-reason
      APIs, and fails when a category and reason a library declares is missing from app.json
      ios.privacyManifests (so a new library cannot add a reason unnoticed).

  built <App.app> <app.json> <ios dir>
      After the build: reads the built Info.plist, the generated entitlements and the app folder, and fails on
      anything in built_problems() below. The purpose lines must equal docs/designs/R-716-permission-facts.md,
      which app.json carries.

Pure parts (unit tested in test_apple_basics.py): built_problems, missing_reasons.
"""
import glob
import json
import os
import plistlib
import re
import sys

MIN_IOS = "18.0"
LINKS_KEY = "com.apple.developer.associated-domains"
REMOVER = "./plugins/ios-no-background-audio/withNoBackgroundAudio.js"


def built_problems(info, entitlements, has_manifest, want_texts, hosts, audio_allowed=False):
    """Every problem in the built app, one line each (empty = all good). PURE."""
    probs = []
    if str(info.get("MinimumOSVersion", "")) != MIN_IOS:
        probs.append(f"MinimumOSVersion is {info.get('MinimumOSVersion')!r}, want {MIN_IOS}")
    if info.get("ITSAppUsesNonExemptEncryption") is not False:
        probs.append(f"ITSAppUsesNonExemptEncryption is {info.get('ITSAppUsesNonExemptEncryption')!r}, want false")
    for key, want in want_texts.items():
        if info.get(key) != want:
            probs.append(f"{key} is {info.get(key)!r}, want the final text")
    for key, value in info.items():
        if key.endswith("UsageDescription") and isinstance(value, str) and "$(PRODUCT_NAME)" in value:
            probs.append(f"{key} is a default line: {value!r}")
    if "NSFaceIDUsageDescription" in info:
        probs.append("NSFaceIDUsageDescription is present; the app never uses Face ID")
    # R-1208: the app looks at the location only while it is open.
    for key in ("NSLocationAlwaysAndWhenInUseUsageDescription", "NSLocationAlwaysUsageDescription"):
        if key in info:
            probs.append(f"{key} is present; the app never asks for the location all the time")
    if "location" in (info.get("UIBackgroundModes") or []):
        probs.append("UIBackgroundModes lists 'location'; the app never looks at the location in the background")
    if "audio" in (info.get("UIBackgroundModes") or []) and not audio_allowed:
        probs.append("UIBackgroundModes lists 'audio'; the app never plays sound in the background")
    if not has_manifest:
        probs.append("PrivacyInfo.xcprivacy is not inside the app")
    have = set((entitlements or {}).get(LINKS_KEY) or [])
    for h in hosts:
        if f"applinks:{h}" not in have:
            probs.append(f"{LINKS_KEY} lacks applinks:{h}")
    return probs


def _pairs(manifest):
    for t in (manifest or {}).get("NSPrivacyAccessedAPITypes") or []:
        for r in t.get("NSPrivacyAccessedAPITypeReasons") or []:
            yield t.get("NSPrivacyAccessedAPIType"), r


def missing_reasons(app_manifest, lib_manifests):
    """Every "<category> <reason>" a library declares that the app's manifest lacks, first seen first. PURE."""
    have = set(_pairs(app_manifest))
    out = []
    for m in lib_manifests:
        for t, r in _pairs(m):
            line = f"{t} {r}"
            if (t, r) not in have and line not in out:
                out.append(line)
    return out


def _expo(app_json):
    with open(app_json, encoding="utf-8") as f:
        return json.load(f)["expo"]


def _props(expo, name):
    for p in expo.get("plugins", []):
        if isinstance(p, list) and p[0] == name:
            return p[1]
    return {}


def want_texts_of(expo):
    """The purpose lines app.json asks for (docs/designs/R-716-permission-facts.md)."""
    picker = _props(expo, "expo-image-picker")
    speech = _props(expo, "expo-speech-recognition")
    location = _props(expo, "expo-location")
    want = {
        "NSCameraUsageDescription": picker.get("cameraPermission"),
        "NSPhotoLibraryUsageDescription": picker.get("photosPermission"),
        "NSMicrophoneUsageDescription": picker.get("microphonePermission"),
        "NSSpeechRecognitionUsageDescription": speech.get("speechRecognitionPermission"),
        "NSLocationWhenInUseUsageDescription": location.get("locationWhenInUsePermission"),
    }
    for k, v in (expo.get("ios", {}).get("infoPlist") or {}).items():
        if k.endswith("UsageDescription"):
            want[k] = v
    return {k: v for k, v in want.items() if v}


def hosts_of(expo):
    hosts = []
    for f in expo.get("android", {}).get("intentFilters", []):
        if f.get("autoVerify"):
            for d in f.get("data", []):
                if d.get("host") and d["host"] not in hosts:
                    hosts.append(d["host"])
    return hosts


def _load_plist(path):
    with open(path, "rb") as f:
        return plistlib.load(f)


def _lib_manifest_files(ios_dir):
    roots = [os.path.join(ios_dir, "Pods")]
    lock = os.path.join(ios_dir, "Podfile.lock")
    if os.path.exists(lock):
        with open(lock, encoding="utf-8") as f:
            for m in re.finditer(r':path:\s*"?([^"\n]+)"?', f.read()):
                roots.append(os.path.normpath(os.path.join(ios_dir, m.group(1).strip())))
    files = []
    for root in dict.fromkeys(roots):
        for p in glob.glob(os.path.join(root, "**", "*.xcprivacy"), recursive=True):
            p = os.path.realpath(p)
            # Not the app's own manifest, not a library's example app or tests.
            if re.search(r"[\\/](example|Example|tests?|Tests?|fixtures?)[\\/]", p):
                continue
            if p not in files:
                files.append(p)
    return files


def scan(ios_dir, app_json):
    expo = _expo(app_json)
    app_manifest = expo.get("ios", {}).get("privacyManifests") or {}
    libs = []
    union = {}
    for p in _lib_manifest_files(ios_dir):
        try:
            m = _load_plist(p)
        except Exception as e:  # a broken file is named, never skipped silently
            print(f"::warning::cannot read {p}: {e}")
            continue
        pairs = list(_pairs(m))
        if not pairs:
            continue
        libs.append(m)
        print(f"{os.path.relpath(p, ios_dir)}: " + ", ".join(f"{t.replace('NSPrivacyAccessedAPICategory', '')} {r}" for t, r in pairs))
        for t, r in pairs:
            union.setdefault(t, [])
            if r not in union[t]:
                union[t].append(r)
    print("\nUnion of required reasons across the libraries:")
    print(json.dumps([{"NSPrivacyAccessedAPIType": t, "NSPrivacyAccessedAPITypeReasons": sorted(r)} for t, r in sorted(union.items())], indent=2))
    miss = missing_reasons(app_manifest, libs)
    if miss:
        for m in miss:
            print(f"::error::app.json ios.privacyManifests lacks {m}")
        return 1
    print(f"ok: app.json declares every reason of {len(libs)} library manifests")
    return 0


def built(app_dir, app_json, ios_dir):
    expo = _expo(app_json)
    info = _load_plist(os.path.join(app_dir, "Info.plist"))
    ents = glob.glob(os.path.join(ios_dir, "*", "*.entitlements"))
    entitlements = _load_plist(ents[0]) if ents else {}
    has_manifest = os.path.exists(os.path.join(app_dir, "PrivacyInfo.xcprivacy"))
    # The background-audio remover goes in only once the R-720 rest alert is confirmed not to need it.
    plugin_names = [p[0] if isinstance(p, list) else p for p in expo.get("plugins", [])]
    audio_allowed = REMOVER not in plugin_names
    if audio_allowed:
        print("::notice::the background-audio remover is not listed yet, so 'audio' is allowed in this run")
    probs = built_problems(info, entitlements, has_manifest, want_texts_of(expo), hosts_of(expo), audio_allowed)
    print(f"MinimumOSVersion {info.get('MinimumOSVersion')}, ITSAppUsesNonExemptEncryption {info.get('ITSAppUsesNonExemptEncryption')}, "
          f"UIBackgroundModes {info.get('UIBackgroundModes')}, PrivacyInfo {'in the app' if has_manifest else 'MISSING'}")
    print(f"entitlements {os.path.basename(ents[0]) if ents else 'none'}: {entitlements.get(LINKS_KEY)}")
    for k in sorted(info):
        if k.endswith("UsageDescription"):
            print(f"{k}: {info[k]}")
    for p in probs:
        print(f"::error::{p}")
    if not probs:
        print("ok: the built app has every Apple basic")
    return 1 if probs else 0


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "scan":
        sys.exit(scan(sys.argv[2], sys.argv[3]))
    if len(sys.argv) == 5 and sys.argv[1] == "built":
        sys.exit(built(sys.argv[2], sys.argv[3], sys.argv[4]))
    print(__doc__)
    sys.exit(2)
