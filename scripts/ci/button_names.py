#!/usr/bin/env python3
"""Hidden test names on every button (R-874 phase 2, part 7; owner, 3-4 Dec 2026).

Owner, 4 Dec 2026: "I just don't want time wasted in incorrect test cases". A test that finds a button by its
words or its place breaks when the words move; a hidden test name does not. On every push this check:

  (a) REFUSES a new or changed tappable control with no hidden test name:
      - phone app (apps/mobile/src, apps/mobile/app): <Pressable>, <PrimaryButton>, <IconButton>, <Touchable*>,
        <Button>, or any element holding onPress=, needs testID= in its opening tag;
      - admin panel (apps/dashboard/src): <button> or any element holding onClick= needs data-testid=, or a
        Playwright spec that names it (its aria-label, title or plain words) - the admin panel keeps
        Playwright's own find-by-role way (docs/designs/R-874.md, Phase 2 G0 decisions);
      - watch (apps/mobile/android/wear/src/main): .clickable, Chip( or Button( needs Modifier.testTag in the
        same call.
      "Changed" = a line of its opening tag (watch: of its call) was added or edited by the push. Old controls
      nobody touched pass; the count of unnamed ones may only go down (scripts/ci/button-names-baseline.json).
  (b) REFUSES a new hidden name that no test uses (a qa flow, a Playwright spec, a Robolectric test or a phone
      unit test), unless scripts/ci/test-name-exempt.txt lists it with a reason. A name built at run time
      (testID={`set-tick-${ex}-${row}`}) counts as used when a test uses its fixed start ("set-tick-").
  (c) iPhone: React Native hands testID to the iPhone as the accessibility identifier, and a control inside an
      accessible parent (a Pressable, or anything marked accessible) is hidden from the test on iPhone only.
      A NEW name inside such a parent fails; the old count may only go down.
Test files are never scanned for controls. Renamed files are not new (git diff -M).

Usage: button_names.py [--base SHA] [--head SHA] [--summary FILE] [--write-baseline]
A missing or all-zero base (new branch, force push) = the ratchet alone.
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
BASELINE = HERE / "button-names-baseline.json"
EXEMPT = HERE / "test-name-exempt.txt"

PHONE_TAPS = {"Pressable", "PrimaryButton", "IconButton", "TouchableOpacity", "TouchableHighlight",
              "TouchableWithoutFeedback", "Button"}
# Accessible by default on iPhone: what sits inside one of these is merged into it and its own id is hidden.
IOS_ACCESSIBLE = {"Pressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback", "PressScale",
                  "PrimaryButton", "IconButton", "Button"}
WATCH_CALLS = re.compile(r"(?<![\w.])(Chip|Button|CompactChip|CompactButton|ToggleChip|OutlinedButton)\(")
TAG = re.compile(r"<(/?)([A-Za-z][\w.]*)(?=[\s/>])")


# ---------------------------------------------------------------------------------------------- what is an app file
def app_of(path: str) -> str | None:
    p = path.replace("\\", "/")
    low = p.lower()
    if "/test/" in low or "/__tests__/" in low or "/e2e" in low or re.search(r"\.(test|spec)\.\w+$", low):
        return None
    if p.startswith(("apps/mobile/src/", "apps/mobile/app/")) and p.endswith((".tsx", ".jsx")):
        return "phone"
    if p.startswith("apps/dashboard/src/") and p.endswith((".tsx", ".jsx")):
        return "admin"
    if p.startswith("apps/mobile/android/wear/src/main/") and p.endswith(".kt"):
        return "watch"
    return None


# ---------------------------------------------------------------------------------------------- JSX reading
def _skip_string(text: str, i: int) -> int:
    """i sits on a quote; return the index just past its closing quote (template literals nest ${...})."""
    q = text[i]
    i += 1
    n = len(text)
    while i < n:
        c = text[i]
        if c == "\\":
            i += 2
            continue
        if q == "`" and text.startswith("${", i):
            i = _skip_braces(text, i + 1)
            continue
        if c == q:
            return i + 1
        i += 1
    return n


def _skip_braces(text: str, i: int) -> int:
    """i sits on '{'; return the index just past its matching '}'."""
    depth = 0
    n = len(text)
    while i < n:
        c = text[i]
        if c in "'\"`":
            i = _skip_string(text, i)
            continue
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return n


def _tag_end(text: str, i: int) -> int:
    """i is just after '<Tag'; return the index of the '>' that ends the opening tag."""
    n = len(text)
    while i < n:
        c = text[i]
        if c == "{":
            i = _skip_braces(text, i)
            continue
        if c in "'\"":
            i = _skip_string(text, i)
            continue
        if c == ">":
            return i
        if c == "<":  # not a tag after all (a comparison, a generic): stop here
            return i - 1
        i += 1
    return n - 1


def _line_of(starts: list[int], pos: int) -> int:
    lo, hi = 0, len(starts) - 1
    while lo < hi:
        mid = (lo + hi + 1) // 2
        if starts[mid] <= pos:
            lo = mid
        else:
            hi = mid - 1
    return lo + 1


def _line_starts(text: str) -> list[int]:
    return [0] + [m.end() for m in re.finditer(r"\n", text)]


def _literal(attrs: str, name: str) -> str | None:
    m = re.search(r"(?<![\w-])" + re.escape(name) + r"\s*=\s*(?:\"([^\"]*)\"|'([^']*)'|\{\s*[\"']([^\"']*)[\"']\s*\})", attrs)
    if not m:
        return None
    return next(g for g in m.groups() if g is not None)


def _id_of(attrs: str, key: str) -> str | None:
    """The hidden name in an opening tag: a literal, or a template's fixed start + '*', or '{expr}'."""
    lit = _literal(attrs, key)
    if lit is not None:
        return lit
    m = re.search(r"(?<![\w-])" + re.escape(key) + r"\s*=\s*\{\s*`([^`]*)`\s*\}", attrs)
    if m:
        return m.group(1).split("${", 1)[0] + "*"
    if re.search(r"(?<![\w-])" + re.escape(key) + r"\s*=", attrs):
        return "{expr}"
    return None


