#!/usr/bin/env python3
"""Stale phone-test words (R-932 / TF-031, 7 Dec 2026).

R-932 put ~231 flows into every whole phone run for the first time, and some of them still looked for words the app
no longer shows (the run stops at the first red, so one stale flow hides every flow after it). This lint fails when
a flow the whole run runs (scripts/ci/whole_run_flows.py) looks FOR a text whose words appear nowhere the app's
words can come from.

What is read (positive checks only; a negative check of an old text is fine, and a command marked `optional: true`
is skipped; since R-1099 12a A6.1 the steps inside a `when:` block and its `visible:` condition are read):
  assertVisible, tapOn, doubleTapOn, longPressOn, copyTextFrom, scrollUntilVisible (element), extendedWaitUntil
  (visible), and the FIND / ROW / PAGE values handed to the sub-flows (sub-see, sub-find, sub-progress-row,
  sub-settings-page ...). Inline (`tapOn: "X"`) and nested (`text: "X"`, `element: "X"`) forms.

How a text is checked: it is a Maestro regex. Its literal runs are taken out (escapes undone; `.`, classes,
groups with `|`, `${VAR}`, optional letters break a run; a word cut by such a break is dropped, since the regex may
complete it), split at numbers (numbers are data), and each phrase of words must appear, as consecutive words,
in the corpus: apps/mobile/src, apps/mobile/assets, apps/mobile/plugins, apps/mobile/modules, packages, the QA
fixtures, supabase/functions, and every text the flows type themselves (inputText). Case and punctuation do not
count. Top-level `a|b`: one alternative passing is enough.

A text that is right but not the app's (Android's own share menu, permission and settings screens) is listed in
scripts/ci/stale-flow-words-allowlist.json with its reason: {"texts": {"<the flow's text>": "<why>"}}. An entry no
flow uses any more fails too, so the list never goes stale itself.

Run:  python3 scripts/ci/stale_flow_words.py [--list]        (exit 1 with each flow, line and missing words)
Test: python3 -m unittest discover -s scripts/ci -p 'test_stale_flow_words.py'
Seconds, no network, no pyyaml.
"""
from __future__ import annotations

import json
import re
import sys
from functools import lru_cache
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
QA = ROOT / "apps" / "mobile" / "qa"
ALLOW = HERE / "stale-flow-words-allowlist.json"
CORPUS_DIRS = [
    ROOT / "apps" / "mobile" / "src",
    ROOT / "apps" / "mobile" / "assets",
    ROOT / "apps" / "mobile" / "plugins",
    ROOT / "apps" / "mobile" / "modules",
    ROOT / "packages",
    QA / "fixtures",
    ROOT / "supabase" / "functions",
]
CORPUS_EXT = {".ts", ".tsx", ".js", ".jsx", ".json", ".md", ".csv", ".txt", ".xml", ".kt", ".java", ".swift", ".html"}
MIN_REASON = 12

CMD = re.compile(r"^(\s*)-\s+([A-Za-z]+)\s*:\s*(.*)$")
KEY = re.compile(r"^(\s*)([A-Za-z_]+)\s*:\s*(.*)$")
TEXT_CMDS = {"assertVisible", "tapOn", "doubleTapOn", "longPressOn", "copyTextFrom"}
NESTED_KEYS = {
    "assertVisible": {"text"}, "tapOn": {"text"}, "doubleTapOn": {"text"}, "longPressOn": {"text"},
    "copyTextFrom": {"text"}, "scrollUntilVisible": {"element", "text"}, "extendedWaitUntil": {"visible", "text"},
}
ENV_KEYS = {"FIND", "ROW", "PAGE"}
INPUT = re.compile(r"^\s*-?\s*inputText\s*:\s*(.+)$")


