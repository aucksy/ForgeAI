#!/usr/bin/env python3
"""Changed-words guard (R-1050, owner 13 Dec 2026: "every time you change the code, you will update the test cases
right then and there").

Why: test-expects-old-words was the commonest wrong-test cause in docs/qa/test-faults.jsonl (TF-016, TF-028, TF-031,
TF-034, TF-060, TF-094 ...): a push changed the app's words or code and a test that still looked for the OLD text was
found red hours later in the cloud. This finds it on the laptop, in seconds, before the push (prepush_fast.py runs
every quick step of ci.yml's check job, and this is one).

What it does:
  1. Takes the diff of the app source (apps/mobile/src, apps/dashboard/src, packages/; test files there are not app
     source) from --base (default: the merge-base with origin/main) to the working tree.
  2. Old text = each string literal, template piece and JSX text on a REMOVED line (4+ characters, not a bare
     identifier, key, path or style value), plus the removed lines themselves (for tests that read a source file and
     pin a line of code, TF-028; such a pin counts from 12 characters).
  3. Reads every POSITIVE test check: vitest / jest / node:test (expect(..).toBe/toEqual/toContain/toMatch,
     getByText/findByText/getByLabel..., assert.*), Playwright in apps/dashboard/e2e* (getByText, toHaveText,
     toContainText ...), Maestro flows apps/mobile/qa/**.yaml and .maestro/** (assertVisible, tapOn, doubleTapOn,
     longPressOn, scrollUntilVisible, extendedWaitUntil visible, copyTextFrom, and runFlow env values handed to
     sub-flows). Negative checks (assertNotVisible, extendedWaitUntil notVisible, .not., toHaveCount(0), queryBy,
     toBeNull, toBeFalsy, doesNotMatch, notEqual ...) are allowed: they are how a test proves old words are gone.
     A removed line that is only words (JSX text wrapped onto its own line) is old text too.
  4. Fails when a positive check's text is part of (or holds) old text AND that text is found nowhere in the app
     source now (text that only moved to another file is not old). For a regex check, the WHOLE regex decides as
     well: when its pieces are no longer found together, in order, in the app source, it fails even if one short
     piece still appears somewhere else (G5 review, 13 Dec 2026).
  5. Files that are not app source (workflows, workers, scripts): a unit test that names such a file and holds a text
     that was in it before this change, and is now in no file that test names, fails too (TF-250, 23 Dec 2026: the watch
     tests moved from release-apk.yml to ci.yml and an old test still looked for them in the old file). A test that
     imports the file by a path of its own ("./helpArticles.js") names it too (TF-643, 31 Dec 2026: a help line).
  6. New words (owner yes 29 Dec 2026, TF-551: a new button "Mark as not collected, order 12" against an old test that
     says "no button for order 12 is left"): each text on an ADDED line is held against each "not there" check of an
     unchanged test that speaks about the same page (two or more texts near the check are in that app file).
     Tried on the 125 newest changes of main with app files (Dec 2026): 4 of them give an alarm, one is TF-551.
  7. Unit tests that read a code file as text: a change may not add more of them than it takes out.
  8. The finished web pages (public/*.html and public/*.js of the panel and HQ): a text that a page said before and says
     no more is old text for each test that can open it (TF-611, 30 Dec 2026: the page /app got a better sentence).

Run:  python3 scripts/ci/changed_words_guard.py [--base <sha>]     exit 1 lists file:line and the old text
Test: python3 -m unittest discover -s scripts/ci -p 'test_changed_words_guard.py'
Stdlib only.
"""
from __future__ import annotations

import argparse
import functools
import os
import posixpath
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
SRC_DIRS = ("apps/mobile/src/", "apps/dashboard/src/", "packages/")
CODE_EXT = (".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs")
TEST_NAME = re.compile(r"\.(test|spec)\.[cm]?[jt]sx?$")
MIN_WORDS = 4      # old words shorter than this are ignored
MIN_CODE_PIN = 12  # a test that pins a removed line of code: at least this long
ZERO = "0" * 40


# ---------------------------------------------------------------- reading text (pure)

def norm(s: str) -> str:
    """Lower case, curly quotes straight, escapes before quotes undone, runs of space as one."""
    s = s.replace("\u2019", "'").replace("\u2018", "'").replace("\u201c", '"').replace("\u201d", '"')
    s = re.sub(r"\\(['\"`])", r"\1", s)
    return re.sub(r"\s+", " ", s).strip().lower()


IDENT = re.compile(r"^[\w$.\-/:@#%+*=,\[\]]+$")
CAP_WORD = re.compile(r"^[A-Z][a-z']{3,}[.!?]?$")


def is_words(s: str) -> bool:
    """Text a person reads (not a bare identifier, key, route, import path, colour or style value)."""
    s = s.strip()
    if len(s) < MIN_WORDS or not re.search(r"[A-Za-z]", s):
        return False
    if CAP_WORD.match(s):  # one plain word such as "Previous" or "Monthly"
        return True
    return not IDENT.match(s)


STR_LIT = re.compile(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"|`((?:[^`\\]|\\.)*)`")
JSX_TEXT = re.compile(r">([^<>{}\n]*[A-Za-z][^<>{}\n]*)<")
REGEX_LIT = re.compile(r"(?:^|[(,=:\s])/((?:[^/\\\n]|\\.){4,})/[dgimsuy]*")


def literals(line: str) -> list[str]:
    """Every string literal of a line of code (template ${...} parts split off), and its JSX text."""
    out = []
    for m in STR_LIT.finditer(line):
        s = next((g for g in m.groups() if g is not None), "")
        if m.group(3) is not None:
            out.extend(p for p in re.split(r"\$\{[^}]*\}", s))
        else:
            out.append(s)
    out.extend(m.group(1) for m in JSX_TEXT.finditer(line))
    return [s.strip() for s in out if s.strip()]


def regex_pieces(text: str) -> list[str]:
    """The literal runs of a regex (Maestro texts and /.../ literals), read left to right: an escaped character is
    literal (\\. is a dot), a class, wildcard, group, anchor, alternation or ${VAR} cuts a run, and a letter made
    optional (s?, x*, x{0,1}) is dropped from its run."""
    out, cur, i, n = [], [], 0, len(text)

    def cut():
        if cur:
            out.append("".join(cur))
            cur.clear()

    while i < n:
        ch = text[i]
        if text.startswith("(?", i) and re.match(r"\(\?[a-z]+\)", text[i:]):
            i = text.index(")", i) + 1
            continue
        if re.match(r"\(\?(?:<?[=!])", text[i:]):  # a look-around holds no text to see: skip it
            cut()
            j = text.find(")", i)
            i = n if j < 0 else j + 1
            continue
        if text.startswith("(?:", i):
            cut()
            i += 3
            continue
        if text.startswith("${", i) and "}" in text[i:]:
            cut()
            i = text.index("}", i) + 1
            continue
        if ch == "\\" and i + 1 < n:
            nx = text[i + 1]
            if nx in "sSdDwWbBnrtfv":
                cut()
            else:
                cur.append(nx)
            i += 2
            continue
        if ch == "[":
            cut()
            j = i + 1
            while j < n and text[j] != "]":
                j += 2 if text[j] == "\\" else 1
            i = j + 1
            continue
        if ch in "?*" or (ch == "{" and re.match(r"\{0?,", text[i:])):
            if cur:
                cur.pop()  # the letter before it may be missing
            cut()
            i = (text.index("}", i) + 1) if ch == "{" else i + 1
            continue
        if ch in ".+^$|(){}":
            cut()
            if ch == "{" and re.match(r"\{\d+(,\d*)?\}", text[i:]):
                i = text.index("}", i)
            i += 1
            continue
        cur.append(ch)
        i += 1
    cut()
    return [p.strip() for p in out if p.strip()]


