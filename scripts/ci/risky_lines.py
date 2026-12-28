#!/usr/bin/env python3
"""The risky-lines lint (R-1099 12a A5.3; TF-140, TF-122, TF-532).

Refuses six kinds of test line that once turned a shared run red (or would), on new or changed files only:

  live-data        a test file (scripts/ci/test_*.py, apps/*/test/**, deploy/**/*.test.mjs, apps/dashboard/e2e/**)
                   reads a live docs data file (docs/qa/*.json(l), docs/release/*.json(l), or the join form
                   "docs", "qa"): the path and a read call on one line, or a name assigned the path and read on a
                   later line. The live file changes every day, so the test goes red with no code change.
  repeat-no-times  a flow `repeat` with no `times` (a `while` alone can loop until the run times out).
  ai-assert        assertWithAI, assertNoDefectsWithAI or extractTextWithAI (an AI answer is not repeatable).
  optional-assert  assertVisible, assertNotVisible or assertTrue with `optional: true` and no `# why:` line in the
                   2 non-blank lines above the step.
  paid-machine     a workflow `runs-on:` other than ubuntu-latest, ubuntu-24.04, macos-26, macos-15 (or an
                   expression whose quoted literals are all of those).
  stub-clash       a member-app unit test gives two different stand-ins (vi.mock) to names that vitest.config.ts sends
                   to one stub file: only the last one counts. The same rule as test/mockStubClash.test.ts, whose
                   list of older files (KNOWN) is read here; that test runs in the cloud, this one before the push.

Flows = apps/mobile/qa/**/*.yaml and .maestro/**/*.yaml (iPhone flows are read the same way).
Lines already on main sit in scripts/ci/risky_lines_baseline.json ({rule: ["<path>:<line text>"]}); a line there is
never refused, and the baseline may only shrink.

Run:   python3 scripts/ci/risky_lines.py --base "$(git merge-base origin/main HEAD)"   (A or M files of base..HEAD)
       python3 scripts/ci/risky_lines.py --all                                         (every file)
       python3 scripts/ci/risky_lines.py --all --write-baseline                        (refuses to add lines)
Test:  python3 -m unittest discover -s scripts/ci -p 'test_risky_lines.py'
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
BASELINE_REL = "scripts/ci/risky_lines_baseline.json"

LIVE_DATA = "live-data"
REPEAT = "repeat-no-times"
AI_ASSERT = "ai-assert"
OPTIONAL = "optional-assert"
PAID = "paid-machine"
STUB = "stub-clash"

ALLOWED_MACHINES = ("ubuntu-latest", "ubuntu-24.04", "macos-26", "macos-15")

TEST_FILE = re.compile(r"^(?:scripts/ci/test_[^/]*\.py|apps/[^/]+/test/.+|deploy/.+\.test\.mjs|apps/dashboard/e2e/.+)$")
FLOW_FILE = re.compile(r"^(?:apps/mobile/qa/|\.maestro/).+\.yaml$")
UNIT_FILE = re.compile(r"^apps/mobile/test/.+\.test\.ts$")
STUB_GUARD = "apps/mobile/test/mockStubClash.test.ts"
WORKFLOW_FILE = re.compile(r"^\.github/workflows/[^/]+\.ya?ml$")

LIVE = re.compile(r"""['"](?:\.\./)*docs/(?:qa|release)/[\w.-]+\.(?:json|jsonl)['"]""")
JOIN = re.compile(r"""['"]docs['"]\s*,\s*['"](?:qa|release)['"]""")
READ = re.compile(r"""open\(|read_text\(|readFileSync\(|readFile\(|json\.load\(|"show\"""")
ASSIGN = re.compile(r"^\s*(?:(?:const|let|var)\s+)?([A-Za-z_][\w.]*)\s*=(?!=)")
AI = re.compile(r"^\s*-\s*(assertWithAI|assertNoDefectsWithAI|extractTextWithAI)\b")
RUNS_ON = re.compile(r"^\s*runs-on:\s*(.+?)\s*$")
WHY = re.compile(r"^\s*# why:")
ASSERTS = ("assertVisible", "assertNotVisible", "assertTrue")

WHAT = {
    LIVE_DATA: ("a test reads a live docs data file",
                "copy it to scripts/ci/fixtures/{name} and read the copy (as test_ci_scope.py does)"),
    REPEAT: ("repeat with no times", "give it times: <n> (a while: alone can loop until the run times out)"),
    AI_ASSERT: ("AI assert", "check exact words or an id instead (an AI answer is not the same every run)"),
    OPTIONAL: ("optional assert", "remove optional: true, or put '# why: <reason>' on the line above the step"),
    PAID: ("paid machine", "use ubuntu-latest, ubuntu-24.04, macos-26 or macos-15"),
    STUB: ("two different stand-ins for one stub file, only the last one counts",
           "give them one shared object (as test/onboarding/eraseCoverage.test.ts does)"),
}


