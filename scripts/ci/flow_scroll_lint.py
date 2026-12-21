#!/usr/bin/env python3
"""Phone-test scroll lint (12 Nov 2026, after the 0.77.0 gate rounds).

Why: a Maestro `assertVisible` / `extendedWaitUntil` / `tapOn` never scrolls (trap 7). On a page that
scrolls, what a flow checks can sit just below the bottom edge (his phone: 360 dp, font 1.3) or just
above the top edge (Back from a share menu leaves the page where it was: UATF61, 0.77.0 round 5). A
check like that passes for weeks and then fails a 4-hour round. The fix is a scroll before the check,
through one shared sub-flow:

    - runFlow:
        file: sub-see.yaml          # look down, then up, then assert (no scroll when already in view)
        env:
          FIND: "Share to an AI app"

(sub-find.yaml does the same, centred, before a tap.)

What this checks: every Maestro command in apps/mobile/qa/*.yaml that asserts, waits for or taps a TEXT
or an id that the app shows on a page that SCROLLS. The scrolling pages are listed in one file,
apps/mobile/qa/scrollable-screens.yaml, which this script writes from the app's own code
(`--write-screens`; CI fails when it is out of date, so a new page is listed the day it is added). A
text "is on a scrolling page" when it is one of the strings or testIDs in that page's code (the route
file and what it imports, two levels deep).

A check is fine when:
  - it goes through sub-see / sub-find (or the journeys' xc-/xj-sub-find) with FIND = its target, or
    the command just before it is a scrollUntilVisible of the same target;
  - it says on purpose that the thing must be in view WITHOUT scrolling: a comment line
    `# in-view: <reason>` right above it (a pinned button, a pop-up, the top of a page just opened);
  - its target is in the file's `pinned:` list (the tab bar, pinned buttons, Android's own dialogs).

Existing flows are counted per file in scripts/ci/flow-scroll-baseline.json: a count may only go DOWN.
A new flow, or a new bare check in an old one, fails CI with the file, line and the fix. Bare taps and
'runFlow: when: visible' conditions on a scrolling page have their own count per flow (the baseline's "_taps",
21 Dec 2026): until then a bare tap was only a warning, and TF-101 (a tap below the fold at 360 dp / font 1.3)
and TF-114 (a 'when: visible' tick skipped because the box sat under the screen) each cost an owner-phone run.
A tap inside a 'when: visible' block on the same target counts as seen (the condition just saw it).

Usage:
  flow_scroll_lint.py                 check (CI); exit 1 on a new bare check or a stale screens file
  flow_scroll_lint.py --list [FLOW]   every bare check, with line numbers
  flow_scroll_lint.py --update        write the lower counts into the baseline
  flow_scroll_lint.py --write-screens regenerate apps/mobile/qa/scrollable-screens.yaml (keeps `pinned:`)
  flow_scroll_lint.py --fix FLOW...   rewrite the plain bare assert/wait checks in these flows to the helper
  flow_scroll_lint.py --fix --taps FLOW...   then the plain bare taps (the helper goes before the tap)
"""
from __future__ import annotations

import functools
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

try:
    import yaml
except ImportError:  # the release gate imports flows_to_check (which imports this) without pyyaml; it reads no yaml
    yaml = None

# R-1067: the landing robot points this at a land branch's worktree (FLOWS_ROOT); unset = this repo, as before.
ROOT = Path(os.environ["FLOWS_ROOT"]).resolve() if os.environ.get("FLOWS_ROOT") else Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
SRC = ROOT / "apps" / "mobile" / "src"
APP = SRC / "app"
SCREENS = QA / "scrollable-screens.yaml"
BASELINE = Path(__file__).with_name("flow-scroll-baseline.json")

