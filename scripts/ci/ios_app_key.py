#!/usr/bin/env python3
"""The iPhone app's cache key (R-874, 3 Dec 2026).

ios.yml keeps the built simulator app in the Actions cache so a trial run (`only=...`) that changes no app
file skips the ~40-minute build. The key must move whenever anything that builds the app moves, or a trial
would test a stale app. It is a hash of:
  - every tracked file that builds the app (app_input below: apps/mobile except qa/ and test/, packages/,
    the root package files and their postinstall script, the exercise-pictures action and its picture list);
  - the build steps of ios.yml itself (from "Set up Node" up to "Boot an iPhone simulator");
  - the runner image and Xcode version (given on the command line).

Usage: ios_app_key.py "<runner image and xcode version>"   prints the key
"""
from __future__ import annotations

import hashlib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOW = ROOT / ".github" / "workflows" / "ios.yml"


def app_input(path: str) -> bool:
    p = path.replace("\\", "/")
    if p.startswith("apps/mobile/"):
        return not p.startswith(("apps/mobile/qa/", "apps/mobile/test/"))
    # The root postinstall (scripts/patch-native.js) rewrites library code before the build; the picture list
    # decides which exercise pictures go into the app (G5 review, 3 Dec 2026).
    return p in ("package.json", "package-lock.json", "scripts/patch-native.js",
                 "docs/exercise-library/repdb-match.json") or p.startswith(
        ("packages/", ".github/actions/exercise-pictures/"))


def build_section(workflow_text: str) -> str:
    """The workflow lines that build the app: from the Node step up to the simulator boot."""
    lines = workflow_text.splitlines()
    start = next(i for i, l in enumerate(lines) if l.strip() == "- name: Set up Node")
    end = next(i for i, l in enumerate(lines) if l.strip() == "- name: Boot an iPhone simulator")
    return "\n".join(lines[start:end])


def key_of(files: dict[str, bytes], workflow_section: str, image: str) -> str:
    h = hashlib.sha256()
    for p in sorted(files):
        h.update(p.encode() + b"\0" + hashlib.sha256(files[p]).digest())
    h.update(b"\0wf\0" + workflow_section.encode())
    h.update(b"\0img\0" + image.encode())
    return h.hexdigest()[:40]


def main(argv) -> int:
    image = argv[1] if len(argv) > 1 else ""
    listed = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True).stdout.decode().split("\0")
    files = {p: (ROOT / p).read_bytes() for p in listed if p and app_input(p) and (ROOT / p).is_file()}
    print(key_of(files, build_section(WORKFLOW.read_text(encoding="utf-8")), image))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