def refusal(path: str, line_no: int, rule: str, line_text: str = "") -> str:
    label, todo = WHAT[rule]
    if rule == LIVE_DATA:
        m = re.search(r"([\w.-]+\.(?:jsonl|json))", line_text)
        todo = todo.format(name=m.group(1) if m else "<name>")
    return f"{path}:{line_no}: {label}: {todo}"


def _live_data(lines: list[str]) -> list[tuple[str, int, str]]:
    out, names = [], []
    for i, ln in enumerate(lines):
        live = LIVE.search(ln) or JOIN.search(ln)
        read = READ.search(ln)
        if live and read:
            out.append((LIVE_DATA, i + 1, ln))
            continue
        if read and any(re.search(rf"(?<![\w.]){re.escape(n)}\b", ln) for n in names):
            out.append((LIVE_DATA, i + 1, ln))
            continue
        if live:
            m = ASSIGN.match(ln)
            if m:
                names.append(m.group(1))
    return out


def _why_above(lines: list[str], idx: int) -> bool:
    seen = 0
    j = idx - 1
    while j >= 0 and seen < 2:
        if lines[j].strip():
            seen += 1
            if WHY.match(lines[j]):
                return True
        j -= 1
    return False


def _flow(lines: list[str], text: str) -> list[tuple[str, int, str]]:
    out = [(AI_ASSERT, i + 1, ln) for i, ln in enumerate(lines) if AI.match(ln)]
    if "repeat" not in text and "optional" not in text:
        return out
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return out  # a flow that does not parse is flow_syntax.py's job

    def walk(node):
        if isinstance(node, yaml.MappingNode):
            for k, v in node.value:
                if isinstance(k, yaml.ScalarNode):
                    line = k.start_mark.line
                    keys = {kk.value for kk, _ in v.value if isinstance(kk, yaml.ScalarNode)} \
                        if isinstance(v, yaml.MappingNode) else set()
                    if k.value == "repeat" and isinstance(v, yaml.MappingNode) and "times" not in keys:
                        out.append((REPEAT, line + 1, lines[line]))
                    if k.value in ASSERTS and isinstance(v, yaml.MappingNode):
                        opt = any(isinstance(kk, yaml.ScalarNode) and kk.value == "optional"
                                  and isinstance(vv, yaml.ScalarNode) and str(vv.value).strip().lower() == "true"
                                  for kk, vv in v.value)
                        if opt and not _why_above(lines, line):
                            out.append((OPTIONAL, line + 1, lines[line]))
                walk(v)
        elif isinstance(node, yaml.SequenceNode):
            for item in node.value:
                walk(item)

    for d in docs:
        walk(d)
    return sorted(out, key=lambda f: f[1])


ALIAS = re.compile(r"\{\s*find:\s*(?:'([^']+)'|/((?:\\/|[^/])+)/)\s*,\s*replacement:\s*([A-Za-z_]\w*)\s*\}")
MOCK = re.compile(r"""vi\.mock\(\s*(['"])([^'"]+)\1\s*,""")


def stub_rules(root: Path) -> tuple[list[tuple[str, str, str]], set[str]]:
    """The names vitest.config.ts sends to a stub file, and the older test files that may break the rule."""
    def read(rel):
        p = root / rel
        return p.read_text(encoding="utf-8", errors="replace") if p.is_file() else ""

    known = re.search(r"const KNOWN = new Set\(\[(.*?)\]\)", read(STUB_GUARD), re.S)
    names = {"apps/mobile/" + n for n in re.findall(r"'([^']+)'", known.group(1))} if known else set()
    return ALIAS.findall(read("apps/mobile/vitest.config.ts")), names | {STUB_GUARD}


def _stub_of(name: str, aliases) -> str | None:
    for text, regex, target in aliases:
        if (name == text or name.startswith(text + "/")) if text else re.search(regex.replace("\\/", "/"), name):
            return target
    return None