def jsx_elements(text: str):
    """Every opening tag: dict(tag, start, end, line, end_line, attrs, close). Closing tags come as close=True
    with attrs ''."""
    starts = _line_starts(text)
    out = []
    i = 0
    n = len(text)
    while True:
        m = TAG.search(text, i)
        if not m:
            break
        if m.group(1):  # </Tag>
            out.append({"tag": m.group(2), "start": m.start(), "end": m.end(), "line": _line_of(starts, m.start()),
                        "end_line": _line_of(starts, m.start()), "attrs": "", "close": True, "self": False})
            i = m.end()
            continue
        end = _tag_end(text, m.end())
        attrs = text[m.end():end]
        selfc = attrs.rstrip().endswith("/")
        out.append({"tag": m.group(2), "start": m.start(), "end": end, "line": _line_of(starts, m.start()),
                    "end_line": _line_of(starts, end), "attrs": attrs, "top": _top_attrs(attrs), "close": False,
                    "self": selfc})
        i = m.end()
        if i >= n:
            break
    return out


def _top_attrs(attrs: str) -> str:
    """The tag's own attributes: a {...} value holding JSX (footer={<PrimaryButton onPress=... />}) is emptied,
    so a child's onPress or testID is never read as the parent's."""
    out = []
    i, n = 0, len(attrs)
    while i < n:
        c = attrs[i]
        if c == "{":
            j = _skip_braces(attrs, i)
            inner = attrs[i:j]
            out.append("{}" if TAG.search(inner) else inner)
            i = j
            continue
        if c in "'\"":
            j = _skip_string(attrs, i)
            out.append(attrs[i:j])
            i = j
            continue
        out.append(c)
        i += 1
    return "".join(out)


def _inner_words(text: str, el: dict) -> str | None:
    """Plain words right after a tag (`<button ...>Save</button>`, or inside its first <Text>)."""
    if el["self"]:
        return None
    rest = text[el["end"] + 1: el["end"] + 400]
    rest = re.sub(r"^\s*(<Text\b[^>]*>)?", "", rest)
    m = re.match(r"\s*([A-Za-z][^<>{}();=]*?)\s*<", rest)
    return m.group(1).strip() if m and m.group(1).strip() else None


# R-1099 12a A6.3, Open from build (7): a label chosen by a condition, `{busy ? 'Removing…' : 'Remove demo data'}`.
_CHOICE = r"""\{\s*[^{}?]*?\?\s*(['"`])([^'"`\n]{1,60})\1\s*:\s*(['"`])([^'"`\n]{1,60})\3\s*\}"""


