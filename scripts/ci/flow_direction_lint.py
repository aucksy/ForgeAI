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

Second rule (R-1422, TF-615, run 52747964657; the same fault before in run 47123191486 and in TF-033): a gym with a shop opens
its Gym tab on "Shop". After a tap on "^Gym$", a flow that looks for a thing of the part "My gym" (MY_GYM below) must first tap
"My gym" (or run sub-my-gym.yaml), or say on purpose that its gym has no shop, with a comment right above the look:
    # no-shop: <why, at least two words>
There is no baseline for this rule: every flow keeps it.

Third rule (TF-632, run 52861868741; the same fault before in TF-591): a switch carries the same words as the title of its row,
and it stands in the middle of the row. In a tall row at a large display size the title shows while the switch is below the edge.
So after a look that stops at the title (sub-see.yaml, or a scrollUntilVisible of the words that is not centred or goes UP), a
step on the switch (the same words with `checked` or `index: 1`) fails, or, worse, "not checked" passes for a switch that nobody
saw. Bring the switch in view first: sub-find.yaml (title in the middle) and assertVisible with index: 1, or a
scrollUntilVisible of the words with checked: true. When the words stand on the control itself (a tick box), say so:
    # same-thing: <why, at least two words>
Old flows are counted per file in scripts/ci/flow-switch-baseline.json, with the same "only DOWN" rule.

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

SWITCH_BASELINE = ROOT / "scripts" / "ci" / "flow-switch-baseline.json"

LOOKS = {"sub-see.yaml", "sub-see-id.yaml"}  # look down, then up: can leave the target at the top edge
DOWN_FINDS = {"sub-find.yaml", "xc-sub-find.yaml", "xj-sub-find.yaml"}  # centre downward first
# Commands that move to another page or change what is on it: what was looked at before no longer counts.
RESETS = {"tapOn", "doubleTapOn", "longPressOn", "back", "pressKey", "launchApp", "stopApp", "killApp", "clearState",
          "swipe", "scroll", "openLink", "hideKeyboard", "eraseText"}
BELOW = re.compile(r"^\s*#\s*below:\s*(.+)")
SAME_THING = re.compile(r"^\s*#\s*same-thing:\s*(.+)")
NO_SHOP = re.compile(r"^\s*#\s*no-shop:\s*(.+)")
# Words that stand ONLY in the part "My gym" of the Gym tab (apps/mobile/src/shop/ShopScreen.tsx, offerWords.ts).
MY_GYM = re.compile(r"My membership|Join the offer|Leave the offer|get .* extra days?|of .* workouts?\$|^\W*Check in(\W*$|\(, Scan)|^gym-check-in$")


def _file_of(val) -> str:
    if isinstance(val, str):
        return Path(val).name
    if isinstance(val, dict) and isinstance(val.get("file"), str):
        return Path(val["file"]).name
    return ""


def _reasoned_below(lines: list[str], line_no: int, mark=BELOW) -> bool:
    """A '# below: <two words or more>' comment (or another mark) in the comment lines right above line_no (1-based)."""
    j = line_no - 2
    while j >= 0 and lines[j].strip().startswith("#"):
        m = mark.search(lines[j])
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


def _texts(val) -> list[str]:
    """The texts and ids that one command looks for (a tap, a wait, a scroll, or FIND of a sub-flow)."""
    if isinstance(val, str):
        return [val]
    if not isinstance(val, dict):
        return []
    return [t for k in ("text", "id", "visible", "element", "env", "FIND") if k in val for t in _texts(val[k])]


def my_gym_findings(text: str, name: str = "flow.yaml") -> list[tuple[str, int, str]]:
    """PURE. [(file, line, what)] for a look at a thing of "My gym" while the Gym tab may still stand on "Shop" (TF-615)."""
    lines = text.splitlines()
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return []
    if not docs or not isinstance(docs[-1], yaml.SequenceNode):
        return []
    out = []
    state = {"gym": None, "fresh": None}

    def walk(seq):
        for item in seq.value:
            if not isinstance(item, yaml.MappingNode):
                continue
            line = item.start_mark.line + 1
            for k, v in item.value:
                try:
                    val = yaml.safe_load(yaml.serialize(v))
                except yaml.YAMLError:
                    continue
                cmd, texts = k.value, _texts(val)
                if cmd in ("tapOn", "extendedWaitUntil", "assertVisible", "scrollUntilVisible", "runFlow"):
                    # TF-664: the parts of "My gym" come one by one; a late one pushes a card at the bottom edge out of view.
                    if state["fresh"] and _file_of(val) == "sub-see.yaml":
                        out.append((name, line, f"sub-see.yaml as the first look after sub-my-gym.yaml on line {state['fresh']}: "
                                                "use sub-find.yaml (centred), a late part pushes the card down (TF-664)"))
                    state["fresh"] = line if _file_of(val) == "sub-my-gym.yaml" else None
                    if _file_of(val) == "sub-my-gym.yaml":
                        state["gym"] = None
                    elif cmd == "tapOn" and any(t.strip("^$") == "Gym" for t in texts):
                        state["gym"] = line
                    elif cmd == "tapOn" and any(t.strip("^$") in ("My gym", "Shop", "Ranking", "Workout", "Profile") for t in texts):
                        state["gym"] = None
                    elif state["gym"] and any(MY_GYM.search(t) for t in texts):
                        if not _reasoned_below(lines, line, NO_SHOP):
                            out.append((name, line, f"looks for a thing of \"My gym\" after the tap on Gym on line {state['gym']}"))
                        state["gym"] = None  # one finding, or one mark, for each visit of the tab
                if cmd in ("runFlow", "repeat", "retry") and isinstance(v, yaml.MappingNode):
                    for kk, vv in v.value:
                        if kk.value == "commands" and isinstance(vv, yaml.SequenceNode):
                            walk(vv)

    walk(docs[-1])
    return out


