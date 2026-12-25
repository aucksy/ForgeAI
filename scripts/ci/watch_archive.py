#!/usr/bin/env python3
"""R-1275: is the Apple Watch app really inside the iPhone app, and has nothing else changed? Runs on the Mac.

  archive <xcarchive> <app.json> --mode try|upload   before the export: both apps, their ids, version, platform, icon and
                                                     rights. A missing icon only warns in a try. The build numbers are read
                                                     by build_number.py.
  export <folder> [--summary FILE]                   after a try: what Apple signed, with the profile of each app
  why <folder>                                       after a red export: the lines of Xcode's own logs that name the
                                                     reason, with no address, no name and no token (this log is public)
Red = one ::error:: line for each fault. Plan: openspec/changes/apple-watch-first-test-build, design 3.
"""
import argparse
import glob
import json
import os
import plistlib
import re
import subprocess
import sys
import tempfile

APP_JSON = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                        "apps", "mobile", "app.json")
TEAM = "6LR22K4WZ9"
PHONE_ID = "com.mettleup.app"
WATCH_ID = "com.mettleup.app.watchkitapp"
# Written by the signing itself. They say nothing about what the app may do.
TECHNICAL = {"application-identifier", "com.apple.developer.team-identifier", "get-task-allow"}
# Apple's signing for TestFlight and the App Store adds this one to each app.
STORE_ONLY = {"beta-reports-active"}


def tool(*args):
    """What a Mac tool prints. ValueError when it fails."""
    done = subprocess.run(args, capture_output=True)
    if done.returncode:
        raise ValueError(f"{args[0]} cannot read {os.path.basename(args[-1])}: "
                         + done.stderr.decode("utf-8", "replace").strip()[:300])
    return done.stdout


def archive_problems(phone, watches, version, mode):
    """PURE. phone = {"info": Info.plist}, watches = the same with "car" (is Assets.car there) for each app in Watch/.
    -> (red lines, warnings)"""
    if len(watches) != 1:
        return [f"{len(watches)} apps in Watch/, must be 1"], []
    p, w = phone["info"], watches[0]["info"]
    checks = [
        ("iPhone app id", p.get("CFBundleIdentifier"), PHONE_ID),
        ("iPhone app key MettleUpWatchLink", p.get("MettleUpWatchLink"), True),
        ("iPhone app version", p.get("CFBundleShortVersionString"), version),
        ("iPhone app platform", p.get("DTPlatformName"), "iphoneos"),
        ("iPhone app health texts", [k for k in p if k.startswith("NSHealth")], []),
        ("Watch app id", w.get("CFBundleIdentifier"), WATCH_ID),
        ("Watch app companion id", w.get("WKCompanionAppBundleIdentifier"), PHONE_ID),
        ("Watch app key WKApplication", w.get("WKApplication"), True),
        ("Watch app version", w.get("CFBundleShortVersionString"), version),
        ("Watch app platform", w.get("DTPlatformName"), "watchos"),
        ("Watch app health texts", [k for k in w if k.startswith("NSHealth")], []),
        ("Watch app key WKBackgroundModes", w.get("WKBackgroundModes"), None),
    ]
    bad = [f"{name} is {got!r}, must be {want!r}" for name, got, want in checks if got != want]
    gone = [] if w.get("CFBundleIcons") or w.get("CFBundleIconName") else ["no icon name in Info.plist"]
    if not watches[0]["car"]:
        gone.append("no Assets.car")
    icon = [f"The Watch app has no icon: {', '.join(gone)} (`icon` in targets/watch/expo-target.config.js)"] if gone else []
    return (bad, icon) if mode == "try" else (bad + icon, [])


def has_push(app_json):
    """PURE. Does app.json ask for push of the real Apple service (F444)?"""
    return any(isinstance(p, list) and p[0] == "expo-notifications" and len(p) > 1 and p[1].get("mode") == "production"
               for p in app_json["expo"].get("plugins", []))


