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
8 = R-1099 12a A4.5: a test version that went red as a test fault (fix the test, try it out on lab/, then run it).
9 = R-1099 12a A4.8: a preview/ ref before his Preview yes in openspec/changes/<id>/tasks.md at head.
10 = R-1099 12a A4.1: a new, changed or affected test has no clean try-out at this version (the design's "exit 7";
7 was already the behind-main refusal above, so the try-out refusal is 10). Not gated: main (nothing new), release
branches, v* tags, and lab/ and try/ refs (those runs are try-outs themselves and never count in any gate).
A partial run also runs, next to the named parts, every part that uses what the branch changed (qa-device.yml);
--no-affected '<reason>' (a re-run of one fixed part) runs only the named parts.
--phone ios (12a A4.9) starts ios.yml: --only = trial names (commas or spaces) checked against ios.yml's TRIAL_NAMES at
head, empty = the whole iPhone run; ios-r950 and ios-r1014 run alone; --mac picks the Mac; --profile, --api, --env and
--extra are Android only (exit 1). The same Preview (9) and try-out (8, 10) gates, then the twin (3) and the nightly
(5, 6) checks with the iPhone run key (ios_key). The names go to ios.yml comma-joined (it deletes spaces from `only`).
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
import tryout_runs  # noqa: E402  R-1099 12a A4.7: a try-out run is never a twin

RUNNING = ("queued", "in_progress", "waiting", "requested", "pending")
EXIT_TRYOUT = 10  # 12a A4.1 (7 is the behind-main refusal of 19 Dec 2026)
GATE_ROOT = None  # the git checkout the try-out gate reads (None = this repository)
# 12a task 4.5 decision: this script cannot see his away flag (it lives in the chat's settings, not in the repo or on
# a runner), so it always reads "not away": only a "Preview yes:" line opens a preview/ shared run.
AWAY = False


def run_key(title):
    """PURE. (only parts as a frozenset (empty = whole), profile, api, env) of a qa-device.yml run name, or None for
    a name this script cannot read. Mirrors qa-device.yml's run-name."""
    t = title or ""
    if not t.startswith("Device QA ("):
        return None
    if "(partial " in t:
        m = re.search(r"\(partial (.*?), api (\d+), profile (\w+)(?:, \+ [^,)]*)?(?:, env ([^)]*))?\)", t)
        if not m:
            return None
        only = m.group(1)
        parts = frozenset() if only == "whole run" else frozenset(only.replace(",", " ").split())
        return parts, m.group(3), m.group(2), (m.group(4) or "").strip()
    if "(owner phone" in t:
        return frozenset(), "owner", "34", ""
    return frozenset(), "default", "34", ""


def want_key(only, profile, api="34", env=""):
    return frozenset((only or "").replace(",", " ").split()), profile or "default", str(api or "34"), env or ""


def twins(runs, sha, key):
    """PURE. Runs queued or running on `sha` whose key equals `key`."""
    runs = tryout_runs.shared(runs)
    return [r for r in runs if r.get("head_sha") == sha and r.get("status") in RUNNING
            and run_key(r.get("display_title")) == key]


def would_cancel(runs, sha, key, branch):
    """PURE. R-927. For a WHOLE run request: whole runs with the same profile/api/env queued or running on `branch` at
    another commit. qa-device.yml's concurrency group (cancel-in-progress) cancels them when the new one starts."""
    runs = tryout_runs.shared(runs)
    if key[0]:
        return []
    return [r for r in runs if r.get("status") in RUNNING and r.get("head_branch") == branch
            and r.get("head_sha") != sha and run_key(r.get("display_title")) == key]


def already_ran(runs, sha, key):
    """PURE. R-1044. Runs that FINISHED on `sha` with key `key` (any result but cancelled or skipped): the nightly
    start skips, since the same code was already tested and a second red would only repeat the first."""
    runs = tryout_runs.shared(runs)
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


def _gate_git(root, *args):
    import subprocess
    r = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        raise RuntimeError(f"git {' '.join(args)}: {(r.stderr or '').strip()[-200:]}")
    return r.stdout.strip()


