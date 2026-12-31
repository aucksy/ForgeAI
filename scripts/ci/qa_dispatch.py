#!/usr/bin/env python3
"""One owner per phone run (R-898 fix 6, owner 4 Dec 2026: "optimize everything").

Two helpers each started the same qa-device.yml run on the same commit, and both paid for a 1-2 hour emulator round.
Every helper (and release_preflight.py --dispatch) starts a phone run ONLY through this script. It refuses (exit 3)
when a qa-device.yml run with the same `only` parts and profile (and api, env) is already queued or running on the
same commit, and names that run, so the helper writes ITS id on the card instead of starting another.

    python scripts/ci/qa_dispatch.py --ref main --only u731,uat --profile default
    python scripts/ci/qa_dispatch.py --ref main --check          (only says whether a twin is running; starts nothing)

--ref is the branch (or tag) to run on; the commit is that ref's head on GitHub (a dispatch always runs a ref's
head). --sha, when given, must equal it (so a helper never starts a run on a commit it did not mean). Empty --only =
a whole run. Exit 0 = started (or, with --check, no twin), 3 = a twin is queued or running, 1 = error,
4 = R-927: a whole run would cancel a running whole run on the branch while only paperwork or phone-test files
changed since its commit (re-run the fixed parts as a partial instead; --whole-because '<reason>' overrides).
--nightly (R-1044, the nightly start in scripts/ci/nightly.py): never cancel anything and never repeat a finished run:
5 = a whole run of this phone is queued or running on the branch at another commit (the nightly yields to it),
6 = a whole run of this phone already finished on this commit (nothing new to test since).
7 = R-1099 (owner, 19 Dec 2026: "why was the old test cases used?"): the branch is behind main in its test or check
files, or behind the branch it was made from (a lab/ branch cut from preview/ before a fix landed there): it would
test OLD tests or OLD code. The refusal gives the merge commands. --behind-ok '<reason>' overrides.
A partial run also runs, next to the named parts, every part that uses what the branch changed (qa-device.yml);
--no-affected '<reason>' (a re-run of one fixed part) runs only the named parts.
Token: GITHUB_TOKEN, else `git credential fill`. Self-test: test_release_speed.py, test_behind_main.py.
"""
from __future__ import annotations

import argparse
import os
import re
import sys
import time
import urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

RUNNING = ("queued", "in_progress", "waiting", "requested", "pending")


OWN = "own server"  # a phone with its own small gym server (own_server.py) is never the twin of a normal run


def run_key(title):
    """PURE. (only parts as a frozenset (empty = whole), profile, api, env) of a qa-device.yml run name, or None for
    a name this script cannot read. Mirrors qa-device.yml's run-name."""
    t = title or ""
    if not t.startswith("Device QA ("):
        return None
    if "(partial " in t:
        m = re.search(r"\(partial (.*?), (?:api|own server on Android) (\d+), profile (\w+)(?:, \+ [^,)]*)?(?:, env ([^)]*))?\)", t)
        if not m:
            return None
        only = m.group(1)
        parts = frozenset() if only == "whole run" else frozenset(only.replace(",", " ").split())
        env = (m.group(4) or "").strip()
        return parts, m.group(3), m.group(2), f"{OWN} {env}".strip() if f", {OWN} on" in t else env
    if "(owner phone" in t:
        return frozenset(), "owner", "34", ""
    return frozenset(), "default", "34", ""


def want_key(only, profile, api="34", env="", own=False):
    env = f"{OWN} {env or ''}".strip() if own else env or ""
    return frozenset((only or "").replace(",", " ").split()), profile or "default", str(api or "34"), env


def twins(runs, sha, key):
    """PURE. Runs queued or running on `sha` whose key equals `key`."""
    return [r for r in runs if r.get("head_sha") == sha and r.get("status") in RUNNING
            and run_key(r.get("display_title")) == key]


