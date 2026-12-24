#!/usr/bin/env python3
"""Selector and state check (R-1099 12a A6.1 and A6.2; TF-034, F438).

One check that every word, test id and exercise name a phone flow (Android apps/mobile/qa, iPhone .maestro/ios)
looks for is still in the app, built on stale_flow_words.py:

  Words      stale_flow_words.checked_texts (now with the steps inside `when:` blocks; optional steps skipped),
             searched in stale_flow_words.read_corpus (the app's words, minus the exercise catalog's search
             aliases) plus every text the flows type themselves (inputText). Allow list:
             scripts/ci/stale-flow-words-allowlist.json "texts".
  Test ids   every `id:` value a step looks for (PyYAML, any depth, `when:` blocks and `commands:` lists; negative
             checks and optional steps skipped) must be a testID in apps/mobile/src or packages: testID="x",
             testID='x', testID={"x"}, testID={`x`}, or the fixed start of testID={`x-${...}`} as a prefix.
             System ids (android:id/..., com.android..., anything holding :id/) are skipped. An id the app builds
             from a variable goes in the allow list's "ids" map with its reason.
  Exercises  `<Name>, <gear>`, `<Name> set <n>`, `Show how to do <Name>`, `Remove <Name>, number`: the name must be
             a catalog "name" (never an alias) and the gear its "equipment".
  Variants   a looked-for word the app picks by state (a choice label, or one of several literals for the same
             object key) gets a NOTE listing the other variants and their conditions. Notes never fail the check.

Which flows: --all = every flow; else the added or changed flows of <base>..HEAD (and --files / LINT_FILES), plus
every flow that uses a word or test id the push removed from apps/mobile/src or packages. Flows under a path holding
SKIP_PATH (the try-out lane's planted bad samples) are never checked.

Usage: selector_check.py [--base <sha>] [--all] [--files <paths>] [--uses <word or id>] [--variants <out.json>]
Test:  python3 -m unittest discover -s scripts/ci -p 'test_selector_check.py'
"""
from __future__ import annotations

import json
import re
import subprocess
import sys
from functools import lru_cache
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import lint_files  # noqa: E402
import stale_flow_words as sfw  # noqa: E402

ROOT = HERE.parent.parent
FLOW_DIRS = ("apps/mobile/qa", ".maestro/ios")
ID_DIRS = ("apps/mobile/src", "packages")
LITERAL_DIR = "apps/mobile/src"
CATALOG = ROOT / "apps" / "mobile" / "src" / "tracker" / "catalog" / "catalogData.ts"
ALLOW = sfw.ALLOW
SKIP_PATH = "/tryout-samples/"


# ------------------------------------------------------------------------------------------------ flows
def all_flows(root: Path = ROOT) -> list[str]:
    """Every flow's repo path (forward slashes), planted samples left out."""
    out = []
    for d in FLOW_DIRS:
        base = root / d
        if base.is_dir():
            for p in base.rglob("*.yaml"):
                rel = p.relative_to(root).as_posix()
                if SKIP_PATH not in "/" + rel:
                    out.append(rel)
    return sorted(out)


def is_flow(rel: str) -> bool:
    rel = rel.replace("\\", "/")
    return rel.endswith(".yaml") and rel.startswith(tuple(d + "/" for d in FLOW_DIRS)) and SKIP_PATH not in "/" + rel


# ------------------------------------------------------------------------------------------------ test ids
SYSTEM_ID = re.compile(r"^(android:id/|com\.android\.|com\.google\.android\.|android\.)")
ID_LITERAL = [re.compile(r"""testID=["']([^"']+)["']"""), re.compile(r"""testID=\{\s*["']([^"']+)["']\s*\}"""),
              re.compile(r"testID=\{\s*`([^`$]+)`\s*\}")]
ID_TEMPLATE = re.compile(r"testID=\{\s*`([^`$]*)\$\{")
NEGATIVE = {"assertNotVisible", "notVisible"}


def id_index(files: dict[str, str]) -> tuple[set[str], set[str]]:
    """PURE. (literal testIDs, fixed starts of template testIDs) of the given app files."""
    lits: set[str] = set()
    starts: set[str] = set()
    for text in files.values():
        for rx in ID_LITERAL:
            lits.update(rx.findall(text))
        starts.update(x for x in ID_TEMPLATE.findall(text) if x)
    return lits, starts


def is_system_id(i: str) -> bool:
    return bool(SYSTEM_ID.match(i)) or ":id/" in i


