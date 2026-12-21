#!/usr/bin/env python3
"""R-932 (owner, 6 Dec 2026: "Just ensure you fix this for good without compromising on accuracy of releases").

The whole phone run (qa-device.yml; its pieces planned by qa_shards.py) left out about 100 Maestro flows (R-917,
R-878, R-862 and more: u-parts never put in the uat chain, and `uat` itself opt-in), and nothing failed. This check
fails when an Android phone-test flow (apps/mobile/qa/*.yaml) is in NEITHER

  - the whole run: a flow a whole-run part reaches in run-device-qa.sh / uat-wp4b.sh (directly, through the part
    functions it calls, or as a sub-flow), with the whole run's parts taken from qa_shards.matrix("", "") itself, nor
  - the allow-list scripts/ci/whole-run-allowlist.json ({"flows": {"<flow>.yaml": "<why it must not run there>"}}),

and also when an allow-listed flow is run by the whole run after all (the entry is stale) or no longer exists, or
when a reason is empty. Seconds, no network, no pyyaml.

How the runner is read (shell, best effort but strict where unsure: a flow it cannot see counts as NOT run):
  - `NAME() {` at column 0 opens a function body until a `}` at column 0;
  - `if qa_runs X; then` .. `fi` gates its lines by part X (nested `if`s are counted, so a nested `fi` never ends
    the part); `if ! qa_runs X; then :` .. `else` gates only its elif/else branches by X; a one-line
    `qa_runs X && ...` or `if [!] qa_runs X; then ...; fi` gates that line; other `if`s gate nothing;
  - an `if` counts only with `then` on its line or a trailing backslash (python text inside `python3 -c "..."`
    has `if x:` lines), and heredoc bodies are skipped;
  - a name built in a loop ("loop-$fl.yaml" under `for fl in a b; do`) becomes the loop's values only;
  - sub-flows: `runFlow: x.yaml` and `file: x.yaml` inside a reached flow, to any depth.

Run:  python3 scripts/ci/whole_run_flows.py          (exit 1 with the list of problems)
Test: python3 -m unittest discover -s scripts/ci -p 'test_whole_run_flows.py'
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import lint_files  # noqa: E402  (R-1099 12a A5.1: --files / LINT_FILES = just the changed flows)

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
QA = ROOT / "apps" / "mobile" / "qa"
RUNNERS = [QA / "run-device-qa.sh", QA / "uat-wp4b.sh"]
ALLOW = HERE / "whole-run-allowlist.json"
MIN_REASON = 12

FN = re.compile(r"^(\w+)\(\)\s*\{(.*)$")
HEREDOC = re.compile(r"<<-?\s*['\"]?(\w+)['\"]?")
IF_PART = re.compile(r"^if\s+(!\s*)?qa_runs\s+(\w+)\s*;\s*then\b")
LINE_PART = re.compile(r"^qa_runs\s+(\w+)\s*&&")
FI = re.compile(r"^fi\b")
ELSE = re.compile(r"^(elif\b|else\b)")
YREF = re.compile(r"([A-Za-z0-9_.-]*)\$\{?(\w+)\}?([A-Za-z0-9_.-]*\.yaml)|([A-Za-z0-9_.-]+\.yaml)")
FOR = re.compile(r"\bfor\s+(\w+)\s+in\s+([^;]*);\s*do\b")
SUB = re.compile(r"(?:file:|runFlow:)\s*['\"]?([A-Za-z0-9_.-]+\.yaml)")


def split_runner(text: str) -> tuple[dict[str, list[str]], list[str]]:
    """PURE. (function name -> body lines, top-level lines). Heredoc bodies are dropped."""
    funcs: dict[str, list[str]] = {}
    top: list[str] = []
    cur = None
    hd = None
    for ln in text.splitlines():
        if hd is not None:
            if ln.strip() == hd:
                hd = None
            continue
        h = HEREDOC.search(ln)
        if h and "<<<" not in ln and not ln.lstrip().startswith("#"):
            hd = h.group(1)
        if cur is None:
            m = FN.match(ln)
            if m:
                cur = m.group(1)
                funcs[cur] = [m.group(2)]
                if re.search(r"\}\s*$", m.group(2)) and hd is None:
                    cur = None
                continue
            top.append(ln)
        elif re.match(r"^\}", ln):
            cur = None
        else:
            funcs[cur].append(ln)
    return funcs, top


def is_shell_if(stripped: str) -> bool:
    return bool(re.match(r"^if\b", stripped)) and (bool(re.search(r"\bthen\b", stripped))
                                                   or stripped.rstrip().endswith("\\"))


def one_line_if(stripped: str) -> bool:
    return bool(re.search(r"\bthen\b.*\bfi\b\s*(#.*)?$", stripped))


def active_lines(body: list[str], whole: set[str]) -> list[tuple[int, str]]:
    """PURE. The (index, line) pairs of a body that run in a whole run made of these parts."""
    stack: list[dict] = []  # {"part", "neg", "branch": 0 = then, 1 = elif/else}
    out = []

    def on() -> bool:
        for e in stack:
            p = e["part"]
            if p is None:
                continue
            if e["neg"]:
                if e["branch"] == 0 or p not in whole:
                    return False
            elif e["branch"] != 0 or p not in whole:
                return False
        return True

    for i, ln in enumerate(body):
        s = ln.strip()
        if not s or s.startswith("#"):
            continue
        if is_shell_if(s) and not one_line_if(s):
            m = IF_PART.match(s)
            stack.append({"part": m.group(2) if m else None, "neg": bool(m and m.group(1)), "branch": 0})
            if on():
                out.append((i, ln))
            continue
        if FI.match(s):
            if stack:
                stack.pop()
            continue
        if ELSE.match(s) and stack:
            stack[-1]["branch"] = 1
            if on():
                out.append((i, ln))
            continue
        if not on():
            continue
        m = IF_PART.match(s) if one_line_if(s) else None
        if m:
            if (m.group(2) in whole) == bool(m.group(1)):
                continue
        else:
            m = LINE_PART.match(s)
            if m and m.group(1) not in whole:
                continue
        out.append((i, ln))
    return out


def refs_and_calls(body: list[str], lines: list[tuple[int, str]], funcs: dict) -> tuple[set[str], set[str]]:
    flows, calls = set(), set()
    for i, ln in lines:
        for m in YREF.finditer(ln):
            if m.group(4):
                flows.add(m.group(4))
                continue
            pre, var, suf = m.group(1), m.group(2), m.group(3)
            for j in range(i, max(-1, i - 60), -1):
                f = FOR.search(body[j])
                if f and f.group(1) == var:
                    flows |= {pre + w + suf for w in f.group(2).split()}
                    break
        calls |= {w for w in re.findall(r"\b(\w+)\b", ln) if w in funcs}
    return flows, calls


def sub_flows(flow: str, qa_dir: Path, seen: set[str] | None = None) -> set[str]:
    seen = set() if seen is None else seen
    p = qa_dir / flow
    if p.is_file():
        for m in SUB.finditer(p.read_text(encoding="utf-8", errors="replace")):
            if m.group(1) not in seen:
                seen.add(m.group(1))
                sub_flows(m.group(1), qa_dir, seen)
    return seen


def reached_flows(text: str, whole: set[str], qa_dir: Path = QA) -> set[str]:
    """PURE but for reading flow files. Every flow file in qa_dir a whole run of these parts runs."""
    funcs, top = split_runner(text)
    flows, todo = refs_and_calls(top, active_lines(top, whole), funcs)
    todo, done = set(todo), set()
    while todo:
        fn = todo.pop()
        if fn in done:
            continue
        done.add(fn)
        f, c = refs_and_calls(funcs[fn], active_lines(funcs[fn], whole), funcs)
        flows |= f
        todo |= c - done
    for f in list(flows):
        flows |= sub_flows(f, qa_dir)
    return {f for f in flows if (qa_dir / f).is_file()}


def whole_parts() -> set[str]:
    """The parts a whole run holds, from the shard planner itself (canary + shards + their extras)."""
    sys.path.insert(0, str(HERE))
    import qa_shards  # noqa: E402
    bad = qa_shards.problems()
    if bad:
        raise SystemExit("qa_shards.py is inconsistent:\n" + "\n".join(bad))
    out: set[str] = set()
    for e in qa_shards.matrix("", "")["include"]:
        if e["shard"].startswith("0-affected"):
            continue
        for k in ("parts", "only", "extra"):
            out |= set(str(e.get(k) or "").replace(",", " ").split())
    out.discard("none")
    return out


def runner_text() -> str:
    return "\n".join(p.read_text(encoding="utf-8", errors="replace") for p in RUNNERS)


def whole_run_flows() -> set[str]:
    return reached_flows(runner_text(), whole_parts(), QA)


def all_flows(qa_dir: Path = QA) -> list[str]:
    return sorted(p.name for p in qa_dir.glob("*.yaml"))


def load_allowlist(path: Path = ALLOW) -> dict[str, str]:
    data = json.loads(path.read_text(encoding="utf-8"))
    return dict(data.get("flows") or {})


def problems(flows: list[str], reached: set[str], allow: dict[str, str]) -> list[str]:
    """PURE. Why the whole run and the allow-list do not account for every flow exactly once ([] = they do)."""
    out = []
    have = set(flows)
    for f in flows:
        if f not in reached and f not in allow:
            out.append(f"{f}: no whole-run part runs it and it is not in scripts/ci/whole-run-allowlist.json. Put its "
                       "part in a shard (qa_shards.py UAT_SPLIT / GATE_SPLIT, and part_uat in run-device-qa.sh), "
                       "or allow-list it with the reason it must not run in the whole run.")
        elif f in reached and f in allow:
            out.append(f"{f}: the whole run runs it now; remove it from the allow-list.")
    for f, why in sorted(allow.items()):
        if f not in have:
            out.append(f"{f}: in the allow-list but there is no such flow in apps/mobile/qa; remove the entry.")
        if len(str(why or "").strip()) < MIN_REASON:
            out.append(f"{f}: the allow-list reason is empty or too short; say why it must not run in the whole run.")
    return out


def main() -> int:
    flows, reached, allow = all_flows(), whole_run_flows(), load_allowlist()
    if lint_files.active(sys.argv[1:]):
        # --files: only that each named flow (and its sub-flows) is in the whole run or allow-listed.
        flows = sorted(p.name for p in lint_files.keep(sorted(QA.glob("*.yaml")), sys.argv[1:]))
        allow = {f: why for f, why in allow.items() if f in flows}
    bad = problems(flows, reached, allow)
    for p in bad:
        print("WHOLE RUN GAP: " + p)
    if not bad:
        print(f"whole-run flows: {len(flows)} Android phone-test flows; {len(reached & set(flows))} run in the whole "
              f"run, {len(allow)} allow-listed with a reason")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