def _choice_words(text: str, el: dict) -> list[str]:
    """The two sides of a choice label that is a tap control's label (accessibilityLabel, aria-label, label or
    title = {c ? 'A' : 'B'}) or its words (right after the tag, or inside its first <Text>). Sides built from
    ${...} are left out."""
    sides = None
    for name in ("accessibilityLabel", "aria-label", "label", "title"):
        m = re.search(r"(?<![\w-])" + re.escape(name) + r"\s*=\s*" + _CHOICE, el["top"])
        if m:
            sides = (m.group(2), m.group(4))
            break
    if sides is None and not el["self"]:
        rest = re.sub(r"^\s*(<Text\b[^>]*>)?", "", text[el["end"] + 1: el["end"] + 400])
        m = re.match(r"\s*" + _CHOICE, rest)
        if m:
            sides = (m.group(2), m.group(4))
    return [s for s in (sides or ()) if "${" not in s]


def _accessible(el: dict) -> bool:
    a = el["top"]
    if re.search(r"(?<![\w-])accessible\s*=\s*\{\s*false\s*\}", a):
        return False
    if re.search(r"(?<![\w-])accessible(?![\w-])(?!\s*=\s*\{\s*false)", a):
        return True
    return el["tag"] in IOS_ACCESSIBLE


def controls(path: str, text: str, platform: str = "ios") -> list[dict]:
    """Tappable controls of one app file: dict(app, path, line, end_line, tag, name, label, ios_hidden).
    platform: 'ios' (default: the strict side) marks a name inside an accessible parent as hidden; on 'android'
    React Native keeps a child's id visible inside an accessible parent, so nothing is hidden there."""
    app = app_of(path)
    if app == "watch":
        return _watch_controls(path, text)
    if app not in ("phone", "admin"):
        return []
    out = []
    stack: list[dict] = []
    # Comments are not controls: blank them (same length, newlines kept, so line numbers stay true).
    blank = lambda m: re.sub(r"[^\n]", " ", m.group(0))  # noqa: E731
    text = re.sub(r"/\*.*?\*/", blank, text, flags=re.S)
    text = re.sub(r"(?m)^\s*//[^\n]*", blank, text)
    for el in jsx_elements(text):
        if el["close"]:
            for k in range(len(stack) - 1, -1, -1):
                if stack[k]["tag"] == el["tag"]:
                    del stack[k:]
                    break
            continue
        a = el["top"]
        if app == "phone":
            tap = el["tag"] in PHONE_TAPS or re.search(r"(?<![\w.])onPress\s*=", a)
            key = "testID"
        else:
            tap = el["tag"] == "button" or re.search(r"(?<![\w.])onClick\s*=", a)
            key = "data-testid"
        name = _id_of(a, key)
        if tap:
            label = (_literal(a, "accessibilityLabel") or _literal(a, "aria-label") or _literal(a, "label")
                     or _literal(a, "title") or _inner_words(text, el))
            inside = app == "phone" and platform == "ios" and any(_accessible(s) for s in stack)
            out.append({"app": app, "path": path, "line": el["line"], "end_line": el["end_line"], "tag": el["tag"],
                        "name": name, "label": label, "ios_hidden": inside and name is not None,
                        "inside_accessible": inside, "start": el["start"], "end": el["end"], "attrs": a,
                        "choice_labels": [] if label else _choice_words(text, el)})
        elif app == "phone" and platform == "ios" and name is not None and any(_accessible(s) for s in stack):
            out.append({"app": app, "path": path, "line": el["line"], "end_line": el["end_line"], "tag": el["tag"],
                        "name": name, "label": None, "ios_hidden": True, "not_a_control": True})
        if not el["self"]:
            stack.append(el)
    return out


def _paren_span(text: str, open_idx: int) -> int:
    depth = 0
    i = open_idx
    n = len(text)
    while i < n:
        c = text[i]
        if c == '"':
            i = _skip_string(text, i)
            continue
        if c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return n - 1


def _enclosing_open(text: str, pos: int) -> int | None:
    depth = 0
    for i in range(pos - 1, max(-1, pos - 4000), -1):
        c = text[i]
        if c == ")":
            depth += 1
        elif c == "(":
            if depth == 0:
                return i
            depth -= 1
        elif c in "{}" and depth == 0:
            return None
    return None