def id_ok(i: str, idx: tuple[set[str], set[str]]) -> bool:
    lits, starts = idx
    if i in lits or any(i.startswith(st) for st in starts):
        return True
    if ".*" in i:
        head = i.split(".*", 1)[0]
        if head and any(head.startswith(st) for st in starts):
            return True
    if re.search(r"[.*+?()|\[\]\\^$]", i):  # a Maestro id is a regex: `(a|b)-x`, `x(-2)?` and `a.*` too
        try:
            rx = re.compile(i)
        except re.error:
            return False
        return any(rx.fullmatch(x) for x in lits)
    return False


def _docs(yaml, text: str, fast_first: bool) -> list:
    """The flow's YAML documents as nodes. R-1174: PyYAML's C reader when this Python has it (the same nodes and lines,
    about 10 times faster). When it cannot read the text, or is not there, PyYAML's own reader decides, in its words."""
    fast = getattr(yaml, "CSafeLoader", None) if fast_first else None
    if fast is not None:
        try:
            return list(yaml.compose_all(text, Loader=fast))  # list(): compose_all reads only when asked
        except Exception:  # noqa: BLE001 the slow reader says what is wrong
            pass
    return list(yaml.compose_all(text, Loader=yaml.SafeLoader))


def flow_ids(text: str, fast_first: bool = True) -> list[tuple[int, str]]:
    """PURE. (line, id) of every `id:` a step looks for, read with PyYAML at any depth."""
    import yaml

    out: list[tuple[int, str]] = []

    def walk(node):
        if isinstance(node, yaml.MappingNode):
            keys = {k.value: v for k, v in node.value if isinstance(k, yaml.ScalarNode)}
            opt = keys.get("optional")
            if isinstance(opt, yaml.ScalarNode) and opt.value.lower() == "true":
                return
            for k, v in node.value:
                kv = k.value if isinstance(k, yaml.ScalarNode) else None
                if kv in NEGATIVE:
                    continue
                if kv == "id" and isinstance(v, yaml.ScalarNode):
                    out.append((v.start_mark.line + 1, v.value))
                else:
                    walk(v)
        elif isinstance(node, yaml.SequenceNode):
            for v in node.value:
                walk(v)

    for doc in _docs(yaml, text, fast_first):
        walk(doc)
    return [(n, i) for n, i in out if isinstance(i, str) and i and "${" not in i]


# ------------------------------------------------------------------------------------------------ exercise names
GEAR = ("Barbell", "Dumbbell", "Machine", "Cable", "Bodyweight", "Other")
NAME_PATS = [
    re.compile(r"^(?P<n>[A-Z][A-Za-z0-9 \-()'/]+?) set \d+( (weight|reps)|\.\*|$)"),
    re.compile(r"^(?P<n>[A-Z][A-Za-z0-9 \-()'/]+?), (?P<g>" + "|".join(GEAR) + r")(, number .*)?$"),
    re.compile(r"^Show how to do (?P<n>.+?)$"),
    re.compile(r"^Remove (?P<n>.+?), number"),
]
QUOTED = re.compile(r"""'([^']+)'|"([^"]+)\"""")
INPUT = sfw.INPUT


def strip_aliases(text: str) -> str:
    """PURE. The catalog's text with every search-alias array taken out (aliases are never shown as names)."""
    return re.sub(r'"aliases":\s*\[[^\]]*\],?', "", text)


def load_catalog(text: str) -> dict[str, str]:
    """PURE. catalog name (lower case) -> equipment (lower case)."""
    cat: dict[str, str] = {}
    for line in strip_aliases(text).splitlines():
        for m in re.finditer(r'"name": "([^"]+)"', line):
            e = re.search(r'"equipment": "([^"]+)"', line[m.end():])
            cat[m.group(1).lower()] = (e.group(1) if e else "").lower()
    return cat


def typed(text: str) -> list[str]:
    return [sfw.unquote(m.group(1)) for m in (INPUT.match(ln) for ln in text.splitlines()) if m]


def names(flow_text: str) -> list[tuple[int, str, str | None]]:
    """PURE. (line, exercise name, gear word or None) of every text that names an exercise for sure."""
    out = []
    for i, line in enumerate(flow_text.splitlines(), 1):
        if line.lstrip().startswith("#"):
            continue
        for q in QUOTED.findall(line):
            t = (q[0] or q[1]).replace("\\", "")
            t = t[1:] if t.startswith("^") else t
            t = t[:-1] if t.endswith("$") else t
            for p in NAME_PATS:
                m = p.match(t)
                if not m:
                    continue
                name = m.group("n").strip()
                if name.lower().startswith("zzz") or name.startswith("New routine"):
                    break
                out.append((i, name, m.groupdict().get("g")))
                break
    return out