# Matched by exact file name (R-886: "ends with" let any "*sub-see.yaml" count). sub-see-id.yaml is sub-see for
# a check by id (element: {id: FIND}).
HELPERS = ("sub-see.yaml", "sub-see-id.yaml", "sub-find.yaml", "xc-sub-find.yaml", "xj-sub-find.yaml")
CHECKS = ("assertVisible", "tapOn", "extendedWaitUntil", "doubleTapOn", "longPressOn")
GATED = ("assertVisible", "extendedWaitUntil")
SCROLLS = re.compile(r"\b(ScrollView|FlatList|SectionList|FlashList|KeyboardAwareScrollView)\b")
# Files whose words are everywhere and say nothing about one page.
SKIP_DIRS = ("components/ui/", "theme/", "db/", "engine/")
# Imports followed from a page: 3 reaches a card's own words file (Gym tab -> ShopScreen -> StaffDoorCard ->
# staffDoor.ts). At 2 the lint never saw the staff-door privacy line, and u458 failed on it (run 43220408476).
DEPTH = 3

# ------------------------------------------------------------------ the app side: pages and their words

IMPORT = re.compile(r"""(?:import|export)\s[^'"]*?from\s+['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)""")


# R-1099 12a A5.1: the pure path and word helpers below are cached per run. On Windows each Path.resolve / is_file is
# slow, and every route walks the same imports twice (screens and words): uncached, one run took 144 s even with
# --files, over the pre-push's limit. Same results, read once.
@functools.lru_cache(maxsize=None)
def resolve(spec: str, here: Path) -> Path | None:
    if spec.startswith("@/"):
        base = SRC / spec[2:]
    elif spec.startswith("."):
        base = (here.parent / spec).resolve()
    else:
        return None
    for cand in (base, Path(str(base) + ".tsx"), Path(str(base) + ".ts"), base / "index.tsx", base / "index.ts"):
        if cand.is_file():
            return cand
    return None


def rel(p: Path) -> str:
    return p.resolve().relative_to(ROOT).as_posix()


_text_cache: dict[Path, str] = {}


def text_of(p: Path) -> str:
    if p not in _text_cache:
        _text_cache[p] = p.read_text(encoding="utf-8", errors="replace")
    return _text_cache[p]


@functools.lru_cache(maxsize=None)
def _src_rel(p: Path) -> str | None:
    """p's path under the app's src folder (posix), or None when it is outside."""
    try:
        return p.resolve().relative_to(SRC.resolve()).as_posix()
    except ValueError:
        return None


def reached(route: Path, depth: int = DEPTH) -> list[Path]:
    """The route file and the app files it imports, `depth` levels deep (never the shared ui kit)."""
    seen, frontier = [route], [route]
    for _ in range(depth):
        nxt = []
        for f in frontier:
            for m in IMPORT.finditer(text_of(f)):
                p = resolve(m.group(1) or m.group(2), f)
                if p is None or p in seen or p.suffix not in (".ts", ".tsx"):
                    continue
                r = _src_rel(p)
                if r is None or r.startswith(SKIP_DIRS):
                    continue
                seen.append(p)
                nxt.append(p)
        frontier = nxt
    return seen


def scrolls(files: list[Path]) -> bool:
    for f in files:
        t = text_of(f)
        if SCROLLS.search(t):
            return True
        if re.search(r"<Screen\b", t) and "scroll={false}" not in t:
            return True
    return False


STR = re.compile(r"""'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`""", re.S)
JSX_TEXT = re.compile(r">\s*([^<>{}\n][^<>{}]*?)\s*<")
TESTID = re.compile(r"""testID=\{?\s*['"`]([^'"`$]+)['"`]""")


@functools.lru_cache(maxsize=None)
def words_of(f: Path) -> set[str]:
    """Every string, template piece and JSX text in an app file that looks like words on screen."""
    return words_in(text_of(f))


def _quotes_even(s: str) -> bool:
    """True when ' \" and ` each appear an even number of times (unescaped) in s: s opens no string."""
    s = re.sub(r"\\.", "", s)
    bare = re.sub(r"""'[^']*'|"[^"]*\"""", "", s)  # a backtick inside '...' or "..." opens nothing
    return s.count("'") % 2 == 0 and s.count('"') % 2 == 0 and bare.count("`") % 2 == 0


