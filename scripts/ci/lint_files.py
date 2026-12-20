#!/usr/bin/env python3
"""Just the changed flows (R-1099 12a A5.1 "just the changed files"; TF-026, F438 red 1).

The 7 flow lints (flow_scroll_lint, flow_direction_lint, flow_fault_lint, whole_run_flows, stale_flow_words,
alarm_wait_lint, tap_lint) read every flow in apps/mobile/qa. Before a push, prepush_fast.py sets LINT_FILES to the
push's changed flow files, so each lint reads only those flows and the sub-flows they run. ci.yml sets no
LINT_FILES, so CI still lints every flow.

  pick(argv)            the paths after `--files` (up to the next `--` flag), else LINT_FILES split, else None
                        (None = every flow, the behaviour before 12a)
  with_subflows(paths)  the paths plus every flow their `runFlow` steps run (recursive, once each)
  keep(paths, argv)     a lint's own list of flow files, cut to with_subflows(pick(argv)) when pick is not None;
                        prints `checked <n> flow files (--files)` once. argv=None means "never cut" (a baseline
                        update must see every flow).

Test: python3 -m unittest discover -s scripts/ci -p 'test_lint_files.py'
"""
from __future__ import annotations

import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# `- runFlow: x.yaml`, `runFlow:` then `file: x.yaml`, and the `{ file: x.yaml }` form.
SUB = re.compile(r"""(?:runFlow|file)\s*:\s*["']?([^"'\s{}#,]+\.ya?ml)\b""")

_said = False


def pick(argv) -> list | None:
    argv = list(argv or [])
    if "--files" in argv:
        out = []
        for a in argv[argv.index("--files") + 1:]:
            if a.startswith("--"):
                break
            out.append(a)
        return out
    env = os.environ.get("LINT_FILES", "").split()
    return env or None


def _abs(p, rel_to: Path = ROOT) -> Path:
    q = Path(p)
    return (q if q.is_absolute() else rel_to / q).resolve()


def _key(p) -> str:
    return os.path.normcase(str(_abs(p)))


def with_subflows(paths) -> list:
    out, seen = [], set()
    todo = [_abs(p) for p in paths]
    while todo:
        p = todo.pop(0)
        k = os.path.normcase(str(p))
        if k in seen:
            continue
        seen.add(k)
        out.append(str(p))
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        for line in text.splitlines():
            if line.lstrip().startswith("#"):
                continue
            for m in SUB.finditer(line):
                name = m.group(1)
                if "${" in name:
                    continue
                todo.append(_abs(name, p.parent))
    return out


def keep(paths, argv) -> list:
    """The lint's own flow list, cut to the picked flows and their sub-flows. argv=None: never cut."""
    global _said
    paths = list(paths)
    if argv is None:
        return paths
    chosen = pick(argv)
    if chosen is None:
        return paths
    want = {os.path.normcase(p) for p in with_subflows(chosen)}
    out = [p for p in paths if _key(p) in want]
    if not _said:
        print(f"checked {len(out)} flow files (--files)")
        _said = True
    return out


def active(argv) -> bool:
    """True when the lint runs on picked files only."""
    return argv is not None and pick(argv) is not None