BARE_TEXT = re.compile(r"^[^<>{}=;()\[\]`\"]+$")
NOT_TEXT = re.compile(r"^(?:import|export|from|return|case|default|const|let|var|type|interface|async|await|"
                      r"else|break|continue|throw|new|typeof|extends|implements)\b|[,:]$|^[.?&|+*/%!-]|^'|'$")


def top_alternatives(rx: str) -> list[str]:
    """A regex split at its top-level | (not inside brackets or a class, not escaped)."""
    out, cur, depth, cls, esc = [], [], 0, False, False
    for ch in rx:
        if esc:
            cur.append(ch)
            esc = False
            continue
        if ch == "\\":
            esc = True
        elif cls:
            cls = ch != "]"
        elif ch == "[":
            cls = True
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        elif ch == "|" and depth == 0:
            out.append("".join(cur))
            cur = []
            continue
        cur.append(ch)
    out.append("".join(cur))
    return out


CODEISH = re.compile(r"//|[:,]\s*'|'\s*[:,]|^\w+\s*:\s|&&|\|\||=>")


def is_bare_text(line: str) -> bool:
    """A removed source line that is only words (JSX text on its own line), e.g. "No workouts yet. Each one you
    finish shows here." No code characters, 4+ characters, a letter, more than one bare identifier."""
    return bool(len(line) >= MIN_WORDS and re.search(r"[A-Za-z]", line) and BARE_TEXT.match(line)
                and not NOT_TEXT.search(line) and not CODEISH.search(line) and is_words(line) and " " in line)


def removed_old_text(diff: str) -> tuple[list[str], str]:
    """(old words, removed code) of a unified diff: words from the literals of '-' lines, and the '-' lines joined."""
    words, code = [], []
    for ln in diff.splitlines():
        if ln.startswith("-") and not ln.startswith("---"):
            body = ln[1:]
            stripped = body.strip()
            if stripped.startswith(("//", "*", "/*")):
                continue  # a comment is not app text
            code.append(body)
            words.extend(s for s in literals(body) if is_words(s))
            if is_bare_text(stripped):  # JSX text wrapped onto its own line (G5 review): words, not code
                words.append(stripped)
    return sorted(set(words)), "\n".join(code)


# ---------------------------------------------------------------- positive test checks (pure)

JS_NEG = re.compile(r"\.not\.|\bnot\.to|\bqueryBy|\bqueryAllBy|toBeNull|toBeFalsy|toBeUndefined|toBeHidden|"
                    r"toHaveCount\(\s*0\s*\)|toHaveLength\(\s*0\s*\)|doesNotMatch|notEqual|notStrictEqual|"
                    r"notDeepEqual|assert\.ok\(\s*!|\bassert\(\s*!|old words on purpose")
JS_POS = re.compile(r"\bexpect\s*\(|\bassert(?:\.\w+)?\s*\(|\b(?:get|find)(?:All)?By\w+\s*\(|\bto(?:Have|Contain)"
                    r"\w*Text\s*\(|\btoContain\w*\s*\(|\btoBe\s*\(|\b(?:to)?(?:Strict)?Equal\s*\(|\btoMatch\w*\s*\(|"
                    r"\btoHave\w+\s*\(|\bwaitFor(?:Text|Selector)?\s*\(|\btext\s*=|\bhasText\s*:")


def bracket_depth(text: str) -> int:
    clean = STR_LIT.sub("''", text)
    return sum(clean.count(c) for c in "([{") - sum(clean.count(c) for c in ")]}")


def js_assertions(text: str):
    """(first line number, [lines]) of each check in a JS/TS file: from the check's first call (so a test's title
    before it is not read) until its brackets close (at most 30 lines)."""
    lines = text.splitlines()
    i = 0
    while i < len(lines):
        ln = lines[i]
        m = JS_POS.search(ln)
        if not m or ln.lstrip().startswith("//"):
            i += 1
            continue
        start = m.start()
        # widen to the statement's own start on this line (expect(...) begins before .toBe(...))
        e = re.search(r"\b(?:expect|assert|await\s+expect|page|screen|within)\b[^;]*$", ln[:start + 1])
        if e:
            start = min(start, e.start())
        part = [ln[start:]]
        depth = bracket_depth(ln[start:])
        j = i
        while depth > 0 and j + 1 < len(lines) and j - i < 30:
            j += 1
            part.append(lines[j])
            depth += bracket_depth(lines[j])
        yield i + 1, part
        i = j + 1


def js_checks(text: str) -> list[tuple[int, str, str | None]]:
    """(line, text, the whole regex or None) of every literal inside a positive check of a JS/TS test file."""
    out = []
    for start, part in js_assertions(text):
        if JS_NEG.search("\n".join(part)):
            continue
        for k, ln in enumerate(part):
            if ln.strip().startswith("//"):
                continue
            for s in literals(ln):
                out.append((start + k, s, None))
            for m in REGEX_LIT.finditer(ln):
                out.extend((start + k, p, m.group(1)) for p in regex_pieces(m.group(1)))
    return out


MAESTRO_POS = ("assertVisible", "tapOn", "doubleTapOn", "longPressOn", "scrollUntilVisible", "copyTextFrom",
               "assertTrue")
MAESTRO_NEG = ("assertNotVisible", "notVisible")
YAML_KEY = re.compile(r"^(\s*)(?:-\s+)?([A-Za-z_][\w]*)\s*:\s*(.*)$")


def unquote(v: str) -> str:
    """A yaml scalar's text: quotes taken off (a comment after the closing quote dropped), or a plain scalar with
    its trailing comment cut."""
    v = v.strip()
    if v[:1] == '"':
        m = re.match(r'"((?:[^"\\]|\\.)*)"', v)
        return re.sub(r'\\(["\\\\/])', r"\1", m.group(1)) if m else v[1:]
    if v[:1] == "'":
        m = re.match(r"'((?:[^']|'')*)'", v)
        return m.group(1).replace("''", "'") if m else v[1:]
    return re.sub(r"\s+#.*$", "", v)