def strip_comments(t: str) -> str:
    """R-930 (TF-009): the text with // and /* */ comments blanked, every newline kept. A comment is words for the
    reader of the code, never for the person on the screen: an apostrophe pair in a comment ("the join's ... the
    welcome's") read as a quoted string turned the journey gate red on a comment-only push.
    Line by line: a // or /* counts only when the text before it on its line opens no string (even ' \" `) and the
    // is not after ':' or a backslash (a URL, an escaped slash in a regex). Inside a multi-line `...` string nothing
    is stripped. When it cannot tell (an apostrophe in JSX text before the //, or a closing tag after it:
    `<Text>It's ready, you're set // or later</Text>`), the line is kept as it is."""
    out = []
    in_block = False
    in_tpl = False
    for line in t.split("\n"):
        head = ""
        if in_block:
            end = line.find("*/")
            if end < 0:
                out.append("")
                continue
            head, line = " " * (end + 2), line[end + 2:]
            in_block = False
        if in_tpl:
            # still inside a backtick string that opened above: keep it up to its closing backtick, read the rest
            m = re.search(r"(?<!\\)(?:\\\\)*`", line)
            if not m:
                out.append(head + line)
                continue
            head, line = head + line[:m.end()], line[m.end():]
            in_tpl = False
        res = ""
        rest = line
        while True:
            m = re.search(r"(?<![:\\])(?://|/\*)", rest)
            if not m or not _quotes_even(res + rest[:m.start()]):
                res += rest
                break
            if m.group(0) == "//" and (res + rest[:m.start()]).strip() and "</" in rest[m.end():]:
                res += rest  # JSX text with '//' in it, closed on the same line: screen words, not a comment
                break
            res += rest[:m.start()]
            if m.group(0) == "//":
                break
            end = rest.find("*/", m.end())
            if end < 0:
                in_block = True
                break
            res += " "
            rest = rest[end + 2:]
        # a backtick inside a '...' or "..." string (s.split("`")) opens no template
        bare = re.sub(r"""'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*\"""", "", re.sub(r"\\.", "", res))
        if bare.count("`") % 2 == 1 and not in_block:
            in_tpl = True
        out.append(head + res)
    return "\n".join(out)


def words_in(t: str) -> set[str]:
    t = strip_comments(t)
    t = re.sub(r"^\s*(import|export)\s.*?from\s+['\"][^'\"]+['\"];?", "", t, flags=re.M)
    out = set()
    for m in STR.finditer(t):
        s = m.group(1) if m.group(1) is not None else m.group(2) if m.group(2) is not None else m.group(3)
        for piece in re.split(r"\$\{[^}]*\}", s or ""):
            piece = piece.replace("\\'", "'").replace('\\"', '"').strip()
            if looks_like_words(piece):
                out.add(piece)
    for m in JSX_TEXT.finditer(t):
        piece = " ".join(m.group(1).split())
        if looks_like_words(piece):
            out.add(piece)
    return out


def looks_like_words(s: str) -> bool:
    if len(s) < 3 or not re.search(r"[A-Za-z]{2}", s):
        return False
    if re.fullmatch(r"[a-z0-9_.\-/:@#]+", s) or re.search(r"[{};=]|=>|\(\)", s):
        return False  # code, keys, paths, imports
    return True


@functools.lru_cache(maxsize=None)
def ids_of(f: Path) -> set[str]:
    return ids_in(text_of(f))


def ids_in(t: str) -> set[str]:
    return set(TESTID.findall(strip_comments(t)))  # R-930: a commented-out testID is on no screen


def route_files() -> list[Path]:
    out = []
    for p in sorted(APP.rglob("*.tsx")):
        name = p.name
        if name.startswith("_layout") or name.startswith("+") or p.parent.name == "app" and name.startswith("qa-"):
            continue
        out.append(p)
    return out


def load_screens_file() -> dict:
    if not SCREENS.is_file():
        return {}
    return yaml.safe_load(SCREENS.read_text(encoding="utf-8")) or {}