def would_cancel(runs, sha, key, branch):
    """PURE. R-927. For a WHOLE run request: whole runs with the same profile/api/env queued or running on `branch` at
    another commit. qa-device.yml's concurrency group (cancel-in-progress) cancels them when the new one starts."""
    if key[0]:
        return []
    return [r for r in runs if r.get("status") in RUNNING and r.get("head_branch") == branch
            and r.get("head_sha") != sha and run_key(r.get("display_title")) == key]


def already_ran(runs, sha, key):
    """PURE. R-1044. Runs that FINISHED on `sha` with key `key` (any result but cancelled or skipped): the nightly
    start skips, since the same code was already tested and a second red would only repeat the first."""
    return [r for r in runs if r.get("head_sha") == sha and r.get("status") == "completed"
            and r.get("conclusion") not in ("cancelled", "skipped") and run_key(r.get("display_title")) == key]


def cancel_refusal(victims, paper):
    """R-927. The first victim whose commit -> head changes only paperwork or phone-test files (paper(base) truthy),
    else None. A failed compare (GitHub down, a long line of commits) allows the run: never block a needed one."""
    for v in victims:
        try:
            if paper(v.get("head_sha")):
                return v
        except Exception as e:  # noqa: BLE001
            print(f"warning: could not compare {str(v.get('head_sha'))[:12]} with the new commit ({e}); allowing")
    return None


def behind_stop(ref, head, behind_ok="", git=None):
    """R-1099. The refusal text when `ref` (a branch) is behind main in its test or check files or behind the branch
    it was made from; None when it is up to date, is main, a tag or a release branch, or --behind-ok gives a reason.
    A failed git read allows the run (printed): never block a needed run on a broken check."""
    import behind_main as bm
    if ref == "main" or bm.is_release(ref) or behind_ok:
        if behind_ok:
            print(f"WARNING (R-1099): behind check skipped: {behind_ok}")
        return None
    g = git or bm.run_git
    try:
        g("fetch", "--quiet", "origin")
        branches = bm.remote_branches(g)
        if ref not in dict(branches):
            return None  # a tag or a commit: nothing to compare
        if dict(branches)[ref] != head:
            print(f"warning: origin/{ref} here is {dict(branches)[ref][:12]}, GitHub says {head[:12]}; checking GitHub's")
        stale = bm.behind_files(g, head)
        gaps = bm.source_gaps(g, ref, [(n, head if n == ref else s) for n, s in branches])
    except Exception as e:  # noqa: BLE001
        print(f"warning: behind check could not run ({type(e).__name__}: {e}); allowing")
        return None
    return bm.refusal(ref, stale, gaps)


def needs_own_server(only):
    """PURE. The named parts that run only on the phone's own small server (30 Dec 2026: u1405real was started without it
    and lost a phone round)."""
    import phone_gate as pg
    return sorted(set((only or "").lower().replace(",", " ").split()) & pg.OWN_SERVER_ONLY)