def maestro_checks(text: str) -> list[tuple[int, str, str]]:
    """(line, text, the whole regex) of every positive text check of a Maestro flow (line based; no yaml library needed)."""
    out = []
    stack: list[tuple[int, str]] = []  # (indent, key) of the keys above this line
    for i, ln in enumerate(text.splitlines(), 1):
        if not ln.strip() or ln.lstrip().startswith("#"):
            continue
        m = YAML_KEY.match(ln)
        if not m:
            continue
        indent = len(m.group(1)) + (2 if ln.lstrip().startswith("- ") else 0)
        key, val = m.group(2), m.group(3)
        while stack and stack[-1][0] >= indent:
            stack.pop()
        path = [k for _, k in stack] + [key]
        stack.append((indent, key))
        if not val.strip() or val.strip() in ("|", ">"):
            continue
        if key in ("id", "timeout", "optional", "index", "retryTapIfNoChange", "file", "when", "label",
                   "inputText", "direction", "speed", "visibilityPercentage", "centerElement", "point"):
            continue
        if any(k in MAESTRO_NEG for k in path):
            continue
        under_env = "env" in path[:-1] and "runFlow" in path
        wanted = any(k in MAESTRO_POS for k in path) or ("extendedWaitUntil" in path and "visible" in path)
        if under_env and re.search(r"NOT|GONE|ABSENT|BAN|NO_", key):
            continue
        if not (wanted or under_env):
            continue
        v = unquote(val)
        out.append((i, v, v))  # every Maestro text is a regex (matched against the whole element text)
        out.extend((i, p, v) for p in regex_pieces(v))
    return out


# ---------------------------------------------------------------- the check (pure)

# Words too common to tell tests apart (a check holding only these and no other word of the old text is not read).
STOP = set("""this that with your from have will they them then than what when where which there their been were
into just more most only also each some here very much like about after before other over under again does done
true false null undefined return const await async expect test should when shows show text name value""".split())


def windows(text: str, key_rx, back: int = 30) -> str:
    """The text with every line blanked except the 30 lines up to and including each line that holds a key word:
    line numbers stay true and the slow readers only see the parts that matter."""
    lines = text.split("\n")
    low = text.lower()
    if len(low) != len(text):  # a letter whose lower case is longer: fall back to line by line
        hit_lines = {i for i, ln in enumerate(lines) if key_rx.search(ln.lower())}
    else:
        hit_lines, line, pos = set(), 0, 0
        for m in key_rx.finditer(low):  # matches come in order: count the new lines since the last one
            line += low.count("\n", pos, m.start())
            pos = m.start()
            hit_lines.add(line)
    keep = set()
    for i in hit_lines:
        keep.update(range(max(0, i - back), i + 1))
    return "\n".join(ln if i in keep else "" for i, ln in enumerate(lines))


def wanted_text(rx: str, old: str) -> bool:
    """PURE. The regex check could have matched the old text: for one of its top-level alternatives (an inner (a|b)
    group counts as a gap), its literal pieces are all in the old text, in order."""
    o = norm(old)
    for alt in top_alternatives(rx):
        while True:
            alt2 = re.sub(r"\((?:\?:)?[^()]*\|[^()]*\)", ".*", alt)
            if alt2 == alt:
                break
            alt = alt2
        pieces = [norm(p) for p in regex_pieces(alt) if norm(p)]
        if re.search(".*".join(re.escape(p) for p in pieces), o):
            return True
    return False


def stale_hits(old_words: list[str], removed_code: str, tests: dict[str, str], corpus) -> list[str]:
    """Lines 'file:line: still expects "<text>" (old text "<old>")'. corpus = all app source now, norm()-ed, or a
    function returning it (read only when some check touches old text, so a clean push stays fast)."""
    if not old_words and not removed_code.strip():
        return []
    cache: dict[str, str] = {}

    def app_text() -> str:
        if "c" not in cache:
            cache["c"] = corpus() if callable(corpus) else corpus
        return cache["c"]

    gone_cache: dict[str, bool] = {}

    def gone(n: str) -> bool:  # found nowhere in the app source now
        if n not in gone_cache:
            gone_cache[n] = n not in app_text()
        return gone_cache[n]

    alive_cache: dict[str, bool] = {}

    def alive(rx: str) -> bool:
        """The whole regex may still match what the app says now: for one of its top-level alternatives (an inner
        (a|b) group counts as a gap), its literal pieces that the app has anywhere are found in the app source in
        order, each within 200 characters of the one before. Pieces the app has nowhere are run-time data (a name,
        a count) and are skipped; a template such as `Renewed by ${name}: ...` fills such gaps."""
        if rx not in alive_cache:
            ok = False
            for alt in top_alternatives(rx):
                while True:
                    alt2 = re.sub(r"\((?:\?:)?[^()]*\|[^()]*\)", ".*", alt)
                    if alt2 == alt:
                        break
                    alt = alt2
                pieces = [norm(p) for p in regex_pieces(alt) if norm(p)]
                pieces = [p for p in pieces if p in app_text()]
                if not pieces or re.search(".{0,200}".join(re.escape(p) for p in pieces), app_text()):
                    ok = True
                    break
            alive_cache[rx] = ok
        return alive_cache[rx]

    olds = [(o, norm(o)) for o in old_words]
    olds_text = "\x00".join(on for _, on in olds)
    code_now = norm(removed_code)
    # Quick look first: a test is parsed only when it holds a word (4+ letters) of some old text, or reads a source file.
    keys = set()
    for _, on in olds:
        ws = [w for w in re.findall(r"[a-z][a-z']{3,}", on) if w not in STOP]
        keys.update(ws if ws else [on])
    key_rx = re.compile("|".join(re.escape(k) for k in sorted(keys, key=len, reverse=True))) if keys else None

    out, seen = [], set()
    for name, text in sorted(tests.items()):
        reads_source = bool(code_now) and "readFile" in text  # only such a test can pin a line of code (TF-028)
        if reads_source:
            body = text
        elif key_rx and key_rx.search(text.lower()):
            body = windows(text, key_rx)
        else:
            continue
        checks = maestro_checks(body) if name.endswith((".yaml", ".yml")) else js_checks(body)
        for line, s, rx in checks:
            if not s or len(s.strip()) < MIN_WORDS:
                continue
            n = norm(s)
            hit = None
            if olds and is_words(s):
                if n in olds_text:
                    # Only PART of an old text: a tiny piece (". Start", "Next") is common words, not proof the
                    # check wants the old text; it counts at MIN_CODE_PIN characters or two words.
                    part_ok = len(n) >= MIN_CODE_PIN or len(re.findall(r"[a-z]{2,}", n)) >= 2
                    # R-1099 (1b, 18 Dec 2026): ONE word the app still has, or a lone number with a unit ("60 kg x 7"),
                    # proves nothing about a removed sentence that holds it.
                    one_ok = len(re.findall(r"[a-z]+", n)) > 1 or (gone(n) and re.search(r"[a-z]{4,}", n))
                    hit = next((o for o, on in olds if n in on and (n == on or part_ok) and one_ok and gone(on)), None)
                else:
                    # A removed number with a unit ("1,500 kg", "60 kg × 9") inside a longer check is run-time data
                    # the check computes, not the removed words: old text needs a word of 4+ letters here.
                    hit = next((o for o, on in olds if on in n and gone(on) and re.search(r"[a-z]{4,}", on)), None)
                # A piece of a regex touches removed words: the WHOLE regex decides (its short piece may still be
                # in the app elsewhere while the regex matches nothing the app says now). Plain text: the text.
                if hit is not None and not gone(n) and (rx is None or alive(rx)):
                    hit = None
                # R-1112 (F443 chat, 20 Dec 2026): a regex piece ("to beat") is also in the removed text, but the
                # whole regex could never match that text (".*Total of all sets: ... to beat.*" vs a poster line
                # with no "Total of all sets"): the check never wanted it. The piece is still in the app, so the
                # check may still pass on a composed line (a template plus a title kept far apart in the source).
                if hit is not None and rx is not None and not gone(n) and not wanted_text(rx, hit):
                    hit = None
            if hit is None and reads_source and len(n) >= MIN_CODE_PIN and n in code_now \
                    and not IDENT.match(s.strip()) and gone(n):
                hit = s.strip()
            if hit is not None and (name, line) not in seen:
                seen.add((name, line))
                out.append(f'{name}:{line}: still expects "{s.strip()[:90]}" (old text: "{hit[:90]}")')
    return out