def _watch_controls(path: str, text: str) -> list[dict]:
    starts = _line_starts(text)
    out = []
    code = re.sub(r"//[^\n]*|^[ \t]*import [^\n]*", lambda m: " " * len(m.group(0)), text, flags=re.M)
    for m in re.finditer(r"\.clickable\b", code):
        o = _enclosing_open(code, m.start())
        # .then(if (ambient) Modifier else Modifier.clickable(...)): the chain's own call is further out
        while o is not None and re.search(r"(?:\bthen|\bif|\bclickable)\s*$", code[max(0, o - 12):o]):
            o = _enclosing_open(code, o)
        if o is not None:
            a, b = o, _paren_span(code, o)
        else:  # a modifier kept in a val: the statement's lines
            a = code.rfind("\n", 0, m.start()) + 1
            a = code.rfind("\n", 0, max(0, a - 1)) + 1
            b = code.find("\n", m.end())
        span = code[a:b + 1]
        t = re.search(r"testTag\(\s*\"([^\"]*)\"", span)
        named = t.group(1) if t else ("{expr}" if "testTag(" in span else None)
        out.append({"app": "watch", "path": path, "line": _line_of(starts, m.start()),
                    "end_line": _line_of(starts, m.start()), "tag": ".clickable", "name": named, "label": None,
                    "ios_hidden": False})
    for m in WATCH_CALLS.finditer(code):
        o = m.end() - 1
        b = _paren_span(code, o)
        span = code[o:b + 1]
        t = re.search(r"testTag\(\s*\"([^\"]*)\"", span)
        named = t.group(1) if t else ("{expr}" if "testTag(" in span else None)
        out.append({"app": "watch", "path": path, "line": _line_of(starts, m.start()),
                    "end_line": _line_of(starts, m.start()), "tag": m.group(1), "name": named, "label": None,
                    "ios_hidden": False})
    return out


# ---------------------------------------------------------------------------------------------- names that are used
NEW_NAME = [
    re.compile(r"(?<![\w-])testID\s*=\s*(?:\"([^\"]+)\"|'([^']+)'|\{\s*[\"']([^\"']+)[\"']\s*\}|\{\s*`([^`]+)`\s*\})"),
    re.compile(r"(?<![\w-])data-testid\s*=\s*(?:\"([^\"]+)\"|'([^']+)'|\{\s*[\"']([^\"']+)[\"']\s*\}|\{\s*`([^`]+)`\s*\})"),
    re.compile(r"testTag\(\s*\"([^\"]+)\"\s*\)"),
]


def names_in_line(line: str) -> list[str]:
    """Hidden names written on one source line. A template gives its fixed start + '*'."""
    out = []
    for rx in NEW_NAME:
        for m in rx.finditer(line):
            v = next(g for g in m.groups() if g is not None)
            if "${" in v:
                v = v.split("${", 1)[0] + "*"
            out.append(v)
    return out


def is_used(name: str, corpus: str) -> bool:
    if name.endswith("*"):
        stem = name[:-1]
        return len(stem) >= 4 and stem in corpus
    return name in corpus


def read_exempt(text: str) -> tuple[dict[str, str], list[str]]:
    """{name: reason}, problems. A line: `name  # reason`. A name ending in * covers every name starting so."""
    names, bad = {}, []
    for n, raw in enumerate(text.splitlines(), 1):
        s = raw.strip()
        if not s or s.startswith("#"):
            continue
        name, _, reason = s.partition("#")
        name, reason = name.strip(), reason.strip()
        if not name or len(reason) < 8:
            bad.append(f"test-name-exempt.txt line {n}: '{s}' needs a reason after '#' (why no test uses it)")
            continue
        names[name] = reason
    return names, bad


def exempted(name: str, exempt: dict[str, str]) -> bool:
    if name in exempt:
        return True
    return any(e.endswith("*") and name.startswith(e[:-1]) for e in exempt)


