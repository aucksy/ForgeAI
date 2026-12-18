#!/usr/bin/env python3
"""One day's build-check minutes and the most cloud jobs at once (machine-wait, F406 change 10). READ-ONLY.

    python3 scripts/ci/machine_load.py 2026-12-22      (a UTC day)

Reads the runs created that UTC day and their jobs through `gh api` (GETs only; it writes nothing) and prints 3
lines: the day's full build checks (median, p90 and count of the minutes from a run's start to its last job's
end), the most jobs running at once and the minutes with more than 20 running, and the numbers before GitHub Pro.
A full build check is a ci.yml run, first try, success or failure, with a "journeys (" job. Jobs of runs created
the day before are not counted.
"""
from __future__ import annotations

import json
import math
import re
import subprocess
import sys
from datetime import datetime

REPO = "aucksy/ForgeAI"
OVER = 20  # the account's old limit: minutes above it are minutes GitHub Pro made possible
BEFORE = ("before GitHub Pro (17-18 Dec): median 40.8 min over 14 checks (38.5 in the replay), "
          "peak 20 jobs at once")


def ts(s):
    """GitHub time "2026-12-17T10:00:00Z" as a datetime. PURE."""
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%SZ")


def gh(path):
    """One GitHub API GET through the gh command; the parsed JSON."""
    r = subprocess.run(["gh", "api", path], capture_output=True, text=True, encoding="utf-8", check=True,
                       timeout=120)
    return json.loads(r.stdout)


def pages(get, path, key):
    """Every item of a paged GitHub list (pages of 100, at most 10)."""
    items = []
    for page in range(1, 11):
        got = get(f"{path}&per_page=100&page={page}").get(key) or []
        items += got
        if len(got) < 100:
            break
    return items


def dedupe(jobs):
    """Completed jobs with a start and an end, each (run, name, start, end) once. PURE."""
    seen, out = set(), []
    for j in jobs:
        if j.get("status") != "completed" or not j.get("started_at") or not j.get("completed_at"):
            continue
        key = (j.get("run_id"), j.get("name"), j["started_at"], j["completed_at"])
        if key not in seen:
            seen.add(key)
            out.append(j)
    return out


def check_minutes(runs, jobs_by_run):
    """Minutes from the start to the last job's end of each full build check. PURE."""
    out = []
    for r in runs:
        if r.get("path") != ".github/workflows/ci.yml" or r.get("run_attempt") != 1:
            continue
        if r.get("conclusion") not in ("success", "failure"):
            continue
        jobs = jobs_by_run.get(r.get("id")) or []
        if not any(str(j.get("name", "")).startswith("journeys (") for j in jobs):
            continue
        ends = [ts(j["completed_at"]) for j in jobs if j.get("completed_at")]
        if ends:
            out.append((max(ends) - ts(r["created_at"])).total_seconds() / 60)
    return out


def median_p90(values):
    """(median, nearest-rank p90); (None, None) for no values. PURE."""
    if not values:
        return None, None
    v = sorted(values)
    n = len(v)
    med = v[n // 2] if n % 2 else (v[n // 2 - 1] + v[n // 2]) / 2
    return med, v[math.ceil(0.9 * n) - 1]


def peak(jobs, over=OVER):
    """(most jobs running at once, minutes with more than `over` running). An end sorts before a start in the same
    second. PURE."""
    ev = []
    for j in jobs:
        a, b = ts(j["started_at"]), ts(j["completed_at"])
        if b > a:
            ev += [(a, 1), (b, -1)]
    ev.sort()
    running = top = 0
    above, prev = 0.0, None
    for t, d in ev:
        if prev is not None and running > over:
            above += (t - prev).total_seconds()
        running += d
        top = max(top, running)
        prev = t
    return top, above / 60


def main(argv=None, get=gh, out=print):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) != 1 or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", argv[0]):
        out("usage: python3 scripts/ci/machine_load.py YYYY-MM-DD (a UTC day)")
        return 2
    day = argv[0]
    runs = pages(get, f"repos/{REPO}/actions/runs?created={day}T00:00:00Z..{day}T23:59:59Z", "workflow_runs")
    jobs_by_run = {r["id"]: pages(get, f"repos/{REPO}/actions/runs/{r['id']}/jobs?filter=all", "jobs") for r in runs}
    mins = check_minutes(runs, jobs_by_run)
    med, p90 = median_p90(mins)
    top, above = peak(dedupe([j for js in jobs_by_run.values() for j in js]))
    if med is None:
        out(f"{day}: no full build check ran (ci.yml, first try, success or failure, with the journeys parts)")
    else:
        out(f"{day}: full build checks: median {med:.1f} min, p90 {p90:.1f} min, over {len(mins)} checks")
    out(f"{day}: peak {top} jobs at once; {above:.0f} minutes with more than {OVER} jobs running")
    out(BEFORE)
    return 0


if __name__ == "__main__":
    sys.exit(main())
