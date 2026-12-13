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
  4. Fails when a positive check's text is part of (or holds) old text AND that text is found nowhere in the app
     source now (text that only moved to another file is not old).

Run:  python3 scripts/ci/changed_words_guard.py [--base <sha>]     exit 1 lists file:line and the old text
Test: python3 -m unittest discover -s scripts/ci -p 'test_changed_words_guard.py'
Stdlib only.
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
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
    """The literal runs of a regex (Maestro texts and /.../ literals): escapes undone, anchors and wildcards cut."""
    t = re.sub(r"\(\?[a-z]+\)", "", text)
    t = re.sub(r"\$\{[^}]*\}", "\x00", t)
    t = re.sub(r"\[[^\]]*\]|\\[sSdDwWbB]|\.\*|\.\+|\.\?|[.^$|()?*+{}]", "\x00", t)
    t = re.sub(r"\\(.)", r"\1", t)
    return [p.strip() for p in t.split("\x00") if p.strip()]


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


def js_checks(text: str) -> list[tuple[int, str]]:
    """(line, text) of every literal inside a positive check of a JS/TS test file."""
    out = []
    for start, part in js_assertions(text):
        if JS_NEG.search("\n".join(part)):
            continue
        for k, ln in enumerate(part):
            if ln.strip().startswith("//"):
                continue
            for s in literals(ln):
                out.append((start + k, s))
            for m in REGEX_LIT.finditer(ln):
                out.extend((start + k, p) for p in regex_pieces(m.group(1)))
    return out


MAESTRO_POS = ("assertVisible", "tapOn", "doubleTapOn", "longPressOn", "scrollUntilVisible", "copyTextFrom",
               "assertTrue")
MAESTRO_NEG = ("assertNotVisible", "notVisible")
YAML_KEY = re.compile(r"^(\s*)(?:-\s+)?([A-Za-z_][\w]*)\s*:\s*(.*)$")


def unquote(v: str) -> str:
    v = re.sub(r"\s+#.*$", "", v.strip()) if not v.strip().startswith(("'", '"')) else v.strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
        v = v[1:-1].replace("''", "'") if v[0] == "'" else v[1:-1]
    return v


def maestro_checks(text: str) -> list[tuple[int, str]]:
    """(line, text) of every positive text check of a Maestro flow (line based; no yaml library needed)."""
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
        out.append((i, v))
        out.extend((i, p) for p in regex_pieces(v))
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
        for line, s in checks:
            if not s or len(s.strip()) < MIN_WORDS:
                continue
            n = norm(s)
            hit = None
            if olds and is_words(s):
                if n in olds_text:
                    hit = next((o for o, on in olds if n in on and gone(on)), None)
                else:
                    hit = next((o for o, on in olds if on in n and gone(on)), None)
                if hit is not None and not gone(n):
                    hit = None
            if hit is None and reads_source and len(n) >= MIN_CODE_PIN and n in code_now \
                    and not IDENT.match(s.strip()) and gone(n):
                hit = s.strip()
            if hit is not None and (name, line) not in seen:
                seen.add((name, line))
                out.append(f'{name}:{line}: still expects "{s.strip()[:90]}" (old text: "{hit[:90]}")')
    return out


# ---------------------------------------------------------------- the repo (impure)

def git(*args: str, cwd: Path = ROOT) -> str:
    r = subprocess.run(["git", *args], cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return r.stdout if r.returncode == 0 else ""


def default_base(root: Path) -> str:
    for ref in ("origin/main", "main"):
        mb = git("merge-base", ref, "HEAD", cwd=root).strip()
        if mb:
            return mb
    return ""


def is_source(path: str) -> bool:
    return path.startswith(SRC_DIRS) and path.endswith(CODE_EXT) and "/node_modules/" not in path \
        and not TEST_NAME.search(path) and "/__tests__/" not in path


def corpus_now(root: Path) -> str:
    parts = []
    for d in SRC_DIRS:
        base = root / d
        if not base.is_dir():
            continue
        for dirpath, dirnames, files in os.walk(base):
            dirnames[:] = [x for x in dirnames if x not in ("node_modules", "__tests__")]
            for f in files:
                if f.endswith(CODE_EXT) and not TEST_NAME.search(f):
                    try:
                        parts.append((Path(dirpath) / f).read_text(encoding="utf-8", errors="replace"))
                    except OSError:
                        pass
    return norm("\n".join(parts))


def test_files(root: Path) -> dict[str, str]:
    """Every test the guard reads: rel path -> text."""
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


def main(argv=None) -> int:
    a = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    a.add_argument("--base", default="", help="compare from this commit (default: merge-base with origin/main)")
    a.add_argument("--root", default=str(ROOT))
    o = a.parse_args(argv)
    root = Path(o.root)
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
    if hits:
        print(f"changed-words guard: {len(hits)} test check(s) still expect text the app no longer has "
              f"(diff {base[:12]}..working tree, {n} app file(s)):")
        for h in hits:
            print("  " + h)
        print("Update this test in the same commit (or make it a negative check that the old text is gone).")
        return 1
    print(f"changed-words guard: no test expects removed app text ({n} app file(s) changed since {base[:12]}).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