# ---------------------------------------------------------------------------------------------- the diff
def added_lines(diff: str) -> dict[str, set[int]]:
    """path -> line numbers (in the new file) added or changed by a `git diff -U0 -M`."""
    out: dict[str, set[int]] = {}
    path = None
    ln = 0
    for row in diff.splitlines():
        if row.startswith("+++ "):
            p = row[4:].strip()
            path = p[2:] if p.startswith("b/") else None
            if path:
                out.setdefault(path, set())
            continue
        m = re.match(r"^@@ -\S+ \+(\d+)(?:,(\d+))? @@", row)
        if m:
            ln = int(m.group(1))
            continue
        if path is None or row.startswith(("---", "diff --git", "\\")):
            continue
        if row.startswith("+"):
            out[path].add(ln)
            ln += 1
        elif row.startswith(" "):
            ln += 1
    return out


def _spec_names(label: str | None, spec_corpus: str) -> bool:
    """An admin button counts as named when a Playwright spec quotes its words (role name, text or title)."""
    if not label or len(label) < 3:
        return False
    return any(q + label + q in spec_corpus for q in ("'", '"', "`")) or f"/{re.escape(label)}" in spec_corpus \
        or f"/{label}" in spec_corpus


def check_changes(files: dict[str, str], added: dict[str, set[int]], corpus: str, exempt: dict[str, str],
                  spec_corpus: str = "") -> list[str]:
    """Problems for the changed lines. files: path -> new text (app files the push touched)."""
    bad = []
    for path, lines in sorted(added.items()):
        app = app_of(path)
        if not app or path not in files or not lines:
            continue
        text = files[path]
        for c in controls(path, text):
            if not any(c["line"] <= n <= c["end_line"] for n in lines):
                continue
            where = f"{path}:{c['line']}"
            if c.get("not_a_control"):
                pass
            elif c["name"] is None:
                if app == "admin" and _spec_names(c["label"], spec_corpus):
                    continue  # named by a Playwright spec (role name or words)
                key = {"phone": "testID=", "admin": "data-testid= (or a spec that names it)",
                       "watch": "Modifier.testTag(...)"}[app]
                bad.append(f"{where}: a new or changed {c['tag']} has no hidden test name; add {key}")
                continue
            if c["ios_hidden"]:
                bad.append(f"{where}: '{c['name']}' sits inside an accessible parent, so the iPhone hides it from "
                           "tests; put the name on the parent, or mark the parent accessible={false}")
        src = text.splitlines()
        for n in sorted(lines):
            if n - 1 >= len(src):
                continue
            for name in names_in_line(src[n - 1]):
                if not is_used(name, corpus) and not exempted(name, exempt):
                    bad.append(f"{path}:{n}: the new hidden name '{name}' is used by no test (qa flow, Playwright "
                               "spec, Robolectric or phone unit test); use it, or list it in "
                               "scripts/ci/test-name-exempt.txt with a reason")
    return bad


# ---------------------------------------------------------------------------------------------- whole-tree counts
def app_files(root: Path = ROOT) -> list[Path]:
    out = []
    for d in ("apps/mobile/src", "apps/mobile/app", "apps/dashboard/src", "apps/mobile/android/wear/src/main"):
        base = root / d
        if base.is_dir():
            for p in base.rglob("*"):
                if p.is_file() and app_of(p.relative_to(root).as_posix()):
                    out.append(p)
    return sorted(out)


def corpus_text() -> str:
    parts = []
    for d, pat in (("apps/mobile/qa", "*.yaml"), ("apps/dashboard/e2e", "*.*js"), ("apps/dashboard/e2e", "*.ts"),
                   ("apps/mobile/android/wear/src/test", "*.kt"), ("apps/mobile/test", "*.ts"),
                   ("apps/mobile/test", "*.tsx")):
        base = ROOT / d
        if base.is_dir():
            for p in base.rglob(pat):
                try:
                    parts.append(p.read_text(encoding="utf-8", errors="replace"))
                except OSError:
                    continue
    return "\n".join(parts)


def spec_text() -> str:
    base = ROOT / "apps/dashboard/e2e"
    if not base.is_dir():
        return ""
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in base.rglob("*") if p.is_file()
                     and p.suffix in (".js", ".mjs", ".ts"))


def count_all(spec_corpus: str | None = None) -> dict[str, int]:
    spec_corpus = spec_text() if spec_corpus is None else spec_corpus
    c = {"phone": 0, "admin": 0, "watch": 0, "iphone_hidden": 0}
    for p in app_files():
        rel = p.relative_to(ROOT).as_posix()
        for k in controls(rel, p.read_text(encoding="utf-8", errors="replace")):
            if k["ios_hidden"]:
                c["iphone_hidden"] += 1
            if k.get("not_a_control") or k["name"] is not None:
                continue
            if k["app"] == "admin" and _spec_names(k["label"], spec_corpus):
                continue
            c[k["app"]] += 1
    return c


