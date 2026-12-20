#!/usr/bin/env python3
"""Preview parts check (R-1099 / TF-189, 21 Dec 2026). Standalone until lean-enforce 4.4/4.5 lands, then removed.

On 20-21 Dec the combined test app branch preview/onboarding-1a-1b went red (run 50655137858): old phone tests still
waited for words ("kg lifted") that a merged change had removed, and a test app link was handed out anyway. This
check runs in preview.yml right before the link is published. It asks flows_to_check.py which Android phone-test
parts read what this branch changed (base = merge-base of HEAD and origin/main), then looks for green proof:

  - a completed, successful qa-device.yml run on the OWNER phone profile ("Device QA (owner phone, ...)" or
    "... profile owner ...") on the SAME head commit; a default-profile run proves nothing. A whole run
    (title without "(partial") covers every part; a partial run covers the parts in its title
    "Device QA (partial <parts>, api 34, ...)";
  - or a tip-commit line "Preview tried in: <run id>[, <run id>...]" naming green qa-device runs on an ANCESTOR of
    head whose trees for apps/mobile/src and apps/mobile/qa equal head's (same app, same tests).

A change flows_to_check calls "broad" (a shared word list) needs a whole run. Exit 0 = proven or nothing to prove;
exit 10 = refused (no link). GitHub or git cannot be read = exit 0 with a ::warning:: (fail open, said in the line).
Read-only: it never starts or changes a run.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
sys.path.insert(0, str(HERE))

WORKFLOW = ".github/workflows/qa-device.yml"
WHOLE = frozenset({"*"})  # a run that covered every part
WHOLE_ROUND = "the whole round"  # pseudo-part a broad change needs
TRIED = re.compile(r"^Preview tried in:\s*(.+)$", re.M | re.I)
TREES = ("apps/mobile/src", "apps/mobile/qa")


def git(*args) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                          errors="replace")


def gh_json(path: str) -> dict:
    """GET a GitHub API path via `gh api` (read-only). Raises on any failure."""
    out = subprocess.run(["gh", "api", path], cwd=ROOT, capture_output=True, text=True, encoding="utf-8",
                         errors="replace", timeout=60)
    if out.returncode != 0:
        raise RuntimeError((out.stderr or out.stdout).strip()[:200] or f"gh api exit {out.returncode}")
    return json.loads(out.stdout)


def repo() -> str:
    return os.environ.get("GITHUB_REPOSITORY") or "aucksy/ForgeAI"


# ------------------------------------------------------------------ pure parts

def parts_of_title(title: str):
    """WHOLE for a whole run, the set of part names for a partial run, an empty set for anything else."""
    t = (title or "").strip()
    if not t.startswith("Device QA ("):
        return set()
    m = re.match(r"Device QA \(partial (.+?), api ", t)
    if not m:
        return WHOLE if "(partial" not in t else set()
    only = m.group(1).strip()
    if only == "whole run":  # api other than 34 or an env row, but every part ran
        return WHOLE
    return {p for p in re.split(r"[,\s]+", only) if p}


def owner_profile(title: str) -> bool:
    """True for a run on the owner phone profile (his Pixel width, large display size, his font scale).
    Main chat, 21 Dec 2026: TF-111 and the cut-off "Keep going" failed only at his size, so a default-profile
    green run proves nothing here."""
    t = title or ""
    return t.startswith("Device QA (owner phone") or "profile owner" in t


def green(r: dict) -> bool:
    return (r.get("status") == "completed" and r.get("conclusion") == "success"
            and (r.get("path") or "").split("@")[0] == WORKFLOW)


def tried_ids(message: str) -> list[str]:
    ids: list[str] = []
    for m in TRIED.finditer(message or ""):
        ids += [i for i in re.findall(r"\d{6,}", m.group(1)) if i not in ids]
    return ids


def is_ancestor(old: str, head: str) -> bool:
    return git("merge-base", "--is-ancestor", old, head).returncode == 0


def same_tree(old: str, head: str) -> bool:
    for d in TREES:
        a, b = git("rev-parse", f"{old}:{d}"), git("rev-parse", f"{head}:{d}")
        if a.returncode or b.returncode or a.stdout.strip() != b.stdout.strip():
            return False
    return True


def tried_run_counts(r: dict, head: str) -> bool:
    """A run named on a 'Preview tried in:' line counts when green, on head or an ancestor, with the same app and tests."""
    sha = r.get("head_sha") or ""
    if not green(r) or not sha:
        return False
    return sha == head or (is_ancestor(sha, head) and same_tree(sha, head))


def decide(head: str, parts: list[str], broad: list[str], runs: list[dict], tried: list[dict]):
    """(exit code, line). runs = qa-device runs listed for head; tried = runs already accepted from the tip line."""
    need = list(parts) + ([WHOLE_ROUND] if broad else [])
    if not need:
        return 0, "preview parts check: ok (no phone part reads this change)"
    proven: set[str] = set()
    by: list[str] = []
    for r in [x for x in runs if green(x) and x.get("head_sha") == head] + list(tried):
        title = r.get("display_title") or r.get("name") or ""
        if not owner_profile(title):
            continue
        got = parts_of_title(title)
        cover = set(need) if got is WHOLE else (set(need) & got) - {WHOLE_ROUND}
        new = cover - proven
        if new:
            proven |= new
            by.append(str(r.get("id")))
    missing = [p for p in need if p not in proven]
    if missing:
        return 10, (f"No test app link: these phone test parts read what this branch changed and have no green "
                    f"owner-phone run on {head[:12]}: {', '.join(missing)}. Run them (python scripts/ci/qa_dispatch.py --ref "
                    f"<this branch> --only {','.join(p for p in missing if p != WHOLE_ROUND) or '(empty = whole run)'}"
                    f" --profile owner) or name green runs on a 'Preview tried in: <run ids>' line.")
    return 0, f"preview parts check: ok ({len(need)} parts proven by runs {', '.join(by)})"


# ------------------------------------------------------------------ git and GitHub

def head_and_base() -> tuple[str, str]:
    head = git("rev-parse", "HEAD").stdout.strip()
    base = git("merge-base", "HEAD", "origin/main").stdout.strip() if head else ""
    return head, base


def needed(base: str, head: str) -> dict:
    import flows_to_check as F  # heavy import (reads every flow), only when there is a base
    rep = F.report(base, head)
    return {"parts": list(rep.get("parts") or []), "broad": list(rep.get("broad") or [])}


def tip_message(head: str) -> str:
    return git("log", "-1", "--format=%B", head).stdout


def main(argv) -> int:
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # quiet: an old Python without reconfigure prints as before
        pass
    head, base = head_and_base()
    if not head or not base:
        print("::warning::preview parts check: git could not find the branch's base on origin/main "
              "(shallow checkout?); passing without a check (fail open).")
        return 0
    rep = needed(base, head)
    if not rep["parts"] and not rep["broad"]:
        print(decide(head, [], [], [], [])[1])
        return 0
    try:
        runs = gh_json(f"repos/{repo()}/actions/workflows/qa-device.yml/runs?head_sha={head}"
                       f"&status=completed&per_page=100").get("workflow_runs") or []
        tried = []
        for rid in tried_ids(tip_message(head)):
            r = gh_json(f"repos/{repo()}/actions/runs/{rid}")
            if tried_run_counts(r, head):
                tried.append(r)
    except Exception as e:  # noqa: BLE001  fail open: GitHub down must not block the owner's test app
        print(f"::warning::preview parts check: GitHub could not be read ({str(e)[:160]}); passing without proof "
              f"of parts {','.join(rep['parts'] + ([WHOLE_ROUND] if rep['broad'] else []))} (fail open).")
        return 0
    code, line = decide(head, rep["parts"], rep["broad"], runs, tried)
    print(line if code == 0 else f"::error::{line}")
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv))