# ---------------------------------------------------------------- the repo (impure)

# ---- Changed rule (TF-193, F444 CI run 50726204787, 21 Dec 2026) ------------------------------------------------
# A change edited a rule's code (termsReask.ts shownFeatures: the iPhone now shows the news switch) and an OLD test
# that calls that rule (r917Build.test.ts, "iPhone ... saved off") still expected the old answer. No words changed, so
# the word check above could not see it; the chat had searched for words, not for every test that calls the rule.
# So: every exported function or const whose code this change edits -> every test that imports it from that module
# and is NOT changed in the same range is named, to be read. A remark only: it stops no push (R-1294, owner 25 Dec
# 2026). Same family as TF-189 (old tests not updated, owner 20 Dec 2026).
EXPORT_DECL = re.compile(r"^export\s+(?:default\s+)?(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)")
TOP_DECL = re.compile(r"^(?:export\s|function\s|const\s|let\s|class\s|type\s|interface\s|async\s+function\s)")
HUNK = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", re.M)
IMPORT_RX = re.compile(r"import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*['\"]([^'\"]+)['\"]", re.S)


def changed_lines(diff_u0: str) -> set[int]:
    """PURE. New-file line numbers a -U0 diff touches (a pure deletion marks the line after it)."""
    out: set[int] = set()
    for m in HUNK.finditer(diff_u0):
        start, n = int(m.group(1)), int(m.group(2) if m.group(2) is not None else 1)
        out.update(range(start, start + n) if n else {max(start, 1), start + 1})
    return out


def changed_exports(src: str, lines: set[int]) -> set[str]:
    """PURE. Exported names whose top-level block (its line up to the next top-level declaration) holds a changed line."""
    rows = src.splitlines()
    starts = [i for i, r in enumerate(rows, 1) if TOP_DECL.match(r)]
    out = set()
    for k, i in enumerate(starts):
        m = EXPORT_DECL.match(rows[i - 1])
        if not m:
            continue
        end = (starts[k + 1] - 1) if k + 1 < len(starts) else len(rows)
        # ALL_CAPS tables (REASK_WORDS, ADMIN_NEWS ...) are words and data: the word check above covers them
        if any(i <= n <= end for n in lines) and not re.fullmatch(r"[A-Z][A-Z0-9_]*", m.group(1)):
            out.add(m.group(1))
    return out


def module_key(path: str) -> str:
    """PURE. apps/mobile/src/shop/termsReask.ts -> shop/termsReask (what '@/...' and '.../src/...' imports end with)."""
    rel = path
    for d in SRC_DIRS:
        if path.startswith(d):
            rel = path[len(d):]
            break
    rel = re.sub(r"\.[cm]?[jt]sx?$", "", rel)
    return re.sub(r"/index$", "", rel)


def imports_from(test_text: str, key: str) -> set[str]:
    """PURE. Names a test imports from the module `key` ('@/key', '.../src/key', '.../key')."""
    names = set()
    for m in IMPORT_RX.finditer(test_text):
        spec = re.sub(r"\.[cm]?[jt]sx?$", "", m.group(2))
        spec = re.sub(r"/index$", "", spec)
        if spec == "@/" + key or spec.endswith("/" + key):
            for part in m.group(1).split(","):
                part = part.strip()
                if part and not part.startswith("type "):
                    names.add(part.split(" as ")[0].strip())
    return names


NEAR = 15  # a test edit this many lines from a call counts as "this test was updated for the rule"


def touched_near(text: str, lines: set[int], names: list[str]) -> bool:
    """PURE. True when a changed test line sits within NEAR lines of a line that calls one of `names`."""
    if not lines:
        return False
    rx = re.compile(r"\b(?:%s)\s*[(<]" % "|".join(re.escape(n) for n in names))
    calls = [i for i, r in enumerate(text.splitlines(), 1) if rx.search(r)]
    return any(abs(c - n) <= NEAR for c in calls for n in lines)


def rule_hits(edits: dict[str, set[str]], tests: dict[str, str], test_edits: dict[str, set[int]]) -> list[str]:
    """PURE. edits: source path -> changed export names; test_edits: test path -> its changed lines in the range.
    One line per test that imports a changed name and was not edited near a call of it (a test edited only
    elsewhere, e.g. by a stacked change, still counts as not updated)."""
    hits = []
    for src, names in sorted(edits.items()):
        if not names:
            continue
        key = module_key(src)
        for t, text in sorted(tests.items()):
            if not t.endswith(CODE_EXT):
                continue
            used = sorted(imports_from(text, key) & names)
            if used and touched_near(text, test_edits.get(t, set()), used):
                continue
            if used:
                hits.append(f"{t} calls {', '.join(used)} from {src}, which this change edits, and the test is "
                            f"unchanged (TF-193)")
    return hits


def run_rules(root: Path, base: str) -> list[str]:
    names = [n for n in git("diff", "--name-only", base, "--", *SRC_DIRS, cwd=root).splitlines() if is_source(n)]
    if not names:
        return []
    edits = {}
    for n in names:
        f = root / n
        if not f.is_file():
            continue
        lines = changed_lines(git("diff", "-U0", "--no-color", base, "--", n, cwd=root))
        edits[n] = changed_exports(f.read_text(encoding="utf-8", errors="replace"), lines)
    tests = test_files(root)
    test_edits = {}
    for t in git("diff", "--name-only", base, cwd=root).splitlines():
        if t in tests:
            test_edits[t] = changed_lines(git("diff", "-U0", "--no-color", base, "--", t, cwd=root))
    return rule_hits(edits, tests, test_edits)