def rights_problems(phone, watch, app_json, not_counted=frozenset(TECHNICAL)):
    """PURE. The Watch app has no right; the iPhone app has exactly those of a normal build."""
    want = {"com.apple.developer.associated-domains": sorted(app_json["expo"]["ios"]["associatedDomains"]),
            "com.apple.developer.usernotifications.time-sensitive": True,
            "com.apple.developer.applesignin": ["Default"]}
    if has_push(app_json):
        want["aps-environment"] = "production"
    bad = []
    for name in sorted((set(phone) | set(want)) - not_counted):
        got = sorted(phone[name]) if isinstance(phone.get(name), list) else phone.get(name)
        if name not in want:
            bad.append(f"The iPhone app has {name}, which a normal build has not")
        elif name not in phone:
            bad.append(f"The iPhone app has not {name}, which a normal build has")
        elif got != want[name]:
            bad.append(f"The iPhone app has {name} = {got!r}, must be {want[name]!r}")
    return bad + [f"The Watch app has {name}, it must have no right" for name in sorted(set(watch) - not_counted)]


def export_problems(phone, watch, app_json):
    """PURE. phone and watch = {"rights": ..., "profile": the profile Apple put in, or None}."""
    bad = []
    for name, app, app_id in (("iPhone app", phone, PHONE_ID), ("Watch app", watch, WATCH_ID)):
        profile = app["profile"]
        if profile is None:
            bad.append(f"The {name} has no profile (embedded.mobileprovision)")
            continue
        got = (profile.get("Entitlements") or {}).get("application-identifier")
        if got != f"{TEAM}.{app_id}":
            bad.append(f"The profile of the {name} is for {got}, must be {TEAM}.{app_id}")
        if "ProvisionedDevices" in profile:
            bad.append(f"The profile of the {name} is for named devices (ProvisionedDevices), not for the App Store")
    return bad + rights_problems(phone["rights"], watch["rights"], app_json, TECHNICAL | STORE_ONLY)


def load(path):
    with open(path, "rb") as f:
        return plistlib.load(f)


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def one_app(folder):
    apps = glob.glob(os.path.join(glob.escape(folder), "*.app"))
    if len(apps) != 1:
        raise ValueError(f"{len(apps)} apps in {folder}, must be 1")
    return apps[0]


def rights_of(app):
    """The rights that are signed into the app. An app without any gives no text at all."""
    raw = tool("codesign", "-d", "--entitlements", "-", "--xml", app).strip()
    return plistlib.loads(raw) if raw else {}


def archive(path, app_json, mode):
    if "ApplicationProperties" not in load(os.path.join(path, "Info.plist")):
        return ["The archive has no ApplicationProperties, so it cannot be exported"], []
    phone = one_app(os.path.join(path, "Products", "Applications"))
    watches = glob.glob(os.path.join(glob.escape(phone), "Watch", "*.app"))
    bad, warn = archive_problems(
        {"info": load(os.path.join(phone, "Info.plist"))},
        [{"info": load(os.path.join(w, "Info.plist")), "car": os.path.isfile(os.path.join(w, "Assets.car"))}
         for w in watches], app_json["expo"]["version"], mode)
    if len(watches) == 1:
        rights = [rights_of(phone), rights_of(watches[0])]
        for name, has in zip(("iPhone app", "Watch app"), rights):
            print(f"{name} rights: {json.dumps(has, sort_keys=True, default=str)}")
        bad += rights_problems(*rights, app_json)
    return bad, warn


def signed(app):
    """What Apple signed: (for export_problems, the line for the log)."""
    info, rights = load(os.path.join(app, "Info.plist")), rights_of(app)
    file = os.path.join(app, "embedded.mobileprovision")
    profile = plistlib.loads(tool("security", "cms", "-D", "-i", file)) if os.path.isfile(file) else None
    line = (f"{info.get('CFBundleIdentifier')} {info.get('CFBundleShortVersionString')} ({info.get('CFBundleVersion')}); "
            f"profile {(profile or {}).get('Name', 'none')}, ends {str((profile or {}).get('ExpirationDate', '-'))[:10]}; "
            f"rights: {', '.join(sorted(rights)) or 'none'}")
    return {"rights": rights, "profile": profile}, line