def unquote(v: str) -> str:
    """PURE. A YAML scalar's text: quotes taken off ('' inside single quotes is one '), a trailing comment dropped."""
    v = v.strip()
    if v[:1] in ("'", '"'):
        q = v[0]
        out, i = [], 1
        while i < len(v):
            c = v[i]
            if q == "'" and c == "'" and v[i + 1:i + 2] == "'":
                out.append("'")
                i += 2
                continue
            if q == '"' and c == "\\" and i + 1 < len(v):
                nxt = v[i + 1]
                out.append({'"': '"', "\\": "\\", "n": "\n", "t": "\t"}.get(nxt, "\\" + nxt))
                i += 2
                continue
            if c == q:
                break
            out.append(c)
            i += 1
        return "".join(out)
    return re.sub(r"\s+#.*$", "", v).strip()


def checked_texts(text: str) -> list[tuple[int, str]]:
    """PURE. (line number, text) of every positive text check in one flow (see the module doc)."""
    out: list[tuple[int, str]] = []
    lines = text.splitlines()
    # Commands: a `- name:` line and its body (the lines indented deeper than its dash).
    i = 0
    while i < len(lines):
        m = CMD.match(lines[i])
        if not m:
            i += 1
            continue
        ind, name, rest = len(m.group(1)), m.group(2), m.group(3).strip()
        body: list[tuple[int, str]] = []
        j = i + 1
        while j < len(lines) and (not lines[j].strip() or lines[j].lstrip().startswith("#")
                                  or len(lines[j]) - len(lines[j].lstrip()) > ind):
            body.append((j, lines[j]))
            j += 1
        optional = any(re.match(r"^\s*optional\s*:\s*true\b", b) for _, b in body)
        if name in TEXT_CMDS and rest and not rest.startswith(("{", "[")):
            out.append((i + 1, unquote(rest)))
        elif name in NESTED_KEYS and not optional:
            wanted = NESTED_KEYS[name]
            for k, b in body:
                km = KEY.match(b)
                if not km:
                    continue
                if km.group(2) in ("when", "notVisible", "id"):
                    continue
                if km.group(2) in wanted and km.group(3).strip():
                    out.append((k + 1, unquote(km.group(3))))
        i += 1
    # R-1099 12a A6.1: a `when:` condition is read too: a `visible:` text it waits for that the app no longer has
    # would skip its block without a word (a negative `notVisible:` condition is fine).
    for n, ln in enumerate(lines):
        km = KEY.match(ln)
        if not km or km.group(2) != "when":
            continue
        wind = len(km.group(1))
        j = n + 1
        while j < len(lines) and (not lines[j].strip() or len(lines[j]) - len(lines[j].lstrip()) > wind):
            vm = KEY.match(lines[j])
            if vm and vm.group(2) == "visible":
                if vm.group(3).strip() and not vm.group(3).strip().startswith(("{", "[")):
                    out.append((j + 1, unquote(vm.group(3))))
                else:
                    vind = len(vm.group(1))
                    k = j + 1
                    while k < len(lines) and (not lines[k].strip() or len(lines[k]) - len(lines[k].lstrip()) > vind):
                        tm = KEY.match(lines[k])
                        if tm and tm.group(2) == "text" and tm.group(3).strip():
                            out.append((k + 1, unquote(tm.group(3))))
                        k += 1
            j += 1
    # Sub-flow values: FIND / ROW / PAGE anywhere (they are always looked for).
    for n, ln in enumerate(lines):
        km = KEY.match(ln)
        if km and km.group(2) in ENV_KEYS and km.group(3).strip():
            out.append((n + 1, unquote(km.group(3))))
    # A tapOn with optional: true is a tap on a maybe-there dialog: dropped like the nested optional ones.
    keep: list[tuple[int, str]] = []
    for n, t in out:
        m = CMD.match(lines[n - 1])
        if m and m.group(2) in TEXT_CMDS:
            ind = len(m.group(1))
            j = n
            opt = False
            while j < len(lines) and (not lines[j].strip() or len(lines[j]) - len(lines[j].lstrip()) > ind):
                if re.match(r"^\s*optional\s*:\s*true\b", lines[j]):
                    opt = True
                j += 1
            if opt:
                continue
        keep.append((n, t))
    return sorted(set(keep))