def _stub_clash(text: str, aliases) -> list[tuple[str, int, str]]:
    seen: dict[str, str] = {}
    out = []
    for m in MOCK.finditer(text):
        stub = _stub_of(m.group(2), aliases)
        if not stub:
            continue
        depth, i = 1, m.end()
        while i < len(text) and depth:
            depth += {"(": 1, ")": -1}.get(text[i], 0)
            i += 1
        factory = " ".join(text[m.end():i - 1].split())
        if seen.setdefault(stub, factory) != factory:
            n = text.count("\n", 0, m.start())
            out.append((STUB, n + 1, text.splitlines()[n]))
    return out


def _machine_ok(value: str) -> bool:
    v = re.sub(r"\s+#.*$", "", value).strip()
    if v.startswith("${{"):
        lits = [a or b for a, b in re.findall(r"'([^']*)'|\"([^\"]*)\"", v)]
        return all(x in ALLOWED_MACHINES for x in lits)
    return v.strip("'\"") in ALLOWED_MACHINES


def findings(path: str, text: str, stubs=((), frozenset())) -> list[tuple[str, int, str]]:
    """PURE. (rule, line number, line text) for one file; path is repo-relative with forward slashes."""
    lines = text.splitlines()
    out: list[tuple[str, int, str]] = []
    if TEST_FILE.match(path):
        out += _live_data(lines)
    if UNIT_FILE.match(path) and path not in stubs[1]:
        out += _stub_clash(text, stubs[0])
    if FLOW_FILE.match(path):
        out += _flow(lines, text)
    if WORKFLOW_FILE.match(path):
        for i, ln in enumerate(lines):
            m = RUNS_ON.match(ln)
            if m and not _machine_ok(m.group(1)):
                out.append((PAID, i + 1, ln))
    return out


def _git(root: Path, *args) -> str:
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def _files(root: Path, base: str | None) -> list[str]:
    if base is None:
        names = _git(root, "ls-files", "-co", "--exclude-standard").splitlines()
    else:
        names = []
        for ln in _git(root, "diff", "--no-renames", "--name-status", f"{base}..HEAD").splitlines():
            parts = ln.split("\t")
            if len(parts) == 2 and parts[0][:1] in ("A", "M"):
                names.append(parts[1])
    return sorted(n for n in set(names) if TEST_FILE.match(n) or FLOW_FILE.match(n) or WORKFLOW_FILE.match(n))


def _key(path: str, line_text: str) -> str:
    return f"{path}:{line_text.strip()}"


def main(argv) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # an old Python prints as before
        pass
    args = list(argv)

    def opt(name):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else None

    root = Path(opt("--root") or ROOT)
    base = None if "--all" in args else opt("--base")
    if base is None and "--all" not in args:
        base = _git(root, "merge-base", "origin/main", "HEAD").strip() or None
    if base is not None and _git(root, "cat-file", "-t", base.strip() or "-").strip() != "commit":
        # A shallow checkout with no origin/main gives an empty merge base: read every file (the baseline holds
        # the lines already on main, so this is only slower, never weaker).
        print(f"no usable base commit ({base!r}): every file is read")
        base = None
    files = _files(root, base)
    stubs = stub_rules(root)
    found: dict[str, list[tuple[str, int, str]]] = {}
    for f in files:
        p = root / f
        if not p.is_file():
            continue
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        hits = findings(f, text, stubs)
        if hits:
            found[f] = hits
    bl_path = root / BASELINE_REL
    baseline = json.loads(bl_path.read_text(encoding="utf-8")) if bl_path.is_file() else {}
    known = {(r, k) for r, ks in baseline.items() for k in ks}
    now = {(r, _key(f, t)) for f, hits in found.items() for r, _, t in hits}

    if "--write-baseline" in args:
        if bl_path.is_file():
            new = sorted(now - known)
            if new:
                print("baseline may only shrink; these lines are not in it (fix them instead):")
                for r, k in new:
                    print(f"  {r}: {k}")
                return 1
        data: dict[str, list[str]] = {}
        for r, k in sorted(now):
            data.setdefault(r, []).append(k)
        bl_path.parent.mkdir(parents=True, exist_ok=True)
        bl_path.write_text(json.dumps(data, indent=1, sort_keys=True) + "\n", encoding="utf-8", newline="\n")
        print(f"baseline: {len(now)} line(s) in {BASELINE_REL}")
        return 0

    bad = [(f, n, r, t) for f, hits in found.items() for r, n, t in hits if (r, _key(f, t)) not in known]
    for f, n, r, t in bad:
        print(refusal(f, n, r, t))
    scope = "every file" if base is None else f"the A or M files of {base[:12]}..HEAD"
    print(f"risky lines: {len(files)} file(s) read ({scope}); {len(now) - len(bad)} known line(s) in the baseline; "
          f"{len(bad)} new")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
