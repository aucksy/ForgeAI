#!/usr/bin/env python3
"""Preview admin-live check (hard rule preview-comes-with-admin-live, owner 21 Dec 2026, "Hard rule").

Why: the 1a + 1b test app reached the owner on 21 Dec 2026 while the panel part was not deployed, so he could not
test "admin user able to click on notification and add user in admin panel". Rule: before any test app (Preview)
link goes to him, the change's admin panel and database parts are live, so he can test the whole journey.

It runs in preview.yml on a preview/* push, before the build (a refusal costs no build time). It reads the files
this branch changed (base = merge-base of HEAD and origin/main) and asks:

  - panel files (apps/dashboard/, deploy/panel/, packages/; tests left out): does the NEWEST deploy-panel-* tag
    hold the same version of each file as HEAD? (deploy_gate.py writes that tag when a panel deploy passes its
    gate; a newer deploy from a main without the change would roll it back, so only the newest tag counts.)
  - HQ files (apps/hq/, deploy/hq/; tests left out): the same, against the newest deploy-hq-* tag.
  - database changes (supabase/migrations/*.sql, deploy/panel/migrations/*.sql, supabase/functions/<name>/):
    is each one named in docs/qa/live-db-changes.txt (on HEAD or on origin/main)? The live migration list in
    Supabase holds almost nothing (migrations run by hand in the SQL editor), so this file is the record. The chat
    that applies a database change live, with the owner's yes naming it, adds the line in the same hour.

Exit 0 = every part is live, or the branch has no panel, HQ or database part. Exit 10 = refused (no link), with one
line per part that is not live and what to do. Read-only. There is no skip line: it is a hard rule.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

LEDGER = "docs/qa/live-db-changes.txt"
PANEL = ("apps/dashboard/", "deploy/panel/", "packages/")
HQ = ("apps/hq/", "deploy/hq/")
DB_SQL = re.compile(r"^(?:supabase/migrations|deploy/panel/migrations)/[^/]+\.sql$")
DB_FN = re.compile(r"^(supabase/functions/[^/]+)/")
NOT_LIVE = re.compile(r"(?:^|/)(?:tests?|__tests__|e2e)/|\.(?:test|spec)\.[a-z]+$|(?:^|/)test_[^/]+\.py$|\.md$")


def git(*args: str) -> tuple[int, str]:
    p = subprocess.run(["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return p.returncode, p.stdout.strip()


def sort_parts(paths: list[str]) -> dict[str, list[str]]:
    """PURE. Splits changed paths into panel files, HQ files and database items (sorted, no repeats)."""
    out: dict[str, set[str]] = {"panel": set(), "hq": set(), "db": set()}
    for p in paths:
        p = p.strip().replace("\\", "/")
        if not p:
            continue
        if DB_SQL.match(p):
            out["db"].add(p)
            continue
        m = DB_FN.match(p)
        if m:
            if not NOT_LIVE.search(p):
                out["db"].add(m.group(1))
            continue
        if NOT_LIVE.search(p):
            continue
        if p.startswith(PANEL):
            out["panel"].add(p)
        elif p.startswith(HQ):
            out["hq"].add(p)
    return {k: sorted(v) for k, v in out.items()}


def ledger_names(*texts: str) -> set[str]:
    """PURE. The first word of each line that is not blank and not a # note."""
    names = set()
    for text in texts:
        for line in (text or "").splitlines():
            line = line.strip()
            if line and not line.startswith("#"):
                names.add(line.split()[0].rstrip("/|"))
    return names


def newest(tags: list[str]) -> str | None:
    """PURE. deploy-<name>-<UTC time> tags sort by time as text."""
    tags = sorted(t for t in tags if t)
    return tags[-1] if tags else None


def blob(ref: str, path: str) -> str | None:
    rc, out = git("rev-parse", "--verify", "-q", f"{ref}:{path}")
    return out if rc == 0 and out else None


def stale_files(files: list[str], tag: str | None, head: str, blob_of=blob) -> list[str]:
    """Files whose version at the deploy tag is not HEAD's version (all of them when there is no tag)."""
    if not tag:
        return list(files)
    return [f for f in files if blob_of(tag, f) != blob_of(head, f)]


def decide(parts: dict[str, list[str]], panel_tag, hq_tag, stale_panel, stale_hq, ledger: set[str]) -> list[str]:
    """PURE. One refusal line per part that is not live; [] = pass."""
    lines = []
    for kind, tag, stale, where in (("panel", panel_tag, stale_panel, "panel"), ("hq", hq_tag, stale_hq, "HQ")):
        if not parts[kind] or not stale:
            continue
        shown = ", ".join(stale[:5]) + (f" and {len(stale) - 5} more" if len(stale) > 5 else "")
        if tag:
            lines.append(f"The {where} part is not live: the newest {where} deploy ({tag}) has an older version of "
                         f"{shown}. Land the change on main, deploy the {where} (deploy_gate.py {kind}, then the "
                         f"deploy), merge main into this branch, then push again.")
        else:
            lines.append(f"The {where} part is not live: there is no deploy-{kind}-* tag yet ({shown}).")
    missing = [d for d in parts["db"] if d not in ledger]
    if missing:
        lines.append("The database part is not marked live: " + ", ".join(missing) + f" not in {LEDGER}. Apply it "
                     "live (it needs the owner's yes naming it), then add one line per item to that file on main.")
    return lines


def main() -> int:
    rc, base = git("merge-base", "HEAD", "origin/main")
    rc2, head = git("rev-parse", "HEAD")
    if rc or rc2 or not base:
        print("::error::preview admin-live check: git cannot find the merge-base with origin/main (fetch-depth 0?)")
        return 10
    _, changed = git("diff", "--name-only", f"{base}..{head}")
    parts = sort_parts(changed.splitlines())
    if not any(parts.values()):
        print("Preview admin-live check: no panel, HQ or database part in this change. Pass.")
        return 0
    git("fetch", "-q", "origin", "+refs/tags/deploy-*:refs/tags/deploy-*")
    _, ptags = git("tag", "-l", "deploy-panel-*")
    _, htags = git("tag", "-l", "deploy-hq-*")
    panel_tag, hq_tag = newest(ptags.splitlines()), newest(htags.splitlines())
    here = Path(LEDGER).read_text(encoding="utf-8") if Path(LEDGER).exists() else ""
    _, on_main = git("show", f"origin/main:{LEDGER}")
    lines = decide(parts, panel_tag, hq_tag,
                   stale_files(parts["panel"], panel_tag, head) if parts["panel"] else [],
                   stale_files(parts["hq"], hq_tag, head) if parts["hq"] else [],
                   ledger_names(here, on_main))
    counts = ", ".join(f"{len(v)} {k}" for k, v in parts.items() if v)
    if not lines:
        print(f"Preview admin-live check: every admin and database part is live ({counts}). Pass.")
        return 0
    print(f"Preview admin-live check REFUSED (hard rule preview-comes-with-admin-live, 21 Dec 2026): {counts}.")
    for line in lines:
        print(f"::error::{line}")
    print("No test app link until these parts are live: the owner must be able to test the whole journey.")
    return 10


if __name__ == "__main__":
    sys.exit(main())