def split_top(pattern: str) -> list[str]:
    """PURE. The top-level alternatives of a regex (a `|` inside a group, a class or after a backslash stays)."""
    parts, cur, depth, i, cls = [], [], 0, 0, False
    while i < len(pattern):
        c = pattern[i]
        if c == "\\" and i + 1 < len(pattern):
            cur.append(pattern[i:i + 2])
            i += 2
            continue
        if cls:
            cls = c != "]"
        elif c == "[":
            cls = True
        elif c == "(":
            depth += 1
        elif c == ")":
            depth = max(0, depth - 1)
        elif c == "|" and depth == 0:
            parts.append("".join(cur))
            cur = []
            i += 1
            continue
        cur.append(c)
        i += 1
    parts.append("".join(cur))
    return parts


BREAK, ANCHOR = object(), object()


def _group_end(p: str, i: int) -> int:
    """PURE. Index of the `)` closing the group that opens at p[i]."""
    depth, cls, j = 0, False, i
    while j < len(p):
        c = p[j]
        if c == "\\":
            j += 2
            continue
        if cls:
            cls = c != "]"
        elif c == "[":
            cls = True
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return j
        j += 1
    return len(p) - 1


def _items(p: str) -> list:
    """PURE. A regex as literal characters, BREAK (anything that is not one known letter) and ANCHOR (^ $)."""
    out: list = []
    i = 0
    while i < len(p):
        c = p[i]
        if c == "$" and p[i + 1:i + 2] == "{":
            j = p.find("}", i)
            out.append(BREAK)
            i = (j + 1) if j > 0 else len(p)
            continue
        if c == "\\" and i + 1 < len(p):
            n = p[i + 1]
            out.append(BREAK if n.isalnum() else n)
            i += 2
            continue
        if c == "[":
            j = i + 1
            if p[j:j + 1] == "]":
                j += 1
            while j < len(p) and p[j] != "]":
                j += 2 if p[j] == "\\" else 1
            out.append(BREAK)
            i = j + 1
            continue
        if c == "(":
            j = _group_end(p, i)
            inner = p[i + 1:j]
            quant = p[j + 1:j + 2] in ("?", "*", "+", "{")
            if inner.startswith("?:"):
                inner = inner[2:]
            elif inner.startswith("?"):
                inner = None
            if inner is None or quant or len(split_top(inner)) > 1:
                out.append(BREAK)
            else:
                out.append(BREAK)
                out.extend(_items(inner))
                out.append(BREAK)
            i = j + 1
            if quant:
                if p[i:i + 1] == "{":
                    k = p.find("}", i)
                    i = (k + 1) if k > 0 else len(p)
                else:
                    i += 1
            continue
        if c in "^$":
            out.append(ANCHOR)
            i += 1
            continue
        if c in "?*+{":
            if out and out[-1] is not BREAK and out[-1] is not ANCHOR:
                out.pop()
            out.append(BREAK)
            if c == "{":
                k = p.find("}", i)
                i = (k + 1) if k > 0 else len(p)
            else:
                i += 1
            continue
        if c == "." or c == "|" or c == ")":
            out.append(BREAK)
            i += 1
            continue
        out.append(c)
        i += 1
    return out


WORD = re.compile(r"[A-Za-z]+")


def norm(s: str) -> str:
    return s.replace("’", "'").replace("‘", "'").replace(" ", " ")


