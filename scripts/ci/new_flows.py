#!/usr/bin/env python3
"""The new or changed phone tests of this branch (R-1099 12a A4.6, task 4.10): they never get an automatic second try.

    python3 scripts/ci/new_flows.py --android   # space-joined parts that run an added or changed Android flow
    python3 scripts/ci/new_flows.py --ios       # space-joined stems of the added or changed iPhone flows

Changed = A or M in `git diff --name-status $(git merge-base origin/main HEAD) HEAD`. Android: the parts
(flows_to_check.part_map) of every added or changed apps/mobile/qa/*.yaml, plus the parts of the callers of a changed
sub-flow. iPhone: the stems of added or changed .maestro/ios/** flows and of the iPhone flows tryout_plan.py puts in
`ios_flows`. On main (merge base = HEAD) both print an empty line. A failure prints an empty line too (exit 0): the
step never stops a phone run; qa-device.yml's device-qa and ios.yml's wrapper read the line.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

QA_DIR = "apps/mobile/qa/"
IOS_DIR = ".maestro/ios/"


def git(cwd, *args) -> str:
    return subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def name_status(cwd=None) -> str:
    """`git diff --name-status <merge base>..HEAD`; empty on main or when no merge base is found."""
    base = git(cwd, "merge-base", "origin/main", "HEAD").strip()
    head = git(cwd, "rev-parse", "HEAD").strip()
    if not base or base == head:
        return ""
    return git(cwd, "diff", "--name-status", base, "HEAD")


def added_or_changed(ns: str, prefix: str) -> list[str]:
    """PURE. The A and M .yaml paths under `prefix` of name-status output."""
    out = set()
    for ln in ns.splitlines():
        bits = ln.split("\t")
        if len(bits) >= 2 and bits[0] in ("A", "M") and bits[-1].startswith(prefix) and bits[-1].endswith(".yaml"):
            out.add(bits[-1])
    return sorted(out)


def android_parts(ns: str, pmap: dict, callers_of) -> list[str]:
    """PURE but for callers_of. The parts that run an added or changed Android flow or a caller of a changed one."""
    names = {p.rsplit("/", 1)[1] for p in added_or_changed(ns, QA_DIR) if p.count("/") == 3}
    for n in list(names):
        names |= set(callers_of(n))
    parts: set[str] = set()
    for n in names:
        parts |= set(pmap.get(n) or ())
    return sorted(parts)


def ios_flows(ns: str, planned) -> list[str]:
    """PURE. Stems of the added or changed iPhone flows and of the planned ones (tryout_plan.py ios_flows)."""
    if not ns:
        return []
    return sorted({Path(p).stem for p in added_or_changed(ns, IOS_DIR)} | {Path(p).stem for p in planned or ()})


def planned_ios(root: str) -> list[str]:
    r = subprocess.run([sys.executable, os.path.join(HERE, "tryout_plan.py"), "--no-history"], cwd=root,
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    lines = [ln for ln in (r.stdout or "").splitlines() if ln.startswith("{")]
    return list(json.loads(lines[-1]).get("ios_flows") or []) if lines else []


def main(argv: list[str]) -> int:
    root = argv[argv.index("--root") + 1] if "--root" in argv else os.getcwd()
    try:
        ns = name_status(root)
        if "--android" in argv:
            if not ns:
                out = []
            else:
                import flows_to_check as F
                out = android_parts(ns, F.part_map(), F.callers_of)
        elif "--ios" in argv:
            out = ios_flows(ns, planned_ios(root) if ns else [])
        else:
            print("usage: new_flows.py --android | --ios", file=sys.stderr)
            return 2
    except Exception as e:  # noqa: BLE001 - never stop a phone run; the empty line keeps today's tries
        print(f"::warning::new_flows.py: {e}", file=sys.stderr)
        out = []
    print(" ".join(out))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
