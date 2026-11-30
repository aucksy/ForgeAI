"""Busy-reset ratchet (R-702, family C-63, 30 Nov 2026).

A save handler turns a busy state on (Save greys out and spins) and one path ends without turning it off while the
screen stays open, so the button spins for good. New exercise did exactly this after the own-exercise limit pop-up.

This check lists every handler in the app's and the panel's TypeScript that turns a busy flag on and has a path end
(a `return`, or the end of the function) with none of these before it:
  - the flag turned off again (`setX(false|null|undefined|''|0)`, `xRef.current = false|null|undefined`);
  - a `finally` of the same function that turns it off (covers the returns inside that `try`);
  - leaving the screen: `router.replace`, `router.dismissTo`, `router.back`, `navigation.goBack`,
    `window.location.assign`. Opening a screen on top (`router.push`) is NOT leaving: the form stays underneath.
Code inside an inner function (a `.then` callback, a nested helper) does not count for the outer handler: neither
its `return` nor its navigation nor its resets.
Paths that end by an error thrown out of an `await` are not judged (the handlers that rely on helpers that never
throw are a written decision in docs/designs/R-702.md).

The baseline is a NAMED list of `file::function::flag`, not a count. CI fails on a handler not in the list. A
handler that drops off the list is reported; take it out by hand with `--update` (CI cannot commit).

Usage: python3 scripts/ci/busy_reset_ratchet.py [--update] [--list]
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASELINE = Path(__file__).with_name("busy-reset-baseline.json")
AREAS = (ROOT / "apps/mobile/src", ROOT / "apps/dashboard/src")

BUSY = (
    r"(?:[A-Za-z]*Busy|Saving|Submitting|Working|Pending|[A-Z][A-Za-z]*Pending|Adding|Starting|Sending|Pulling|"
    r"Asking|Loading|SigningIn|Rereading|Undoing|Resending|Scanning|Seeding|SendingPlan|Deleting|Paying|"
    r"Joining|Uploading|Exporting|Importing|Verifying|Applying|Claiming|Ordering|Refreshing|Removing|Copying|"
    r"Leaving|Linking|Unlinking|Erasing|Publishing|Creating|Updating|Running|Generating|Inviting|Approving|"
    r"Declining|Cancelling|Posting|Signing[A-Za-z]*|Connecting|Testing|Fetching|Syncing|Downloading|Moving|"
    r"Marking|Recording)"
)
OFF = r"(?:false|null|undefined|''|\"\"|0)"
ON_STATE = re.compile(r"\bset(" + BUSY + r")\((?!\s*" + OFF + r"\s*\))(?!\s*\(?\s*\w*\s*\)?\s*=>)[^)]*\)")
ON_REF = re.compile(
    r"\b(\w*(?:[Bb]usy|[Ss]aving|[Ii]nFlight|[Ss]ending|[Pp]aying|[Ss]ubmitting|[Ww]orking|[Pp]ending|[Rr]unning)"
    r"\w*Ref|inFlight\w*|\w+InFlight)\.current\s*=\s*(?!" + OFF + r"\b)(?!=)"
)
LEAVE = re.compile(
    r"\brouter\.(?:replace|dismissTo|back|dismissAll)\(|\bnavigation\.goBack\(|\bwindow\.location\.(?:assign|replace)\("
)
FUNC_HEAD = re.compile(r"(=>\s*\{|\bfunction\b[^{;]*\{|\)\s*(?::\s*[^{;=]+)?\{)\s*$")


def strip(src: str) -> str:
    """Blank out strings, template text and comments (keep length and newlines) so braces can be matched."""
    out, i, n = list(src), 0, len(src)
    while i < n:
        c = src[i]
        if src.startswith("//", i):
            j = src.find("\n", i)
            j = n if j < 0 else j
            for k in range(i, j):
                out[k] = " "
            i = j
        elif src.startswith("/*", i):
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            for k in range(i, j):
                if out[k] != "\n":
                    out[k] = " "
            i = j
        elif c in "'\"":
            j = i + 1
            while j < n and src[j] != c and src[j] != "\n":
                j += 2 if src[j] == "\\" else 1
            for k in range(i + 1, min(j, n)):
                out[k] = " "
            i = j + 1
        elif c == "`":
            j, depth = i + 1, 0
            while j < n:
                if src[j] == "\\":
                    j += 2
                    continue
                if src.startswith("${", j):
                    depth += 1
                    j += 2
                    continue
                if depth and src[j] == "}":
                    depth -= 1
                    j += 1
                    continue
                if not depth and src[j] == "`":
                    break
                if not depth and src[j] != "\n":
                    out[j] = " "
                j += 1
            i = j + 1
        else:
            i += 1
    return "".join(out)


def match_brace(text: str, start: int) -> int:
    depth = 0
    for j in range(start, len(text)):
        if text[j] == "{":
            depth += 1
        elif text[j] == "}":
            depth -= 1
            if depth == 0:
                return j
    return len(text) - 1


def match_paren(text: str, start: int) -> int:
    """Index of the `)` that closes the `(` at start, relative to the text start."""
    depth = 0
    for j in range(start, len(text)):
        if text[j] == "(":
            depth += 1
        elif text[j] == ")":
            depth -= 1
            if depth == 0:
                return j - start
    return len(text) - 1 - start


def enclosing(clean: str, pos: int) -> tuple[int, int]:
    """Start (the `{`) and end (the `}`) of the innermost function body that holds pos."""
    stack = []
    for i, ch in enumerate(clean[:pos]):
        if ch == "{":
            stack.append(i)
        elif ch == "}" and stack:
            stack.pop()
    for start in reversed(stack):
        if FUNC_HEAD.search(clean[max(0, start - 200):start + 1]):
            return start, match_brace(clean, start)
    return -1, -1


def blank_inner_functions(body: str) -> str:
    """Blank every inner function (block or expression arrow) of a function body, keeping length."""
    out = list(body)
    i = 1
    while i < len(body):
        if body.startswith("=>", i):
            j = i + 2
            while j < len(body) and body[j] in " \t\r\n":
                j += 1
            if j < len(body) and body[j] == "{":
                end = match_brace(body, j)
            else:
                depth, end = 0, j
                while end < len(body):
                    ch = body[end]
                    if ch in "([{":
                        depth += 1
                    elif ch in ")]}":
                        if depth == 0:
                            break
                        depth -= 1
                    elif ch in ",;" and depth == 0:
                        break
                    end += 1
                end -= 1
            for k in range(i, end + 1):
                if out[k] != "\n":
                    out[k] = " "
            i = end + 1
            continue
        m = re.match(r"function\b[^{;]*\{", body[i:])
        if m and (i == 0 or not body[i - 1].isalnum()):
            j = i + m.end() - 1
            end = match_brace(body, j)
            for k in range(i, end + 1):
                if out[k] != "\n":
                    out[k] = " "
            i = end + 1
            continue
        i += 1
    return "".join(out)


def block_start(body: str, pos: int) -> int:
    depth = 0
    for i in range(pos - 1, -1, -1):
        if body[i] == "}":
            depth += 1
        elif body[i] == "{":
            if depth == 0:
                return i
            depth -= 1
    return 0


PARAMS = r"(?:\((?:[^()]|\([^()]*\))*\)|\w+)"
NAMED = (
    re.compile(r"(?:const|let|var)\s+(\w+)\s*(?::[^=]+)?=\s*(?:\w+\(\s*)?(?:async\s*)?" + PARAMS + r"\s*(?::[^=]+)?=>\s*$"),
    re.compile(r"(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?function\b[^{;]*$"),
    re.compile(r"\bfunction\s+(\w+)\s*(?:<[^>]*>)?\s*" + PARAMS + r"\s*(?::[^{;]+)?$"),
    re.compile(r"(?:^|[\s,{])(\w+)\s*:\s*(?:async\s*)?" + PARAMS + r"\s*(?::[^=]+)?=>\s*$"),
    re.compile(r"(?:^|[\s,{;])(?:async\s+)?(\w+)\s*" + PARAMS + r"\s*(?::[^{;=]+)?$"),
)
HOOK = re.compile(r"\b(use\w*Effect|useCallback|useMemo)\(\s*(?:async\s*)?\(\s*\)\s*=>\s*$")
NOT_NAMES = {"if", "for", "while", "switch", "catch", "return", "await", "async", "function", "then", "finally"}


def func_name(clean: str, start: int) -> str:
    """The handler's name. An inline function is named after the named function around it (stable across edits)."""
    head = clean[max(0, start - 400):start]
    for rx in NAMED:
        m = rx.search(head)
        if m and m.group(1) not in NOT_NAMES:
            return m.group(1)
    hook = HOOK.search(head)
    own = hook.group(1) if hook else "inline"
    s, _ = enclosing(clean, start)
    return f"{func_name(clean, s)}/{own}" if s >= 0 else own


