#!/usr/bin/env python3
"""Phone-test tap lint (R-874, F311, 3 Dec 2026).

Owner, 3 Dec 2026: test runs kept failing because the TEST was wrong (a tap by position or by words hit the
wrong thing). This lint, on every push:

  1. REFUSES a new or changed flow line that taps by position: `point:` under tapOn, longPressOn or
     doubleTapOn (inline or in the block). Lines already there are not refused (only added lines count;
     renames are found, so a renamed file does not count as new).
  2. Ratchet: the number of position taps in apps/mobile/qa/*.yaml may only go down
     (scripts/ci/tap-point-baseline.json). Position swipes are counted there too, not refused.
  3. Lists the new or changed taps by visible words in the job summary. Phase 2 (4 Dec 2026): a new or changed
     tap by words REFUSES when every phone control with those words carries a hidden test name (tap by its id
     instead; button_names.named_labels()). Words built from ${...} values are only reported.

There is no comment that switches a line off. The only way past rule 1 is POINT_ALLOWED below: one entry per
flow and line, added by the testing chat with its reason (each one still counts in the ratchet of rule 2).

Usage: tap_lint.py [--base SHA] [--head SHA] [--summary FILE] [--write-baseline]
A missing or all-zero base (new branch, force push) = the ratchet alone.
"""
from __future__ import annotations

import functools
import json
import re
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
BASELINE = Path(__file__).resolve().parent / "tap-point-baseline.json"
TAPS = ("tapOn", "longPressOn", "doubleTapOn")
CMD = re.compile(r"^(\s*)-\s+(\w+):(.*)$")
KEY = re.compile(r"^(\s*)(\w+):(.*)$")


def _command_of(lines: list[str], i: int) -> tuple[str | None, int]:
    """(command name, its line index) that line i sits DIRECTLY under: the nearest line above with less
    indent. A `- name:` there = that command; a plain key there (`below:`, `when:`) = not a command (None),
    so a relation's `text:` is not read as the tap's own target."""
    m = CMD.match(lines[i])
    if m:
        return m.group(2), i
    ind = len(lines[i]) - len(lines[i].lstrip())
    for j in range(i - 1, -1, -1):
        s = lines[j]
        if not s.strip() or s.lstrip().startswith("#"):
            continue
        if len(s) - len(s.lstrip()) < ind:
            m = CMD.match(s)
            return (m.group(2), j) if m else (None, j)
    return None, -1


def kind_of(lines: list[str], i: int) -> str | None:
    """'point', 'swipe', 'word' or None for line i of a flow."""
    s = lines[i]
    if s.lstrip().startswith("#"):
        return None
    m = CMD.match(s)
    if m:
        name, rest = m.group(2), m.group(3).strip()
        if name in TAPS:
            if rest.startswith("{"):
                return "point" if re.search(r"\bpoint\s*:", rest) else ("word" if re.search(r"\btext\s*:", rest) else None)
            if rest and not rest.startswith("#"):
                return "word"  # `- tapOn: "Next"`
            return None
        if name == "swipe":
            if rest.startswith("{"):
                return "swipe" if re.search(r"\bstart\s*:", rest) else None
            return None
        return None
    k = KEY.match(s)
    if not k:
        return None
    key = k.group(2)
    name, _ = _command_of(lines, i)
    if name in TAPS and key == "point":
        return "point"
    if name in TAPS and key == "text":
        return "word"
    if name == "swipe" and key == "start":
        return "swipe"
    return None


def scan(text: str) -> list[tuple[int, str]]:
    lines = text.splitlines()
    out = []
    for i in range(len(lines)):
        k = kind_of(lines, i)
        if k:
            out.append((i, k))
    return out


def count(texts: list[str]) -> dict[str, int]:
    c = {"point": 0, "swipe": 0}
    for t in texts:
        for _, k in scan(t):
            if k in c:
                c[k] += 1
    return c


def ratchet(base: dict, now: dict) -> list[str]:
    """Problems: position taps may only go down. Swipes are counted, not refused."""
    if now.get("point", 0) > base.get("point", 0):
        return [f"position taps went UP: {base.get('point', 0)} -> {now['point']} (tap by text, or by id)"]
    return []


def load_baseline() -> dict:
    return json.loads(BASELINE.read_text(encoding="utf-8"))


def _files_of_diff(diff: str):
    """(path, [added line texts], hunk text) per file of a unified diff."""
    path, added, hunk = None, [], []
    for ln in diff.splitlines():
        if ln.startswith("diff --git"):
            if path:
                yield path, added, hunk
            path, added, hunk = None, [], []
            continue
        if ln.startswith("+++ "):
            p = ln[4:].strip()
            path = p[2:] if p.startswith("b/") else None
            continue
        if ln.startswith("---") or ln.startswith("@@"):
            continue
        if ln.startswith("+"):
            added.append(ln[1:])
            hunk.append(ln[1:])
        elif ln.startswith(" "):
            hunk.append(ln[1:])
    if path:
        yield path, added, hunk