def main(argv=None):
    import phone_gate as pg
    import release_preflight as rp
    ap = argparse.ArgumentParser()
    ap.add_argument("--ref", required=True)
    ap.add_argument("--sha")
    ap.add_argument("--only", default="")
    ap.add_argument("--profile", default="default", choices=["default", "owner"])
    ap.add_argument("--api", default="34")
    ap.add_argument("--env", default="")
    ap.add_argument("--extra", default="")
    ap.add_argument("--check", action="store_true")
    ap.add_argument("--whole-because", default="", help="R-927: reason to start a whole run that cancels a running one")
    ap.add_argument("--behind-ok", default="", help="R-1099: reason to run a branch that is behind main or its source")
    ap.add_argument("--no-affected", default="", help="R-1099: reason to run only the named parts")
    ap.add_argument("--own-server", action="store_true", help="the phones use their own small gym server, not the live "
                                                              "one (own_server.py); needs --only")
    ap.add_argument("--nightly", action="store_true", help="R-1044: never cancel a running whole run; skip a commit "
                                                           "whose whole run already finished")
    a = ap.parse_args(argv)
    if a.own_server:
        import own_server
        if own_server.main(["named", a.only]):
            return 1
    alone = needs_own_server(a.only) if not a.own_server else []
    if alone:
        print(f"REFUSED: {' '.join(alone)} works only on the phone's own small gym server: start it alone with --own-server "
              "(on the live server it always goes red)")
        return 6
    rp.cert_env(os.environ)
    pg.TOKEN = pg.TOKEN or rp.token()
    pg.REPO = pg.REPO or rp.repo_of(rp.git("remote", "get-url", "origin"))
    if not pg.TOKEN or not pg.REPO:
        print("ERROR: no GitHub token or repository")
        return 1
    head = pg.api(f"/repos/{pg.REPO}/commits/{urllib.parse.quote(a.ref, safe='')}")["sha"]
    if a.sha and not head.startswith(a.sha):
        print(f"ERROR: {a.ref} is at {head[:12]}, not {a.sha[:12]}: a dispatch runs the ref's head")
        return 1
    stop = behind_stop(a.ref, head, a.behind_ok)
    if stop:
        print(stop)
        return 7
    if a.no_affected and a.only:
        a.only = f"{a.only} noaffected"
        print(f"Only the named parts run (--no-affected: {a.no_affected})")
    key = want_key(a.only, a.profile, a.api, a.env, a.own_server)
    runs = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?head_sha={head}&per_page=100")
    same = twins(runs.get("workflow_runs", []), head, key)
    what = f"only={a.only or '(whole run)'} profile={a.profile} api={a.api}" + (f" env={a.env}" if a.env else "") + (
        " own_server" if a.own_server else "")
    if same:
        r = same[0]
        print(f"REFUSED: run {r['id']} ({r.get('status')}) already runs {what} on {head[:12]}: {r.get('html_url')}. "
              f"Write that run id on the card; do not start another.")
        return 3
    done = already_ran(runs.get("workflow_runs", []), head, key) if a.nightly else []
    if done:
        r = done[0]
        print(f"SKIPPED (nightly): run {r['id']} ({r.get('conclusion')}) already ran {what} on {head[:12]}: "
              f"{r.get('html_url')}")
        return 6
    victims = would_cancel(pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?branch="
                                  f"{urllib.parse.quote(a.ref, safe='')}&per_page=50").get("workflow_runs", []),
                           head, key, a.ref)
    if victims and a.nightly:
        r = victims[0]
        print(f"SKIPPED (nightly): a new whole run would cancel run {r['id']} ({r.get('status')}) on "
              f"{str(r.get('head_sha'))[:12]}: {r.get('html_url')}. A nightly run never cancels one.")
        return 5
    v = cancel_refusal(victims, lambda base: pg.only_paperwork(base, head)) if victims else None
    if v and not a.whole_because:
        print(f"REFUSED (R-927): a new whole run would cancel run {v['id']} ({v.get('status')}) on "
              f"{str(v.get('head_sha'))[:12]}, and only paperwork or phone-test files changed since: "
              f"{v.get('html_url')}. Let it finish. For a test-only fix re-run just the fixed or red parts as a "
              f"partial (--only <parts>) on the new commit; the release gate accepts that (R-375, R-1069). "
              f"Only if a whole run is truly needed: --whole-because '<reason>'.")
        return 4
    if v:
        print(f"WARNING (R-927): this whole run cancels run {v['id']}. Reason given: {a.whole_because}")
    if a.check:
        print(f"OK: no run with {what} is queued or running on {head[:12]}")
        return 0
    inputs = {"only": a.only, "profile": a.profile, "api": a.api}
    if a.env:
        inputs["env"] = a.env
    if a.extra:
        inputs["extra"] = a.extra
    if a.own_server:
        inputs["own_server"] = "true"
    pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/dispatches", {"ref": a.ref, "inputs": inputs})
    rid = ""
    for _ in range(6):  # the new run shows up after a few seconds
        time.sleep(5)
        new = twins(pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?head_sha={head}&per_page=20")
                    .get("workflow_runs", []), head, key)
        if new:
            rid = new[0]["id"]
            break
    print(f"STARTED: {pg.QA_WORKFLOW} {what} on {a.ref} ({head[:12]})" + (f": run {rid}" if rid else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