def computed_screens(hand: dict) -> list[dict]:
    rows = []
    for r in route_files():
        files = reached(r)
        rows.append({"route": rel(r), "scrolls": scrolls(files)})
    for extra in hand.get("overlays") or []:
        p = ROOT / extra
        if p.is_file():
            rows.append({"route": extra, "scrolls": scrolls(reached(p, 1))})
    return rows


def write_screens(hand: dict) -> str:
    rows = computed_screens(hand)
    lines = [
        "# Pages of the member app that SCROLL, and so can hide what a phone-test flow checks (trap 7).",
        "# Read by scripts/ci/flow_scroll_lint.py. The `screens:` list is WRITTEN by that script from the app's",
        "# code (python3 scripts/ci/flow_scroll_lint.py --write-screens); CI fails when it is out of date.",
        "# Edit only `overlays:` (full-screen pop-ups drawn by a layout, not a route) and `pinned:` (texts that",
        "# never scroll away: the tab bar, buttons pinned to the bottom, Android's own dialogs).",
        "",
        "overlays:",
    ]
    for o in hand.get("overlays") or []:
        lines.append(f"  - {o}")
    lines.append("")
    lines.append("pinned:")
    for p in hand.get("pinned") or []:
        lines.append("  - " + json.dumps(p, ensure_ascii=False))
    lines.append("")
    lines.append("screens:")
    for row in rows:
        lines.append(f"  - {{route: \"{row['route']}\", scrolls: {'true' if row['scrolls'] else 'false'}}}")
    return "\n".join(lines) + "\n"


def scrolling_words(conf: dict) -> tuple[set[str], set[str]]:
    words, ids = set(), set()
    for row in conf.get("screens") or []:
        if not row.get("scrolls"):
            continue
        p = ROOT / row["route"]
        if not p.is_file():
            continue
        depth = 1 if row["route"] in (conf.get("overlays") or []) else DEPTH
        for f in reached(p, depth):
            words |= words_of(f) | templates_in(text_of(f))
            ids |= ids_of(f)
    return words, ids


def templates_in(t: str) -> set[str]:
    """R-895 gate 3 (R-883's escape): a template line whole, each ${...} filled with '0'. A flow's regex such as
    'Paused at .*: no sets for an hour\\. ...' matches no single piece of `Paused at ${time}: no sets ...`, so the
    bare wait on it in uat-a2.yaml (0.81.0 tag run 47228675128) was never seen; the filled line matches it."""
    out = set()
    for m in STR.finditer(strip_comments(t)):  # R-930: no words from comments
        s = m.group(3)
        if s and "${" in s and "\n" not in s:
            filled = re.sub(r"\$\{[^}]*\}", "0", s).replace("\\'", "'").replace('\\"', '"').strip()
            if looks_like_words(re.sub(r"\$\{[^}]*\}", "", s)) and not re.search(r"[{};=]|=>", filled):
                out.add(filled)
    return out


# ------------------------------------------------------------------ the flow side

def target_of(name: str, val):
    """(kind, target, plain) of a check command: kind 'text' | 'id', plain = the one-string form."""
    if name == "extendedWaitUntil":
        if not isinstance(val, dict) or "visible" not in val:
            return None
        val = val["visible"]
        if isinstance(val, str):
            return ("text", val, True)
    if isinstance(val, str):
        return ("text", val, True)
    if isinstance(val, dict):
        if "text" in val and isinstance(val["text"], str):
            return ("text", val["text"], False)
        if "id" in val and isinstance(val["id"], str):
            return ("id", val["id"], False)
    return None


LITERAL = re.compile(r"^\^?((?:[^\\.*+?()\[\]{}|^$]|\\[.?()\[\]*+])+)\$?$")


def core(t: str) -> str | None:
    """The plain words of a target with no real regex in it ('^Ask an AI$' -> 'Ask an AI')."""
    t2 = re.sub(r"^\(\?i\)", "", t)
    m = LITERAL.match(t2)
    if not m:
        return None
    return re.sub(r"\\(.)", r"\1", m.group(1))


def anchored(t: str) -> bool:
    """R-930: a flow target that says 'this whole line' with ^ or $ (after an optional (?i))."""
    body = re.sub(r"^\(\?i\)", "", t)
    return body.startswith("^") or (body.endswith("$") and not body.endswith(r"\$"))