def findings_in_text(src: str) -> list[str]:
    """`function::flag` for every busy turn-on that one path can leave on while the screen stays open."""
    clean = strip(src)
    found: list[str] = []
    for rx, kind in ((ON_STATE, "state"), (ON_REF, "ref")):
        for m in rx.finditer(clean):
            flag = m.group(1)
            s, e = enclosing(clean, m.start())
            if s < 0:
                continue
            body = blank_inner_functions(clean[s + 1:e])
            on = m.start() - (s + 1)
            if on < 0 or body[on:on + 3].strip() == "":
                continue  # the turn-on sits inside an inner function of this body; judged with that function
            if kind == "state":
                reset = re.compile(r"\bset" + re.escape(flag) + r"\(\s*" + OFF + r"\s*\)")
            else:
                reset = re.compile(re.escape(flag) + r"\.current\s*=\s*" + OFF + r"\b")
            # A reset inside a `.finally(...)` callback runs when that promise settles: it counts where it is called.
            chained = []
            for f in re.compile(r"\.finally\(").finditer(clean, s + 1, e):
                open_at = f.end() - 1
                close_at = open_at + match_paren(clean, open_at)
                if reset.search(clean[open_at:close_at + 1]):
                    chained.append(f.start() - (s + 1))
            covered = []
            for t in re.finditer(r"\btry\s*\{", body):
                t_end = match_brace(body, t.end() - 1)
                rest = body[t_end + 1:]
                c = re.match(r"\s*catch\b[^{]*\{", rest)
                if c:
                    c_end = match_brace(body, t_end + 1 + c.end() - 1)
                    rest = body[c_end + 1:]
                    after = c_end + 1
                else:
                    after = t_end + 1
                f = re.match(r"\s*finally\s*\{", rest)
                if f:
                    f_open = after + f.end() - 1
                    f_end = match_brace(body, f_open)
                    if reset.search(body, f_open, f_end):
                        covered.append((t.start(), f_end))
            ends = [r.start() for r in re.finditer(r"\breturn\b", body) if r.start() > on]
            ends.append(len(body))
            bad = False
            for r in ends:
                if any(a <= r <= b for a, b in covered):
                    continue
                start = max(on, block_start(body, r)) if r < len(body) else on
                seg = body[start:r]
                if not (reset.search(seg) or LEAVE.search(seg) or any(start <= c < r for c in chained)):
                    bad = True
                    break
            if bad:
                key = f"{func_name(clean, s)}::{flag}"
                if key not in found:
                    found.append(key)
    return found


