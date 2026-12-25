#!/usr/bin/env python3
"""The fix-me list does not move main while a landing is open (25 Dec 2026, MAIN's card F614 part 2).

fix-me.yml saves docs/qa/fix-me.json straight to main after each phone run. In the night of 25 Dec 2026 it moved main 4
times while one big branch tried to land, and that branch met its clashes again each time. Now such a save waits:

  python3 scripts/ci/held_saves.py open          prints the land/ branch that is landing (nothing: no landing is open)
  python3 scripts/ci/held_saves.py hold RUN      keeps the run's number on GitHub as the mark refs/held/fix-me/RUN
  python3 scripts/ci/held_saves.py replay        records each waiting run on the list (fix_me.record) before the new one
  python3 scripts/ci/held_saves.py drop          takes away the marks of the runs that `replay` has recorded

One mark per run, so two saves at the same moment cannot lose each other. A land/ branch whose newest commit is older
than OPEN_HOURS is not a landing (somebody left it there): it holds nothing.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_held_saves.py'
"""
from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import time

OPEN_HOURS = 6
MARK = "refs/held/fix-me/"
DONE = os.path.join(os.environ.get("RUNNER_TEMP") or tempfile.gettempdir(), "held-saves-recorded.txt")


def git(*args):
    p = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8")
    if p.returncode:
        raise RuntimeError(f"git {args[0]}: {p.stderr.strip()[:300]}")
    return p.stdout


def landing(now=None):
    """The land/ branch on GitHub with the newest commit, when that commit is younger than OPEN_HOURS; else None."""
    heads = [l.split() for l in git("ls-remote", "origin", "refs/heads/land/*").splitlines()]
    if not heads:
        return None
    git("fetch", "--quiet", "--depth=1", "origin", *[ref for _, ref in heads])
    at, ref = max((int(git("show", "-s", "--format=%ct", sha)), ref) for sha, ref in heads)
    return ref[len("refs/heads/"):] if (now or time.time()) - at < OPEN_HOURS * 3600 else None


def hold(run_id):
    git("push", "--quiet", "origin", f"HEAD:{MARK}{int(run_id)}")


def held():
    return sorted(int(l.split(MARK)[1]) for l in git("ls-remote", "origin", MARK + "*").splitlines())


def replay(record, runs):
    """Record each waiting run. Returns (lines, runs that are recorded). A run that GitHub could not read now keeps its
    mark, and the next save tries it again."""
    lines, done = [], []
    for run in runs:
        try:
            lines += [f"(waited for a landing) {l}" for l in record(run)]
            done.append(run)
        except RuntimeError as e:
            lines.append(f"run {run} still waits: {e}")
    return lines, done


def main(argv):
    cmd = argv[0] if argv else ""
    if cmd == "open":
        print(landing() or "")
    elif cmd == "hold":
        hold(argv[1])
        print(f"A landing is open, so main does not move: run {argv[1]} waits for the next save of the list.")
    elif cmd == "replay":
        import fix_me
        lines, done = replay(fix_me.record, held())
        with open(DONE, "w", encoding="utf-8") as f:
            f.write(" ".join(map(str, done)))
        print("\n".join(lines))
    elif cmd == "drop":
        with open(DONE, encoding="utf-8") as f:
            done = f.read().split()
        if done:
            git("push", "--quiet", "origin", *[f":{MARK}{r}" for r in done])
    else:
        raise SystemExit("open, hold RUN, replay or drop")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