def on_scrolling_page(kind: str, t: str, words: set[str], ids: set[str], lower: dict) -> bool:
    if "${" in t:
        return False  # a value the flow fills in at run time (a sub-flow's FIND, a gym name)
    if kind == "id":
        return t in ids
    c = core(t)
    if c is not None:
        cl = c.lower().strip()
        if len(cl) < 3:
            return False
        if cl in lower:
            return True
        # R-930 (TF-017): an anchored target ('^Your profile$') is that whole line only, never part of a longer one.
        return not anchored(t) and len(cl) >= 12 and any(cl in w for w in lower if len(w) >= len(cl))
    if too_loose(t):
        return False
    try:
        rx = re.compile(t.replace("(?i)", ""), re.I if "(?i)" in t else 0)
    except re.error:
        return False
    return any(rx.fullmatch(w) for w in words)


def too_loose(t: str) -> bool:
    """A 'contains' regex ('(?i).*(recent|downloads|files).*') matches half the app's sentences: it says
    nothing about which page a flow is on (it is usually Android's own file picker)."""
    body = re.sub(r"^\(\?i\)", "", t)
    if not body.startswith(".*"):
        return False
    runs = re.findall(r"[A-Za-z][A-Za-z ,']+", body)
    return max((len(r) for r in runs), default=0) < 15


def pinned_match(t: str, pinned: list[str]) -> bool:
    return t in pinned or (core(t) or "\0") in pinned


class Finding:
    def __init__(self, flow: str, line: int, cmd: str, target: str, plain: bool, block_end: int, indent: int):
        self.flow, self.line, self.cmd, self.target, self.plain = flow, line, cmd, target, plain
        self.block_end, self.indent = block_end, indent

    def text(self) -> str:
        return f"{self.flow}:{self.line}: bare {self.cmd} of '{self.target}' on a page that scrolls"


def scroll_target(cmd_name: str, val):
    if cmd_name == "scrollUntilVisible" and isinstance(val, dict):
        el = val.get("element")
        if isinstance(el, str):
            return el
        if isinstance(el, dict):
            return el.get("text") or el.get("id")
    if cmd_name == "runFlow" and isinstance(val, dict) and os.path.basename(str(val.get("file", ""))) in HELPERS:
        env = val.get("env") or {}
        return env.get("FIND")
    return None


IN_VIEW = re.compile(r"# in-view:(.*)")
SEE_AFTER = "# then sub-see"
BROKEN: dict[str, str] = {}  # flow -> why it does not parse (filled by flow_findings)


