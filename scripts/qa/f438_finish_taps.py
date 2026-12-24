#!/usr/bin/env python3
"""F438 part B, task 5.1 (design D8): the Finish sheet's own button may now read "Just finish".

With the save choice the sheet shows "Save as routine and finish" and "Just finish" (testID finish-save) instead of
"Finish workout". Every flow that taps the SHEET's "Finish workout" by its words must accept "Just finish" too, so it
keeps finishing the same way and saves no routine. The tap that OPENS the sheet (the button under the cards) stays.

A sheet tap is a `tapOn` whose text is "Finish workout" (or "^Finish workout$") and that
  - has `above:` with "Keep going", or
  - comes after an `extendedWaitUntil` for 'Finish workout\\?' in the same file, before any other tapOn.
It becomes "Finish workout|Just finish" (or "^(Finish workout|Just finish)$"). A tap by `id: "finish-save"` stays.

After "Just finish" with no routines of the member's own, the summary shows the "Will you do these exercises again?"
card, which may push "Done" down. A `tapOn` of "Done" (or id finish-done) right after the summary was waited for
("Workout complete", before any other tapOn) gets a `scrollUntilVisible` for the same element first, unless one is
already there.

Usage (from the repo root):
  python scripts/qa/f438_finish_taps.py           change the flows (once) and list what changed
  python scripts/qa/f438_finish_taps.py --check   exit 1 when a sheet tap or a summary Done tap is left unchanged
Stdlib only.
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
FLOW_DIRS = (ROOT / "apps" / "mobile" / "qa", ROOT / ".maestro")

FINISH_TEXTS = {"Finish workout": "Finish workout|Just finish", "^Finish workout$": "^(Finish workout|Just finish)$"}
NEW_TEXTS = set(FINISH_TEXTS.values())

ITEM = re.compile(r"^(\s*)- (\w+)(?::\s*(.*))?$")
SHEET_WAIT = re.compile(r"Finish workout\\\\?\?")
SUMMARY_WAIT = re.compile(r"Workout complete")
DONE_TEXT = {'"Done"', "'Done'", '"^Done$"', "Done"}


def flows() -> list[Path]:
    out: list[Path] = []
    for d in FLOW_DIRS:
        if d.is_dir():
            out.extend(sorted(p for p in d.rglob("*.yaml") if p.is_file()))
    return out


def unquote(v: str) -> str:
    v = v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "\"'":
        return v[1:-1]
    return v


def blocks(lines: list[str]):
    """(start, end, indent, command, inline value) of each list item `- command:` (end exclusive)."""
    items = []
    for i, ln in enumerate(lines):
        m = ITEM.match(ln)
        if m:
            items.append((i, len(m.group(1)), m.group(2), (m.group(3) or "").strip()))
    out = []
    for k, (i, ind, cmd, val) in enumerate(items):
        end = len(lines)
        for j in range(i + 1, len(lines)):
            s = lines[j]
            if not s.strip() or s.lstrip().startswith("#"):
                continue
            lead = len(s) - len(s.lstrip())
            if lead <= ind:
                end = j
                break
        out.append((i, end, ind, cmd, val))
    return out


def tap_text(lines: list[str], b) -> tuple[int, str] | None:
    """(line index, text) of a tapOn's text: inline (`- tapOn: "X"`) or a `text:` key directly under it."""
    i, end, ind, cmd, val = b
    if cmd != "tapOn":
        return None
    if val and not val.startswith("{"):
        return i, unquote(val)
    for j in range(i + 1, end):
        m = re.match(r"^(\s*)text:\s*(.+?)\s*$", lines[j])
        if m and len(m.group(1)) == ind + 4:
            return j, unquote(m.group(2))
    return None


def tap_id(lines: list[str], b) -> str | None:
    i, end, ind, cmd, val = b
    if cmd != "tapOn":
        return None
    for j in range(i + 1, end):
        m = re.match(r"^(\s*)id:\s*(.+?)\s*$", lines[j])
        if m and len(m.group(1)) == ind + 4:
            return unquote(m.group(2))
    return None


def has_above_keep_going(lines: list[str], b) -> bool:
    i, end, _, _, _ = b
    body = "\n".join(lines[i:end])
    return bool(re.search(r"above:\s*(?:\n\s*text:\s*)?[\"']?Keep going", body))


