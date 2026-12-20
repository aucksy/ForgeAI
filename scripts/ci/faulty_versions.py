#!/usr/bin/env python3
"""Faulty versions (R-1099 12a A4.5; task 4.4): keep each new or changed test version that went red as a test fault.

    python3 scripts/ci/faulty_versions.py record --labels <labels json> --sha <sha> --run <run id> [--tryout]
    python3 scripts/ci/faulty_versions.py blob <path> --sha <sha>

`record` reads qa_label.py's --json output (its "rows": label, flow, why, where, shard) and keeps the WRONG TEST rows.
A red Android part (a row whose flow or where reads `part-<name>`) gives every flow of that part and the sub-flows
they run (flows_to_check.part_map, inverted); a red iPhone flow gives its own file. Only files that are A or M in
`git diff --name-status $(git merge-base origin/main <sha>) <sha>` are kept (decision D2: an old main flow's wrong-test
red records nothing), and each goes to the try-out store with `tryout_results.faulty_add` (path, 12-hex blob, run id,
the word or id the WHY line quotes when the app no longer has it). An APP BUG, CLOUD MACHINE or UNKNOWN row records
nothing; a try-out run records nothing. `blob` prints `<path>@<12 hex>` for a fault row's `tests` field.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import tryout_results as TR  # noqa: E402

ROOT = TR.ROOT
WRONG_TEST = "WRONG TEST"
PART = re.compile(r"^part-([\w-]+)$")
FLOW_DIRS = ("apps/mobile/qa/", ".maestro/ios/")
NOT_FOUND = re.compile(r"Element not found: (Id|Text) (.+?)(?:\s+(?:above|below|leftOf|rightOf|left of|right of|"
                       r"containing|childOf|index)\b.*)?$")
PART_MAP = ("import json, sys; sys.path.insert(0, sys.argv[1]); import flows_to_check as F; "
            "print(json.dumps({k: sorted(v) for k, v in F.part_map().items()}))")


def blob(path: str, sha: str, root: str = ROOT) -> str:
    """`<path>@<first 12 hex of git rev-parse <sha>:<path>>`."""
    return f"{path}@{TR._git(root, 'rev-parse', f'{sha}:{path}', check=True).stdout.strip()[:12]}"


def quoted(why: str):
    """PURE. ("id" | "text", the word or id) a Maestro "Element not found" WHY line quotes, else None."""
    m = NOT_FOUND.search(why or "")
    if not m:
        return None
    word = m.group(2).strip().strip("'\"")
    word = word[1:] if word.startswith("^") else word
    word = word[:-1] if word.endswith("$") else word
    return ("id" if m.group(1) == "Id" else "text", word) if word else None


def missing_word(why: str, sha: str, root: str = ROOT) -> str:
    """The quoted word or id when the app at sha no longer holds it (selector_check's id index for an id, the app's
    source words for a text), else ""."""
    q = quoted(why)
    if not q:
        return ""
    kind, word = q
    try:
        files = TR._git(root, "ls-tree", "-r", "--name-only", sha, "--", "apps/mobile/src", "packages").stdout.split()
        texts = {f: TR._git(root, "show", f"{sha}:{f}").stdout for f in files
                 if f.endswith((".ts", ".tsx", ".js", ".jsx"))}
        if kind == "id":
            import selector_check
            return "" if selector_check.id_ok(word, selector_check.id_index(texts)) else word
        return "" if any(word in t for t in texts.values()) else word
    except Exception:  # noqa: BLE001 - the words are a hint; the record is kept without them
        return ""


def changed_files(sha: str, root: str = ROOT) -> set[str]:
    base = TR._git(root, "merge-base", "origin/main", sha, check=True).stdout.strip()
    out = set()
    for ln in TR._git(root, "diff", "--name-status", base, sha, check=True).stdout.splitlines():
        bits = ln.split("\t")
        if len(bits) >= 2 and bits[0] in ("A", "M"):
            out.add(bits[-1])
    return out


def part_flows(root: str = ROOT) -> dict[str, set[str]]:
    """part -> the flow file names it runs, sub-flows included (flows_to_check.part_map inverted, at root)."""
    r = subprocess.run([sys.executable, "-c", PART_MAP, HERE], cwd=root, env={**os.environ, "FLOWS_ROOT": root},
                       capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=300)
    if r.returncode:
        raise RuntimeError(f"part_map failed: {(r.stderr or '').strip()[-300:]}")
    out: dict[str, set[str]] = {}
    for flow, parts in json.loads(r.stdout.strip().splitlines()[-1]).items():
        for p in parts:
            out.setdefault(p.lower(), set()).add(flow)
    return out


def red_files(rows: list[dict], changed: set[str], root: str = ROOT) -> list[tuple[str, dict]]:
    """(path, row) for each new or changed file a WRONG TEST row ran."""
    out, seen, parts = [], set(), None
    for r in rows:
        if r.get("label") != WRONG_TEST:
            continue
        names = {str(r.get(k) or "") for k in ("flow", "where")}
        part = next((m.group(1).lower() for m in map(PART.match, names) if m), None)
        if part:
            parts = part_flows(root) if parts is None else parts
            paths = {"apps/mobile/qa/" + f for f in parts.get(part, ())}
        else:
            stem = str(r.get("flow") or "")
            paths = {p for p in changed if p.startswith(FLOW_DIRS) and p.rsplit("/", 1)[-1] == stem + ".yaml"}
        for p in sorted(paths & changed):
            if p not in seen:
                seen.add(p)
                out.append((p, r))
    return out


def record(labels: dict, sha: str, run_id, root: str = ROOT) -> list[str]:
    rows = [r for r in labels.get("rows") or [] if isinstance(r, dict)]
    if not any(r.get("label") == WRONG_TEST for r in rows):
        return []
    lines = []
    for path, r in red_files(rows, changed_files(sha, root), root):
        token = blob(path, sha, root)
        TR.faulty_add(path, token.rsplit("@", 1)[1], run_id, missing_word(r.get("why") or "", sha, root), root=root)
        lines.append(f"faulty version recorded: {token} (run {run_id})")
    return lines


def main(argv: list[str], root: str = ROOT) -> int:
    args = argv[1:]

    def opt(name, default=None):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default

    if args[:1] == ["blob"] and len(args) >= 2:
        print(blob(args[1], opt("--sha", "HEAD"), root))
        return 0
    if args[:1] != ["record"]:
        print(__doc__.split("\n\n")[1])
        return 2
    if "--tryout" in args:
        print("try-out run: no faulty version recorded")
        return 0
    with open(opt("--labels"), encoding="utf-8") as f:
        labels = json.load(f)
    for ln in record(labels, opt("--sha"), opt("--run"), root):
        print(ln)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
