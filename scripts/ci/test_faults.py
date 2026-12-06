#!/usr/bin/env python3
"""The test-fault log (R-928, owner 6 Dec 2026: "I want these wrong test cases issues tracked and analysed if we see
these again so we can keep tightning the framework which you have created to prevent it").

Every red run that guards main (CI on main, whole phone runs, cross-role journeys, release runs) is sorted by cause
into docs/qa/test-faults.jsonl, one row per INCIDENT (reds with the same failed jobs/steps in a row are one incident).
The report then shows which causes repeat (TIGHTEN), which came back after their lock was built (LOCK LEAKED), and
which locks are still owed. release_preflight.py refuses a release while any incident since the log start (or the
last v* tag, whichever is later) is unsorted, so the log cannot fall behind.

  python3 scripts/ci/test_faults.py scan [--since 2026-12-06T00:00:00+05:30]   unsorted incidents, with ready rows
  python3 scripts/ci/test_faults.py report [--days 30]                         counts, TIGHTEN, LOCK LEAKED, OWED
  python3 scripts/ci/test_faults.py check                                      every row valid (also a CI self-test)

A row: {"id": "TF-001", "date": "2026-12-06", "workflow": "ci.yml", "signature": "<failed job: step; ...>",
        "runs": [47619356038], "verdict": one of VERDICTS, "cause": one of CAUSES, "what": "<one plain line>",
        "fix": "<commit>", "lock": "<commit that makes the cause fail fast next time>" or "owed:<card>"}
A new kind of fault gets a new CAUSES entry here (with what its lock is), never a free-text cause.
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_test_faults.py'
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
LOG_PATH = "docs/qa/test-faults.jsonl"
LOG_START = "2026-12-05T18:30:00Z"  # 6 Dec 2026 00:00 IST

VERDICTS = ("APP_BUG", "WRONG_TEST", "CHECKER", "CLOUD", "PROCESS", "UNKNOWN")

# cause key -> what it is and the lock that should stop it. Add new kinds here.
CAUSES = {
    "app-bug": "a real app bug the test caught (good: the test did its job)",
    "new-test-not-run-alone": "a new or changed test joined a guarding run before it ever passed on its own",
    "part-leans-on-earlier-part": "a phone-test part marked as able to run alone checks data an earlier part makes",
    "test-missing-native-stub": "a unit test imports a native phone part that has no stand-in in the test lane",
    "test-typecheck": "a test file fails the typecheck (wrong types, imports of code not written yet)",
    "test-expects-old-words": "a test still checks words or a value the app changed on purpose",
    "checker-reads-system-ui": "a screen check measured Android's own bars (clock, icons), not the app",
    "checker-wrong-rule": "a screen or lint checker's own rule was wrong for a correct screen",
    "doc-list-missing-row": "a generated list the CI compares (data flows, permissions, help) missed a row",
    "card-paperwork": "a change card's own fields or evidence failed the card check",
    "lint-not-run-before-push": "a quick CI lint (tap names, phone-test files parse, silent catches) failed on main that "
                                "runs in seconds on the laptop; lock: a pre-push hook runs the quick lints first",
    "outside-service-blip": "a real outside service in test mode (Razorpay, Supabase, WhatsApp) answered wrongly once and "
                            "passed on the next run with no change; lock: retry that one call once and print both answers",
    "flow-timing": "a phone flow tapped or read before the screen settled",
    "flow-scroll": "a phone flow looked for something off screen without scrolling to it",
    "whole-run-cancelled": "a new whole run cancelled a running one that only needed a partial re-run",
    "inherited-red": "red only because main was already red from an earlier incident (same failure)",
    "cloud-machine": "the cloud emulator, simulator or runner failed (no app or test fault)",
    "unknown": "not found yet: look again before the next release",
}

GUARD_FILES = ("ci.yml", "qa-device.yml", "qa-journeys.yml", "ios-release.yml", "release-apk.yml")
RED = ("failure", "timed_out", "startup_failure")
SHA_RE = re.compile(r"^[0-9a-f]{7,40}$")


# ---------------------------------------------------------------- pure

def wf_file(r):
    return (r.get("path") or "").rsplit("/", 1)[-1]


def guards(r):
    """PURE. A run that guards main: a guarding workflow, on main or a v* tag; whole phone runs only."""
    if wf_file(r) not in GUARD_FILES:
        return False
    b = r.get("head_branch") or ""
    if b != "main" and not re.match(r"^v\d", b):
        return False
    if wf_file(r) == "qa-device.yml" and "(partial " in (r.get("display_title") or ""):
        return False
    return True


def incidents(runs):
    """PURE. Runs (oldest first after sorting) -> incidents: reds with the same workflow and signature in a row.
    A cancelled run between does not split them; a green run of that workflow does."""
    out = []
    open_by_wf = {}
    for r in sorted(runs, key=lambda x: x.get("created_at") or ""):
        w, c = wf_file(r), r.get("conclusion")
        if c == "success":
            open_by_wf.pop(w, None)
            continue
        if c not in RED:
            continue
        sig = "; ".join(r.get("sig") or []) or "(no failed step found)"
        cur = open_by_wf.get(w)
        if cur and cur["signature"] == sig:
            cur["runs"].append(r["id"])
            continue
        cur = {"workflow": w, "signature": sig, "runs": [r["id"]], "date": (r.get("created_at") or "")[:10],
               "title": r.get("display_title") or "", "sha": (r.get("head_sha") or "")[:9]}
        out.append(cur)
        open_by_wf[w] = cur
    return out


def unsorted(incs, rows):
    known = {x for r in rows for x in r.get("runs", [])}
    return [i for i in incs if not all(x in known for x in i["runs"])]


def row_problems(r):
    """PURE. Why a log row is not acceptable (empty = fine)."""
    p = []
    if not re.match(r"^TF-\d{3,}$", str(r.get("id", ""))):
        p.append("id must be TF-nnn")
    if r.get("verdict") not in VERDICTS:
        p.append(f"verdict must be one of {', '.join(VERDICTS)}")
    if r.get("cause") not in CAUSES:
        p.append("cause must be a key of CAUSES in scripts/ci/test_faults.py (add a new kind there, with its lock)")
    if not r.get("runs") or not all(isinstance(x, int) for x in r["runs"]):
        p.append("runs must list the red run ids")
    if not str(r.get("what", "")).strip():
        p.append("what: one plain line")
    if r.get("verdict") != "CLOUD" and r.get("cause") not in ("inherited-red", "unknown"):
        if not SHA_RE.match(str(r.get("fix", ""))):
            p.append("fix must be the commit that fixed it")
        lock = str(r.get("lock", ""))
        if not (SHA_RE.match(lock) or re.match(r"^owed:R-\d+$", lock) or lock == "n/a: app bug"):
            p.append("lock must be a commit, 'owed:R-<card>', or 'n/a: app bug' for an app bug")
    return p


def report(rows, today=None, days=30, lock_dates=None):
    """PURE. Lines: counts by verdict, TIGHTEN (a cause 2+ times), LOCK LEAKED (a cause again after its lock's
    date), OWED locks."""
    lock_dates = lock_dates or {}
    today = today or dt.date.today().isoformat()
    since = (dt.date.fromisoformat(today) - dt.timedelta(days=days)).isoformat()
    rs = [r for r in rows if r.get("date", "") >= since]
    lines = [f"Test-fault log, last {days} days: {len(rs)} incidents, {sum(len(r['runs']) for r in rs)} red runs"]
    counts = {}
    for r in rs:
        counts[r["verdict"]] = counts.get(r["verdict"], 0) + 1
    lines.append("By verdict: " + ", ".join(f"{v} {counts[v]}" for v in VERDICTS if v in counts))
    by_cause = {}
    for r in rs:
        by_cause.setdefault(r["cause"], []).append(r)
    for cause, items in sorted(by_cause.items(), key=lambda kv: -len(kv[1])):
        if cause in ("app-bug", "inherited-red"):
            continue
        if len(items) >= 2:
            lines.append(f"TIGHTEN: {cause} x{len(items)} ({', '.join(i['id'] for i in items)}): {CAUSES.get(cause, '')}")
    for r in sorted(rows, key=lambda x: x.get("date", "")):
        for earlier in rows:
            if earlier is r or earlier.get("cause") != r.get("cause") or r["cause"] in ("app-bug", "inherited-red",
                                                                                        "cloud-machine", "unknown"):
                continue
            d = lock_dates.get(str(earlier.get("lock", "")))
            if d and d < r.get("date", ""):
                lines.append(f"LOCK LEAKED: {r['id']} ({r['cause']}) came back after {earlier['id']}'s lock "
                             f"{earlier['lock']} ({d}): tighten that lock")
    for r in rs:
        if str(r.get("lock", "")).startswith("owed:"):
            lines.append(f"OWED: {r['id']} ({r['cause']}) lock owed by {r['lock'][5:]}")
    return lines


def load(text):
    return [json.loads(l) for l in (text or "").splitlines() if l.strip()]


# ---------------------------------------------------------------- GitHub

def _api(path):
    import phone_gate as pg
    return pg.api(path)


def _setup():
    sys.path.insert(0, HERE)
    import phone_gate as pg
    import release_preflight as rp
    rp.cert_env(os.environ)
    pg.TOKEN = pg.TOKEN or rp.token()
    pg.REPO = pg.REPO or rp.repo_of(rp.git("remote", "get-url", "origin"))
    if not pg.TOKEN or not pg.REPO:
        raise RuntimeError("no GitHub token or repository")
    return pg


def fetch_runs(since):
    """Completed runs of the guarding workflows created at or after `since`, each red one with its signature."""
    pg = _setup()
    out = []
    for f in GUARD_FILES:
        page = 1
        while page <= 10:
            d = pg.api(f"/repos/{pg.REPO}/actions/workflows/{f}/runs?status=completed&per_page=100&page={page}"
                       f"&created=%3E%3D{since}")
            rs = d.get("workflow_runs", [])
            out += [r for r in rs if guards(r)]
            if len(rs) < 100:
                break
            page += 1
    for r in out:
        if r.get("conclusion") in RED:
            jobs = pg.api(f"/repos/{pg.REPO}/actions/runs/{r['id']}/jobs?filter=latest&per_page=100").get("jobs", [])
            sig = []
            for j in jobs:
                if j.get("conclusion") in RED:
                    steps = [s.get("name", "") for s in j.get("steps") or [] if s.get("conclusion") in RED]
                    sig.append(f"{j.get('name', '')}: {', '.join(steps) or '-'}")
            r["sig"] = sorted(sig)
    return out


def log_rows(ref="origin/main"):
    """The log as committed on `ref` (the preflight reads main, so sorting never needs a new release commit)."""
    p = subprocess.run(["git", "show", f"{ref}:{LOG_PATH}"], cwd=ROOT, capture_output=True, text=True,
                       encoding="utf-8")
    if p.returncode != 0:
        return []
    return load(p.stdout)


def lock_dates(rows):
    out = {}
    for r in rows:
        lock = str(r.get("lock", ""))
        if SHA_RE.match(lock):
            p = subprocess.run(["git", "show", "-s", "--format=%cs", lock], cwd=ROOT, capture_output=True, text=True)
            if p.returncode == 0 and p.stdout.strip():
                out[lock] = p.stdout.strip()
    return out


def scan_lines(since, rows):
    """(ok, lines). ok False when unsorted incidents exist or the runs cannot be read."""
    try:
        runs = fetch_runs(since)
    except Exception as e:  # noqa: BLE001 an unreadable run list must stop a release, loudly
        return False, [f"could not read the runs from GitHub ({str(e)[:160]}): the release cannot prove its reds are "
                       f"sorted; try again when GitHub answers"]
    incs = incidents(runs)
    left = unsorted(incs, rows)
    cancelled = sum(1 for r in runs if r.get("conclusion") == "cancelled")
    lines = [f"checked {len(runs)} guarding runs since {since}: {len(incs)} red incidents, {len(left)} unsorted, "
             f"{cancelled} cancelled runs"]
    nxt = 1 + max([int(r["id"][3:]) for r in rows if str(r.get("id", "")).startswith("TF-")] or [0])
    for i in left:
        lines.append(f"UNSORTED: {i['workflow']} {i['date']} runs {i['runs']} ({i['sha']} {i['title'][:60]}) "
                     f"failed: {i['signature'][:200]}")
        lines.append("  add to docs/qa/test-faults.jsonl: " + json.dumps(
            {"id": f"TF-{nxt:03d}", "date": i["date"], "workflow": i["workflow"], "signature": i["signature"][:200],
             "runs": i["runs"], "verdict": "?", "cause": "?", "what": "?", "fix": "?", "lock": "?"}))
        nxt += 1
    return not left, lines


def last_tag_time():
    p = subprocess.run(["git", "for-each-ref", "--sort=-creatordate", "--count=1", "--format=%(creatordate:iso8601-strict)",
                        "refs/tags/v*"], cwd=ROOT, capture_output=True, text=True)
    t = p.stdout.strip()
    if not t:
        return LOG_START
    utc = dt.datetime.fromisoformat(t).astimezone(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    return max(utc, LOG_START)


def main(argv=None):
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:  # noqa: BLE001
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("cmd", choices=["scan", "report", "check"])
    ap.add_argument("--since")
    ap.add_argument("--days", type=int, default=30)
    ap.add_argument("--ref", default="origin/main")
    a = ap.parse_args(argv)
    rows = log_rows(a.ref) if a.ref != "WORKTREE" else load(open(os.path.join(ROOT, LOG_PATH), encoding="utf-8").read())
    if a.cmd == "check":
        bad = [(r.get("id"), p) for r in rows for p in row_problems(r)]
        for rid, p in bad:
            print(f"BAD ROW {rid}: {p}")
        print("ok" if not bad else f"{len(bad)} problems")
        return 1 if bad else 0
    if a.cmd == "report":
        for l in report(rows, days=a.days, lock_dates=lock_dates(rows)):
            print(l)
        return 0
    ok, lines = scan_lines(a.since or last_tag_time(), rows)
    for l in lines:
        print(l)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