def body_has(lines: list[str], b, rx: re.Pattern) -> bool:
    i, end, _, _, _ = b
    return any(rx.search(lines[j]) for j in range(i, end))


def scan(path: Path):
    """(sheet taps: [(line index, old text)], summary Done taps: [(block start, indent, selector line)])."""
    lines = path.read_text(encoding="utf-8").split("\n")
    sheet, done = [], []
    after_sheet_wait = False
    after_summary_wait = False
    prev_scroll_done = False
    for b in blocks(lines):
        i, end, ind, cmd, val = b
        if cmd in ("extendedWaitUntil", "assertVisible"):
            if body_has(lines, b, SHEET_WAIT):
                after_sheet_wait = True
            if body_has(lines, b, SUMMARY_WAIT):
                after_summary_wait = True
            continue
        if cmd == "scrollUntilVisible":
            prev_scroll_done = body_has(lines, b, re.compile(r"[\"']?(\^?Done\$?|finish-done)[\"']?\s*$"))
            continue
        if cmd == "runFlow":
            # sub-find.yaml / sub-see.yaml with FIND "Done" already bring it into view.
            prev_scroll_done = body_has(lines, b, re.compile(r"FIND:\s*[\"']?\^?Done\$?[\"']?\s*$"))
            continue
        if cmd != "tapOn":
            continue
        if body_has(lines, b, re.compile(r"^\s*optional:\s*true")) and not body_has(lines, b, re.compile(r"Finish workout|Done|finish-done")):
            # an optional tap in between ("Leave them out") does not leave the sheet or the summary
            continue
        tt = tap_text(lines, b)
        tid = tap_id(lines, b)
        if tt and (tt[1] in FINISH_TEXTS or tt[1] in NEW_TEXTS):
            if has_above_keep_going(lines, b) or after_sheet_wait:
                sheet.append((tt[0], tt[1]))
        if after_summary_wait and ((tt and tt[1] in ("Done", "^Done$")) or tid == "finish-done"):
            if not prev_scroll_done:
                sel = ['    element:', '      id: "finish-done"'] if tid == "finish-done" else [f'    element: "{tt[1]}"']
                done.append((i, ind, sel))
        after_sheet_wait = False
        after_summary_wait = False
        prev_scroll_done = False
    return lines, sheet, done


def fix(path: Path) -> list[str]:
    lines, sheet, done = scan(path)
    eol = "\r" if lines and lines[0].endswith("\r") else ""
    notes = []
    for j, old in sheet:
        if old in FINISH_TEXTS:
            new = FINISH_TEXTS[old]
            lines[j] = lines[j].replace(f'"{old}"', f'"{new}"', 1).replace(f"'{old}'", f"'{new}'", 1)
            notes.append(f"{path.relative_to(ROOT)}:{j + 1}: sheet tap now \"{new}\"")
    for i, ind, sel in sorted(done, reverse=True):
        pad = " " * ind
        lines[i:i] = [
            f"{pad}# F438 part B: the routine card on the summary may push Done down.{eol}",
            f"{pad}- scrollUntilVisible:{eol}",
            *[f"{pad}{x}{eol}" for x in sel],
            f"{pad}    timeout: 15000{eol}",
        ]
        notes.append(f"{path.relative_to(ROOT)}:{i + 1}: scroll to Done before its tap")
    if notes:
        path.write_text("\n".join(lines), encoding="utf-8", newline="")
    return notes


def check() -> int:
    bad = []
    for p in flows():
        _, sheet, done = scan(p)
        for j, old in sheet:
            if old in FINISH_TEXTS:
                bad.append(f"{p.relative_to(ROOT)}:{j + 1}: the sheet tap \"{old}\" does not accept \"Just finish\"")
        for i, _, _ in done:
            bad.append(f"{p.relative_to(ROOT)}:{i + 1}: Done on the summary is tapped with no scroll to it first")
    for b in bad:
        print(b)
    sheets = sum(len(scan(p)[1]) for p in flows())
    print(f"f438 finish taps: {sheets} sheet tap(s) checked, {len(bad)} left unchanged")
    return 1 if bad else 0


def main() -> int:
    if "--check" in sys.argv[1:]:
        return check()
    notes = []
    for p in flows():
        notes.extend(fix(p))
    for n in notes:
        print(n)
    print(f"f438 finish taps: {len(notes)} change(s)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
