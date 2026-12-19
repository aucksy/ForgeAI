#!/usr/bin/env python3
"""Keep the shared Actions cache under 10 GB (R-1099 12a A3.3, 19 Dec 2026).

GitHub keeps 10 GB of caches per repo and then throws out the oldest itself, which can be main's Gradle cache that
every build needs. Measured 18 Dec 2026: 78 caches, 10.70 GB, 6.96 GB of it on branches other than main.

  cache_budget.py                 after a cache save: when the total is 9.5 GB or more, delete kept apps
                                  (ios-app-*, qa-apk-*) oldest first until the total is under 9.5 GB. Never main's
                                  newest Gradle cache, never an npm cache on main.
  cache_budget.py --drop-landed   after the landing robot: delete every cache of a land/ branch that is gone or
                                  already in origin/main.

Reads `gh cache list` (GH_TOKEN or GITHUB_TOKEN with actions: write). Prints `cache: <total GB> GB after deleting <n>`.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys

LIMIT = 9.5e9
KEPT_APPS = ("ios-app-", "qa-apk-")
MAIN = "refs/heads/main"


def _is_npm(c: dict) -> bool:
    k = c.get("key") or ""
    return k.startswith(("node-cache-", "setup-node")) or "-npm-" in k


def protected(c: dict, caches: list[dict]) -> bool:
    """Never deleted: main's newest gradle- cache and any npm (setup-node) cache on main."""
    if c.get("ref") != MAIN:
        return False
    if _is_npm(c):
        return True
    if (c.get("key") or "").startswith("gradle-"):
        main_gradle = [x for x in caches if x.get("ref") == MAIN and (x.get("key") or "").startswith("gradle-")]
        return c is max(main_gradle, key=lambda x: x.get("createdAt") or "")
    return False


def to_delete(caches: list[dict], limit: float = LIMIT) -> list:
    """Ids of kept apps to delete, oldest first, until the total is under `limit` (nothing when already under)."""
    total = sum(int(c.get("sizeInBytes") or 0) for c in caches)
    if total < limit:
        return []
    out = []
    apps = [c for c in caches if (c.get("key") or "").startswith(KEPT_APPS) and not protected(c, caches)]
    for c in sorted(apps, key=lambda x: x.get("createdAt") or ""):
        if total < limit:
            break
        out.append(c["id"])
        total -= int(c.get("sizeInBytes") or 0)
    return out


def landed(caches: list[dict], heads: dict, merged=frozenset()) -> list:
    """Ids of caches on refs/heads/land/<x> where land/<x> is gone (not in `heads`) or already in origin/main."""
    out = []
    for c in caches:
        ref = c.get("ref") or ""
        if not ref.startswith("refs/heads/land/"):
            continue
        branch = ref[len("refs/heads/"):]
        if branch not in heads or branch in merged:
            out.append(c["id"])
    return out


def _run(*args) -> str:
    return subprocess.run(list(args), capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def _caches() -> list[dict]:
    out = _run("gh", "cache", "list", "--limit", "1000", "--json", "id,key,ref,sizeInBytes,createdAt")
    return json.loads(out or "[]")


def _land_heads() -> dict:
    heads = {}
    for line in _run("git", "ls-remote", "--heads", "origin", "land/*").splitlines():
        sha, _, ref = line.partition("\t")
        if ref.startswith("refs/heads/"):
            heads[ref[len("refs/heads/"):]] = sha
    return heads


def _merged(heads: dict) -> set:
    out = set()
    for branch, sha in heads.items():
        # A head not in this clone (or a shallow clone) counts as not merged: its caches stay.
        r = subprocess.run(["git", "merge-base", "--is-ancestor", sha, "origin/main"], capture_output=True)
        if r.returncode == 0:
            out.add(branch)
    return out


def main(argv) -> int:
    try:
        return _main(argv)
    except Exception as e:  # never red: a cache left over is cheaper than a red robot or build
        print(f"::warning::cache budget not applied ({e})")
        return 0


def _main(argv) -> int:
    if not os.environ.get("GH_TOKEN") and os.environ.get("GITHUB_TOKEN"):
        os.environ["GH_TOKEN"] = os.environ["GITHUB_TOKEN"]
    caches = _caches()
    if "--drop-landed" in argv:
        heads = _land_heads()
        ids = landed(caches, heads, _merged(heads))
    else:
        ids = to_delete(caches)
    gone = set()
    for i in ids:
        if subprocess.run(["gh", "cache", "delete", str(i)], capture_output=True).returncode == 0:
            gone.add(i)
        else:
            print(f"::warning::could not delete cache {i}")
    total = sum(int(c.get("sizeInBytes") or 0) for c in caches if c["id"] not in gone)
    print(f"cache: {total / 1e9:.2f} GB after deleting {len(gone)}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