def scan() -> list[str]:
    pairs: list[str] = []
    for area in AREAS:
        for p in sorted(area.rglob("*")):
            if p.suffix not in (".ts", ".tsx") or not p.is_file():
                continue
            rel = p.relative_to(ROOT).as_posix()
            for item in findings_in_text(p.read_text(encoding="utf-8")):
                pairs.append(f"{rel}::{item}")
    return sorted(set(pairs))


def main() -> int:
    found = scan()
    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.exists() else None
    if "--update" in sys.argv or base is None:
        keep = {k: v for k, v in (base or {}).items() if k != "handlers"}
        BASELINE.write_text(json.dumps({**keep, "handlers": found}, indent=2) + "\n", encoding="utf-8")
        print(f"busy-reset list written: {len(found)} handlers")
        return 0
    allowed = set(base.get("handlers", []))
    new = [x for x in found if x not in allowed]
    gone = sorted(allowed - set(found))
    for x in new:
        print(f"::error::{x}: turns a busy state on and one path ends without turning it off or leaving the screen. "
              "Turn it off before that return (or in a finally), or leave with router.replace/dismissTo/back.")
    for x in gone:
        print(f"{x}: no longer leaves busy on - take it off the list with --update.")
    print(f"busy-reset: {len(found)} handlers listed, {len(new)} new, {len(gone)} fixed.")
    if "--list" in sys.argv:
        for x in found:
            print(f"  {x}")
    return 1 if new else 0


if __name__ == "__main__":
    sys.exit(main())
