#!/usr/bin/env python3
"""Who owns an iPhone crash report: our app, or Apple's test tool that runs inside our app's process (TF-334).

Maestro drives the iPhone through Apple's XCTest. That tool loads its own library (XCTAutomationSupport) into our app,
so a crash of the tool leaves a report named MettleUp-<time>.ips. In run 51723592944 the crashing thread held only
"-[XCTAutomationSession initWithAccessibilityFramework:dataSource:]" and Apple's thread library, and the check said
"MettleUp crashed".

The tool owns a crash only when all of this is true; every other report, and one that cannot be read, is OUR crash:
  - no step of the crashing thread is in our app or in a library inside it;
  - the first step that is not a plain system library (SYSTEM below) is in a test-tool library (TOOL below).

    python3 scripts/ci/ios_crash_owner.py <report>              prints the tool's library, or nothing (our crash)
    python3 scripts/ci/ios_crash_owner.py --app-only <report>.. prints the reports that are our crash, one a line
"""
from __future__ import annotations

import json
import re
import sys

TOOL = re.compile(r"^(?:XCT\w*|XCUI\w*|Testing)$")
# Libraries any code passes through on its way down; they do not say whose code it was.
SYSTEM = re.compile(r"^(?:libdispatch|libobjc|libsystem_\w+|libc\+\+|libc\+\+abi|libswift\w*|CoreFoundation|Foundation)\b")


def tool_library(text: str) -> str | None:
    """PURE. The test-tool library that crashed, by the text of an .ips report; None = our app's crash."""
    try:
        body = json.loads(text.split("\n", 1)[1])
        images = body["usedImages"]
        app = body.get("procName") or "MettleUp"
        stacks = [body["threads"][body["faultingThread"]]["frames"]]
        if body.get("lastExceptionBacktrace"):  # an error that was thrown: its own steps count too
            stacks.append(body["lastExceptionBacktrace"])
        owner = None
        for frames in stacks:
            libs = [images[f["imageIndex"]] for f in frames]
            if any(i.get("name") == app or ".app/" in (i.get("path") or "") for i in libs):
                return None
            first = next((i.get("name") or "?" for i in libs if not SYSTEM.match(i.get("name") or "?")), "")
            if TOOL.match(first):
                owner = owner or first
            elif first or len(stacks) == 1:
                return None
        return owner
    except (IndexError, KeyError, TypeError, ValueError, AttributeError):
        return None


def read(path: str) -> str:
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def main(argv: list[str]) -> int:
    args = argv[1:]
    if args[:1] == ["--app-only"]:
        for p in args[1:]:
            if not tool_library(read(p)):
                print(p)
        return 0
    if len(args) != 1:
        print(__doc__, file=sys.stderr)
        return 2
    lib = tool_library(read(args[0]))
    if lib:
        print(lib)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