TAP_TEXT = re.compile(r"^\s*(?:-\s+(?:tapOn|longPressOn|doubleTapOn)|text)\s*:\s*(\"[^\"]*\"|'[^']*'|[^#{]+?)\s*(?:#.*)?$")


# R-1099 12a A6.3: a label chosen by a condition, `{busy ? 'Removing…' : 'Remove demo data'}` (A6.2's regex).
CHOICE = re.compile(r"""\?\s*(['"`])([^'"`\n]{1,60})\1\s*:\s*(['"`])([^'"`\n]{1,60})\3""")
DEFAULT_SRC = "apps/mobile/src"


def _src(src_root: str | None) -> Path:
    p = Path(src_root or DEFAULT_SRC)
    return p if p.is_absolute() else ROOT / p


def _repo_root(src: Path) -> Path:
    """The repo root a src folder sits in (apps/mobile/src -> 3 levels up), so paths match named_labels' files."""
    return src.parents[2] if src.as_posix().endswith("apps/mobile/src") else src


def _app_texts(src: Path) -> list[tuple[str, str]]:
    root = _repo_root(src)
    out = []
    if src.is_dir():
        for p in sorted(src.rglob("*")):
            if p.is_file() and p.suffix in (".ts", ".tsx") and "node_modules" not in p.parts:
                out.append((p.relative_to(root).as_posix(), p.read_text(encoding="utf-8", errors="replace")))
    return out


@functools.lru_cache(maxsize=8)
def choice_sides(src_root: str = DEFAULT_SRC) -> dict[str, set[str]]:
    """Each side of every choice label under src_root -> the repo files it sits in (read once, cached)."""
    out: dict[str, set[str]] = {}
    for rel, text in _app_texts(_src(src_root)):
        for m in CHOICE.finditer(text):
            for side in (m.group(2), m.group(4)):
                if "${" not in side:
                    out.setdefault(side, set()).add(rel)
    return out


@functools.lru_cache(maxsize=8)
def _id_sites(src_root: str) -> tuple[tuple[str, str], ...]:
    return tuple(_app_texts(_src(src_root)))


def shared_count(test_id: str, src_root: str = DEFAULT_SRC) -> int:
    """How many controls render test_id: the file that sets the literal testID="<test_id>" defines a component (its
    `export default function <Name>`, else `export function <Name>`, else `const <Name> =`); the count is the JSX
    uses `<Name` under src_root that pass no testID of their own. 1 when no component is found."""
    files = _id_sites(str(src_root))
    lit = f'testID="{test_id}"'
    home = next((text for _, text in files if lit in text), None)
    if home is None:
        return 1
    name = None
    for rx in (r"export\s+default\s+function\s+([A-Z]\w*)", r"export\s+function\s+([A-Z]\w*)",
               r"\bconst\s+([A-Z]\w*)\s*="):
        m = re.search(rx, home)
        if m:
            name = m.group(1)
            break
    if not name:
        return 1
    import button_names  # the JSX tag reader (strings and braces skipped)

    n = 0
    for _, text in files:
        for m in re.finditer(r"<" + re.escape(name) + r"\b", text):
            end = button_names._tag_end(text, m.end())
            if not re.search(r"(?<![\w.])testID\s*=", text[m.start():end + 1]):
                n += 1
    return max(n, 1)


def named_hit(line: str, labels: dict | None, choices: dict | None = None) -> list[str]:
    """The hidden names of the controls a tap-by-words line hits, when EVERY phone control with those words has
    one (labels: button_names.named_labels()). [] = not refused. choices (choice_sides()): a label the tapped
    words hit is skipped when the words are one side of a choice label in the SAME file as that label's controls
    (R-1099 12a A6.3; never app-wide, so a common word elsewhere never loosens R-874)."""
    if not labels:
        return []
    m = TAP_TEXT.match(line)
    if not m:
        return []
    t = m.group(1).strip().strip("\"'")
    if not t or "${" in t:
        return []
    bare = t[1:] if t.startswith("^") else t
    bare = bare[:-1] if bare.endswith("$") else bare
    ids: set[str] = set()
    for label, e in labels.items():
        hit = t == label
        if not hit:
            try:
                hit = re.fullmatch(t, label) is not None
            except re.error:
                hit = False
        if hit:
            if choices and (choices.get(t, set()) | choices.get(bare, set())) & set(e.get("files") or ()):
                continue
            if e["unnamed"] or not e["ids"]:
                return []
            ids |= set(e["ids"])
    return sorted(ids)


# (flow file name, the tap line stripped) -> why no text or id can reach it. Testing chat only.
POINT_ALLOWED = {
    ("ios-f444-gym-push-page.yaml", 'point: "50%, 8%"'):
        "F444 (21 Dec 2026): Apple's push banner is outside the app and not in Maestro's screen tree on iOS 26; "
        "the flow passes only when the gym's Messages page opens (testing chat, ratchet 14 -> 15)",
}


