#!/usr/bin/env python3
"""Behind main (R-1099; owner, 19 Dec 2026: "why was the old test cases used? why were they not enforced?").

A branch cut before main changed a test or a check keeps running the OLD test and the OLD checks: its own pre-push
copy, its own CI file, its own phone flows. Rules were written; nothing refused it. This file refuses it, in 3 places:

  1. git pre-push (the shim D:/Brain/tools/githooks/mettleup/pre-push runs MAIN's copy of this file, so an old branch
     cannot skip it): a branch push whose test or check files are behind origin/main is refused, with the command
     that brings main in. Release branches (land/release-*), tags and deletes are let through. The folder is judged
     too (push-check-stops, 23 Dec 2026): after this file, the hook runs the push check from the FOLDER, so a new commit pushed
     from an old folder (f0b678979 from wt-watch-plan) still ran the old check, crashed and reached main.
  2. qa_dispatch.py (try-out rounds, Preview proofs, every phone run): refuses a branch that is behind main in its
     test or check files, or behind the branch it was made from (lab/ from preview/ or land/, preview/ from land/).
  3. land.py (the landing robot): a land/ branch behind main in its test or check files is rebased onto main FIRST,
     before its CI verdict or its phone runs are trusted.

Standalone on purpose: stdlib only, no import from scripts/ci, so main's copy runs on any old branch.

    python behind_main.py --pre-push < git's pre-push lines      exit 1 = refused
    python behind_main.py --head SHA [--base refs/remotes/origin/main]
    python behind_main.py --source BRANCH                          (after git fetch origin)
Self-test: test_behind_main.py, test_behind_main_folder.py.
"""
from __future__ import annotations

import os
import re
import subprocess
import sys

MAIN = "refs/remotes/origin/main"
ZERO = "0" * 40
# Folders whose every file is a test or a check.
CHECK_DIRS = ("scripts/ci/", "scripts/githooks/", ".github/workflows/", ".github/actions/", ".maestro/",
              "apps/mobile/test/", "apps/mobile/qa/", "apps/dashboard/e2e/", "apps/dashboard/e2e-live/",
              "apps/dashboard/test/", "apps/hq/test/")
# Test files and test settings anywhere else.
CHECK_NAME = re.compile(r"(^|/)(test_[^/]+\.py|[^/]+\.(test|spec)\.(ts|tsx|js|jsx|mjs|cjs)"
                        r"|(vitest|playwright|jest)\.config\.[a-z]+)$")
SHOW = 8  # file names shown in a refusal
# What the laptop hook runs from the folder itself.
PUSH_CHECK_DIRS = ("scripts/ci/", "scripts/githooks/")


def is_check_file(path: str) -> bool:
    p = path.replace("\\", "/")
    return p.startswith(CHECK_DIRS) or bool(CHECK_NAME.search(p))


def rank(branch: str) -> int:
    """Which branch can be made from which: main 0 < land/, build/, feature 1 < preview/ 2 < lab/ 3."""
    if branch == "main":
        return 0
    if branch.startswith("lab/"):
        return 3
    if branch.startswith("preview/"):
        return 2
    return 1


def is_release(branch: str) -> bool:
    return branch.startswith("land/release")


def run_git(*args) -> str:
    r = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr.strip()[:200]}")
    return r.stdout.strip()


def behind_files(git, head: str, base: str = MAIN) -> list[str]:
    """The test or check files that `base` changed after `head` was cut from it (merge-base..base)."""
    mb = git("merge-base", base, head)
    if not mb:
        return []
    names = git("diff", "--no-renames", "--name-only", mb, base).splitlines()
    return sorted(n for n in names if n and is_check_file(n))


def remote_branches(git) -> list[tuple[str, str]]:
    out = git("for-each-ref", "--format=%(refname:strip=3) %(objectname)", "refs/remotes/origin/")
    res = []
    for ln in out.splitlines():
        name, _, sha = ln.partition(" ")
        if name and name != "HEAD" and sha:
            res.append((name, sha))
    return res


def source_gaps(git, ref: str, branches: list[tuple[str, str]]) -> list[tuple[str, int]]:
    """(source branch, commits it has that `ref` lacks) for each branch `ref` was made from after main. A source is a
    lower-ranked branch (rank()) that shares history with `ref` beyond main and moved on after that point. A check/
    branch (R-1252) is never a source: it is a copy sent to be checked, and it stays behind with a red commit on it."""
    shas = dict(branches)
    if ref not in shas or "main" not in shas:
        return []
    head, main = shas[ref], shas["main"]
    main_mb = git("merge-base", main, head)
    gaps = []
    for name, sha in branches:
        if name in (ref, "main") or rank(name) >= rank(ref) or is_release(name) or name.startswith("check/"):
            continue
        try:
            mb = git("merge-base", sha, head)
        except Exception:  # noqa: BLE001 git says no (exit 1)
            continue
        if not mb or mb == main_mb:
            continue  # nothing shared beyond main: not where `ref` was made from
        try:
            git("merge-base", "--is-ancestor", main_mb, mb)
        except Exception:  # noqa: BLE001 git says no (exit 1)
            continue
        n = int(git("rev-list", "--count", f"{head}..{sha}") or 0)
        if n:
            gaps.append((name, n))
    return sorted(gaps)