def flow_findings(path: Path, words, ids, lower, pinned) -> list[Finding]:
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    out: list[Finding] = []
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError as e:
        # A flow Maestro cannot read fails its whole part at once ("Parsing Failed"), after the build and
        # every part before it: run 43205679411 lost a 73-minute piece to one "\." in a double-quoted line.
        mark = getattr(e, "problem_mark", None)
        BROKEN[path.name] = f"line {mark.line + 1}: " if mark else ""
        BROKEN[path.name] += " ".join(str(e).split())[:160]
        return out
    if len(docs) < 2:
        return out
    commands = docs[-1]

    def reasoned(s: str) -> bool:
        # R-886: '# in-view' must say WHY the thing cannot scroll away (at least two words after the colon).
        m = IN_VIEW.search(s)
        return bool(m) and len(m.group(1).split()) >= 2

    def marked(line_no: int) -> bool:
        i = line_no - 1
        if reasoned(lines[i]):
            return True
        j = i - 1
        while j >= 0 and lines[j].strip().startswith("#"):
            if lines[j].strip().startswith("# in-view") and reasoned(lines[j]):
                return True
            j -= 1
        return False

    def walk(seq, start=None):
        if not isinstance(seq, yaml.SequenceNode):
            return
        prev = start  # a 'when: visible' block starts with its target just seen
        hanging = None  # (Finding) an optional wait whose next command must be the helper (or a check) of its target
        for item in seq.value:
            if not isinstance(item, yaml.MappingNode) and not isinstance(item, yaml.ScalarNode):
                prev = None
                continue
            if isinstance(item, yaml.ScalarNode):
                prev = None
                continue
            for k, v in item.value:
                name = k.value
                val = yaml.safe_load(yaml.serialize(v)) if not isinstance(v, yaml.ScalarNode) else v.value
                if name in ("runFlow", "repeat", "retry") and isinstance(v, yaml.MappingNode):
                    # TF-114 (R-1059, run 49598722548): 'when: visible' never scrolls either. The owner phone's 18+
                    # box sat under the screen, the condition was false, the tick was skipped and Join failed. A
                    # condition on a scrolling page needs a look for its target right before it (or '# in-view').
                    seen = None
                    when = val.get("when") if name == "runFlow" and isinstance(val, dict) else None
                    if isinstance(when, dict) and "visible" in when:
                        tw = target_of("assertVisible", when["visible"])
                        if tw:
                            seen = tw[1]
                            line = item.start_mark.line + 1
                            if (on_scrolling_page(tw[0], tw[1], words, ids, lower) and not pinned_match(tw[1], pinned)
                                    and prev != tw[1] and not marked(line)):
                                out.append(Finding(path.name, line, "runFlow when visible", tw[1], False,
                                                   item.end_mark.line, item.start_mark.column))
                    for kk, vv in v.value:
                        if kk.value == "commands":
                            walk(vv, seen)
                # An optional wait proves nothing by itself (the check after it does; --fix writes it so).
                optional = isinstance(val, dict) and val.get("optional") is True and name == "extendedWaitUntil"
                if hanging is not None:
                    nxt = scroll_target(name, val)
                    tg2 = target_of(name, val) if name in GATED else None
                    if nxt != hanging.target and not (tg2 and tg2[1] == hanging.target):
                        out.append(hanging)
                    hanging = None
                block = "".join(lines[item.start_mark.line:item.end_mark.line + 1])
                if optional and name == "extendedWaitUntil" and SEE_AFTER in block:
                    tg = target_of(name, val)
                    if tg:
                        kind, t, plain = tg
                        line = item.start_mark.line + 1
                        if True:
                            # R-886: a wait made optional by the scroll fix ('optional: true  # then sub-see') proves
                            # nothing by itself: the command right after it must be the helper (or a check) of the
                            # same target, or a check was dropped. Other optional waits are soft waits by design.
                            hanging = Finding(path.name, line, "extendedWaitUntil(optional, nothing after)", t,
                                              False, item.end_mark.line, item.start_mark.column)
                if name in CHECKS and not optional:
                    tg = target_of(name, val)
                    if tg:
                        kind, t, plain = tg
                        line = item.start_mark.line + 1
                        if (on_scrolling_page(kind, t, words, ids, lower) and not pinned_match(t, pinned)
                                and prev != t and not marked(line)):
                            out.append(Finding(path.name, line, name, t, plain and kind == "text",
                                               item.end_mark.line, item.start_mark.column))
                prev = scroll_target(name, val)
        if hanging is not None:
            out.append(hanging)

    walk(commands)
    return out


def all_findings(conf=None, argv=None):
    conf = conf if conf is not None else load_screens_file()
    words, ids = scrolling_words(conf)
    lower = {w.lower(): w for w in words}
    pinned = [str(p) for p in conf.get("pinned") or []]
    per: dict[str, list[Finding]] = {}
    for p in lint_files.keep(sorted(QA.glob("*.yaml")), argv):
        if p.name == SCREENS.name:
            continue
        per[p.name] = flow_findings(p, words, ids, lower, pinned)
    return per


# ------------------------------------------------------------------ the rewrite (--fix)

TRANSIENT = re.compile(r"(?i)ing\b|saved|copied|removed|record|undo|\.\.\.|\u2026|sent\b|done|added|deleted")


