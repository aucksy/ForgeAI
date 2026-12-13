#!/usr/bin/env python3
"""Card fill (R-1050 D2, owner 13 Dec 2026: "cards fill their own proof; the release only checks it is there").

TF-099 / TF-100: 0.84.0 was refused twice because cards with code on main had an empty G4 (build) proof, which a
green ci.yml run on main already gave. For every open card (active or waiting) whose code commits are on the ref
(default origin/main) since the last v* tag, and whose gates.G4_build.evidence is EMPTY, this writes:

    ci.yml run <id> green on <commit>, at or after this card's last code commit <commit> (card_fill.py, R-1050)

The run it picks (plan review A9) is the FIRST first-attempt green ci.yml run on a commit at or after the card's last code commit
(card_ready.last_code_commit), walking main forward from that commit: never just the newest green run, never a run
on a commit before the card's code. It never overwrites written evidence and never touches another gate; it marks
G4 done only when every check inside G4 is filled as well.

Run:  python scripts/ci/card_fill.py              (dry run: prints what it would write)
      python scripts/ci/card_fill.py --write      (writes the card files in this checkout; commit them yourself)
scripts/release.py calls it before the card readiness check.
Self-test: python -m unittest discover -s scripts/ci -p 'test_release_cmd.py'
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import card_check as cc  # noqa: E402
import card_ready as cr  # noqa: E402

ROOT = cr.ROOT
WALK = 25  # commits walked forward from the card's last code commit
SIGN = "(card_fill.py, R-1050)"


def evidence_line(run_id, sha, last):
    return f"ci.yml run {run_id} green on {sha[:12]}, at or after this card's last code commit {last[:12]} {SIGN}"


def plan(cards, commits, forward, green_ci, skip=frozenset()):
    """PURE given forward(last) -> [commits from `last` on, oldest first] and green_ci(sha) -> run id or None.
    [(card id, run id, commit, last code commit)] for each open card with an empty G4 proof and a green run."""
    out = []
    for cid in sorted(cards, key=lambda c: int(re.sub(r"\D", "", c) or 0)):
        c = cards[cid]
        if not isinstance(c, dict) or c.get("status") not in ("active", "waiting"):
            continue
        g4 = ((c.get("gates") or {}).get("G4_build")) or {}
        if str(g4.get("evidence", "")).strip():
            continue  # never overwrite
        last = cr.last_code_commit(cid, commits, cards, skip)
        if not last:
            continue
        for sha in forward(last):
            rid = green_ci(sha)
            if rid:
                out.append((cid, str(rid), sha, last))
                break
    return out


def apply(card, run_id, sha, last):
    """PURE (changes `card`). Writes the G4 evidence when it is still empty; done only when G4's checks are all
    filled. True when it wrote."""
    g4 = card.setdefault("gates", {}).setdefault("G4_build", {})
    if str(g4.get("evidence", "")).strip():
        return False
    g4["evidence"] = evidence_line(run_id, sha, last)
    checks = g4.get("checks") if isinstance(g4.get("checks"), dict) else {}
    if all(cc._filled(v) for v in checks.values()):
        g4["done"] = True
    return True


def write_card(path, card):
    raw = open(path, "rb").read()
    nl = "\r\n" if b"\r\n" in raw else "\n"
    text = json.dumps(card, indent=2, ensure_ascii=False) + "\n"
    with open(path, "w", encoding="utf-8", newline=nl) as f:
        f.write(text)


def git_forward(last, ref):
    shas = cr.git("rev-list", "--reverse", "--first-parent", "--ancestry-path", f"{last}..{ref}").split()
    return [last] + shas[:WALK - 1]


def gh_green_ci(sha, repo):
    try:
        d = cr.gh_json(f"repos/{repo}/actions/workflows/ci.yml/runs?head_sha={sha}&status=success&per_page=20")
    except Exception:  # noqa: BLE001 no answer = no green run known for this commit
        return None
    return first_attempt_green(d.get("workflow_runs", []), sha)


def first_attempt_green(runs, sha):
    """PURE. The oldest run on `sha` that passed on its FIRST attempt (review G5 (11): a run made green by "Re-run
    failed jobs" never proves a card), or None."""
    ok = [r for r in runs or [] if r.get("conclusion") == "success" and r.get("head_sha") == sha
          and int(r.get("run_attempt") or 1) == 1]
    return min(ok, key=lambda r: r.get("id", 0))["id"] if ok else None


def fill(ref="origin/main", write=False, only=None):
    """[(card id, run id, commit, last)] filled (or, without write, that would be filled). Runs in ROOT."""
    cwd = os.getcwd()
    os.chdir(ROOT)
    try:
        here, _ = cc.load_cards(ROOT)
        got = cc.load_cards(ROOT, ref)
        cards = cc.merge_cards(here, got[0]) if got else here
        if only:
            cards = {k: v for k, v in cards.items() if k in only}
        base = cc.last_release_tag_before_head(ref)
        commits = cc.release_commits(base, ref) if base else None
        if commits is None:
            return []
        repo = cr.repo_name()
        todo = plan(cards, commits, lambda last: git_forward(last, ref), lambda sha: gh_green_ci(sha, repo),
                    cr.version_bumps(commits))
        if write:
            for cid, rid, sha, last in todo:
                path = os.path.join(ROOT, "docs", "changes", f"{cid}.json")
                card = json.load(open(path, encoding="utf-8"))
                if apply(card, rid, sha, last):
                    write_card(path, card)
        return todo
    finally:
        os.chdir(cwd)


def main(argv=None):
    ap = argparse.ArgumentParser(description="R-1050 D2: fill empty G4 proof from green ci.yml runs")
    ap.add_argument("--ref", default="origin/main")
    ap.add_argument("--write", action="store_true", help="write the card files (default: dry run)")
    ap.add_argument("--cards", help="only these cards, comma separated (R-1,R-2)")
    a = ap.parse_args(argv)
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python prints as before
        pass
    only = set(x.strip() for x in a.cards.split(",")) if a.cards else None
    todo = fill(a.ref, a.write, only)
    verb = "Filled" if a.write else "Would fill"
    for cid, rid, sha, last in todo:
        print(f"{verb} {cid} G4: ci.yml run {rid} on {sha[:12]} (card's last code commit {last[:12]})")
    print(f"{verb} {len(todo)} card(s).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