def name_problems(flow_text: str, catalog: dict[str, str], allow: dict[str, str]) -> list[tuple[int, str]]:
    """PURE. (line, name) of every exercise name or gear word the catalog does not have."""
    mine = [t.lower() for t in typed(flow_text)]
    bad = []
    for n, name, gear in names(flow_text):
        if name in allow or any(name.lower() in t for t in mine):
            continue
        eq = catalog.get(name.lower())
        if eq is None or (gear and eq != gear.lower()):
            bad.append((n, name))
    return bad


# ------------------------------------------------------------------------------------------------ removed by a push
STRING = re.compile(r"""'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`""")


def removed_items(diff: str) -> dict[str, str]:
    """PURE. Every string literal and testID value on a `-` line of the diff -> the file it was removed from."""
    out: dict[str, str] = {}
    path = None
    for ln in diff.splitlines():
        if ln.startswith("--- "):
            p = ln[4:].strip()
            path = p[2:] if p.startswith("a/") else None
            continue
        if ln.startswith("-") and path:
            for m in STRING.finditer(ln[1:]):
                v = next(g for g in m.groups() if g is not None)
                if len(v) >= 3 and re.search(r"[A-Za-z]", v) and "${" not in v:
                    out.setdefault(v, path)
    return out


def affected(flows: dict[str, str], removed: dict[str, str]) -> set[str]:
    """PURE. The flows whose text holds a removed word or id."""
    return {p for p, t in flows.items() if any(r in t for r in removed)}


def removed_from(t: str, miss: list[str], removed: dict[str, str]) -> str | None:
    if t in removed:
        return removed[t]
    for r, f in removed.items():
        rw = sfw.corpus_words([r])
        if any(f" {m} " in rw for m in miss) or t.strip("^$") == r:
            return f
    return None


# ------------------------------------------------------------------------------------------------ the check
def _line(flow: str, n: int, x: str, file: str | None) -> str:
    return f'{flow}:{n}: looks for "{x}", which the app no longer has' + (
        f" (removed by this push in {file})" if file else "")


def check(flows: dict[str, str], corpus: str, idx, catalog: dict[str, str], allow: dict[str, str],
          allow_ids: dict[str, str], removed: dict[str, str]) -> list[str]:
    """PURE. Refusal lines for the flows (path -> text)."""
    corpus = corpus + sfw.corpus_words([x for t in flows.values() for x in typed(t)])
    bad: list[tuple[str, int, str]] = []
    for path in sorted(flows):
        text = flows[path]
        for n, t in sfw.checked_texts(text):
            if not t.strip() or t in allow:
                continue
            miss = sfw.missing(t, corpus)
            if miss:
                bad.append((path, n, _line(path, n, t, removed_from(t, miss, removed))))
        try:
            # The C reader takes a few broken texts that PyYAML's own reader refuses (a tab after `tapOn:`). The scroll
            # lint stops such an Android flow before the push; for the few iPhone flows this line is the only one.
            ids = flow_ids(text, fast_first=not path.startswith(".maestro/"))
        except Exception as e:  # a flow PyYAML cannot read: test_flow_syntax names it; said here too
            bad.append((path, 0, f"{path}: could not read its test ids ({type(e).__name__})"))
            ids = []
        for n, i in ids:
            if is_system_id(i) or i in allow_ids or id_ok(i, idx):
                continue
            bad.append((path, n, _line(path, n, i, removed.get(i))))
        for n, name in name_problems(text, catalog, allow):
            bad.append((path, n, _line(path, n, name, removed.get(name))))
    return [b for _, _, b in sorted(set(bad))]


def uses(flows: dict[str, str], x: str) -> list[str]:
    """PURE. Every flow whose checked texts or ids hold x."""
    out = []
    for p in sorted(flows):
        if SKIP_PATH in "/" + p:
            continue
        texts = [t for _, t in sfw.checked_texts(flows[p])]
        try:
            texts += [i for _, i in flow_ids(flows[p])]
        except Exception:  # an unreadable flow: its words still count
            pass
        if any(x in t for t in texts):
            out.append(p)
    return out