# ---- New words against "nothing is left here" (R-1050 part 3; TF-551, live journey red of 28 Dec 2026) -----------------
# A change puts a NEW button or text on a page, and an old test says that such a text is NOT there any more
# (`getByRole('button', { name: /order 12$/ })).toHaveCount(0)`, `assertNotVisible: "Renew.*"`). No old word goes
# away, so the check above cannot see it. Here each new text of a changed app file is held against every "not there"
# check of a test that speaks about the same page and is unchanged near that check.
HOLE = "\x01"  # stands for a run-time value: ${...} in a template, {...} in JSX text
_STR = r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"|`(?:[^`\\]|\\.)*`"
_RX = r"/(?![/*])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\\n\[])+/[dgimsuy]*"
GONE_JS = re.compile(r"toHaveCount\(\s*0\s*\)|\.not\s*\.\s*toBe(?:Visible|OnTheScreen|InTheDocument|Truthy)\b|toBeHidden\(|"
                     r"\bquery(?:All)?By\w+\([\s\S]*(?:toBeNull|toBeFalsy|toBeUndefined|toHaveLength\(\s*0\s*\)|"
                     r"toBe\(\s*(?:null|0|false)\s*\)|toEqual\(\s*\[\s*\]\s*\))")
TARGET = re.compile(r"(?P<how>(?P<by>(?:get|find|query)(?:All)?By)(?:Text|Label|LabelText|Title|Placeholder|"
                    r"PlaceholderText|AltText|DisplayValue|AccessibilityLabel|A11yLabel)\(\s*|\bname\s*:\s*|"
                    r"\bhasText\s*:\s*)(?:(?P<new>new\s+RegExp\(\s*)?(?P<s>" + _STR + r")|(?P<rx>" + _RX + r"))"
                    r"(?P<rest>[^)\n]{0,60})")
JSX_HOLES = re.compile(r">((?:[^<>{}\n]|\{[^{}\n]*\})*[A-Za-z](?:[^<>{}\n]|\{[^{}\n]*\})*)<")
RX_TOKEN = re.compile(r"(\$\{[^}]*\}|\\.|\[(?:\\.|[^\]\\])*\]|\.)([+*?]|\{\d*,?\d*\})?")


def shown_texts(line: str) -> list[str]:
    """The texts of a line of app code as a person reads them, each run-time value as one HOLE."""
    out = []
    for m in STR_LIT.finditer(line):
        s = next((g for g in m.groups() if g is not None), "")
        out.append(re.sub(r"\$\{[^}]*\}", HOLE, s) if m.group(3) is not None else s)
    out.extend(re.sub(r"\{[^{}]*\}", HOLE, m.group(1)) for m in JSX_HOLES.finditer(line))
    return [s.strip() for s in out if is_words(s.replace(HOLE, " "))]


def added_texts(diff: str) -> list[str]:
    """PURE. The texts on the '+' lines of a diff of ONE app file that its '-' lines do not have (a line that only
    moved or got a new indent is not new)."""
    new, old = [], set()
    for ln in diff.splitlines():
        if ln[:3] in ("+++", "---") or ln[:1] not in "+-":
            continue
        body = ln[1:].strip()
        if not body or body.startswith(("//", "*", "/*", "{/*", "import ")):
            continue
        texts = shown_texts(body)
        if is_bare_text(body.replace("{", HOLE).replace("}", HOLE)):
            texts.append(re.sub(r"\{[^{}]*\}", HOLE, body))
        if ln[0] == "+":
            new.extend(texts)
        else:
            old.update(norm(t) for t in texts)
    return sorted({t for t in new if norm(t) not in old})


def to_py_regex(rx: str) -> str:
    """A JS or Maestro regex as a Python one in which each class, dot, \\d, \\w and ${...} also takes a HOLE."""
    def one(m):
        tok, q = m.group(1), m.group(2) or ""
        if tok.startswith("${"):
            return f"(?:{HOLE}|.+)" + (q if q in "*?" else "")
        if tok[0] == "\\" and tok[1] not in "dw":
            return tok + q
        return f"(?:{HOLE}|{tok}{q})"
    return RX_TOKEN.sub(one, rx)


def text_as_regex(s: str) -> str:
    """A plain text of a test as a regex: a number in it, and a ${...}, also takes a HOLE."""
    parts = re.split(r"\$\{[^}]*\}", s)
    return f"(?:{HOLE}|.+)".join(re.sub(r"\d[\d,.]*", rf"(?:{HOLE}|\\d[\\d,.]*)", re.escape(norm_ws(p))) for p in parts)


def norm_ws(s: str) -> str:
    return re.sub(r"\s+", " ", s)


def _compiled(rx: str, flags: int, whole: bool):
    if not any(re.search(r"[A-Za-z]{4,}", p) for p in regex_pieces(rx)):
        return None  # no real word to hold on to
    try:
        return re.compile(rf"(?:{rx})\Z" if whole else rx, flags)
    except re.error:
        return None


def js_gone_checks(text: str):
    """(line, what it says, compiled regex, match from the start?) of each check of a JS/TS test that a text is
    NOT on the page."""
    for start, part in js_assertions(text):
        body = "\n".join(part)
        if not GONE_JS.search(body):
            continue
        for m in TARGET.finditer(body):
            line = start + body.count("\n", 0, m.start())
            if m.group("rx"):
                src, flags = re.match(r"/(.*)/([a-z]*)$", m.group("rx"), re.S).groups()
                rx = _compiled(to_py_regex(src), re.I if "i" in flags else 0, False)
            elif m.group("new"):
                src = re.sub(r"\\\\", r"\\", m.group("s")[1:-1])
                rx = _compiled(to_py_regex(src), re.I if re.match(r"\s*,\s*['\"]\w*i", m.group("rest")) else 0, False)
            else:
                src = re.sub(r"\\(.)", r"\1", m.group("s")[1:-1])
                whole = (m.group("by") or "").startswith("query") or bool(re.search(r"exact\s*:\s*true", m.group("rest")))
                rx = _compiled(text_as_regex(src), 0 if whole else re.I, whole)
            if rx:
                yield line, src, rx, False


def maestro_gone_checks(text: str):
    """The same for a Maestro flow (assertNotVisible, notVisible). A Maestro text is a regex for the WHOLE text."""
    stack: list[tuple[int, str]] = []
    for i, ln in enumerate(text.splitlines(), 1):
        if not ln.strip() or ln.lstrip().startswith("#"):
            continue
        m = YAML_KEY.match(ln)
        if not m:
            continue
        indent = len(m.group(1)) + (2 if ln.lstrip().startswith("- ") else 0)
        key, val = m.group(2), m.group(3)
        while stack and stack[-1][0] >= indent:
            stack.pop()
        path = [k for _, k in stack] + [key]
        stack.append((indent, key))
        if not val.strip() or key not in MAESTRO_NEG + ("text",) or not any(k in MAESTRO_NEG for k in path):
            continue
        src = unquote(val)
        rx = _compiled(to_py_regex(src), re.I | re.S, True)
        if rx:
            yield i, src, rx, True


