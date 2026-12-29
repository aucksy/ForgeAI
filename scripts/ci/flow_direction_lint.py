#!/usr/bin/env python3
"""Phone-test scroll DIRECTION lint (R-994, fault family flow-scroll: TF-033, TF-070).

Why: sub-see.yaml looks DOWN and then UP, and an UP scroll stops as soon as its target shows. Either way the
page can be left with the thing it looked for (or the thing above it) at the TOP edge, even under Android's
status bar, which Maestro still counts as "in view". A downward centring after that (sub-find.yaml, or a
scrollUntilVisible with centerElement and no `direction: UP`) only centres what is BELOW the middle:
  - TF-070 (run 48696872058): sub-see found "Show my name on my gym's leaderboard" by looking up, so it sat at
    the top edge; the downward centring right after pushed its title off the top and the switch tap failed.
  - TF-033 (run 47705509835): after a sub-see, sub-find of the message box (ABOVE where the page sat) left it
    under the status bar; the tap hit Android's bar and the typing went nowhere.

Rule: after a two-way look (sub-see.yaml, sub-see-id.yaml) or any UP scroll, the next downward centring before
a tap or a page change must either centre UP (scrollUntilVisible direction: UP, centerElement: true) or say on
purpose that its target sits BELOW where the page now is, with a comment right above it:
    # below: <why, at least two words>

Existing flows are counted per file in scripts/ci/flow-direction-baseline.json (own file: it never trades counts
with the scroll lint's baseline). A count may only go DOWN; a new flow or a new unmarked centring fails.

Usage:
  flow_direction_lint.py            check (CI and the pre-push hook); exit 1 on a new finding
  flow_direction_lint.py --list     every finding with its line
  flow_direction_lint.py --update   write the current (lower or equal) counts into the baseline
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

import yaml

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
BASELINE = ROOT / "scripts" / "ci" / "flow-direction-baseline.json"

LOOKS = {"sub-see.yaml", "sub-see-id.yaml"}  # look down, then up: can leave the target at the top edge
DOWN_FINDS = {"sub-find.yaml", "xc-sub-find.yaml", "xj-sub-find.yaml"}  # centre downward first
# Commands that move to another page or change what is on it: what was looked at before no longer counts.
RESETS = {"tapOn", "doubleTapOn", "longPressOn", "back", "pressKey", "launchApp", "stopApp", "killApp", "clearState",
          "swipe", "scroll", "openLink", "hideKeyboard", "eraseText"}
BELOW = re.compile(r"^\s*#\s*below:\s*(.+)")


def _file_of(val) -> str:
    if isinstance(val, str):
        return Path(val).name
    if isinstance(val, dict) and isinstance(val.get("file"), str):
        return Path(val["file"]).name
    return ""


def _reasoned_below(lines: list[str], line_no: int) -> bool:
    """A '# below: <two words or more>' comment in the comment lines right above line_no (1-based)."""
    j = line_no - 2
    while j >= 0 and lines[j].strip().startswith("#"):
        m = BELOW.search(lines[j])
        if m and len(m.group(1).split()) >= 2:
            return True
        j -= 1
    return False


def findings_in(text: str, name: str = "flow.yaml") -> list[tuple[str, int, str]]:
    """PURE. [(file, line, what)] for every downward centring right after a two-way look, unmarked."""
    lines = text.splitlines()
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return []  # the parse lint owns broken files
    if not docs or not isinstance(docs[-1], yaml.SequenceNode):
        return []
    out = []
    state = {"look": None}

    def walk(seq):
        for item in seq.value:
            if not isinstance(item, yaml.MappingNode):
                if isinstance(item, yaml.ScalarNode) and item.value in RESETS:
                    state["look"] = None
                continue
            for k, v in item.value:
                cmd = k.value
                if isinstance(v, yaml.ScalarNode):
                    val = v.value
                elif cmd in ("runFlow", "scrollUntilVisible"):
                    try:
                        val = yaml.safe_load(yaml.serialize(v))
                    except yaml.YAMLError:
                        val = None
                else:
                    val = None
                line = item.start_mark.line + 1
                if cmd == "runFlow":
                    f = _file_of(val)
                    if f in LOOKS:
                        state["look"] = line
                    elif f in DOWN_FINDS:
                        if state["look"] and not _reasoned_below(lines, line):
                            out.append((name, line, f"{f} (downward centring) after the look on line {state['look']}"))
                        state["look"] = None
                    elif f:
                        state["look"] = None  # another sub-flow may move the page
                    if isinstance(v, yaml.MappingNode):
                        for kk, vv in v.value:
                            if kk.value == "commands" and isinstance(vv, yaml.SequenceNode):
                                walk(vv)
                elif cmd in ("repeat", "retry") and isinstance(v, yaml.MappingNode):
                    for kk, vv in v.value:
                        if kk.value == "commands" and isinstance(vv, yaml.SequenceNode):
                            walk(vv)
                elif cmd == "scrollUntilVisible" and isinstance(val, dict):
                    up = str(val.get("direction", "DOWN")).upper() == "UP"
                    if up:
                        state["look"] = line
                    elif val.get("centerElement") is True:
                        if state["look"] and not _reasoned_below(lines, line):
                            out.append((name, line, f"scrollUntilVisible centred DOWN after the look on line {state['look']}"))
                        state["look"] = None
                elif cmd in RESETS:
                    state["look"] = None

    walk(docs[-1])
    return out


def all_findings(argv=None) -> list[tuple[str, int, str]]:
    out = []
    for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv):
        out.extend(findings_in(p.read_text(encoding="utf-8", errors="replace"), p.name))
    return out


def counts(found) -> dict[str, int]:
    c: dict[str, int] = {}
    for f, _, _ in found:
        c[f] = c.get(f, 0) + 1
    return c


def over_baseline(now: dict[str, int], base: dict[str, int]) -> list[str]:
    """PURE. Files whose count went UP (a new file counts from 0)."""
    return sorted(f for f, n in now.items() if n > base.get(f, 0))


def main(argv: list[str]) -> int:
    found = all_findings(None if "--update" in argv else argv)
    now = counts(found)
    if "--list" in argv:
        for f, line, what in found:
            print(f"{f}:{line}: {what}")
        print(f"{len(found)} finding(s) in {len(now)} file(s)")
        return 0
    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.exists() else {}
    if "--update" in argv:
        # Only DOWN: a file keeps the lower of its old and new count; a file not in the baseline is never added.
        keep = {f: min(n, base[f]) for f, n in sorted(now.items()) if f in base} if base else dict(sorted(now.items()))
        BASELINE.write_text(json.dumps(keep, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        print(f"baseline: {sum(keep.values())} in {len(keep)} file(s)")
        return 0
    bad = over_baseline(now, base)
    if not bad:
        print(f"flow direction lint: ok ({len(found)} old finding(s) counted in the baseline, none new)")
        return 0
    print("Phone-test scroll direction lint (R-994, TF-033/TF-070): a downward centring right after a two-way look.")
    print("sub-see and UP scrolls can leave the page with the target at the top edge (or under the status bar);")
    print("a downward centring then pushes it off the top or leaves it there. Centre UP instead")
    print("(scrollUntilVisible direction: UP, centerElement: true), or, when the target really is BELOW, put")
    print("'# below: <why>' on the line above it.")
    for f, line, what in found:
        if f in bad:
            print(f"  {f}:{line}: {what}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
