#!/usr/bin/env python3
"""R-1275: every iPhone upload has the run number of ios-release.yml as its build number.

Expo writes a plain "1" into the app's Info.plist, so the number given to xcodebuild never arrived, and Apple refuses a
second build of the same version.
  write <ios folder> <N>   sets CFBundleVersion in each Info.plist that the one project of that folder names
  read  <xcarchive> <N>    every app and extension in the archive must have N, else red, before anything is sent
Plan: openspec/changes/apple-watch-first-test-build, design 2a.
"""
import glob
import os
import plistlib
import posixpath
import re
import sys

KEY = "CFBundleVersion"
# Not GENERATE_INFOPLIST_FILE. A setting for one system stands as "INFOPLIST_FILE[sdk=...]" = ...;
NAMED = re.compile(r'(?<![A-Z_])INFOPLIST_FILE(?:\[[^\]]*\]")?\s*=\s*(?:"([^"]*)"|([^;"]*));')
ROOT = re.compile(r"^\$(?:\((?:SRCROOT|PROJECT_DIR)\)|\{(?:SRCROOT|PROJECT_DIR)\})/")


def plists_of(project_text):
    """PURE. The project file -> each different Info.plist it names, from the ios folder on. ValueError for a path with
    another variable in it."""
    found = []
    for quoted, plain in NAMED.findall(project_text):
        path = ROOT.sub("", (quoted or plain).strip())
        if "$" in path:
            raise ValueError(f"the path {path} has a variable that this step does not know")
        if path and posixpath.normpath(path) not in found:
            found.append(posixpath.normpath(path))
    return found


def with_number(plist, n):
    """PURE. The same keys in the same order, with the build number n."""
    return {**plist, KEY: str(n)}


def wrong(found, n):
    """PURE. {file: its number or None} -> one line for each file with another number."""
    return [f"{name}: build number {number or 'none'} found, {n} wanted"
            for name, number in found.items() if number != str(n)]


def load(path):
    with open(path, "rb") as f:
        raw = f.read()
    try:
        plist = plistlib.loads(raw)
    except Exception as e:  # plistlib has no one kind of error for a broken file
        raise ValueError(f"{path} is no readable Info.plist: {e}")
    return plist, plistlib.FMT_BINARY if raw.startswith(b"bplist") else plistlib.FMT_XML


def write(ios, n):
    projects = glob.glob(os.path.join(glob.escape(ios), "*.xcodeproj", "project.pbxproj"))
    if len(projects) != 1:
        raise ValueError(f"{len(projects)} projects (*.xcodeproj) in {ios}, must be 1")
    with open(projects[0], encoding="utf-8") as f:
        names = plists_of(f.read())
    if not names:
        raise ValueError(f"No Info.plist is named in {os.path.basename(os.path.dirname(projects[0]))}")
    gone = [name for name in names if not os.path.isfile(os.path.join(ios, name))]
    if gone:
        raise ValueError(f"the project names a file that is not there: {', '.join(gone)}")
    for name in names:
        path = os.path.join(ios, name)
        plist, kind = load(path)
        with open(path, "wb") as f:
            plistlib.dump(with_number(plist, n), f, fmt=kind, sort_keys=False)
        now = load(path)[0].get(KEY)
        if now != n:
            raise ValueError(wrong({name: now}, n)[0])
        print(f"{name}: {plist.get(KEY, 'none')} -> {now}")


def read(archive, n):
    apps = os.path.join(archive, "Products", "Applications")
    found, plists = {}, 0
    for folder, _, files in sorted(os.walk(apps)):
        if not folder.endswith((".app", ".appex")):
            continue
        path = os.path.join(folder, "Info.plist")
        there = "Info.plist" in files
        plists += there
        found[os.path.relpath(path, apps).replace(os.sep, "/")] = load(path)[0].get(KEY) if there else None
    if not plists:
        raise ValueError(f"No Info.plist found in {archive}")
    bad = wrong(found, n)
    for name in found:
        print(f"{name}: {found[name]}")
    for line in bad:
        print(f"::error::{line}")
    return 1 if bad else 0


def main(argv):
    if len(argv) != 3 or argv[0] not in ("write", "read"):
        print("::error::use: build_number.py write <ios folder> <N> | read <xcarchive> <N>")
        return 1
    what, folder, n = argv
    try:
        if not re.fullmatch(r"[1-9][0-9]*", n) or n == "1":
            raise ValueError(f"the build number must be a whole number over 1, not {n!r}")
        return (write if what == "write" else read)(folder, n) or 0
    except (ValueError, OSError) as e:
        print(f"::error::{e}")
        return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
