#!/usr/bin/env python3
"""Find a kept app from any branch (R-1099 12a A3.2, 19 Dec 2026).

An Actions cache is readable only from its own branch and from main, so a cache alone cannot carry one branch's app
to another. Every phone build therefore also keeps its app as an artifact named by its key (qa-apk-<key> for
Android, ios-app-<key> for iPhone, 3 days). This script asks GitHub for the newest unexpired artifact with that exact
name and prints the id of the run that holds it, so the job can download it (actions/download-artifact with run-id)
instead of building.

Usage: kept_app.py find <artifact name>   prints the run id, or nothing; exit 0 both ways (nothing = build).
Reads GITHUB_REPOSITORY and GITHUB_TOKEN (the token is optional: the repo is public).
"""
from __future__ import annotations

import json
import os
import sys
import urllib.parse
import urllib.request

API = os.environ.get("GITHUB_API_URL", "https://api.github.com")


def _fetch(url: str):
    req = urllib.request.Request(url, headers={"Accept": "application/vnd.github+json",
                                               "X-GitHub-Api-Version": "2022-11-28"})
    token = os.environ.get("GITHUB_TOKEN")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def newest_run(payload, name: str) -> str:
    """The workflow run id of the newest live artifact named exactly `name`, or ''."""
    live = [a for a in (payload or {}).get("artifacts") or []
            if a.get("name") == name and not a.get("expired") and (a.get("workflow_run") or {}).get("id")]
    if not live:
        return ""
    best = max(live, key=lambda a: a.get("created_at") or "")
    return str(best["workflow_run"]["id"])


def find(name: str, fetch=None) -> str:
    repo = os.environ.get("GITHUB_REPOSITORY", "aucksy/ForgeAI")
    url = f"{API}/repos/{repo}/actions/artifacts?name={urllib.parse.quote(name)}&per_page=20"
    return newest_run((fetch or _fetch)(url), name)


def main(argv, fetch=None) -> int:
    if len(argv) < 3 or argv[1] != "find":
        print("usage: kept_app.py find <artifact name>", file=sys.stderr)
        return 2
    try:
        run_id = find(argv[2], fetch)
    except Exception as e:  # no kept app found = the job builds as before
        print(f"::warning::could not look for a kept app ({e}); building", file=sys.stderr)
        run_id = ""
    if run_id:
        print(run_id)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
