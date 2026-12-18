#!/usr/bin/env python3
"""A changed flow cannot weaken itself silently (R-1099 12a A5.4).

F438 showed a flow can pass by asking for less: a check deleted, made optional, hidden under a `when:`, or its
words widened to `.*`. This compares each changed flow (apps/mobile/qa and .maestro/ios) with its copy at the base.

  checks   the steps assertVisible, assertNotVisible, assertTrue and extendedWaitUntil (visible or notVisible), each
           with its text or id, `optional`, and whether it sits under a `when:` container (PyYAML compose).
           A `runFlow` of the shared scroll helper sub-see.yaml (it ends in assertVisible "${FIND}") counts as an
           assertVisible of its FIND, so the scroll lint's own fix never reads as a deleted check.
  pairing  in file order per command: by text (difflib ratio 0.6 or more), the rest by order.
  refused  `<file>:<line>: fewer checks than main (<n> -> <m>)`; `check gains optional: true`;
           `check moved under a when:`; `looked-for words widened to .*` (more `.*` than base, or the whole text `.*`).
  allowed  a line `# removed-check: <why>` within the 3 lines above the place allows that one finding (for a deleted
           check, the place in the new file where it stood, from the diff hunk).

A flow with no copy at the base is new and passes; a flow that only adds checks passes.

Run:  python3 scripts/ci/flow_weaken.py --base "$(git merge-base origin/main HEAD)" [files...]
Test: python3 -m unittest discover -s scripts/ci -p 'test_flow_weaken.py'
"""
from __future__ import annotations

import difflib
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
CHECKS = ("assertVisible", "assertNotVisible", "assertTrue", "extendedWaitUntil")
FLOW_DIRS = ("apps/mobile/qa", ".maestro/ios")
REASON = re.compile(r"^\s*#\s*removed-check:\s*\S")


@dataclass
class Check:
    cmd: str
    text: str
    optional: bool
    when: bool
    line: int  # 1-based


def _scalars(node) -> dict:
    return {k.value: v for k, v in node.value if isinstance(k, yaml.ScalarNode)} \
        if isinstance(node, yaml.MappingNode) else {}


def _text_of(node) -> str:
    if isinstance(node, yaml.ScalarNode):
        return str(node.value)
    m = _scalars(node)
    for key in ("text", "id"):
        if isinstance(m.get(key), yaml.ScalarNode):
            return str(m[key].value)
    return ""


def _make(k, v, when: bool) -> Check:
    m = _scalars(v)
    target = v
    if k.value == "extendedWaitUntil":
        target = m.get("visible") or m.get("notVisible")
    opt = isinstance(m.get("optional"), yaml.ScalarNode) and str(m["optional"].value).strip().lower() == "true"
    return Check(k.value, _text_of(target) if target is not None else "", opt, when, k.start_mark.line + 1)


def _see(v) -> str | None:
    """The FIND of a `runFlow: {file: sub-see.yaml, env: {FIND: ...}}`, else None."""
    m = _scalars(v)
    f = m.get("file")
    if not (isinstance(f, yaml.ScalarNode) and str(f.value).rsplit("/", 1)[-1] == "sub-see.yaml"):
        return None
    find = _scalars(m.get("env")).get("FIND")
    return str(find.value) if isinstance(find, yaml.ScalarNode) else None


def checks_of(text: str) -> list[Check] | None:
    """PURE. The checks of one flow in file order, or None when it does not parse."""
    try:
        docs = list(yaml.compose_all(text))
    except yaml.YAMLError:
        return None
    out: list[Check] = []

    def walk(node, when: bool):
        if isinstance(node, yaml.MappingNode):
            here = when or "when" in _scalars(node)
            for k, v in node.value:
                if isinstance(k, yaml.ScalarNode) and k.value in CHECKS:
                    out.append(_make(k, v, when))
                elif isinstance(k, yaml.ScalarNode) and k.value == "runFlow" and _see(v) is not None:
                    # The shared scroll helper ends in assertVisible "${FIND}": it counts as that check (the
                    # scroll lint's own fix must not read as a deleted check).
                    m = _scalars(v)
                    opt = isinstance(m.get("optional"), yaml.ScalarNode) and \
                        str(m["optional"].value).strip().lower() == "true"
                    out.append(Check("assertVisible", _see(v), opt, here or "when" in m, k.start_mark.line + 1))
                elif not (isinstance(k, yaml.ScalarNode) and k.value == "when"):
                    walk(v, here)
        elif isinstance(node, yaml.SequenceNode):
            for item in node.value:
                walk(item, when)

    for d in docs:
        walk(d, False)
    return sorted(out, key=lambda c: c.line)