def fix_flow(path: Path, findings: list[Finding], kinds=("assertVisible", "extendedWaitUntil", "tapOn")) -> int:
    """Rewrite plain bare checks to the helper. An assertVisible becomes the helper; an extendedWaitUntil
    keeps its wait (now optional: the helper right after it proves the thing is there); a tapOn gets the
    helper before it. Nothing moves while the thing is already in view: the helper scrolls only when it
    is not, so a flow that passed before does exactly the same steps."""
    raw = path.read_bytes().decode("utf-8")
    eol = chr(13) + chr(10) if chr(13) + chr(10) in raw else chr(10)
    lines = raw.splitlines(keepends=True)
    n = 0
    for f in sorted(findings, key=lambda f: -f.line):
        if not f.plain or f.cmd not in kinds:
            continue
        i = f.line - 1
        ind = " " * max(f.indent - 2, 0)
        q = "'" + f.target.replace("'", "''") + "'"
        helper = [f"{ind}- runFlow:{eol}", f"{ind}    file: sub-see.yaml{eol}", f"{ind}    env:{eol}",
                  f"{ind}      FIND: {q}{eol}"]
        end = f.block_end
        while end > i + 1 and (not lines[end - 1].strip() or lines[end - 1].strip().startswith("#")):
            end -= 1
        block = lines[i:end]
        if not block[0].lstrip().startswith("- " + f.cmd):
            continue
        if f.cmd == "assertVisible" and len(block) == 1:
            lines[i:end] = helper
        elif f.cmd == "extendedWaitUntil":
            if any(b.strip().startswith(("optional:", "notVisible:")) for b in block) or len(block) < 2:
                continue
            m = re.search(r"timeout:\s*(\d+)", "".join(block))
            # A short wait is for a pop-up or a toast; a word like "Saving" or "Copied" is a message that goes
            # away again. Checking it a second time after the wait could miss it, so those stay as they are.
            if not m or int(m.group(1)) < 15000 or TRANSIENT.search(f.target):
                continue
            sub = " " * (f.indent + 2)
            lines[i:end] = block + [f"{sub}optional: true  {SEE_AFTER}{eol}"] + helper
        elif f.cmd == "tapOn" and len(block) == 1:
            lines[i:i] = helper
        else:
            continue
        n += 1
    path.write_bytes("".join(lines).encode("utf-8"))
    return n


# ------------------------------------------------------------------ main