# ------------------------------------------------------------------------------------------------ variants (A6.2)
CHOICE = re.compile(r"""\?\s*(['"`])([^'"`\n]{1,60})\1\s*:\s*(['"`])([^'"`\n]{1,60})\3""")
OBJ_KEY = re.compile(r"""^\s*(\w+):\s*(['"`])""")
COND = re.compile(r"^\s*(?:\}\s*)?(?:else\s+)?if\s*\((.*)\)\s*\{?\s*$|^\s*case\s+(.+?):|^\s*(?:\}\s*)?(else)\b")


def _fixed_start(lit: str) -> str:
    return lit.split("${", 1)[0]


@lru_cache(maxsize=None)
def _to_regex(lit: str) -> re.Pattern:
    parts = re.split(r"\$\{[^}]*\}", lit)
    return re.compile(".+".join(re.escape(p) for p in parts), re.S)


def _condition(lines: list[str], i: int) -> str | None:
    """The nearest `if (...)`, `case ...:` or `else` above line i (0-based) within 15 lines."""
    for j in range(i, max(-1, i - 16), -1):
        m = COND.match(lines[j])
        if m:
            return (m.group(1) or m.group(2) or m.group(3) or "").strip()
    return None


def _choice_cond(line: str, qpos: int) -> str:
    left = line[:qpos].rstrip()
    # The condition starts after the last `{`, `(`, `,`, `&&`, `||`, `?` or a lone `=` (never `===`, `<=`, `=>`).
    cut = 0
    for m in re.finditer(r"[{(,?]|&&|\|\||(?<![=!<>])=(?![=>])", left):
        cut = m.end()
    return re.sub(r"^return\s+", "", left[cut:].strip())


def literal_index(files: dict[str, str]) -> dict[str, list[dict]]:
    """PURE. App string literals (first fixed part of 4+ characters) keyed by their first 4 characters, each with
    its siblings: the other side of a choice label, and the other literals of the same shape for the same object
    key within 60 lines (each with its condition)."""
    idx: dict[str, list[dict]] = {}
    for path, text in files.items():
        fname = path.replace("\\", "/").rsplit("/", 1)[-1]
        lines = text.splitlines()
        starts = [0]
        for ln in lines:
            starts.append(starts[-1] + len(ln) + 1)
        choices = {}
        for n, ln in enumerate(lines):
            for m in CHOICE.finditer(ln):
                cond = _choice_cond(ln, m.start())
                a, b = m.group(2), m.group(4)
                choices.setdefault((n, b), (a, cond, n + 1))
                choices.setdefault((n, a), (b, f"not ({cond})", n + 1))
        keyed: dict[str, list[tuple[int, str]]] = {}
        for n, ln in enumerate(lines):
            km = OBJ_KEY.match(ln)
            if not km:
                continue
            sm = STRING.match(ln, km.end(2) - 1)
            if sm:
                v = next(g for g in sm.groups() if g is not None)
                keyed.setdefault(km.group(1), []).append((n, v))
        for n, ln in enumerate(lines):
            for m in STRING.finditer(ln):
                lit = next(g for g in m.groups() if g is not None)
                fixed = _fixed_start(lit)
                if len(fixed) < 4:
                    continue
                sibs = []
                if (n, lit) in choices:
                    other, cond, l2 = choices[(n, lit)]
                    sibs.append({"fixed": _fixed_start(other), "when": cond, "file": fname, "line": l2})
                km = OBJ_KEY.match(ln)
                if km and any(v == lit and k == n for k, v in keyed.get(km.group(1), [])):
                    tmpl = "${" in lit
                    for k, v in keyed[km.group(1)]:
                        if k != n and abs(k - n) <= 60 and ("${" in v) == tmpl and v != lit:
                            cond = _condition(lines, k)
                            if cond is None:  # no if / case / else: a data list, not a word picked by state
                                continue
                            sibs.append({"fixed": _fixed_start(v), "when": cond, "file": fname, "line": k + 1})
                idx.setdefault(fixed[:4], []).append(
                    {"lit": lit, "fixed": fixed, "sibs": sibs})
    return idx


def variants_of(text: str, idx: dict[str, list[dict]]) -> list[dict]:
    """PURE. [the looked-for word's own form, then each sibling] when the app picks the word by state; [] when it
    has one form (or no source literal is found)."""
    t = text[1:] if text.startswith("^") else text
    t = t[:-1] if t.endswith("$") and not t.endswith("\\$") else t
    t = t.replace("\\.", ".").replace("\\?", "?").replace("\\(", "(").replace("\\)", ")")
    for e in idx.get(t[:4], []):
        if e["sibs"] and _to_regex(e["lit"]).fullmatch(t):
            seen, sibs = {e["fixed"].strip()}, []
            for x in e["sibs"]:  # a sibling with no words, or the same words as this form, is no other variant
                if x["fixed"].strip() and x["fixed"].strip() not in seen:
                    seen.add(x["fixed"].strip())
                    sibs.append(x)
            if sibs:
                return [{"fixed": e["fixed"]}] + sibs
    return []