def phrases(pattern: str) -> list[str]:
    """PURE. The word phrases one regex alternative insists on (lower case, single spaces)."""
    items = _items(norm(pattern))
    frags: list[tuple[object, str, object]] = []
    left: object = ANCHOR
    cur: list[str] = []
    for it in items + [ANCHOR]:
        if it is BREAK or it is ANCHOR:
            if cur:
                frags.append((left, "".join(cur), it))
            cur = []
            left = it
        else:
            cur.append(it)
    out: list[str] = []
    for lb, frag, rb in frags:
        # Numbers are data: they split a phrase.
        for piece in re.split(r"[0-9]+", frag):
            words = [(m.start(), m.end(), m.group().lower()) for m in WORD.finditer(piece)]
            if not words:
                continue
            start_cut = piece is not None and frag.startswith(piece) and lb is BREAK and words[0][0] == 0
            end_cut = frag.endswith(piece) and rb is BREAK and words[-1][1] == len(piece)
            # A word glued to a number ("x10") is a piece edge too: keep it (letters only are compared).
            if start_cut:
                words = words[1:]
            if end_cut and words:
                words = words[:-1]
            # A capitalised word after the first is often data (an exercise, a routine, a day) that the app fills
            # into a template: it ends one phrase and is checked as a word of its own.
            cur_p: list[str] = []
            for k, (s0, _, w) in enumerate(words):
                before = piece[:s0].rstrip()
                cap = piece[s0].isupper() and k > 0 and not before.endswith((".", ":", "!", "?", "—", "-", "("))
                if piece[s0].isupper() and k > 0 and not cap:
                    # A capital after a full stop or colon starts a new sentence: a new phrase, not data.
                    if cur_p:
                        out.append(" ".join(cur_p))
                    cur_p = [w]
                    continue
                if cap:
                    if cur_p:
                        out.append(" ".join(cur_p))
                    out.append(w)
                    cur_p = []
                else:
                    cur_p.append(w)
            if cur_p:
                out.append(" ".join(cur_p))
    return out


def corpus_words(texts: list[str]) -> str:
    """PURE. Every text as one ' word word ' string (lower case, letters only), for phrase lookups."""
    return " " + " ".join(" ".join(WORD.findall(norm(t).lower())) for t in texts) + " "


@lru_cache(maxsize=4)
def _word_set(corpus: str) -> frozenset[str]:
    """PURE. Every word with a space on both sides in the corpus: `w in _word_set(c)` is `f" {w} " in c` (R-1174)."""
    return frozenset(corpus.split(" ")[1:-1])


@lru_cache(maxsize=None)
def present(phrase: str, corpus: str) -> bool:
    """PURE. Every word of the phrase is in the corpus, and the phrase is there as consecutive words, allowing TWO
    cuts (a template like `"${name}" is no longer in ${place}` splits a phrase where the app fills words in).
    R-1174: the words first (one look in a set, not a read of the whole corpus), and each phrase once: the flows look
    for 9,160 texts, 2,462 of them different."""
    words = phrase.split()
    if not all(w in _word_set(corpus) for w in words):
        return False
    return f" {phrase} " in corpus or _cuts(words, corpus, 2)


def _cuts(words: list[str], corpus: str, cuts: int) -> bool:
    """PURE. The words are consecutive in the corpus in at most cuts+1 runs."""
    if f" {' '.join(words)} " in corpus:
        return True
    if cuts == 0:
        return False
    return any(f" {' '.join(words[:k])} " in corpus and _cuts(words[k:], corpus, cuts - 1) for k in range(1, len(words)))


def missing(pattern: str, corpus: str) -> list[str]:
    """PURE. The phrases of the best top-level alternative that are not in the corpus ([] = the text is fine)."""
    best: list[str] | None = None
    for alt in split_top(pattern):
        miss = [p for p in phrases(alt) if not present(p, corpus)]
        if best is None or len(miss) < len(best):
            best = miss
        if not miss:
            return []
    return best or []


CODE_EXT = (".ts", ".tsx", ".js", ".jsx", ".kt", ".java", ".swift")


def shown_text(name: str, txt: str) -> str:
    """PURE. R-1099 (TF-174, 20 Dec 2026): the text of a source file that can reach a screen. Code comments are
    never shown, and an old What's new note that names a button in quotes ('Tap "Start empty workout" ...') is no
    proof the button is still there, so neither counts."""
    if name.lower().endswith(CODE_EXT):
        txt = re.sub(r"/\*[\s\S]*?\*/", " ", txt)
        txt = re.sub(r"(?m)^\s*//.*$", " ", txt)
    if name == "whatsNew.ts":
        txt = re.sub(r'"[^"\n]{1,80}"', " ", txt)
    return txt


