#!/usr/bin/env python3
"""landing-train D proof (F406 change 11, R-1091, 18 Dec 2026): did the landing robot keep itself awake for one UTC day?

    python scripts/ci/sweep_gaps.py <YYYY-MM-DD>

GitHub's 15-minute timer for the landing robot fired about 4% of the time, so land.yml's last step "Arm the next sweep
(land-train D)" starts land-rearm.yml, which sleeps 28 minutes and starts the robot again while work waits. This script
reads (GETs only, through `gh api`, never a write) that day's land.yml runs and the next day's (the next day only to
find the next start after the day's last runs). A run of the day "left work waiting" when it ended in error (never
skipped, whatever its log says) or when its re-arm step log holds neither "No re-arm: nothing waits" nor "re-arming
stopped" (a log that cannot be read counts as waiting). For each such run the gap is the next robot run's start minus
its end. PASS when the longest gap is 32 minutes or less (28 asleep, plus start-up).

Exit 0 = PASS, 1 = FAIL, 2 = no robot run left work waiting that day (or a bad day argument).
"""
import json
import math
import os
import subprocess
import sys
from datetime import datetime, timedelta, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from land import land_job, sweep_finished  # noqa: E402

REPO = "/repos/aucksy/ForgeAI"
REARM_GROUP = "##[group]Run python3 scripts/ci/land.py rearm"
NEXT_GROUP = "##[group]Run "
NOTHING_WAITS = "No re-arm: nothing waits"
STOPPED = "re-arming stopped"
LIMIT_MIN = 32
FALLBACK = ("The GitHub re-arm did not keep the robot awake; the fallback is a Cloudflare timer, which needs a GitHub "
            "key through the key box and his separate yes.")


def gh_api(path):
    """GET one GitHub API path through the gh command line; returns the answer's text."""
    p = subprocess.run(["gh", "api", path], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if p.returncode != 0:
        raise RuntimeError(f"gh api {path.split('?')[0]} failed: {(p.stderr or '').strip()[:300]}")
    return p.stdout


def _json(answer):
    return answer if isinstance(answer, (dict, list)) else json.loads(answer or "{}")


def _time(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00")).astimezone(timezone.utc) if s else None


def step_log(text):
    """PURE. The re-arm step's part of a job log: from the first line holding REARM_GROUP up to (not including) the
    next line holding "##[group]Run ". None when the job log has no re-arm step."""
    if not text:
        return None
    lines = text.splitlines()
    for i, line in enumerate(lines):
        if REARM_GROUP in line:
            out = [line]
            for nxt in lines[i + 1:]:
                if NEXT_GROUP in nxt:
                    break
                out.append(nxt)
            return "\n".join(out)
    return None


def waiting(run):
    """PURE. True when a run of the day left work waiting. A run that ended in error is NEVER skipped (critic 2
    finding 1), so `failed` is read before the log."""
    if run.get("failed"):
        return True
    log = run.get("log")
    if log is None:
        return True
    return NOTHING_WAITS not in log and STOPPED not in log


def gaps(runs, now):
    """PURE. runs: [{"id", "start", "end", "log", "failed"}] of both days (start and end = the land job's UTC
    datetimes); a next-day run carries "day": False (only the day's runs are judged; a run with no "day" key is a day
    run). A run still going (end None) cannot have left work waiting, but its start still counts as the next start.
    Returns [(run id, end, next id or None, next start or None, minutes)] for each run of the day that left work
    waiting: minutes = the start of the first run whose start is at or after its end, minus its end, rounded up to
    whole minutes; with no such run, `now` minus its end."""
    runs = sorted(runs, key=lambda r: r["start"])
    out = []
    for r in runs:
        if not r.get("day", True) or r.get("end") is None or not waiting(r):
            continue
        nxt = next((n for n in runs if n is not r and n["start"] >= r["end"]), None)
        until = nxt["start"] if nxt else now
        minutes = max(0, math.ceil((until - r["end"]).total_seconds() / 60))
        out.append((r["id"], r["end"], nxt["id"] if nxt else None, nxt["start"] if nxt else None, minutes))
    return out


def read_runs(day, gh):
    """The kept land.yml runs of `day` (with their re-arm step logs) and of the next UTC day (no logs)."""
    nxt_day = (datetime.strptime(day, "%Y-%m-%d") + timedelta(days=1)).strftime("%Y-%m-%d")
    out = []
    for d, is_day in ((day, True), (nxt_day, False)):
        page = 1
        while True:
            got = _json(gh(f"{REPO}/actions/workflows/land.yml/runs?created={d}&per_page=100&page={page}"))
            batch = got.get("workflow_runs") or []
            for r in batch:
                job = land_job(_json(gh(f"{REPO}/actions/runs/{r['id']}/jobs")).get("jobs") or [])
                if job is None:
                    continue
                failed = job.get("conclusion") == "failure" or not sweep_finished(job)
                log = None
                if is_day:
                    try:
                        log = step_log(gh(f"{REPO}/actions/jobs/{job['id']}/logs"))
                    except Exception:  # any error -> the log counts as unread (waiting)
                        log = None
                out.append({"id": r["id"], "start": _time(job.get("started_at")), "end": _time(job.get("completed_at")),
                            "log": log, "failed": failed, "day": is_day})
            if len(batch) < 100:
                break
            page += 1
    return [r for r in out if r["start"] is not None]


def main(argv, gh=None, now=None):
    gh = gh or gh_api
    now = now or datetime.now(timezone.utc)
    if len(argv) != 1:
        print("usage: python scripts/ci/sweep_gaps.py <YYYY-MM-DD>")
        return 2
    try:
        datetime.strptime(argv[0], "%Y-%m-%d")
    except ValueError:
        print(f"usage: python scripts/ci/sweep_gaps.py <YYYY-MM-DD> (not a day: {argv[0]})")
        return 2
    found = gaps(read_runs(argv[0], gh), now)
    if not found:
        print("No robot run left work waiting that day.")
        return 2
    hms = lambda t: t.strftime("%H:%M:%S")  # noqa: E731
    for rid, end, nid, nstart, m in found:
        if nid is None:
            print(f"{rid} ended {hms(end)}, no next robot run yet: {m} min")
        else:
            print(f"{rid} ended {hms(end)} next robot {nid} at {hms(nstart)}: {m} min")
    rid, end, nid, _, m = max(found, key=lambda g: g[4])
    if nid is None:
        print(f"Longest gap: {m} min (run {rid}, no next robot run yet)")
    else:
        print(f"Longest gap: {m} min (run {rid} to run {nid})")
    if m <= LIMIT_MIN:
        print("PASS")
        return 0
    if nid is None:
        print(f"FAIL: run {rid} ended {hms(end)} and no next robot run had started {m} min later. {FALLBACK}")
    else:
        print(f"FAIL: run {rid} ended {hms(end)} and the next robot run {nid} started {m} min later. {FALLBACK}")
    return 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