def named_labels(root: Path = ROOT) -> dict[str, dict]:
    """Phone words -> {'ids': names of controls with these words, 'unnamed': controls with them and no name,
    'files': repo paths of the controls with these words (R-1099 12a A6.3, additive)}.
    tap_lint.py refuses a new tap by words only when EVERY phone control with those words has a name.
    root: the repo root (tests point it at a temp tree)."""
    out: dict[str, dict] = {}
    for p in app_files(root):
        rel = p.relative_to(root).as_posix()
        if app_of(rel) != "phone":
            continue
        for k in controls(rel, p.read_text(encoding="utf-8", errors="replace")):
            if k.get("not_a_control"):
                continue
            # Open from build (7), decided 19 Dec 2026: each side of a tap control's choice label counts as an
            # UNNAMED control with those words, so R-874's "an unnamed control shares the words" rule clears it.
            for side in k.get("choice_labels") or ():
                e = out.setdefault(side, {"ids": set(), "unnamed": 0, "files": set()})
                e["files"].add(rel)
                e["unnamed"] += 1
            if not k["label"]:
                continue
            e = out.setdefault(k["label"], {"ids": set(), "unnamed": 0, "files": set()})
            e["files"].add(rel)
            if k["name"] in (None, "{expr}"):
                e["unnamed"] += 1
            else:
                e["ids"].add(k["name"])
    return out


def ratchet(base: dict, now: dict) -> list[str]:
    out = []
    for k, v in now.items():
        if v > base.get(k, 0):
            what = "controls inside an accessible parent (hidden on iPhone)" if k == "iphone_hidden" else \
                f"unnamed {k} controls"
            out.append(f"{what} went UP: {base.get(k, 0)} -> {v}")
    return out


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def main(argv) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    args = argv[1:]

    def opt(n, d=None):
        return args[args.index(n) + 1] if n in args and args.index(n) + 1 < len(args) else d

    specs = spec_text()
    now = count_all(specs)
    if "--write-baseline" in args:
        BASELINE.write_text(json.dumps(now, indent=2) + "\n", encoding="utf-8")
        print(f"baseline written: {now}")
        return 0
    base_count = json.loads(BASELINE.read_text(encoding="utf-8"))
    problems = ratchet(base_count, now)
    lower = [k for k, v in now.items() if v < base_count.get(k, 0)]
    if lower:
        print(f"went down ({', '.join(lower)}): lower scripts/ci/button-names-baseline.json "
              "(button_names.py --write-baseline)")
    exempt, bad = read_exempt(EXEMPT.read_text(encoding="utf-8") if EXEMPT.exists() else "")
    head = git("rev-parse", opt("--head", "HEAD")).strip()
    base = opt("--base", "")
    ok_base = base and set(base) != {"0"} and git("cat-file", "-t", base).strip() == "commit"
    if ok_base:
        mb = git("merge-base", base, head).strip() or base
        diff = git("diff", "-M", "-U0", f"{mb}..{head}", "--", "apps/mobile/src", "apps/mobile/app",
                   "apps/dashboard/src", "apps/mobile/android/wear/src/main")
        added = {p: s for p, s in added_lines(diff).items() if app_of(p)}
        files = {p: git("show", f"{head}:{p}") for p in added}
        bad += check_changes(files, added, corpus_text(), exempt, specs)
    else:
        print("no usable base commit: the ratchet alone")
    md = "\n".join([
        "## Hidden test names on buttons (R-874 part 7)", "",
        f"Unnamed controls: phone {now['phone']}, admin {now['admin']}, watch {now['watch']} "
        f"(may only go down; baseline {base_count.get('phone')}/{base_count.get('admin')}/{base_count.get('watch')}). "
        f"Names hidden on iPhone by an accessible parent: {now['iphone_hidden']}.",
    ]) + "\n"
    for b in bad + problems:
        print(f"::error::{b}")
    print(md)
    s = opt("--summary")
    if s:
        with open(s, "a", encoding="utf-8") as f:
            f.write(md)
    return 1 if bad or problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