def words_near(lines: list[str], n: int, own: str, back: int = 40, ahead: int = 12) -> set[str]:
    """The texts a test speaks around line n (not the "not there" text itself)."""
    out = set()
    for i in range(max(0, n - 1 - back), min(len(lines), n + ahead)):
        ln = lines[i]
        if i == n - 1 or ln.lstrip().startswith(("//", "#", "*")):
            continue
        got = literals(ln) + [p for m in REGEX_LIT.finditer(ln) for p in regex_pieces(m.group(1))]
        m = YAML_KEY.match(ln)
        if m and m.group(3).strip():
            got += regex_pieces(unquote(m.group(3)))
        out.update(norm(s) for s in got if is_words(s) and norm(s) != norm(own))
    return out


NOT_A_SCREEN = re.compile(r"/(?:whatsNew|hinglish\w*|backupCoverage|helpArticles|crashReport\w*)\.")
A_WORD = re.compile(r"[A-Za-z]{2,}|\$\{[^}]*\}|\\d")


OPEN_END = re.compile(r"^\^?\.[*+]|\.[*+]\$?$")  # ".*Apple.*": a part of a text, also when it takes all of it


def same_product(test: str, source: str) -> bool:
    """A test of the panel opens the panel, a test of the app opens the app. The packages belong to both."""
    app = "apps/dashboard/" if test.startswith("apps/dashboard/") else "apps/mobile/"
    return source.startswith(("packages/", app))


def is_label(t: str) -> bool:
    """A button, a heading, a short line. In a long sentence a part of a test's text stands by chance."""
    return len(t) < 90 and len(t.split()) <= 8 and not t.startswith("[") and not re.search(r"[.?!](?:\s|$)", t)


def breaks(src: str, rx, from_start: bool, t: str) -> bool:
    """Would this new text make the "not there" check wrong? One word alone ("Shop") must be the whole text."""
    t = norm_ws(t)
    m = rx.match(t) if from_start else rx.search(t)
    if not m:
        return False
    whole = m.start() == 0 and m.end() == len(t) and not OPEN_END.search(src)
    return whole or (is_label(t) and len(A_WORD.findall(src)) > 1)


def longest_part(t: str) -> str:
    return max((norm(p) for p in t.split(HOLE)), key=len)


def new_word_hits(added: dict[str, list[str]], source_now: dict[str, str], tests: dict[str, str],
                  test_edits: dict[str, set[int]], elsewhere=lambda f: "", same_page: int = 2) -> list[str]:
    """PURE. added: app file -> its new texts; source_now: app file -> its text now; test_edits: test -> its changed
    lines; elsewhere(app file): the text of the other app files of its product. One line per "not there" check that a
    new text of the same page would break. A text that the product already has in another place is not new ("Cancel")."""
    out, known = [], {}
    pages = {f: norm(source_now.get(f, "")) for f, t in added.items() if t and not NOT_A_SCREEN.search("/" + f)}
    if not pages:
        return out

    def new_here(f, t):
        if (f, t) not in known:
            known[f, t] = longest_part(t) not in elsewhere(f)
        return known[f, t]

    for name, text in sorted(tests.items()):
        flow = name.endswith((".yaml", ".yml"))
        if not (re.search(r"assertNotVisible|notVisible", text) if flow else GONE_JS.search(text)):
            continue
        mine = {f: page for f, page in pages.items() if same_product(name, f)}
        lines = None
        for line, src, rx, from_start in (maestro_gone_checks(text) if flow else js_gone_checks(text)) if mine else ():
            if any(abs(line - n) <= NEAR for n in test_edits.get(name, ())):
                continue
            for f, page in mine.items():
                able = [t for t in added[f] if breaks(src, rx, from_start, t)]
                if not able:
                    continue
                lines = lines if lines is not None else text.splitlines()
                if len({w for w in words_near(lines, line, src) if w in page}) < same_page:
                    continue
                t = next((t for t in able if new_here(f, t)), None)
                if t is None:
                    continue
                shown = t.replace(HOLE, "...")
                out.append(f'{name}:{line}: says "{src[:80]}" is NOT there, and {f} now shows "{shown[:90]}"')
                break
    return out


def git(*args: str, cwd: Path = ROOT) -> str:
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.stdout if r.returncode == 0 else ""


# ---- Tests that read our code as text: their number may only go down (owner yes 29 Dec 2026, question 78 A) -------
# 252 of 843 app test files read the TEXT of a source file and look for a line in it. Each rewrite of that line turns
# such a test red with no fault in the app (about 20 of the 63 old-words reds of December). So a change that adds such
# a test takes another one out: a test that calls the code, or one that opens the page, stays right.
READS_FILE = re.compile(r"\breadFile(?:Sync)?\s*\(|\?raw['\"]")
CODE_PATH = re.compile(r"['\"`/](?:[\w@.${}()\[\]-]+/)*[\w.${}()\[\]-]+\.(?:tsx?|jsx?|mjs|kt|swift|java)(?:\?raw)?['\"`]")


# Written before the rule, on branches that wait for the main code (29 Dec 2026). They may land as they are; take a name
# out of this list when its branch is on main.
WRITTEN_BEFORE = {"apps/mobile/test/shop/feedScreens.test.ts", "apps/mobile/test/plan/r870-buy.test.ts",
                  "apps/dashboard/test/crm/demoLinks.test.ts", "apps/dashboard/test/crm/practiceGymStays.test.ts",
                  # 28 Dec 2026 (11d19cd34, cd528f3c2), on build/audit-phone-11 (R-1277, R-1300)
                  "apps/mobile/test/tracker/tapsAndWords.test.ts", "apps/mobile/test/tracker/muscleTipLabel.test.ts",
                  "apps/mobile/test/backup/remindersAfterRestore.test.ts"}


def reads_code_text(path: str, text: str) -> bool:
    """PURE. A unit test (not a phone flow, not a browser test) that reads a code file as text."""
    if not TEST_NAME.search(path) or "/e2e" in path or not READS_FILE.search(text):
        return False
    return any(not TEST_NAME.search(m.group(0).strip("'\"`")) and not IMPORT_LINE.search(ln)
               for ln in text.splitlines() for m in CODE_PATH.finditer(ln))


IMPORT_LINE = re.compile(r"^\s*(?:import\b|export\b.*\bfrom\b|\}\s*from\b|(?:vi|jest)\.mock\()")


def more_text_readers(old: dict[str, str], now: dict[str, str]) -> list[str]:
    """PURE. old and now = {changed test file: its text}. The new readers of code text, when more came than went."""
    was = {p for p, t in old.items() if reads_code_text(p, t)}
    new = {p for p, t in now.items() if reads_code_text(p, t) and p not in WRITTEN_BEFORE - was}
    return sorted(new - was) if len(new) > len(was) else []


def run_readers(root: Path, base: str) -> list[str]:
    names = [n for n in git("diff", "--name-only", "--no-renames", base, cwd=root).splitlines() if TEST_NAME.search(n)]
    new = [n for n in git("ls-files", "--others", "--exclude-standard", cwd=root).splitlines() if TEST_NAME.search(n)]
    now = {n: (root / n).read_text(encoding="utf-8", errors="replace") for n in names + new if (root / n).is_file()}
    return more_text_readers({n: git("show", f"{base}:{n}", cwd=root) for n in names}, now) if now else []


