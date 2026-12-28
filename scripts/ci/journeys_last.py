#!/usr/bin/env python3
"""Is this the last of the admin-journeys parts to end? (machine-wait, F406 change 10)

Each journeys part of the build check uploads its own pictures (dashboard-uat-pictures-<n>) and, after a failure,
its traces (admin-journeys-traces-<n>). The part that ends last joins them into one download each
(dashboard-uat-pictures, admin-journeys-traces): the separate pictures job used to wait a median 5.4 minutes for a
machine to run for 30 seconds. This step reads the run's job list from GitHub and writes last=true|false and
traces=true|false to $GITHUB_OUTPUT. It never fails the part: on any error it writes last=false and the part
downloads stay as they are.
"""
from __future__ import annotations

import json
import os
import re
import sys
import time
import urllib.request

PART = re.compile(r"^journeys \((\d+) of (\d+)\)$")
UPLOAD = "Admin journeys - UAT pictures"
DECIDE = "Is this the last journeys part?"
JOIN = "One set of UAT pictures (dashboard-uat-pictures)"
POLL_SECONDS = 10
POLLS = 6  # 6 more reads, 10 s apart: a part past the start of its pictures upload decides within seconds


def other_parts(jobs, shard):
    """{part number: job} of the journeys parts other than `shard`. PURE."""
    out = {}
    for j in jobs:
        m = PART.match(str(j.get("name") or ""))
        if m and int(m.group(1)) != int(shard):
            out[int(m.group(1))] = j
    return out


def total(jobs):
    """How many parts there are, as their names say it ("journeys (1 of 4)"); 0 when no part is in the list. PURE."""
    return max((int(m.group(2)) for m in (PART.match(str(j.get("name") or "")) for j in jobs) if m), default=0)


def step(job, name):
    """The job's step called `name`, or None. PURE."""
    return next((s for s in job.get("steps") or [] if s.get("name") == name), None)


def part_state(jobs, shard, job_status, give_up=False):
    """("last" | "wait" | "not", traces). PURE.

    For each other part, first: its JOIN step started, or ended and was not skipped: "not" (it joins or joined the
    pictures), even when that part has ended. Then: a part that has ended counts as ended. A part that has not
    started its pictures upload: "not" (it ends later and joins the pictures itself). A part at its DECIDE step:
    the higher part number joins, so "not" when its number is higher; a lower one answers "not" and counts as
    ended, as does a part whose JOIN step was skipped. Any other part that has not ended: "wait" (it decides within
    seconds). A part that is not in the list: "not". "last": every other part has ended or counts as ended, or
    give_up is True and the state was "wait". traces is True only with "last", when this part's status is failure
    or another part or one of its steps failed.
    """
    others = other_parts(jobs, shard)
    if not others or len(others) < total(jobs) - 1:
        return "not", False
    state = "last"
    for n, j in others.items():
        join = step(j, JOIN)
        if join is not None and (join.get("status") == "in_progress" or (
                join.get("status") == "completed" and join.get("conclusion") != "skipped")):
            return "not", False  # it joins, or joined, the pictures
        if j.get("status") == "completed":
            continue
        up = step(j, UPLOAD)
        if up is None or up.get("status") not in ("in_progress", "completed"):
            return "not", False  # still testing: it ends later and joins the pictures itself
        decide = step(j, DECIDE)
        if decide is not None and decide.get("status") == "in_progress":
            if n > int(shard):
                return "not", False  # both at the decision step: the higher part number joins
            continue  # the lower part answers "not"
        if join is not None and join.get("status") == "completed":
            continue  # its join was skipped: it answered "not"
        state = "wait"  # between its upload and its decision: it decides within seconds
    if state == "wait" and not give_up:
        return "wait", False
    red = job_status == "failure" or any(
        j.get("conclusion") == "failure" or any(s.get("conclusion") == "failure" for s in j.get("steps") or [])
        for j in others.values())
    return "last", red


def gh_fetch(path):
    """One GitHub API GET with the job's own token (env GH_TOKEN); the parsed JSON."""
    req = urllib.request.Request("https://api.github.com/" + path, headers={
        "Authorization": "Bearer " + os.environ["GH_TOKEN"],
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    })
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)


def run_jobs(fetch, repo, run_id):
    """Every job of the run's latest attempt, in pages of 100 (at most 5 pages)."""
    jobs = []
    for page in range(1, 6):
        path = f"repos/{repo}/actions/runs/{run_id}/jobs?filter=latest&per_page=100&page={page}"
        got = fetch(path).get("jobs") or []
        jobs += got
        if len(got) < 100:
            break
    return jobs


def main(fetch=gh_fetch, sleep=time.sleep, env=None, out=print):
    env = os.environ if env is None else env
    shard = str(env.get("SHARD", "?"))
    last = traces = False
    try:
        status = env.get("JOB_STATUS", "")
        gave_up = False
        for poll in range(POLLS + 1):
            jobs = run_jobs(fetch, env["GITHUB_REPOSITORY"], env["GITHUB_RUN_ID"])
            state, traces = part_state(jobs, shard, status)
            if state != "wait":
                break
            if poll == POLLS:
                state, traces = part_state(jobs, shard, status, give_up=True)
                gave_up = True
                break
            sleep(POLL_SECONDS)
        last = state == "last"
        joins = "the pictures" + (" and the failure traces" if traces else "")
        found, of = len(other_parts(jobs, shard)), total(jobs)
        if last and gave_up:
            line = (f"part {shard} of {of} ends together with another part (still ending after "
                    f"{POLLS * POLL_SECONDS} s): it joins {joins}; when both join, one wins")
        elif last:
            line = f"part {shard} of {of} ends last: it joins {joins}"
        elif not found or found < of - 1:
            line = (f"part {shard} found {found} of the {max(of - 1, 1)} other journeys parts in the run's job list: nobody "
                    f"joins, the part downloads stay")
        else:
            line = f"part {shard} of {of} is not the last to end: the last part joins the pictures"
    except Exception as e:  # noqa: BLE001 pictures are never worth a red part: the part downloads stay
        last = traces = False
        line = f"part {shard} could not read the run's jobs ({str(e)[:160]}): the part downloads stay as they are"
    out("journeys_last: " + line)
    path = env.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"last={'true' if last else 'false'}\ntraces={'true' if traces else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