def check_diff(diff: str, context: dict | None = None, labels: dict | None = None, choices: dict | None = None,
               src_root: str | None = None) -> tuple[list[str], list[str]]:
    """(refused lines, new taps by words) of a diff. context: path -> the file's new text (default: the
    hunk's own lines). labels: words -> hidden names of the phone controls (refuses a tap by words there).
    choices: choice_sides() (R-1099 12a A6.3); src_root: where shared_count() looks (default apps/mobile/src)."""
    bad, words = [], []
    for path, added, hunk in _files_of_diff(diff):
        if not (path.startswith("apps/mobile/qa/") and path.endswith(".yaml")):
            continue
        new = (context or {}).get(path)
        lines = new.splitlines() if new is not None else hunk
        kinds = {i: k for i, k in scan("\n".join(lines))}
        used: set[int] = set()
        name = path.rsplit("/", 1)[-1]
        for a in added:
            idx = [i for i, l in enumerate(lines) if l == a and i not in used]
            if not idx:
                tmp = [a]
                k = kind_of(tmp, 0)
            else:
                used.add(idx[0])
                k = kinds.get(idx[0])
            if k == "point" and (name, a.strip()) in POINT_ALLOWED:
                continue
            if k == "point":
                bad.append(f"{name}: a new or changed tap by position: '{a.strip()}' (tap by text, or by id)")
            elif k == "word":
                ids = named_hit(a, labels, choices)
                if ids:
                    shared = shared_count(ids[0], src_root or DEFAULT_SRC)
                    bad.append(f"{name}: '{a.strip()}' taps by words a control that has a hidden name: tap "
                               f"`id: \"{ids[0]}\"` instead"
                               + (f" ({shared} controls share this id)" if shared >= 2 else "")
                               + (f" (or {', '.join(ids[1:])})" if len(ids) > 1 else ""))
                else:
                    words.append(f"{name}: {a.strip()}")
    return bad, words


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

    picked = "--write-baseline" not in args and lint_files.active(args)
    mine = lint_files.keep(sorted(QA.glob("*.yaml")), args if picked else None)
    now = count([p.read_text(encoding="utf-8") for p in mine])
    if "--write-baseline" in args:
        BASELINE.write_text(json.dumps(now, indent=2) + "\n", encoding="utf-8")
        print(f"baseline written: {now}")
        return 0
    base_count = load_baseline()
    # --files: the ratchet counts every flow, so it is skipped; a new position tap in a picked flow is still
    # refused by the diff below.
    problems = [] if picked else ratchet(base_count, now)
    if not picked and now["point"] < base_count.get("point", 0):
        print(f"position taps went down to {now['point']}: lower scripts/ci/tap-point-baseline.json "
              f"(tap_lint.py --write-baseline)")
    head = git("rev-parse", opt("--head", "HEAD")).strip()
    base = opt("--base", "")
    bad, words = [], []
    ok_base = base and set(base) != {"0"} and git("cat-file", "-t", base).strip() == "commit"
    if ok_base:
        mb = git("merge-base", base, head).strip() or base
        # --files: the picked flows and their sub-flows, read from git (a picked flow need not be on disk).
        spec = ([Path(p).relative_to(ROOT).as_posix() for p in lint_files.with_subflows(lint_files.pick(args))]
                if picked else ["apps/mobile/qa/*.yaml"])
        diff = git("diff", "-M", "-U0", f"{mb}..{head}", "--", *spec) if spec else ""
        ctx = {}
        for path, _, _ in _files_of_diff(diff):
            ctx[path] = git("show", f"{head}:{path}")
        try:
            sys.path.insert(0, str(Path(__file__).resolve().parent))
            import button_names
            labels = button_names.named_labels()
        except Exception as e:  # the lint still runs; the reason is printed
            print(f"::warning::could not read the hidden names of the phone controls: {e}")
            labels = None
        bad, words = check_diff(diff, ctx, labels, choice_sides() if labels else None)
    else:
        print("no usable base commit: the ratchet alone")
    lines = [f"## Phone-test tap lint (R-874)", "",
             f"Position taps in apps/mobile/qa: {now['point']} (may only go down; baseline {base_count.get('point')}). "
             f"Position swipes: {now['swipe']}."]
    if words:
        lines += ["", f"New or changed taps by visible words: {len(words)} (a report; a hidden test name is safer "
                      "where the screen has one):"] + [f"- `{w}`" for w in words[:60]]
    for b in bad + problems:
        print(f"::error::{b}")
    md = "\n".join(lines) + "\n"
    print(md)
    s = opt("--summary")
    if s:
        with open(s, "a", encoding="utf-8") as f:
            f.write(md)
    return 1 if bad or problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
