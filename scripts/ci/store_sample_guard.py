"""R-902: the App Store pictures' sample switch (EXPO_PUBLIC_STORE_SAMPLE) lives ONLY in the iPhone simulator test build.

apps/mobile/src/tracker/services/storeSample.ts reads a sample Hevy file instead of opening the file picker when the
bundled flag is '1'. Only .github/workflows/ios.yml's "Build for the iPhone simulator" step may set it. This check
fails when any other workflow (the TestFlight/App Store upload ios-release.yml, the Android releases), the app config
(app.json, app.config.*, eas.json) or an .env file names it, or when the current environment has it set (the release
workflow runs this before it builds). Seconds; no network.

Usage: store_sample_guard.py [ROOT]   exit 0 = clean, 1 = the flag can reach a non-test build
"""
from __future__ import annotations

import os
import sys
from pathlib import Path

FLAG = "EXPO_PUBLIC_STORE_SAMPLE"
ALLOWED_WORKFLOW = "ios.yml"
ALLOWED_STEP = "- name: Build for the iPhone simulator"
# R-902 (7 Dec 2026): the store upload pins the switch OFF in its job env, so the release check can read the off line
# (switch_proof) and nothing in the runner can turn it on. Only this exact line, only in ios-release.yml.
RELEASE_WORKFLOW = "ios-release.yml"
RELEASE_OFF_LINE = f"{FLAG}: ''"


def allowed_step_lines(text: str) -> set[int]:
    """Line numbers (0-based) of ios.yml's simulator build step."""
    lines = text.splitlines()
    out: set[int] = set()
    inside = False
    indent = None
    for i, line in enumerate(lines):
        stripped = line.lstrip()
        if stripped.startswith("- name:"):
            ind = len(line) - len(stripped)
            if stripped.startswith(ALLOWED_STEP):
                inside, indent = True, ind
            elif inside and ind <= (indent or 0):
                inside = False
        if inside:
            out.add(i)
    return out


def problems(root: Path) -> list[str]:
    found: list[str] = []
    wf = root / ".github" / "workflows"
    for p in sorted(wf.glob("*.y*ml")):
        text = p.read_text(encoding="utf-8", errors="replace")
        ok = allowed_step_lines(text) if p.name == ALLOWED_WORKFLOW else set()
        for i, line in enumerate(text.splitlines()):
            if FLAG not in line or line.lstrip().startswith("#"):
                continue
            if p.name == RELEASE_WORKFLOW and line.strip() == RELEASE_OFF_LINE:
                continue
            if i not in ok:
                found.append(f"{p.relative_to(root).as_posix()}:{i + 1}: {FLAG} outside the simulator test build step")
    mobile = root / "apps" / "mobile"
    configs = [mobile / "app.json", mobile / "eas.json", *mobile.glob("app.config.*"), *mobile.glob(".env*"), *root.glob(".env*")]
    for p in configs:
        if p.is_file() and FLAG in p.read_text(encoding="utf-8", errors="replace"):
            found.append(f"{p.relative_to(root).as_posix()}: {FLAG} in the app's own config (would reach store builds)")
    if os.environ.get(FLAG):
        found.append(f"{FLAG} is set in this environment")
    return found


def main(argv: list[str]) -> int:
    root = Path(argv[1]).resolve() if len(argv) > 1 else Path(__file__).resolve().parents[2]
    bad = problems(root)
    for b in bad:
        print(f"::error::{b}")
    if not bad:
        print(f"{FLAG}: only in ios.yml's simulator test build step")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