def run_new_words(root: Path, base: str) -> list[str]:
    names = [n for n in git("diff", "--name-only", base, "--", *SRC_DIRS, cwd=root).splitlines()
             if is_source(n) and (root / n).is_file()]
    added = {n: added_texts(git("diff", "-U0", "--no-color", base, "--", n, cwd=root)) for n in names}
    if not any(added.values()):
        return []
    tests = test_files(root)
    edits = {t: changed_lines(git("diff", "-U0", "--no-color", base, "--", t, cwd=root))
             for t in git("diff", "--name-only", base, cwd=root).splitlines() if t in tests}
    now = {n: (root / n).read_text(encoding="utf-8", errors="replace") for n in names if added[n]}

    @functools.lru_cache(maxsize=None)
    def product(d):  # the files of this change stay out: their old and new places of a text are not "elsewhere"
        return corpus_now(root, (d, "packages/"), lambda rel: rel in added or bool(NOT_A_SCREEN.search("/" + rel)))

    def elsewhere(f):
        return product(next((d for d in SRC_DIRS[:2] if f.startswith(d)), "apps/mobile/src/"))
    return new_word_hits(added, now, tests, edits, elsewhere)


def default_base(root: Path) -> str:
    for ref in ("origin/main", "main"):
        mb = git("merge-base", ref, "HEAD", cwd=root).strip()
        if mb:
            return mb
    return ""


def is_source(path: str) -> bool:
    return path.startswith(SRC_DIRS) and path.endswith(CODE_EXT) and "/node_modules/" not in path \
        and not TEST_NAME.search(path) and "/__tests__/" not in path


def corpus_now(root: Path, dirs=SRC_DIRS, leave_out=lambda rel: False) -> str:
    parts = []
    for d in dirs:
        base = root / d
        if not base.is_dir():
            continue
        for dirpath, dirnames, files in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", "__tests__")]
            for f in files:
                if f.endswith(CODE_EXT) and not TEST_NAME.search(f) \
                        and not leave_out((Path(dirpath) / f).relative_to(root).as_posix()):
                    try:
                        parts.append((Path(dirpath) / f).read_text(encoding="utf-8", errors="replace"))
                    except OSError:
                        pass
    return norm("\n".join(parts))


@functools.lru_cache(maxsize=2)
def test_files(root: Path) -> dict[str, str]:
    """Every test the guard reads: rel path -> text. Read once in a run: 2,000 files take minutes on a slow disk."""
    out = {}

    def add(p: Path):
        try:
            out[p.relative_to(root).as_posix()] = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            pass

    for d in ("apps", "packages", "deploy"):
        base = root / d
        if not base.is_dir():
            continue
        for dirpath, dirnames, files in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", "dist", "build", ".expo", "android",
                                                            "ios")]
            rel = Path(dirpath).relative_to(root).as_posix()
            e2e = rel.startswith("apps/dashboard/e2e")
            qa = rel == "apps/mobile/qa" or rel.startswith("apps/mobile/qa/")
            for f in files:
                p = Path(dirpath) / f
                if qa and f.endswith((".yaml", ".yml")):
                    add(p)
                elif f.endswith(CODE_EXT) and (TEST_NAME.search(f) or e2e or "/__tests__" in "/" + rel + "/"):
                    add(p)
    mae = root / ".maestro"
    if mae.is_dir():
        for p in mae.rglob("*"):
            if p.suffix in (".yaml", ".yml") and p.is_file():
                add(p)
    return out


def run(root: Path, base: str) -> tuple[list[str], int]:
    """(hits, number of changed source files)."""
    names = [n for n in git("diff", "--name-only", base, "--", *SRC_DIRS, cwd=root).splitlines() if is_source(n)]
    if not names:
        return [], 0
    diff = git("diff", "-U0", "--no-color", base, "--", *names, cwd=root)
    old, code = removed_old_text(diff)
    if not old and not code.strip():
        return [], len(names)
    return stale_hits(old, code, test_files(root), lambda: corpus_now(root)), len(names)


FILE_NAME = re.compile(r"[\w.-]+/[\w.-]+\.(?:ya?ml|py|sh|json|gradle|xml|kt|swift|toml|js|mjs|cjs|ts)\b")


def tail(path: str) -> str:
    """How a test names a file: its folder and name ("workflows/ci.yml")."""
    return "/".join(path.split("/")[-2:])


# ---- The finished web pages (TF-611, 30 Dec 2026) -----------------------------------------------------------------
PAGE_DIRS = ("apps/dashboard/public/", "apps/hq/public/")
PAGE_EXT = (".html", ".js")
INLINE = {"a", "b", "strong", "i", "em", "span", "small", "u", "br", "code", "sup", "sub", "mark"}


def is_page(path: str) -> bool:
    return path.startswith(PAGE_DIRS) and path.endswith(PAGE_EXT) and "/vendor/" not in path


def script_texts(code: str) -> list[str]:
    return [t for ln in code.splitlines() if not ln.strip().startswith(("//", "*", "/*"))
            for t in literals(re.sub(r"(?:^|\s)//\s.*$", "", ln))]