def read_corpus(flows_text: list[str]) -> str:
    texts: list[str] = []
    for d in CORPUS_DIRS:
        if not d.is_dir():
            continue
        for p in d.rglob("*"):
            if p.is_file() and p.suffix.lower() in CORPUS_EXT and "node_modules" not in p.parts and p.stat().st_size < 3_000_000:
                txt = p.read_text(encoding="utf-8", errors="replace")
                if p.name == "catalogData.ts":
                    # R-1099 12a A6.1: the catalog's search aliases are never shown as names: they do not count.
                    txt = re.sub(r'"aliases":\s*\[[^\]]*\],?', "", txt)
                texts.append(shown_text(p.name, txt))
    # Test data the phone-test scripts plant (gym people, replies, files) is shown by the app, so it counts.
    for p in list(QA.glob("*.sh")) + list(QA.glob("*.py")):
        texts.append(p.read_text(encoding="utf-8", errors="replace"))
    for t in flows_text:
        for ln in t.splitlines():
            m = INPUT.match(ln)
            if m:
                texts.append(unquote(m.group(1)))
    return corpus_words(texts)


def load_allow(path: Path = ALLOW) -> dict[str, str]:
    if not path.is_file():
        return {}
    return dict(json.loads(path.read_text(encoding="utf-8")).get("texts") or {})


def findings(flows: dict[str, str], corpus: str, allow: dict[str, str]) -> tuple[list[str], set[str]]:
    """PURE. (problem lines, allow-list texts that were used)."""
    out: list[str] = []
    used: set[str] = set()
    for name in sorted(flows):
        for n, t in checked_texts(flows[name]):
            if not t.strip():
                continue
            miss = missing(t, corpus)
            if not miss:
                continue
            if t in allow:
                used.add(t)
                continue
            out.append(f"{name}:{n}: looks for {t!r}, but the app has no {', '.join(repr(m) for m in miss)}")
    return out, used


def unused_entries(allow: dict[str, str], used: set[str], every_flow_text: list[str]) -> list[str]:
    """PURE. Allow-list texts no flow needs any more. 1b push (20 Dec 2026): an entry this check did not use can still
    be needed by selector_check.py --all, which reads EVERY flow (iPhone and lab flows too, not only the whole run's),
    so an entry is dead only when no flow file holds it at all."""
    return [t for t in allow if t not in used and not any(t in x for x in every_flow_text)]


def main(argv: list[str]) -> int:
    sys.path.insert(0, str(HERE))
    import whole_run_flows  # noqa: E402

    names = sorted(whole_run_flows.whole_run_flows())
    picked = lint_files.active(argv)
    if picked:  # --files: check only the named flows and their sub-flows; the corpus still reads every flow
        mine = {p.name for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv)}
        names = [n for n in names if n in mine]
    flows = {n: (QA / n).read_text(encoding="utf-8", errors="replace") for n in names}
    every = [p.read_text(encoding="utf-8", errors="replace") for p in QA.glob("*.yaml")]
    corpus = read_corpus(every)
    allow = load_allow()
    bad, used = findings(flows, corpus, allow)
    for t, why in allow.items():
        if len((why or "").strip()) < MIN_REASON:
            bad.append(f"allow-list: {t!r} needs a reason of {MIN_REASON}+ characters")
    if not picked:
        ios = ROOT / ".maestro" / "ios"
        texts = every + [p.read_text(encoding="utf-8", errors="replace") for p in ios.rglob("*.yaml")]
        for t in unused_entries(allow, used, texts):
            bad.append(f"allow-list: {t!r} is in no phone-test flow any more: remove it")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    if "--list" in argv or bad:
        for b in bad:
            print(b)
    print(f"stale flow words: {len(names)} whole-run flows read; {len(bad)} problem(s)")
    if bad:
        print("Fix: make the flow look for the words the app shows TODAY (same check, today's words), or, for a text"
              " that is not the app's (Android's own screens), add it to scripts/ci/stale-flow-words-allowlist.json"
              " with the reason.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