def _plain(node):
    """A YAML node as text, dict or list (quick: no second pass of the YAML reader)."""
    if isinstance(node, yaml.MappingNode):
        return {k.value: _plain(v) for k, v in node.value}
    if isinstance(node, yaml.SequenceNode):
        return [_plain(v) for v in node.value]
    return node.value


def _switch_words(val) -> list[str]:
    """The words of a step on a switch: a selector with a text and `checked`, or with an index of 1 or more."""
    if not isinstance(val, dict):
        return []
    out = []
    if isinstance(val.get("text"), str) and ("checked" in val or str(val.get("index", 0)) not in ("0", "None")):
        out.append(val["text"])
    for k in ("visible", "notVisible", "element", "when"):
        out.extend(_switch_words(val.get(k)))
    return out


def switch_findings(text: str, name: str = "flow.yaml") -> list[tuple[str, int, str]]:
    """PURE. [(file, line, what)] for a step on a switch after a look that stopped at the title of its row (TF-632)."""
    if not re.search(r"\b(checked|index):", text):
        return []  # no step on a switch in this flow
    lines = text.splitlines()
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return []
    if not docs or not isinstance(docs[-1], yaml.SequenceNode):
        return []
    out = []
    state = {"words": None, "look": 0}

    def walk(seq):
        for item in seq.value:
            if not isinstance(item, yaml.MappingNode):
                if isinstance(item, yaml.ScalarNode) and item.value in RESETS:
                    state["words"] = None
                continue
            line = item.start_mark.line + 1
            for k, v in item.value:
                cmd, val = k.value, _plain(v)
                if cmd == "scrollUntilVisible" and isinstance(val, dict):
                    title_only = isinstance(val.get("element"), str) and (
                        str(val.get("direction", "DOWN")).upper() == "UP" or val.get("centerElement") != "true")
                    state["words"], state["look"] = (val["element"] if title_only else None), line
                    continue
                if state["words"] and state["words"] in _switch_words(val):
                    if not _reasoned_below(lines, line, SAME_THING):
                        out.append((name, line, f"{cmd} on the switch of '{state['words']}' after the look at its title on line {state['look']}"))
                    state["words"] = None  # one finding for each look
                f = _file_of(val) if cmd == "runFlow" else ""
                if f == "sub-see.yaml":
                    state["words"], state["look"] = (val.get("env") or {}).get("FIND") if isinstance(val, dict) else None, line
                elif f or cmd in RESETS:
                    state["words"] = None
                if cmd in ("runFlow", "repeat", "retry") and isinstance(v, yaml.MappingNode):
                    for kk, vv in v.value:
                        if kk.value == "commands" and isinstance(vv, yaml.SequenceNode):
                            walk(vv)

    walk(docs[-1])
    return out


def all_switch_findings(argv=None) -> list[tuple[str, int, str]]:
    out = []
    for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv):
        out.extend(switch_findings(p.read_text(encoding="utf-8", errors="replace"), p.name))
    return out


def _lower(now: dict[str, int], path: Path) -> dict[str, int]:
    """Only DOWN: a file keeps the lower of its old and new count; a file not in the baseline is never added."""
    base = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    return {f: min(n, base[f]) for f, n in sorted(now.items()) if f in base} if base else dict(sorted(now.items()))


def all_my_gym_findings(argv=None) -> list[tuple[str, int, str]]:
    out = []
    for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv):
        out.extend(my_gym_findings(p.read_text(encoding="utf-8", errors="replace"), p.name))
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
        for f, line, what in found + all_switch_findings(argv):
            print(f"{f}:{line}: {what}")
        print(f"{len(found)} finding(s) in {len(now)} file(s)")
        return 0
    shop = [] if "--update" in argv else all_my_gym_findings(argv)
    if shop:
        print("Phone-test Gym tab lint (TF-615): a gym with a shop opens its Gym tab on \"Shop\". Run sub-my-gym.yaml (or tap")
        print("\"My gym\") first, or put '# no-shop: <why>' on the line above the look.")
        for f, line, what in shop:
            print(f"  {f}:{line}: {what}")
    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.exists() else {}
    if "--update" in argv:
        switches = _lower(counts(all_switch_findings()), SWITCH_BASELINE)
        SWITCH_BASELINE.write_text(json.dumps(switches, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        keep = _lower(now, BASELINE)
        BASELINE.write_text(json.dumps(keep, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        print(f"baseline: {sum(keep.values())} in {len(keep)} file(s)")
        return 0
    switch = all_switch_findings(argv)
    old = json.loads(SWITCH_BASELINE.read_text(encoding="utf-8")) if SWITCH_BASELINE.exists() else {}
    bad_switch = over_baseline(counts(switch), old)
    if bad_switch:
        print("Phone-test switch lint (TF-591, TF-632): the look stopped at the title of the row, and the switch can be below the edge.")
        print("Use sub-find.yaml and then assertVisible with index: 1, or a scrollUntilVisible of the words with checked: true.")
        print("When the words stand on the control itself, put '# same-thing: <why>' on the line above the step.")
        for f, line, what in switch:
            if f in bad_switch:
                print(f"  {f}:{line}: {what}")
    bad = over_baseline(now, base)
    if not bad and (shop or bad_switch):
        return 1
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