def _pair(base: list[Check], head: list[Check]):
    """(pairs, deleted base checks) for one command."""
    pairs, used, left = [], set(), []
    for b in base:
        best, best_r = None, 0.0
        for j, h in enumerate(head):
            if j in used:
                continue
            r = difflib.SequenceMatcher(None, b.text, h.text).ratio()
            if r >= 0.6 and (best is None or r > best_r):
                best, best_r = j, r
        if best is None:
            left.append(b)
        else:
            used.add(best)
            pairs.append((b, head[best]))
    rest = [h for j, h in enumerate(head) if j not in used]
    pairs += list(zip(left, rest))
    return pairs, left[len(rest):]


def _reason_above(lines: list[str], line: int) -> bool:
    """A `# removed-check:` line within the 3 lines above 1-based `line`."""
    return any(REASON.match(lines[i]) for i in range(max(0, line - 4), max(0, line - 1)))


def _deleted_place(base_lines: list[str], head_lines: list[str], base_line: int) -> tuple[int, bool]:
    """(1-based place in the new file where a deleted check stood, whether a reason sits there)."""
    bi = base_line - 1
    for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(None, base_lines, head_lines, autojunk=False).get_opcodes():
        if i1 <= bi < i2:
            place = j1 + (bi - i1 if tag == "equal" else 0)
            end = j2 if tag != "equal" else place
            ok = any(REASON.match(head_lines[i]) for i in range(max(0, place - 3), min(len(head_lines), max(end, place))))
            return place + 1, ok
    return len(head_lines), _reason_above(head_lines, len(head_lines) + 1)


def weakened(path: str, base_text: str, head_text: str) -> list[str]:
    """PURE. The refusal lines for one flow changed from base_text to head_text."""
    b_checks, h_checks = checks_of(base_text), checks_of(head_text)
    if b_checks is None or h_checks is None:
        return []  # a flow that does not parse is flow_syntax.py's job
    b_lines, h_lines = base_text.splitlines(), head_text.splitlines()
    out: list[tuple[int, str]] = []
    deleted: list[Check] = []
    for cmd in CHECKS:
        pairs, gone = _pair([c for c in b_checks if c.cmd == cmd], [c for c in h_checks if c.cmd == cmd])
        deleted += gone
        for b, h in pairs:
            found = []
            if h.optional and not b.optional:
                found.append("check gains optional: true")
            if h.when and not b.when:
                found.append("check moved under a when:")
            if h.text.count(".*") > b.text.count(".*") or (h.text.strip() == ".*" and b.text.strip() != ".*"):
                found.append("looked-for words widened to .*")
            if found and not _reason_above(h_lines, h.line):
                out += [(h.line, f) for f in found]
    if len(h_checks) < len(b_checks):
        for d in sorted(deleted, key=lambda c: c.line):
            place, ok = _deleted_place(b_lines, h_lines, d.line)
            if not ok:
                out.append((place, f"fewer checks than main ({len(b_checks)} -> {len(h_checks)})"))
                break
    return [f"{path}:{n}: {what}" for n, what in sorted(out)]


def _git(root: Path, *args) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8",
                          errors="replace")


def changed_flows(root: Path, base: str) -> list[str]:
    r = _git(root, "diff", "--name-only", "--diff-filter=AM", f"{base}..HEAD", "--", *FLOW_DIRS)
    return sorted(n for n in r.stdout.splitlines() if n.endswith(".yaml"))


def check(root, base: str, files: list[str] | None = None) -> list[str]:
    root = Path(root)
    out = []
    for f in files if files is not None else changed_flows(root, base):
        f = f.replace("\\", "/")
        old = _git(root, "show", f"{base}:{f}")
        if old.returncode != 0:
            continue  # new at the base: passes
        new = _git(root, "show", f"HEAD:{f}")
        if new.returncode == 0:
            head_text = new.stdout
        elif (root / f).is_file():
            head_text = (root / f).read_text(encoding="utf-8", errors="replace")
        else:
            continue  # deleted: nothing to weaken
        out += weakened(f, old.stdout, head_text)
    return out


def main(argv) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # an old Python prints as before
        pass
    args, files, i = list(argv), [], 0
    opts: dict[str, str] = {}
    while i < len(args):
        if args[i] in ("--root", "--base"):
            opts[args[i]] = args[i + 1] if i + 1 < len(args) else ""
            i += 2
            continue
        files.append(args[i])
        i += 1
    root = Path(opts.get("--root") or ROOT)
    base = (opts.get("--base") or "").strip()
    if not base or _git(root, "cat-file", "-t", base).stdout.strip() != "commit":
        print(f"flow weaken: no usable base commit ({base!r}); nothing to compare")
        return 0
    found = check(root, base, files or None)
    for f in found:
        print(f)
    if found:
        print("A changed flow asks for less than on main. Keep the check, or, when it truly must go or loosen, put "
              "'# removed-check: <why>' within the 3 lines above the place.")
        return 1
    n = len(files) if files else len(changed_flows(root, base))
    print(f"flow weaken: {n} changed flow(s) compared with {base[:12]}; none asks for less")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