class PageText(HTMLParser):
    """The texts of a page: each block with its inline tags taken out, each attribute, each text of a script."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.block, self.skip = [], [], None

    def end_block(self):
        self.out.append("".join(self.block))
        self.block = []

    def handle_starttag(self, tag, attrs):
        self.out.extend(v for _, v in attrs if v)
        if tag in ("script", "style"):
            self.skip = tag
        if tag not in INLINE:
            self.end_block()
        elif tag == "br":
            self.block.append(" ")

    def handle_endtag(self, tag):
        if tag == self.skip:
            self.skip = None
        if tag not in INLINE:
            self.end_block()

    def handle_data(self, data):
        if self.skip == "script":
            self.out.extend(script_texts(data))
        elif self.skip is None:
            self.block.append(data)


def page_texts(path: str, text: str) -> set[str]:
    """PURE. What a page file says, each text on one line."""
    if path.endswith(".js"):
        found = script_texts(text)
    else:
        p = PageText()
        p.feed(text)
        p.close()
        p.end_block()
        found = p.out
    return {" ".join(t.split()) for t in found if t.strip()}


def pages_corpus(pages: dict[str, str], rest: str = "") -> str:
    """What all pages say now, and `rest` (the panel's own source, the server's words)."""
    return norm("\n".join(t for p, x in pages.items() for t in sorted(page_texts(p, x))) + "\n" + rest)


def page_hits(old: dict[str, str], now: dict[str, str], tests: dict[str, str], corpus) -> list[str]:
    """PURE. old and now = {changed page: its text}. The checks that still look for a text no page says now."""
    gone = {t for p, x in old.items() for t in page_texts(p, x) - (page_texts(p, now[p]) if p in now else set())}
    seen: list[str] = []

    def says() -> str:  # read one time, and only when a check touches old text
        if not seen:
            seen.append(corpus() if callable(corpus) else corpus)
        return seen[0]

    def still_said(t: str) -> bool:
        """A page script builds a text from parts ("2 things" + " to do." + " Tap one to open it."). When each sentence
        of the old text is still there, the page can still say it (983d259fa, 24 Dec 2026: a false alarm)."""
        parts = [norm(x) for x in re.split(r"(?<=[.!?])\s+", t) if norm(x)]
        return len(parts) > 1 and all(x in says() for x in parts)

    from_html = {t for p, x in old.items() if p.endswith(".html") for t in page_texts(p, x)}
    words = sorted(t for t in gone if is_words(t))
    web = {p: t for p, t in tests.items() if not p.startswith(("apps/mobile/", ".maestro/"))}
    hits = stale_hits(words, "", web, says)
    if not hits:
        return []
    keep = [t for t in words if t in from_html or not still_said(t)]
    return hits if len(keep) == len(words) else stale_hits(keep, "", web, says)


def run_pages(root: Path, base: str) -> list[str]:
    def read(f: str) -> str:
        return (root / f).read_text(encoding="utf-8", errors="replace")

    names = [n for n in git("diff", "--name-only", "--no-renames", "--diff-filter=MD", base, "--", *PAGE_DIRS,
                            cwd=root).splitlines() if is_page(n)]
    if not names:
        return []

    def corpus() -> str:
        pages = {f: read(f) for f in git("ls-files", "--", *PAGE_DIRS, cwd=root).splitlines()
                 if is_page(f) and (root / f).is_file()}
        return pages_corpus(pages, corpus_now(root, ("apps/dashboard/src/", "packages/", "deploy/")))
    return page_hits({n: git("show", f"{base}:{n}", cwd=root) for n in names},
                     {n: read(n) for n in names if (root / n).is_file()}, test_files(root), corpus)


REL_IMPORT = re.compile(r"""['"](\.{1,2}/[^'"\n]+)['"]""")


def imported(test: str, text: str) -> set[str]:
    """The files a test imports by a path of its own ("./wellKnown.js", "../src/x"), as repo paths."""
    out = set()
    for rel in REL_IMPORT.findall(text):
        p = posixpath.normpath(posixpath.join(posixpath.dirname(test), rel))
        out.update([p] + [p + e for e in CODE_EXT])
    return out


def pin_hits(old: dict[str, str], now: dict[str, str], tests: dict[str, str]) -> list[str]:
    """PURE. old = {changed file that is no app source: its text before}; now = {path: its text now} for each file a
    test may name."""
    out = []
    for path, text in sorted(tests.items()):
        tails = set(FILE_NAME.findall(text))
        own = imported(path, text)
        gone = [f for f in old if tail(f) in tails or f in own]
        if not gone:
            continue
        named = "\n".join(t for f, t in now.items() if tail(f) in tails or f in own)
        negative = {s + k for s, part in js_assertions(text) if JS_NEG.search("\n".join(part)) for k in range(len(part))}
        for n, line in enumerate(text.splitlines(), 1):
            if n in negative or JS_NEG.search(line) or line.lstrip().startswith(("//", "*", "it(", "test(", "describe(")):
                continue
            for m in STR_LIT.finditer(line):
                pin = next(g for g in m.groups() if g is not None)
                if len(pin) < MIN_CODE_PIN or pin in named:
                    continue
                f = next((f for f in gone if pin in old[f]), None)
                if f:
                    out.append(f'{path}:{n} looks for "{pin[:90]}", which this change took out of {f}')
    return out


def run_pins(root: Path, base: str) -> list[str]:
    names = [n for n in git("diff", "--name-only", "--no-renames", "--diff-filter=MD", base, cwd=root).splitlines()
             if not n.startswith(SRC_DIRS + ("docs/", "openspec/")) and not n.endswith(".md") and not TEST_NAME.search(n)]
    tests = {p: t for p, t in test_files(root).items() if TEST_NAME.search(p)} if names else {}
    tails = {x for t in tests.values() for x in FILE_NAME.findall(t)}
    own = {f for p, t in tests.items() for f in imported(p, t)}
    names = [n for n in names if tail(n) in tails or n in own]
    if not names:
        return []
    old = {n: git("show", f"{base}:{n}", cwd=root) for n in names}
    now = {f: (root / f).read_text(encoding="utf-8", errors="replace") for f in git("ls-files", cwd=root).splitlines()
           if (tail(f) in tails or f in own) and (root / f).is_file()}
    return pin_hits(old, now, tests)


def main(argv=None) -> int:
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--base", default="", help="compare from this commit (default: merge-base with origin/main)")
    a.add_argument("--root", default=str(ROOT))
    o = a.parse_args(argv)
    root = Path(o.root)
    test_files.cache_clear()
    base = o.base if o.base and o.base != ZERO else default_base(root)
    if base and not git("cat-file", "-t", base, cwd=root).strip():
        if o.base and o.base != ZERO:  # a base was named and is missing: never pass unchecked
            print(f"changed-words guard: base commit {o.base} not found; fetch it (git fetch origin {o.base}).")
            return 2
        base = ""
    if not base:
        print("changed-words guard: no merge-base with origin/main; nothing to compare.")
        return 0
    hits, n = run(root, base)
    pins = run_pins(root, base)
    if pins:
        print(f"changed-file check: {len(pins)} unit test line(s) look for text in a file that no longer has it:")
        for h in pins:
            print("  " + h)
        print("Update the test in this change: name the file that has the text now.")
    rules = run_rules(root, base)
    if rules:
        print(f"changed-rule check: {len(rules)} old test(s) call code this change edits and are unchanged "
              f"(diff {base[:12]}..working tree):")
        for h in rules:
            print("  " + h)
        print("A remark, it stops nothing (R-1294). Read each one: if it expects the old rule, update it in this change.")
    fresh = run_new_words(root, base)
    if fresh:
        print(f"new-words check: {len(fresh)} old test check(s) say that a text is NOT there, and this change shows it:")
        for h in fresh:
            print("  " + h)
        print("Read each one. The app is right: say in the test what is there now (count 1, or name the new text). "
              "The test is right: the new text must not show there. The two never stand on one page: say so in a "
              "comment at that line of the test, then it passes.")
    readers = run_readers(root, base)
    if readers:
        print(f"text-test check: this change adds more tests that read our code as text than it takes out "
              f"({len(readers)} new):")
        for h in readers:
            print("  " + h)
        print("Such a test goes red at each rewrite with no fault in the app. Call the code and look at its answer, or "
              "open the page. If only the text can show it, change one old text test into a real one in this change.")
    pages = run_pages(root, base)
    if pages:
        print(f"web-page check: {len(pages)} test check(s) still look for text that no web page says now:")
        for h in pages:
            print("  " + h)
        print("Update the test in this change: name the text the page has now.")
    if hits:
        print(f"changed-words guard: {len(hits)} test check(s) still expect text the app no longer has "
              f"(diff {base[:12]}..working tree, {n} app file(s)):")
        for h in hits:
            print("  " + h)
        print("Update this test in the same commit (or make it a negative check that the old text is gone).")
        return 1
    if pins or fresh or readers or pages:
        return 1
    print(f"changed-words guard: no test expects removed app text ({n} app file(s) changed since {base[:12]}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