def notes(flows: dict[str, str], idx: dict[str, list[dict]]) -> tuple[list[str], dict]:
    """PURE. (note lines, {flow: {line: [variant fixed parts]}})."""
    out, data = [], {}
    for p in sorted(flows):
        for n, t in sfw.checked_texts(flows[p]):
            v = variants_of(t, idx)
            if len(v) < 2:
                continue
            word = v[0]["fixed"].rstrip(" :·-—,")
            parts = "; ".join(f'"{x["fixed"]}" when {x["when"]} ({x["file"]} line {x["line"]})' for x in v[1:])
            out.append(f'{p}:{n}: "{word}" is one of {len(v)} variants: {parts}')
            data.setdefault(p, {})[str(n)] = [x["fixed"] for x in v]
    return out, data


# ------------------------------------------------------------------------------------------------ reading the repo
def _read(root: Path, dirs, exts) -> dict[str, str]:
    out = {}
    for d in dirs:
        base = root / d
        if base.is_dir():
            for p in base.rglob("*"):
                if p.is_file() and p.suffix in exts and "node_modules" not in p.parts:
                    out[p.relative_to(root).as_posix()] = p.read_text(encoding="utf-8", errors="replace")
    return out


def load_allow_ids(path: Path = ALLOW) -> dict[str, str]:
    if not path.is_file():
        return {}
    return dict(json.loads(path.read_text(encoding="utf-8")).get("ids") or {})


def git(*args) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def run(flows, corpus, idx, catalog, allow, allow_ids, removed, lit_idx, variants_out=None) -> int:
    bad = check(flows, corpus, idx, catalog, allow, allow_ids, removed)
    note_lines, data = notes(flows, lit_idx)
    for b in bad:
        print(b)
    for x in note_lines:
        print(x)
    if variants_out:
        Path(variants_out).write_text(json.dumps(data, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
    if bad:
        print("Fix: make the flow look for what the app shows today, or put a text that is not the app's on"
              " scripts/ci/stale-flow-words-allowlist.json with its reason.")
    print(f"selector check: {len(flows)} flows, {len(bad)} missing, {len(note_lines)} variant notes")
    return 1 if bad else 0


def main(argv: list[str]) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    def opt(n):
        return argv[argv.index(n) + 1] if n in argv and argv.index(n) + 1 < len(argv) else None

    every = all_flows()
    texts = {p: (ROOT / p).read_text(encoding="utf-8", errors="replace") for p in every}
    if opt("--uses") is not None:
        for p in uses(texts, opt("--uses")):
            print(p)
        return 0
    removed: dict[str, str] = {}
    if "--all" in argv:
        mine = set(every)
    else:
        base = opt("--base") or git("merge-base", "origin/main", "HEAD").strip()
        mine = set()
        if base and set(base) != {"0"}:
            for ln in git("diff", "--name-only", "--diff-filter=AM", f"{base}..HEAD", "--", *FLOW_DIRS).splitlines():
                if is_flow(ln.strip()):
                    mine.add(ln.strip())
            removed = removed_items(git("diff", "-U0", f"{base}..HEAD", "--", *ID_DIRS))
        for p in lint_files.pick(argv) or []:
            q = Path(p)
            rel = (q.resolve().relative_to(ROOT) if q.is_absolute() else q).as_posix()
            if is_flow(rel):
                mine.add(rel)
        mine |= affected(texts, removed)
    flows = {p: texts[p] for p in sorted(mine) if p in texts}
    corpus = sfw.read_corpus(list(texts.values()))
    src = _read(ROOT, ID_DIRS, {".ts", ".tsx"})  # LITERAL_DIR is one of ID_DIRS: one read for both (R-1174)
    idx = id_index(src)
    catalog = load_catalog(CATALOG.read_text(encoding="utf-8")) if CATALOG.is_file() else {}
    lit_idx = literal_index({p: t for p, t in src.items() if p.startswith(LITERAL_DIR + "/")})
    return run(flows, corpus, idx, catalog, sfw.load_allow(), load_allow_ids(), removed, lit_idx, opt("--variants"))


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
