#!/usr/bin/env python3
"""Release-ready count (R-898 fix 1, owner 4 Dec 2026: "our time to market has gotten very, very, very slow after
the no gaps framework ... you need to optimize everything").

The release run's card gate (card_check.py --release) used to be the first place anyone saw which cards would stop
the next release: v0.81.0 stopped three times on paperwork. This runs the SAME rules against main (cards read from
the main ref, code range = the last vX.Y.Z tag .. main) and prints one line:

    3 cards block the next release: R-883, R-890, R-896

ci.yml runs it on every push to main (never blocks; a line in the run summary). The main chat runs it any time:

    python scripts/ci/release_ready.py            (fetches origin main and the tags, then judges origin/main)
    python scripts/ci/release_ready.py --ref HEAD --no-fetch      (what ci.yml runs)

Exit 0 always, unless --strict (then 1 when anything blocks). Seconds; git only, no network beyond the fetch.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_release_speed.py'
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import card_check as cc  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(HERE))
CARD_LINE = re.compile(r"^(R-\d{3,4})\b")


def blocking(problems):
    """PURE. (sorted card ids that block, commit lines that block) from card_check problem lines."""
    ids, commits = set(), []
    for p in problems:
        m = CARD_LINE.match(p)
        if m:
            ids.add(m.group(1))
        elif p.startswith("commit "):
            commits.append(p)
    return sorted(ids, key=lambda c: int(c[2:])), commits


def headline(ids, commits, base):
    """PURE. The one line people read."""
    since = f" (code since {base})" if base else ""
    if not ids and not commits:
        return f"0 cards block the next release{since}: release-ready."
    line = f"{len(ids)} card{'s' if len(ids) != 1 else ''} block{'s' if len(ids) == 1 else ''} the next release{since}"
    line += (": " + ", ".join(ids)) if ids else ""
    if commits:
        line += f"; {len(commits)} app commit(s) name no card"
    return line


def ready_point(commits, cards, exempt=frozenset()):
    """R-898 Fix B (owner, 4 Dec 2026: "Yes" to "nothing new joins Sunday's release after Saturday"). PURE.
    commits: base..main, newest first, as card_check.release_commits gives them. The newest commit a release could be
    cut from with no card blocking it (cards = main's newest proof): (sha or None, {card id that waits for next
    Sunday}). Cards whose code is only in later commits wait; nothing unfinished is shipped."""
    full = cc.release_code_ids(commits, cards)
    for i in range(len(commits) + 1):
        part = commits[i:]
        code = cc.release_code_ids(part, cards)
        probs = cc.release_problems(cards, code, platform="android") + cc.commits_needing_cards(
            [c for c in part if c[0] not in exempt], cards)
        if not probs:
            return (part[0][0] if part else None), set(full) - set(code)
    return None, set(full)


def judge(ref):
    """(ids, commit lines, problem lines, base) for the release a tag on `ref` would make. Runs in ROOT."""
    got = cc.load_cards(".", ref)
    if got is None:
        raise SystemExit(f"cannot read the cards at {ref}")
    cards, problems = got
    base = cc.last_release_tag_before_head(ref)
    commits = cc.release_commits(base, ref) if base else None
    code_ids = cc.release_code_ids(commits, cards) if commits is not None else None
    exempt = frozenset()
    if commits is not None:
        exempt = frozenset(s for s, _m, _f in (cc.release_commits(base, cc.RULE_START_SHA) or []))
        problems = problems + cc.commits_needing_cards([c for c in commits if c[0] not in exempt], cards)
    problems = problems + cc.release_problems(cards, code_ids, platform="android")
    ids, commit_lines = blocking(problems)
    point = None
    if commits is not None and (ids or commit_lines):
        sha, waits = ready_point(commits, cards, exempt)
        point = (sha, sorted(waits, key=lambda c: int(c[2:]) if c[2:].isdigit() else 0))
    return ids, commit_lines, problems, base, point


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", default="origin/main")
    ap.add_argument("--no-fetch", action="store_true")
    ap.add_argument("--summary")
    ap.add_argument("--strict", action="store_true")
    ap.add_argument("--details", action="store_true", help="print every problem line too")
    a = ap.parse_args(argv)
    os.chdir(ROOT)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    if not a.no_fetch and a.ref.startswith("origin/"):
        subprocess.run(["git", "fetch", "-q", "--tags", "origin", a.ref.split("/", 1)[1]], capture_output=True)
    ids, commits, problems, base, point = judge(a.ref)
    line = headline(ids, commits, base)
    if point:
        sha, waits = point
        line += (f". Newest release-ready commit: {sha[:12]}" if sha else ". No commit since the last release is "
                 "release-ready") + (f"; waits for next Sunday: {', '.join(waits)}" if waits and sha else "")
    print(line)
    if a.details:
        for p in problems:
            print(f"- {p}")
    if a.summary:
        with open(a.summary, "a", encoding="utf-8") as f:
            f.write("### Release-ready count (R-898)\n\n" + line + "\n\n"
                    + "".join(f"- {p}\n" for p in problems[:60]))
    return 1 if a.strict and (ids or commits) else 0


if __name__ == "__main__":
    sys.exit(main())