def refusal(ref: str, stale: list[str], gaps: list[tuple[str, int]]) -> str | None:
    """The refusal text, or None when `ref` is up to date."""
    if not stale and not gaps:
        return None
    lines = [f"REFUSED (R-1099, behind): {ref} would run OLD tests or OLD code."]
    if stale:
        more = f" and {len(stale) - SHOW} more" if len(stale) > SHOW else ""
        lines.append(f"  main changed {len(stale)} test or check file(s) after this branch was made: "
                     f"{', '.join(stale[:SHOW])}{more}.")
    for name, n in gaps:
        lines.append(f"  it was made from {name}, which has {n} commit(s) this branch lacks.")
    lines.append("  Bring them in, then try again:")
    lines.append("    git fetch origin")
    if stale:
        lines.append("    git merge origin/main        (or: git rebase origin/main)")
    for name, _ in gaps:
        lines.append(f"    git merge origin/{name}")
    return "\n".join(lines)


def old_on_disk(git) -> list[str]:
    """Push check files whose copy on disk is gone, or is an older version of main's: an edit of your own is neither."""
    top = git("rev-parse", "--show-toplevel")
    old = []
    for name in git("-C", top, "diff", "--no-renames", "--name-only", "HEAD", "--", *PUSH_CHECK_DIRS).splitlines():
        if not name:
            continue
        if not os.path.isfile(os.path.join(top, name)):
            old.append(name)
            continue
        blob = git("-C", top, "hash-object", "--", name)
        rows = git("-C", top, "log", "--no-renames", "--no-abbrev", "--format=", "--raw", MAIN, "--", name).splitlines()
        blobs = [r.split()[3] for r in rows if r.startswith(":")]  # newest first
        if blob in blobs[1:] and blob != blobs[0]:
            old.append(name)
    return old


def folder_refusal(git) -> str | None:
    """The refusal text when the folder that types the push holds old push check files (at HEAD or on disk), or None."""
    stale = {n for n in behind_files(git, "HEAD") if n.startswith(PUSH_CHECK_DIRS)}
    disk = set(old_on_disk(git))
    if not stale and not disk:
        return None
    names = sorted(stale | disk)
    more = f" and {len(names) - SHOW} more" if len(names) > SHOW else ""
    lines = [f"REFUSED (R-1099, behind): this folder ({git('rev-parse', '--show-toplevel')}) would run the OLD push check.",
             f"  main has a newer version of {len(names)} push check file(s): {', '.join(names[:SHOW])}{more}.",
             "  Bring them in, then try again (or push from a folder that is up to date):",
             "    git fetch origin"]
    if stale:
        lines.append("    git merge origin/main        (or: git rebase origin/main)")
    if disk:
        lines.append(f"    git checkout HEAD -- {' '.join(sorted(disk)[:SHOW])}")
    return "\n".join(lines)


def pre_push(stdin_text: str, git=run_git, fetch: bool = True) -> tuple[int, str]:
    """(exit code, text) for git's pre-push lines '<local ref> <local sha> <remote ref> <remote sha>'."""
    if fetch:
        try:
            git("fetch", "--quiet", "origin", f"+refs/heads/main:{MAIN}")
        except Exception as e:  # noqa: BLE001
            print(f"behind_main: could not fetch main ({e}); using the last copy of main", file=sys.stderr)
    out = []
    worst = 0
    judged = False
    for ln in stdin_text.splitlines():
        parts = ln.rsplit(maxsplit=3)  # from the right: a local name like HEAD^{/fix bug} holds spaces
        if len(parts) != 4:
            continue
        _, sha, ref, _ = parts
        if sha == ZERO or not ref.startswith("refs/heads/"):
            continue  # a delete or a tag
        branch = ref[len("refs/heads/"):]
        if is_release(branch):
            continue
        judged = True
        text = refusal(branch, behind_files(git, sha), [])
        if text:
            worst = 1
            out.append(text)
    if judged and not worst:  # the refusal above already brings main in
        text = folder_refusal(git)
        if text:
            worst = 1
            out.append(text)
    return worst, "\n".join(out)


def main(argv: list[str]) -> int:
    lines = ""
    try:
        if "--pre-push" in argv:
            lines = sys.stdin.read()
            # R-1252: the shared hook says so when its own fetch, seconds ago, worked.
            code, text = pre_push(lines, fetch=not os.environ.get("MU_MAIN_FETCHED"))
            if text:
                print(text, file=sys.stderr)
            return code
        if "--head" in argv:
            base = argv[argv.index("--base") + 1] if "--base" in argv else MAIN
            stale = behind_files(run_git, argv[argv.index("--head") + 1], base)
            print("\n".join(stale) or "not behind")
            return 1 if stale else 0
        if "--source" in argv:
            ref = argv[argv.index("--source") + 1]
            gaps = source_gaps(run_git, ref, remote_branches(run_git))
            print("\n".join(f"{n} {c}" for n, c in gaps) or "not behind")
            return 1 if gaps else 0
    except Exception as e:  # noqa: BLE001 a broken check must be seen; it stops only a push to main (R-1222)
        if any(p[2:3] == ["refs/heads/main"] for p in (ln.rsplit(maxsplit=3) for ln in lines.splitlines())):
            print(f"behind_main CRASHED, so this push to main is stopped: {type(e).__name__}: {e}. Run it again; if it "
                  "crashes again, fix scripts/ci/behind_main.py.", file=sys.stderr)
            return 1
        print(f"behind_main CRASHED, allowed: {type(e).__name__}: {e}. Fix scripts/ci/behind_main.py.", file=sys.stderr)
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
