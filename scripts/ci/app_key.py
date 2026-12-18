#!/usr/bin/env python3
"""One app key for both phones (R-1099 12a A3.1, 19 Dec 2026).

A phone run that changes no app file reuses the app built for the same key instead of building again. The key must
move whenever anything that builds that app moves, or a run would test a stale app. It is a hash of:
  - android: every tracked file that builds the app (ios_app_key.app_input: apps/mobile except qa/ and test/,
    packages/, the root package files, scripts/patch-native.js, the exercise-pictures action and its picture list)
    + the whole `build:` job of .github/workflows/qa-device.yml (from `  build:` up to `  device-qa:`, so the
    qaStandIns list is in it) + the image string ("$ImageOS $ImageVersion" and the first line of java -version);
  - ios: exactly today's ios_app_key.py key (that file and its callers stay unchanged).

Usage: app_key.py <android|ios> "<image string>"   prints the key
"""
from __future__ import annotations

import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_app_key import app_input, build_section, key_of  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = {"android": ROOT / ".github" / "workflows" / "qa-device.yml",
             "ios": ROOT / ".github" / "workflows" / "ios.yml"}


def android_section(workflow_text: str) -> str:
    """qa-device.yml's build job: from the line `  build:` up to (not including) the line `  device-qa:`."""
    lines = workflow_text.splitlines()
    start = next(i for i, l in enumerate(lines) if l.rstrip() == "  build:")
    end = next(i for i, l in enumerate(lines) if i > start and l.rstrip() == "  device-qa:")
    return "\n".join(lines[start:end])


def key_for(phone: str, files: dict[str, bytes], workflow_text: str, image: str) -> str:
    """The key of one phone's app. files: path -> bytes (anything; only app_input files count)."""
    if phone not in WORKFLOWS:
        raise ValueError(f"unknown phone {phone!r}: android or ios")
    mine = {p: b for p, b in files.items() if app_input(p)}
    section = android_section(workflow_text) if phone == "android" else build_section(workflow_text)
    return key_of(mine, section, image)


def tracked_files() -> dict[str, bytes]:
    """The same gathering as ios_app_key.py's main: every tracked app_input file on disk."""
    listed = subprocess.run(["git", "ls-files", "-z"], cwd=ROOT, capture_output=True).stdout.decode().split("\0")
    return {p: (ROOT / p).read_bytes() for p in listed if p and app_input(p) and (ROOT / p).is_file()}


def main(argv) -> int:
    if len(argv) < 2 or argv[1] not in WORKFLOWS:
        print("usage: app_key.py <android|ios> \"<image string>\"", file=sys.stderr)
        return 2
    phone, image = argv[1], (argv[2] if len(argv) > 2 else "")
    print(key_for(phone, tracked_files(), WORKFLOWS[phone].read_text(encoding="utf-8"), image))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
