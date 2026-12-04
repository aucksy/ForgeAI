#!/usr/bin/env python3
"""R-887 (T-06, T-08): two rules for the admin-panel browser tests (apps/dashboard/e2e/*.mjs).

1. The clock has one door. page.clock is used only in support.mjs (fixClock, wait, clockTo, runClock, setClock):
   those wait for the page's own server reads to land before the clock jumps. A jump while a read is on its way
   left the panel's 60-second refresh unarmed and failed today-handled-uat.spec.mjs:137 by chance (CI run
   47206564886, 3 Dec 2026). Any other page.clock call fails here.
2. Scroll before you check (the browser twin of scripts/ci/flow_scroll_lint.py). The number of bare
   `toBeVisible(` / `toBeInViewport(` checks per file may only go down (apps/dashboard/e2e/scroll-baseline.json);
   new checks use see(locator) from support.mjs, which scrolls the thing into view first (parts that load only near
   the screen, R-540, never show otherwise). A line marked `// in-view` is allowed (pinned bars, a sheet that is open).

  python3 scripts/ci/e2e_lint.py            check (ci.yml)
  python3 scripts/ci/e2e_lint.py --write    rewrite the baseline to today's counts (only ever lower it by hand)

Tests: scripts/ci/test_e2e_lint.py.
"""
import glob
import json
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
E2E = os.path.join(ROOT, "apps", "dashboard", "e2e")
BASELINE = os.path.join(E2E, "scroll-baseline.json")
DOOR = "support.mjs"

CLOCK = re.compile(r"\.clock\s*\.\s*\w+\s*\(")
BARE = re.compile(r"\.(toBeVisible|toBeInViewport)\s*\(")
COMMENT = re.compile(r"^\s*(//|\*|/\*)")


def clock_problems(name, text):
    """Lines of one file that touch page.clock outside the door. PURE."""
    if name == DOOR:
        return []
    return [f"{name}:{i}: page.clock outside support.mjs; use fixClock / wait / clockTo / runClock / setClock"
            for i, line in enumerate(text.splitlines(), 1) if CLOCK.search(line) and not COMMENT.match(line)]


def bare_count(text):
    """Bare visible-checks in one file (comment lines and `// in-view` lines do not count). PURE."""
    return sum(len(BARE.findall(line)) for line in text.splitlines()
               if not COMMENT.match(line) and "// in-view" not in line)


def scroll_problems(counts, baseline):
    """Files with more bare checks than their baseline (a new file has 0). PURE."""
    return [f"{n}: {c} bare toBeVisible/toBeInViewport checks, baseline {baseline.get(n, 0)}: use see(locator) from "
            f"support.mjs (it scrolls first), or mark a line `// in-view` when it must be seen unscrolled"
            for n, c in sorted(counts.items()) if c > baseline.get(n, 0)]


def read_all():
    out = {}
    for p in sorted(glob.glob(os.path.join(E2E, "*.mjs"))):
        with open(p, encoding="utf-8") as fh:
            out[os.path.basename(p)] = fh.read()
    return out


def main(argv):
    files = read_all()
    counts = {n: bare_count(t) for n, t in files.items()}
    if "--write" in argv:
        with open(BASELINE, "w", encoding="utf-8", newline="\n") as fh:
            json.dump({n: c for n, c in sorted(counts.items()) if c}, fh, indent=1)
            fh.write("\n")
        print(f"baseline written: {sum(counts.values())} bare checks in {sum(1 for c in counts.values() if c)} files")
        return 0
    with open(BASELINE, encoding="utf-8") as fh:
        baseline = json.load(fh)
    problems = [p for n, t in files.items() for p in clock_problems(n, t)] + scroll_problems(counts, baseline)
    for p in problems:
        print(f"::error::{p}")
    lower = [n for n, c in counts.items() if c < baseline.get(n, 0)]
    if lower:
        print(f"::notice::fewer bare checks than the baseline in {', '.join(sorted(lower))}: lower "
              f"apps/dashboard/e2e/scroll-baseline.json (python3 scripts/ci/e2e_lint.py --write)")
    print(f"e2e lint: {len(files)} files, {sum(counts.values())} bare visible-checks "
          f"(baseline {sum(baseline.values())}), {len(problems)} problems")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