def gated(ref):
    """PURE. Whether a shared run on `ref` goes through the try-out gate: not main, a release branch, a v* tag, or a
    lab/ or try/ ref (a try-out run itself, tryout_runs.is_tryout). A full ref reads like its branch name
    (lean-enforce decision 0 b: refs/heads/main is main)."""
    import land
    import tryout_gate as tg
    ref = tg.short_ref(ref)
    return not (ref == "main" or land.is_release_branch(ref) or re.match(r"^v\d", ref)
                or tryout_runs.is_tryout({"head_branch": ref}))


IOS_WORKFLOW = "ios.yml"
IOS_ALONE = ("ios-r950", "ios-r1014")  # land.IOS_ALONE: ios.yml refuses them with other names


def ios_key(title):
    """PURE. The trial names of an ios.yml run name as a frozenset (empty = the whole run), or None."""
    import phone_gate as pg
    t = title or ""
    if t.startswith("iPhone build (simulator)"):
        return frozenset()
    m = pg.IOS_TRIAL_TITLE.match(t)
    return frozenset(n for n in re.split(r"[,\s]+", m.group(1)) if n) if m else None


def _ios_runs(pg, query):
    return tryout_runs.shared(pg.api(f"/repos/{pg.REPO}/actions/workflows/{IOS_WORKFLOW}/runs?{query}")
                              .get("workflow_runs", []))


def ios_main(a, head, pg):
    """12a A4.9: start one ios.yml run through every gate (exit codes as main)."""
    import base64
    names = [n for n in re.split(r"[,\s]+", (a.only or "").strip()) if n]
    try:
        c = pg.api(f"/repos/{pg.REPO}/contents/.github/workflows/{IOS_WORKFLOW}?ref={head}")
        yml = base64.b64decode(c.get("content") or "").decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        print(f"ERROR: cannot read {IOS_WORKFLOW} at {head[:12]}: {e}")
        return 1
    m = re.search(r'TRIAL_NAMES="([^"]+)"', yml)
    allowed = set(m.group(1).split()) if m else set()
    for n in names:
        if n not in allowed:
            print(f"ERROR: unknown iPhone name: {n} (ios.yml TRIAL_NAMES)")
            return 1
    if len(names) > 1:
        for n in names:
            if n in IOS_ALONE:
                print(f"ERROR: {n} runs alone: start it in its own run")
                return 1
    pv = preview_stop(a.ref, head, pg)
    if pv:
        print(pv)
        return 9
    lines, code = gate_stop(a.ref, head, "ios:" + ",".join(names))
    if code:
        print("\n".join(lines))
        return code
    key = frozenset(names)
    what = f"only={','.join(names) or '(whole run)'}"
    runs = _ios_runs(pg, f"head_sha={head}&per_page=100")
    same = [r for r in runs if r.get("head_sha") == head and r.get("status") in RUNNING
            and ios_key(r.get("display_title")) == key]
    if same:
        r = same[0]
        print(f"REFUSED: run {r['id']} ({r.get('status')}) already runs {what} on {head[:12]}: {r.get('html_url')}. "
              f"Write that run id on the card; do not start another.")
        return 3
    if a.nightly and not names:
        done = [r for r in runs if r.get("head_sha") == head and r.get("status") == "completed"
                and r.get("conclusion") not in ("cancelled", "skipped") and ios_key(r.get("display_title")) == key]
        if done:
            r = done[0]
            print(f"SKIPPED (nightly): run {r['id']} ({r.get('conclusion')}) already ran {what} on {head[:12]}: "
                  f"{r.get('html_url')}")
            return 6
        busy = [r for r in _ios_runs(pg, f"branch={urllib.parse.quote(a.ref, safe='')}&per_page=50")
                if r.get("status") in RUNNING and r.get("head_sha") != head and ios_key(r.get("display_title")) == key]
        if busy:
            r = busy[0]
            print(f"SKIPPED (nightly): a whole iPhone run is still running: run {r['id']} on "
                  f"{str(r.get('head_sha'))[:12]}: {r.get('html_url')}")
            return 5
    if a.check:
        print(f"OK: no iPhone run with {what} is queued or running on {head[:12]}")
        return 0
    inputs = {"only": ",".join(names)}
    if a.mac:
        inputs["mac"] = a.mac
    pg.api_post(f"/repos/{pg.REPO}/actions/workflows/{IOS_WORKFLOW}/dispatches", {"ref": a.ref, "inputs": inputs})
    rid = ""
    for _ in range(6):  # the new run shows up after a few seconds
        time.sleep(5)
        new = [r for r in _ios_runs(pg, f"head_sha={head}&per_page=20")
               if r.get("head_sha") == head and r.get("status") in RUNNING and ios_key(r.get("display_title")) == key]
        if new:
            rid = new[0]["id"]
            break
    print(f"STARTED: {IOS_WORKFLOW} {what} on {a.ref} ({head[:12]})" + (f": run {rid}" if rid else ""))
    return 0