def main(argv):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    hand = load_screens_file()
    if "--write-screens" in argv:
        SCREENS.write_text(write_screens(hand), encoding="utf-8", newline="\n")
        print(f"wrote {rel(SCREENS)}")
        return 0
    if "--fix" in argv:
        names = [a for a in argv[1:] if not a.startswith("--")]
        kinds = ("tapOn",) if "--taps" in argv else ("assertVisible", "extendedWaitUntil")
        per = all_findings(hand)
        total = 0
        for name in names:
            n = fix_flow(QA / name, per.get(name, []), kinds)
            total += n
            print(f"{name}: {n} rewritten")
        print(f"{total} checks rewritten")
        return 0
    errs = []
    want = write_screens(hand)
    have = SCREENS.read_text(encoding="utf-8") if SCREENS.is_file() else ""
    if want != have:
        errs.append(f"{rel(SCREENS)} is out of date with the app's pages: run "
                    f"python3 scripts/ci/flow_scroll_lint.py --write-screens and commit it")
    per = all_findings(hand, None if "--update" in argv else argv)
    if "--list" in argv:
        only = [a for a in argv[1:] if not a.startswith("--")]
        for name, fs in per.items():
            if only and name not in only:
                continue
            for f in fs:
                print(f.text())
        print(f"{sum(len(v) for v in per.values())} bare checks in {sum(1 for v in per.values() if v)} flows")
        return 0
    base = json.loads(BASELINE.read_text(encoding="utf-8")) if BASELINE.is_file() else {}
    checks, taps = split_findings(per)
    counts = {k: len(v) for k, v in checks.items() if v}
    tcounts = {k: len(v) for k, v in taps.items() if v}
    cbase = {k: v for k, v in base.items() if k != TAPS}
    tbase = base.get(TAPS)
    if "--update" in argv:
        force = "--force" in argv
        raised = (cbase and any(v > cbase.get(k, 0) for k, v in counts.items())) or \
                 (tbase is not None and any(v > tbase.get(k, 0) for k, v in tcounts.items()))
        if raised and not force:
            print("refusing to RAISE a count; fix the new bare checks or taps (or pass --force on purpose)")
            return 1
        new = {k: v if force else min(v, cbase.get(k, v)) for k, v in counts.items()}
        newt = {k: v if force or tbase is None else min(v, tbase.get(k, v)) for k, v in tcounts.items()}
        out = dict(sorted(new.items()))
        out[TAPS] = dict(sorted(newt.items()))
        BASELINE.write_text(json.dumps(out, indent=1) + "\n", encoding="utf-8")
        print(f"baseline: {sum(new.values())} bare checks in {len(new)} flows; {sum(newt.values())} bare taps "
              f"in {len(newt)} flows")
        return 0
    for name, why in sorted(BROKEN.items()):
        errs.append(f"{name} does not parse, so Maestro fails its whole part ({why}). In a double-quoted "
                    f"line a backslash must be doubled; use single quotes or [.] instead of \\.")
    errs += ratchet_errors(per, base)
    lower_now = []
    for have, allowed_of in ((counts, cbase), (tcounts, tbase or {})):
        for name, allowed in allowed_of.items():
            if lint_files.active(argv) and name not in per:
                continue  # --files: a flow not read this time is not "fewer"
            if have.get(name, 0) < allowed:
                lower_now.append(f"{name}: {allowed} -> {have.get(name, 0)}")
    if lower_now:
        print("Fewer bare checks or taps than the baseline (run --update to lock it in): " + "; ".join(lower_now))
    if errs:
        print("\n".join(errs))
        print("\nFix: put the check through the shared scroll helper (it scrolls only when the thing is out of view):\n"
              "    - runFlow:\n        file: sub-see.yaml\n        env:\n          FIND: \"<the same text>\"\n"
              "(before a tap: sub-find.yaml, or sub-see-id.yaml for an id; before a 'when: visible' condition: a\n"
              "scrollUntilVisible of its target with optional: true), or, when it must be in view WITHOUT scrolling,\n"
              "a comment line '# in-view: <reason>' right above it.")
        return 1
    print(f"phone-test scroll lint: {sum(counts.values())} bare checks and {sum(tcounts.values())} bare taps, none "
          f"above the baseline ({len(counts)} and {len(tcounts)} flows still have some)")
    return 0


TAPS = "_taps"  # the baseline's own count of bare taps and 'when: visible' conditions per flow (TF-101, TF-114)


def split_findings(per: dict) -> tuple[dict, dict]:
    """(checks, taps): asserts and waits; taps and 'when: visible' conditions. Each has its own count."""
    checks = {k: [f for f in v if f.cmd.startswith(GATED)] for k, v in per.items()}
    taps = {k: [f for f in v if not f.cmd.startswith(GATED)] for k, v in per.items()}
    return checks, taps


def ratchet_errors(per: dict, base: dict) -> list[str]:
    """A flow over its baseline: more bare checks, or more bare taps / 'when: visible' conditions, than counted.
    Until TF-101 (R-1057, owner-phone run 49514249894) a bare tap was a warning only: the restore flow tapped
    "Other ways to start" below the fold at 360 dp / font 1.3, and the join flow tapped Last name under the open
    keyboard; each cost a 4-hour owner-phone run. A new flow now gets no bare tap; an old one may only go down."""
    checks, taps = split_findings(per)
    tbase = base.get(TAPS) or {}
    errs = []
    for name in sorted(per):
        for group, allowed, what in ((checks[name], base.get(name, 0), "bare checks"),
                                     (taps[name], tbase.get(name, 0), "bare taps or 'when: visible' conditions")):
            if len(group) > allowed:
                errs.append(f"{name}: {len(group)} {what} on pages that scroll (allowed {allowed}); all of them:")
                errs += ["    " + f.text() for f in group]
    return errs


if __name__ == "__main__":
    sys.exit(main(sys.argv))
