#!/usr/bin/env python3
"""The iPhone trial switches, from ONE table (R-1099 12a A3.1, 19 Dec 2026).

Some iPhone trials need a test build with one more stand-in (ios-r950 and ios-r1014: 'memberPlan'). The rule used to
live twice in ios.yml (the app key line and the stand-in list line), so a third trial could update one and miss the
other. Now the table is ios.yml's top-level env TRIAL_SWITCHES ("<trial>:<switch> ..."), and both lines read this
script.

Usage: ios_switches.py "<ONLY>"   prints the switches of the named trials (sorted, unique, joined by ","), or nothing.
ONLY is split on commas and spaces. Without the TRIAL_SWITCHES env (a laptop run) the table is read from ios.yml.
"""
from __future__ import annotations

import os
import re
import sys
from pathlib import Path

IOS = Path(__file__).resolve().parents[2] / ".github" / "workflows" / "ios.yml"


def table_of_ios_yml() -> str:
    m = re.search(r'(?m)^  TRIAL_SWITCHES:\s*"([^"]*)"', IOS.read_text(encoding="utf-8"))
    return m.group(1) if m else ""


def switches(only: str, table: str | None = None) -> str:
    if table is None:
        table = os.environ.get("TRIAL_SWITCHES")
        if table is None:
            table = table_of_ios_yml()
    names = {n for n in re.split(r"[,\s]+", only or "") if n}
    out = set()
    for pair in table.split():
        trial, _, switch = pair.partition(":")
        if trial in names and switch:
            out.add(switch)
    return ",".join(sorted(out))


def main(argv) -> int:
    sw = switches(argv[1] if len(argv) > 1 else "")
    if sw:
        print(sw)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