def preview_stop(ref, head, pg, away=AWAY):
    """12a A4.8: the refusal (exit 9) for a preview/ ref whose tasks.md at head holds no "Preview yes:" line, else
    None. A missing tasks.md counts as no line."""
    import tryout_gate as tg
    ref = tg.short_ref(ref)
    if not ref.startswith("preview/"):
        return None
    import base64
    cid = tg.topic_of(ref)
    try:
        c = pg.api(f"/repos/{pg.REPO}/contents/openspec/changes/{urllib.parse.quote(cid)}/tasks.md?ref={head}")
        text = base64.b64decode(c.get("content") or "").decode("utf-8", "replace")
    except Exception:  # noqa: BLE001 - no file = no line
        text = ""
    return None if tg.preview_ok(text, away) else tg.refusal("preview", "", cid)


def gate_stop(ref, head, scope, root=None):
    """12a A4.1/A4.5: (lines, exit) of the try-out gate for a shared run of `scope` on `ref` at `head`: ([], 0) when
    clean or not gated; 8 faulty version, 10 no clean try-out, 1 when git or the store cannot be read (fail closed)."""
    import tryout_gate as tg
    ref = tg.short_ref(ref)
    if not gated(ref):
        return [], 0
    import tryout_gate as tg
    root = root or GATE_ROOT or tg.ROOT
    try:
        _gate_git(root, "fetch", "--no-tags", "--quiet", "origin", "main", ref)
        base = _gate_git(root, "merge-base", "origin/main", head)
    except Exception as e:  # noqa: BLE001
        return [f"cannot read try-out results: {e}"], 1
    lines, code = tg.check(base, head, scope, ref=ref, root=root)
    return lines, (EXIT_TRYOUT if code == 7 else code)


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
    ap.add_argument("--phone", default="android", choices=["android", "ios"], help="12a A4.9: ios starts ios.yml")
    ap.add_argument("--mac", default="", help="12a A4.9: ios.yml's Mac (iPhone only)")
    ap.add_argument("--whole-because", default="", help="R-927: reason to start a whole run that cancels a running one")
    ap.add_argument("--behind-ok", default="", help="R-1099: reason to run a branch that is behind main or its source")
    ap.add_argument("--no-affected", default="", help="R-1099: reason to run only the named parts")
    ap.add_argument("--nightly", action="store_true", help="R-1044: never cancel a running whole run; skip a commit "
                                                           "whose whole run already finished")
    a = ap.parse_args(argv)
    if a.phone == "ios":
        for name, bad in (("profile", a.profile != "default"), ("api", str(a.api) != "34"), ("env", bool(a.env)),
                          ("extra", bool(a.extra))):
            if bad:
                print(f"ERROR: --{name} is for Android runs only")
                return 1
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
    if a.phone == "ios":
        return ios_main(a, head, pg)
    pv = preview_stop(a.ref, head, pg)
    if pv:
        print(pv)
        return 9
    lines, code = gate_stop(a.ref, head, "android:" + ",".join(p for p in re.split(r"[,\s]+", a.only) if p))
    if code:
        print("\n".join(lines))
        return code
    if a.no_affected and a.only:
        a.only = f"{a.only} noaffected"
        print(f"Only the named parts run (--no-affected: {a.no_affected})")
    key = want_key(a.only, a.profile, a.api, a.env)
    runs = pg.api(f"/repos/{pg.REPO}/actions/workflows/{pg.QA_WORKFLOW}/runs?head_sha={head}&per_page=100")
    same = twins(runs.get("workflow_runs", []), head, key)
    what = f"only={a.only or '(whole run)'} profile={a.profile} api={a.api}" + (f" env={a.env}" if a.env else "")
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