def export(folder, app_json, summary):
    files = glob.glob(os.path.join(glob.escape(folder), "*.ipa"))
    if len(files) != 1:
        return [f"{len(files)} files *.ipa in {folder}, must be 1"]
    out = tempfile.mkdtemp()
    tool("unzip", "-q", files[0], "-d", out)
    phone = one_app(os.path.join(out, "Payload"))
    both = [signed(phone), signed(one_app(os.path.join(phone, "Watch")))]
    for _, line in both:
        print(line)
    if summary:
        with open(summary, "a", encoding="utf-8") as f:
            f.write("**What Apple signed**\n\n" + "".join(f"- {line}\n" for _, line in both))
    return export_problems(both[0][0], both[1][0], app_json)


# The words "The data couldn't be read" of the export hide the reason. Xcode writes it into *.xcdistributionlogs (R-1275).
REASON = re.compile(r"error|exception|fail|unable|denied|invalid|missing|not (found|allowed|permitted)|ipatool|no profile|status code", re.I)
SECRET = (
    (re.compile(r"[\w.+%-]+(?:@|%40)[\w.-]*"), "(email)"),
    (re.compile(r"eyJ[\w-]{8,}[\w.-]*"), "(token)"),
    (re.compile(r"-----BEGIN.*"), "(key)"),
    (re.compile(r"[A-Za-z0-9+/=]{80,}"), "(data)"),
    (re.compile(r"((?:Apple|iPhone|iOS|Mac|Cloud Managed)[\w ]*(?:Distribution|Development|Developer)[\w ]*: ?)[^(\"\n]+"), r"\1(name) "),
    (re.compile(r"((?:first|last|full|team|developer|company|holder)_?name\"?\s*[:=]+>?\s*)[^,;}\n]+", re.I), r"\1(name)"),
)


def clean(line):
    """PURE. One line of a log with no address, name, token or long data, 400 characters at most."""
    for find, put in SECRET:
        line = find.sub(put, line)
    return line.strip()[:400]


def reasons(text, most=40):
    """PURE. The lines that can name a reason, each one time, the last `most` of them."""
    seen = []
    for line in text.splitlines():
        if REASON.search(line):
            line = clean(line)
            if line and line not in seen:
                seen.append(line)
    return seen[-most:]


def why(folder):
    """Prints the reasons of the newest *.xcdistributionlogs in the folder. Never red: the export is red already."""
    found = sorted(glob.glob(os.path.join(folder, "*.xcdistributionlogs")), key=os.path.getmtime)
    if not found:
        print("No log of Xcode is there.")
        return 0
    for name in sorted(os.listdir(found[-1])):
        path = os.path.join(found[-1], name)
        if not os.path.isfile(path):
            continue
        with open(path, encoding="utf-8", errors="replace") as f:
            lines = reasons(f.read())
        print(f"--- {name}: {len(lines)} lines")
        for line in lines:
            print("  " + line)
    return 0


def main(argv):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="what", required=True)
    a = sub.add_parser("archive")
    a.add_argument("path")
    a.add_argument("app_json")
    a.add_argument("--mode", choices=("try", "upload"), required=True)
    e = sub.add_parser("export")
    e.add_argument("path")
    e.add_argument("--summary")
    w = sub.add_parser("why")
    w.add_argument("path")
    a = ap.parse_args(argv)
    if a.what == "why":
        return why(a.path)
    warn = []
    try:
        if a.what == "archive":
            bad, warn = archive(a.path, load_json(a.app_json), a.mode)
        else:
            bad = export(a.path, load_json(APP_JSON), a.summary)
    except (ValueError, OSError) as err:
        bad = [str(err)]
    for line in warn:
        print(f"::warning::{line}")
    for line in bad:
        print(f"::error::{line}")
    if not bad:
        print("The Apple Watch app is in the archive." if a.what == "archive" else "Apple signed both apps.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
