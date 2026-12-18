# Design: machine-wait (F406 change 10)

## Context

Measured from GitHub run records on 17-18 Dec 2026 (planning helpers 2 to 4):

- 14 full build checks took a median 40.8 minutes from start to end; the longest single job took about 10 minutes.
  About 30 minutes of each check is waiting for a free machine.
- Phone test runs held 79% of the machine time; two whole phone runs alone take 18 of the 20 machines for 1 to 2
  hours. All 20 machines were busy in 127 of 237 minutes.
- The separate job "journeys-pictures" waited a median 5.4 minutes (up to 15.8) for a machine, then ran 30 seconds.
- A replay of 17 Dec on 40 machines: a check's median drops from 38.5 to 10.8 minutes. Without the pictures job, on
  20 machines: about 4 minutes saved per check.
- Phone driver deaths on 15 and 17 Dec missed the wrapper's retry: newer Maestro prints "Device server died ..."
  (run 50126116294, part u775 flow b, 17 Dec, before any step: "Device server died during 'deviceInfo' on
  emulator-5554 (1104ms since last byte): StatusRuntimeException: UNAVAILABLE"), not the exception's class name. The
  labeller called that line UNKNOWN, which held pushes.
- 4 fault numbers name different faults on different branches: each chat takes "highest number on my branch plus 1".
- iPhone share step (ios.yml, id share_r858, limit 32 minutes): 40 share steps since 18 Nov; 36 ended by themselves
  (median 25.3, p90 30.0, slowest 31.4 minutes); 3 hit the limit (runs 48612814960 on 10 Dec, 48859246382 on
  11 Dec, 50012009862 attempt 1 on 17 Dec). A step stopped by its limit never reaches its own clock-back
  lines: the Mac clock stays 1 day ahead for every later step, and GitHub records the step's end 24 hours late.
- GitHub Pro, paid by the owner (18 Dec 2026, "yeah I will pay"; "it should be used to its fullest"): 40 jobs at
  once, Macs stay 5. The repository stays public, so the minutes stay free.

Line numbers below are from the plan's copy of main (18 Dec 2026). The quoted text is the anchor: find each place
by its text.

## Decisions

### D1. The last journeys part joins the pictures

Options: A (built) the part that ends last joins the pictures itself; B keep the separate job (it waits a median 5.4
minutes for a machine); C join in the tell-robot job (it runs only for robot-started runs and also waits for a
machine). A removes the wait and keeps both download names.

Rules (journeys_last.part_state, design C1):
- The other parts are the run's jobs named exactly "journeys (<n> of 3)" with another n.
- Fewer than 2 other parts found: "not" (nobody joins; the 3 part downloads stay).
- Another part whose step "One set of UAT pictures (dashboard-uat-pictures)" (JOIN) has started, or has ended and
  was not skipped, joins or joined: "not", even when that part has ended (read first, so a part that joined and
  then ended is never joined again).
- Another part that has ended otherwise counts as ended.
- Another part has not ended and its step "Admin journeys - UAT pictures" has not started (status not in_progress
  or completed, or the step is not listed): "not" (that part ends later and joins).
- Another part is at its step "Is this the last journeys part?" (DECIDE, in_progress) at the same time: the higher
  part number joins. So "not" when that part's number is higher; a lower part answers "not" and counts as ended.
- Another part whose JOIN step ended skipped answered "not": it counts as ended.
- Any other part that has not ended (between the start of its pictures upload and its decision, or just decided):
  "wait" (it decides within seconds).
- Every other part has ended or counts as ended: "last".
- traces: only with "last", when this part's own status (JOB_STATUS) is failure or another part's job or any of its
  steps has the conclusion failure. This keeps the old rule "the traces join runs when a journeys part failed".
- On "wait" the step reads the job list again every 10 seconds, at most 6 more times; still "wait" after 60
  seconds: it joins anyway (give_up). The other part, when it reaches its decision, sees this part's JOIN and
  answers "not". Both join only when GitHub shows a step more than 60 seconds late; the second merge then finds no
  part downloads (the merged name has no "-<n>", so dashboard-uat-pictures-* does not match it) and fails quietly
  under continue-on-error. The download is complete because every part's pictures were uploaded before its own
  decision step.
- The job list: GET repos/{repo}/actions/runs/{run_id}/jobs?filter=latest&per_page=100&page=<n> with the job's own
  token (env GH_TOKEN), pages until a page holds fewer than 100 jobs, at most 5. The journeys job gets
  `permissions: {actions: read, contents: read}`; the merge action uses the runner's own artifact token.
- Any error (no network, no token, a bad answer): last=false, traces=false, one line, exit 0. The step also has
  continue-on-error and a 3-minute limit, so it can never turn a part red.
- A cancelled run joins nothing (`if: ${{ !cancelled() }}`, as the old job). A light push skips the whole journeys
  job, so it skips the joins too.

### D2. Phone driver deaths: the words and the one-try rule

- The wrapper's console words gain "Device server died" and "Failed to bind to address"; its report words gain
  "Device server died". The assertion words that stop a retry stay as they are.
- NO_RETRY parts (R-1069) change the phone, so a second run after a step could meet a changed phone. part_u731 and
  part_u775 each declare QA_ONE_TRY_PART as a local set to their own name, so the rule holds through upart and when
  a whole run's uat chain calls them straight (C4). In such a part the wrapper runs a dead flow again only when the
  flow took no step: no commands*.json under its --test-output-dir holds `"status" : "COMPLETED"` or `"WARNED"`. A
  call with no --test-output-dir has no proof, so it does not run again. Every other part keeps today's rule.
- The trade-off (critic find 7, decision 39): today the wrapper retries a driver death in every flow, the two
  one-try parts included, even after a step. Now a death after a step, or with no step record, is not retried in
  those two parts: a retry would repeat a phone-changing step on a changed phone (the reason for R-1069) and could
  give a false red or a false green. That red is labelled the cloud fault "Maestro's phone driver died or did not
  start", never an app bug. The 17 Dec death came before any step, so it is retried.
- Log words, one-try retry: "Maestro's phone driver died before the flow took a step (<file>); this one-try part runs
  the flow once more because nothing on the phone changed". One-try, no retry: "Maestro's phone driver died in
  one-try part <name> after the flow took a step, or with no step record to read (<file>); it is not run again".
  Other parts keep today's line.
- The labeller's driver rule gains "Device server died", so the 17 Dec line (run 50126116294) with no step record is
  the cloud fault "Maestro's phone driver died or did not start", never UNKNOWN. "Failed to bind" is already a cloud
  fault (the port rule).
- Family fix (the gap type is a repeat, so the stage changes): one test reads the wrapper's text and the labeller's
  driver rule and checks that both name DeviceServerDiedException, MaestroDriverStartupException and "Device server
  died". A new driver word added to one side only turns that test red.

### D3. Fault numbers never clash across branches

- Same fault: two rows share a run id, or have the same date and the same signature. An edited row (for example a
  lock filled in) is the same fault, never a clash.
- Next free number: 1 + the highest number in the rows read, on refs/remotes/origin/main and on every
  refs/remotes/origin/land/* ref. A ref without a readable log takes no numbers. `scan` uses it.
- `check` also prints id problems: a number used by 2 or more rows; a number main holds for another fault. Each line
  ends "run python3 scripts/ci/test_faults.py renumber". With --ref origin/main only the first kind can show.
- The push hook (prepush_fast.py): after the overdue-unknown hold found nothing, a push to land/ or main whose files
  include docs/qa/test-faults.jsonl is stopped while the pushed log has an id problem against main's log (main's
  rows are already read there). id_clash starts with unknown_hold's branch guard, so a push to any other branch goes
  on.
- Not a ci.yml step: CI's checkout of a land branch has no other branches, and a fetch there would also run inside
  the laptop's push hook. CI keeps the one-file unique test (R-928).
- `renumber` (worktree log against origin/main): a line byte-equal to a line of main's log is main's and keeps its
  number. Another row keeps its number unless main holds that number for another fault, or an earlier row of the file
  already holds it. New numbers start at the next free number and follow file order. For the first row that clashes
  with main on a number, the old number is rewritten in the log's lines that are not main's and, in every other file
  changed since the merge base with origin/main (working tree included), only in the lines this branch added. For two
  branch rows with one number (or a second row clashing with main on the same number), only the later row's own id
  changes; references stay, because they could mean the first row or this one, and the output says to fix them by
  hand. Every change and every rewritten line is printed; "nothing to renumber" when there is none. Commit messages
  keep old numbers (git history is not rewritten); the output says so.
- docs/LANDING.md gets the words for a rebase conflict in the fault log.

### D4. The iPhone share step: 45 minutes and the clock marker

- 45 minutes = 1.4 times the slowest finished run (31.4), rounded up (43.96 to 45). The job's own limit (330
  minutes) has room.
- The line that moves the Mac clock ahead also creates $RUNNER_TEMP/r858-clock-ahead; the step's own clock-back lines
  remove it. A new step right after the share step runs whenever the share step was not skipped (always(), so a
  stopped step still gets it), puts the clock back when the marker is there and removes the marker. It has
  continue-on-error and a 2-minute limit, so it never turns the run red.
- The share step's line is the only clock-ahead line in ios.yml; the test checks that every "-v+1d" line in ios.yml
  creates the marker, so a new one cannot skip it.

### D5. Limits for 40 jobs and 5 Macs

| Place | Before | After | Why |
|---|---|---|---|
| scripts/ci/phone_gate.py RERUN_RUNS | 3 | 6 | 6 of 40 is the share 3 of 20 had |
| scripts/ci/release_preflight.py docstring | "up to 3" | "up to phone_gate.RERUN_RUNS (6)" | names the source |
| scripts/ci/test_phone_gate.py pack test | default limit | k=3 passed in its 3 calls; new test for 6 | the old cases stay proven |
| scripts/ci/test_cloud_checks_guard_main.py | at most 9 machines | at most 11 | 18 for two phone runs + 2 checks of 11 = 40 |
| .github/workflows/exercise-clips.yml line 3 comment | "(up to 20 at once)" | max-parallel stays 20; the comment says why | half of GitHub Pro's 40, so build checks keep the rest (critic find 2) |
| scripts/ci/qa_shards.py comment | "a public repo runs 20 at once" | GitHub Pro 40, and why more shards would not help | shard 1 is the floor |
| .github/workflows/ios.yml comment (about line 51) | "the free plan runs 5 Macs at once" | "GitHub Pro also runs 5 Macs at once" | Macs stay 5 |
| docs/system-map/features.json F-server-602, F-server-613 | | name and entries | the next plan's impact scan |

Unchanged, with the reason: exercise-clips.yml max-parallel 20 (critic find 2, Cloud wait); the system map's
F-server-605 journey files ("up to 20 at once", "matrix capped at 20 at once": about clips, still true);
.github/workflows/fix-me.yml line 28 (it counts records, not machines); concurrency groups (one run per branch); the
iPhone Mac groups (5 Macs); dated history notes that say "20 jobs"
(docs/OWNER-INBOX.md lines 2538 and 2560, designs/R-963.md line 11, docs/CLAUDE-NOTES.md line 454, the system map's
_sources); the stale system-map row F-server-607 (out of scope). Not built (Mentor view): a phone-machine cap,
folding the database and payment checks into the quick check, more journeys parts, more phone shards.

### D6. The measurement

scripts/ci/machine_load.py <YYYY-MM-DD> reads through `gh api` (GETs only, writes nothing): the runs created that UTC
day, then each run's jobs (filter=all). It prints 3 lines (design C12). Before verify, the build chat runs it once
for the latest weekday (Monday to Friday, UTC) that has ended and writes its 3 lines to
openspec/changes/machine-wait/pro-gain.md. When that day's peak is 20 or less (a quiet day, or GitHub Pro not active
yet), pro-gain.md also says "The planning chat measures again on the first busy weekday." Verify and archive do not
wait. The build chat's final report gives the owner the words of task 8.8.

### D7. One branch, one code commit

Every part lands together on land/machine-wait in one code commit (tasks 0 to 6). The run-device-qa.sh change makes
the landing robot run the phone tests before landing, which also proves the one-try parts still pass once. The
paperwork after landing (verify.md, the card, pro-gain.md) goes straight to main as notes; the archive goes through
land/machine-wait-archive.

### D8. Change 8 follow-ups: the robot's own-file list

From change wait-guard's verify (17 Dec 2026), two suggestions the planning chat added to this change:
- No merge base: land.py state() hands the wait guard (owed_hold) the branch's own files from `git diff --name-only
  <merge-base> <head>`; with no merge base it hands None, and owed_hold keeps the old rule (every overdue lock holds
  the branch). This was proved only by reading the code; a test of its own now pins it.
- Renames: state()'s own-file list (about line 746) and phones_state()'s list (the phone planner, about line 494)
  use `git diff --name-only` with git's rename detection, so a renamed file shows only its new path and a renamed
  test or flow can miss the checks of its old place. Both get `--no-renames`: a rename then shows as the old path
  (deleted) and the new path (added), the form land.py already uses at about lines 681 and 724 (R-1076). The other
  `git diff --name-only` calls in land.py (main's changed files, cards, follow-ups) stay; task 7.3 records them.

## Cloud wait (plan-shows-cloud-wait)

Normal rule plan-shows-cloud-wait (owner yes, 18 Dec 2026, quality playbook section 1): a plan that adds, splits or
resizes cloud jobs says which machines it holds, for how long, and the expected wait at the account's limits:
40 jobs at once and 5 Macs (GitHub Pro).

Measured from run records, 17 Dec 22:28 to 18 Dec 02:25 UTC (237 minutes, on 20 machines):
- Phone test runs used 79% of the Linux machine-minutes (15.4 machines on average); the build check 19% (3.7). 20
  or more jobs ran in 127 of the 237 minutes.
- 14 full build checks of 11 jobs: start to end a median 40.8 minutes (24.2 to 48.7); their longest job a median
  10.2. The pictures job waited a median 5.4 minutes (up to 15.8) for a machine, then ran 30 seconds.
- Partial phone runs (runs 50162069896, 50134499480, 50203973213): at most 2 machines at once (the build, then
  device-qa), 55 to 124 minutes, 24 to 74 machine-minutes each. There are 2 phone profiles (default, owner).
- Exercise-clip batches (13 Nov, runs 43478713570 and 43471044057): 11 and 6 renders at once, each about 2.5
  minutes; a batch took 3.2 minutes.

Replay of the same window (first come, first served: scratchpad/c10work/sim.py on scratchpad/c10data/wide.json; a
model, the measurement of task 8.8 proves it):

| Machines | Build check | Check median (min) | Check p90 (min) | Whole phone run median (min) |
|---|---|---|---|---|
| 20 | as today | 30.7 | 39.0 | 62.0 (real runs: 114.4, 7 runs) |
| 20 | no pictures job | 27.5 | 33.5 | |
| 40 | as today | 10.8 | 11.3 | 53.6 (p90 73.8) |
| 40 | no pictures job, database and payment checks folded in (not built) | 10.3 | 11.0 | |

What this change holds, for how long, and the wait it adds:

| Part | Machines held | For how long | Wait at 40 jobs / 5 Macs |
|---|---|---|---|
| One build check | at most 9 at once today; the guard allows 11 | its longest job, a median 10.2 minutes | about 1 minute per check on a normal day (replay median 10.8 against the 10.2-minute longest job) |
| The pictures join | none extra: it runs inside the last journeys part (a decision step of seconds, at most 3 minutes, and the merge) | seconds | saves the old job's median 5.4 minutes (up to 15.8) |
| Phone re-runs at release time (RERUN_RUNS 6) | 1 machine per partial run once built (at most 2 at once); 2 profiles x 6 = 12; with two whole phone runs (18): 30 | 55 to 124 minutes each | 10 machines stay for build checks (one check uses at most 9); in the first minutes, when every partial run builds at once, up to 24 + 18 = 42 are wanted, so checks then wait a few minutes. Release time only (owner-started) |
| Exercise clips (stay 20) | 20 at once | a full batch of about 128 clips: about 7 rounds of 2.5 minutes = 16 minutes | none for build checks: they keep the other 20 |
| iPhone share step (45 minutes) | the same 1 Mac of 5 | at worst 13 Mac-minutes more, only in runs that hit the old 32-minute limit (3 of 40) | none for other Macs |
| The clock step | the same Mac | seconds (at most 2 minutes) | none |
| machine_load.py | no cloud machine (the laptop's gh reads) | once | none |

Expected wait on a normal day at 40 jobs: about 1 minute per build check. Was: about 30 minutes on 20 machines.

## Code

### C1. scripts/ci/journeys_last.py (new file, exactly this)

```python
#!/usr/bin/env python3
"""Is this the last of the 3 admin-journeys parts to end? (machine-wait, F406 change 10)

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

PART = re.compile(r"^journeys \((\d+) of 3\)$")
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
    seconds). Fewer than 2 other parts found: "not". "last": every other part has ended or counts as ended, or
    give_up is True and the state was "wait". traces is True only with "last", when this part's status is failure
    or another part or one of its steps failed.
    """
    others = other_parts(jobs, shard)
    if len(others) < 2:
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
        found = len(other_parts(jobs, shard))
        if last and gave_up:
            line = (f"part {shard} of 3 ends together with another part (still ending after "
                    f"{POLLS * POLL_SECONDS} s): it joins {joins}; when both join, one wins")
        elif last:
            line = f"part {shard} of 3 ends last: it joins {joins}"
        elif found < 2:
            line = (f"part {shard} of 3 found {found} of the 2 other journeys parts in the run's job list: nobody "
                    f"joins, the part downloads stay")
        else:
            line = f"part {shard} of 3 is not the last to end: the last part joins the pictures"
    except Exception as e:  # noqa: BLE001 pictures are never worth a red part: the part downloads stay
        last = traces = False
        line = f"part {shard} of 3 could not read the run's jobs ({str(e)[:160]}): the part downloads stay as they are"
    out("journeys_last: " + line)
    path = env.get("GITHUB_OUTPUT")
    if path:
        with open(path, "a", encoding="utf-8") as f:
            f.write(f"last={'true' if last else 'false'}\ntraces={'true' if traces else 'false'}\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
```

Tests: scripts/ci/test_journeys_last.py (new). It puts its own folder first on sys.path (as the other test files in
scripts/ci do) and runs `import journeys_last as jl`. One class PartState with a helper

```python
def job(n, status="completed", conclusion="success", upload="completed", step_conclusion="success",
        decide=None, join=None):
    """decide, join: None (the step is not listed) or its status; join "skipped" = ended and skipped."""
    steps = [{"name": "Admin journeys (phone, real forms)", "status": "completed", "conclusion": step_conclusion},
             {"name": "Admin journeys - UAT pictures", "status": upload, "conclusion": None}]
    if decide:
        steps.append({"name": "Is this the last journeys part?", "status": decide,
                      "conclusion": "success" if decide == "completed" else None})
    if join:
        steps.append({"name": "One set of UAT pictures (dashboard-uat-pictures)",
                      "status": "completed" if join == "skipped" else join,
                      "conclusion": {"skipped": "skipped", "completed": "success"}.get(join)})
    return {"name": f"journeys ({n} of 3)", "status": status,
            "conclusion": conclusion if status == "completed" else None, "steps": steps}
```

and these 15 tests (main gets env = {"SHARD": "3", "JOB_STATUS": "success", "GITHUB_REPOSITORY": "o/r",
"GITHUB_RUN_ID": "1", "GITHUB_OUTPUT": <a file in a temp folder>}, a fake fetch, a sleep that records its argument,
and out = a list's append):

| Test | Input | Expected |
|---|---|---|
| test_every_other_part_ended_means_last | [job(1), job(2), job(3, "in_progress")], shard 3, "success" | ("last", False) |
| test_a_part_still_testing_means_not | [job(1), job(2, "in_progress", upload="queued"), job(3, "in_progress")], shard 1; and the same with job 2's steps [] | ("not", False) both |
| test_a_part_past_its_upload_means_wait | [job(1), job(2, "in_progress", upload="in_progress"), job(3, "in_progress")], shard 3; then give_up=True | ("wait", False); then ("last", False) |
| test_fewer_than_two_other_parts_means_not | [job(1), job(3, "in_progress")], shard 3; and [] | ("not", False) both |
| test_other_jobs_are_ignored | the first test's jobs plus {"name": "panel", "status": "in_progress"} and {"name": "journeys-pictures", "status": "queued"} | ("last", False) |
| test_traces_only_after_a_failure | as the first test with job_status "failure"; then job(1, conclusion="failure") with "success"; then job(2, "in_progress", upload="in_progress", step_conclusion="failure") with give_up=True | ("last", True) each; all green gives ("last", False) |
| test_main_waits_then_joins | fetch answers {"jobs": [job(1), job(2, "in_progress", upload="completed"), job(3, "in_progress")]} first, then {"jobs": [job(1), job(2), job(3, "in_progress")]} | returns 0; sleeps [10]; output file "last=true\ntraces=false\n"; the line holds "ends last" |
| test_main_joins_after_60_seconds | fetch always answers the waiting list above | sleeps [10] * 6; output file "last=true\ntraces=false\n"; the line holds "when both join, one wins" |
| test_main_never_fails | fetch raises RuntimeError("boom") | returns 0; output file "last=false\ntraces=false\n"; the line holds "could not read the run's jobs" |
| test_main_reads_every_page | page 1 answers 100 jobs {"name": "x"}, page 2 answers [job(1), job(2)] (fetch reads "page=<n>" from the path) | output file "last=true\ntraces=false\n" |
| test_main_not_last | fetch answers [job(1), job(2, "in_progress", upload="queued"), job(3, "in_progress")] | output file "last=false\ntraces=false\n"; the line holds "is not the last to end" |
| test_both_at_the_decision_step_the_higher_part_joins | [job(1), job(2, "in_progress", decide="in_progress"), job(3, "in_progress", decide="in_progress")], shard 2; then the same list with shard 3 | ("not", False); then ("last", False) |
| test_a_part_whose_join_was_skipped_counts_as_ended | [job(1), job(2, "in_progress", decide="completed", join="skipped"), job(3, "in_progress")], shard 3 | ("last", False) |
| test_a_joining_part_means_not | [job(1), job(2, "in_progress", decide="completed", join="in_progress"), job(3, "in_progress")], shard 3; then job 2 = job(2, decide="completed", join="completed") (ended after joining) | ("not", False) both |
| test_a_part_that_just_decided_means_wait | [job(1), job(2, "in_progress", decide="completed"), job(3, "in_progress")], shard 3 | ("wait", False) |

### C2. .github/workflows/ci.yml (5 edits)

1. In the journeys job, right after the line `    name: journeys (${{ matrix.shard }} of 3)`, add:

```yaml
    permissions:
      actions: read  # machine-wait: journeys_last.py reads the run's job list
      contents: read
```

2. Right after the last line of the step "Admin journeys - UAT pictures" (the last step of the journeys job, about
line 692), add this block. Its two `with:` blocks are the old journeys-pictures job's, unchanged; when the old job's
`with:` lines differ from the ones shown here, copy the old job's lines.

```yaml
      # machine-wait (F406 change 10): the part that ends last joins the 3 parts' pictures (and, after a failure,
      # traces) into one download each, under the names the specs and people use: dashboard-uat-pictures and
      # admin-journeys-traces. The separate pictures job waited a median 5.4 min for a machine to run 30 s. Not a
      # check: a failed join leaves the part downloads in place. Each trace part keeps its own folder (its
      # results.json would clash). When two parts decide at once, the higher part number joins.
      - name: Is this the last journeys part?
        id: last
        if: ${{ !cancelled() }}
        continue-on-error: true
        timeout-minutes: 3
        env:
          GH_TOKEN: ${{ github.token }}
          SHARD: ${{ matrix.shard }}
          JOB_STATUS: ${{ job.status }}
        run: python3 scripts/ci/journeys_last.py
      - name: One set of UAT pictures (dashboard-uat-pictures)
        if: ${{ !cancelled() && steps.last.outputs.last == 'true' }}
        continue-on-error: true
        uses: actions/upload-artifact/merge@v4
        with:
          name: dashboard-uat-pictures
          pattern: dashboard-uat-pictures-*
          retention-days: 7
          include-hidden-files: true
          delete-merged: true
      - name: One set of failure traces (admin-journeys-traces)
        if: ${{ !cancelled() && steps.last.outputs.traces == 'true' }}
        continue-on-error: true
        uses: actions/upload-artifact/merge@v4
        with:
          name: admin-journeys-traces
          pattern: admin-journeys-traces-*
          retention-days: 3
          include-hidden-files: true
          separate-directories: true
          delete-merged: true
```

3. Delete the 3 comment lines that start with `  # F406 part 3: the 3 parts' pictures (and, after a failure,
traces) become one download each` and the whole job `  journeys-pictures:` (every line up to the next line that
starts with exactly 2 spaces and then a character that is not a space: the next job or its comment).

4. In the tell-robot job's needs line, replace `journeys, journeys-pictures, database` with `journeys, database`.

5. Right after the line `          python3 -m unittest discover -s scripts/ci -p 'test_cloud_checks_guard_main.py'`
(the step "Build-check scope guard (R-887)", about line 356), add the 2 lines:

```yaml
          python3 -m unittest discover -s scripts/ci -p 'test_journeys_last.py'
          python3 -m unittest discover -s scripts/ci -p 'test_machine_load.py'
```

### C3. scripts/ci/test_cloud_checks_guard_main.py

1. In test_downloads_keep_their_names: replace the line
`        merged = {s.get("name"): s for s in self.jobs["journeys-pictures"]["steps"]}` with
`        merged = self.steps("journeys")  # machine-wait: the last journeys part joins them`, and replace its last line
`        self.assertTrue(self.jobs["journeys-pictures"]["if"].startswith("${{ !cancelled()"), "a cancelled run stops")`
with:

```python
        for name in ("Is this the last journeys part?", "One set of UAT pictures (dashboard-uat-pictures)",
                     "One set of failure traces (admin-journeys-traces)"):
            self.assertTrue(merged[name]["if"].startswith("${{ !cancelled()"), f"a cancelled run stops: {name}")
```

2. Right after test_downloads_keep_their_names add:

```python
    def test_the_last_journeys_part_joins_the_pictures(self):
        # machine-wait (F406 change 10): the separate pictures job waited a median 5.4 min for a machine to run 30 s
        self.assertNotIn("journeys-pictures", self.jobs)
        job = self.jobs["journeys"]
        self.assertEqual(job.get("permissions"), {"actions": "read", "contents": "read"})
        order = ["Admin journeys - traces of a failure", "Admin journeys - UAT pictures",
                 "Is this the last journeys part?", "One set of UAT pictures (dashboard-uat-pictures)",
                 "One set of failure traces (admin-journeys-traces)"]
        self.assertEqual([s.get("name") for s in job["steps"] if s.get("name") in order], order)
        st = self.steps("journeys")
        last = st["Is this the last journeys part?"]
        self.assertEqual(last.get("id"), "last")
        self.assertIs(last.get("continue-on-error"), True)
        self.assertEqual(last.get("timeout-minutes"), 3)
        self.assertIn("scripts/ci/journeys_last.py", last["run"])
        self.assertIn("steps.last.outputs.last == 'true'", st[order[3]]["if"])
        self.assertIn("steps.last.outputs.traces == 'true'", st[order[4]]["if"])
        for name in order[3:]:
            self.assertIs(st[name].get("continue-on-error"), True, name)
            self.assertEqual(st[name]["uses"], "actions/upload-artifact/merge@v4", name)
        self.assertNotIn("journeys-pictures", self.jobs["tell-robot"]["needs"])
        import journeys_last as jl  # machine-wait: journeys_last.py finds the other parts' steps by these names
        self.assertEqual([jl.UPLOAD, jl.DECIDE, jl.JOIN], order[1:4])
```

3. The test test_one_run_uses_at_most_9_machines_at_once becomes:

```python
    def test_one_run_uses_at_most_11_machines_at_once(self):
        # GitHub Pro runs 40 jobs at once (18 Dec 2026): two whole phone runs take 18, so two build checks side by
        # side fit at 11 each.
        small = ("scope", "inherit")  # seconds long, before or after the others
```

and its last line `        self.assertLessEqual(n, 9, n)` becomes `        self.assertLessEqual(n, 11, n)`. Its other lines
(the R-1077 comment, `small += ("tell-robot",)`, the count) stay.

### C4. apps/mobile/qa/run-device-qa.sh (3 edits)

Block 1, in the function maestro() (about lines 144 to 152). Old text, exactly:

```bash
  if [ "$rc" -ne 0 ] \
     && { grep -q "DeviceServerDiedException\|MaestroDriverStartupException" "$said" 2>/dev/null \
          || { [ -n "$out" ] && grep -q "DeviceServerDiedException" "$out" 2>/dev/null; }; } \
     && ! grep -q "Assertion is false\|Element not found\|No visible element" "$said" 2>/dev/null \
     && ! { [ -n "$out" ] && grep -q "Assertion is false\|Element not found" "$out" 2>/dev/null; }; then
    log "Maestro's phone driver died or did not start before the flow ran ($(basename "${out:-maestro}")); freeing it and running the part once more"
    free_maestro
    command maestro "$@"; rc=$?
  fi
```

New text:

```bash
  # machine-wait (F406 change 10): newer Maestro says "Device server died" (run 50126116294, 17 Dec 2026), and
  # "Failed to bind to address" is a busy driver port; both are driver deaths. part_u731 and part_u775 (R-1069: they
  # never run twice) declare QA_ONE_TRY_PART as a local, so in them the flow runs again only when it took no step:
  # no commands*.json under --test-output-dir holds a COMPLETED or WARNED step. A call with no --test-output-dir
  # there has no proof, so it does not run again.
  if [ "$rc" -ne 0 ] \
     && { grep -q "DeviceServerDiedException\|MaestroDriverStartupException\|Device server died\|Failed to bind to address" "$said" 2>/dev/null \
          || { [ -n "$out" ] && grep -q "DeviceServerDiedException\|Device server died" "$out" 2>/dev/null; }; } \
     && ! grep -q "Assertion is false\|Element not found\|No visible element" "$said" 2>/dev/null \
     && ! { [ -n "$out" ] && grep -q "Assertion is false\|Element not found" "$out" 2>/dev/null; }; then
    if [ -n "${QA_ONE_TRY_PART:-}" ] \
       && { [ -z "$tod" ] || grep -rqsE '"status" *: *"(COMPLETED|WARNED)"' --include='commands*.json' "$tod"; }; then
      log "Maestro's phone driver died in one-try part $QA_ONE_TRY_PART after the flow took a step, or with no step record to read ($(basename "${out:-maestro}")); it is not run again"
    else
      if [ -n "${QA_ONE_TRY_PART:-}" ]; then
        log "Maestro's phone driver died before the flow took a step ($(basename "${out:-maestro}")); this one-try part runs the flow once more because nothing on the phone changed"
      else
        log "Maestro's phone driver died or did not start before the flow ran ($(basename "${out:-maestro}")); freeing it and running the part once more"
      fi
      free_maestro
      command maestro "$@"; rc=$?
    fi
  fi
```

Edits 2 and 3 (bash locals are seen by the functions a part calls, maestro() included, and end with the part, so
the rule holds through upart and in a whole run's uat chain; never edit the chain lines `  part_u731` and
`  part_u775`: scripts/ci/qa_shards.py reads them with `^\s*part_(u\w+)\s*$`):
- the line right after `part_u775() {`: `  local rc=0` becomes
  `  local rc=0 QA_ONE_TRY_PART=u775  # machine-wait: maestro() reads it (one-try rule, R-1069)`
- the line right after `part_u731() {`: `  local rc=0 auto t0 h0 off i c1 c2 f` becomes
  `  local rc=0 auto t0 h0 off i c1 c2 f QA_ONE_TRY_PART=u731  # machine-wait: maestro() reads it (one-try rule, R-1069)`

After the 3 edits `grep -c "QA_ONE_TRY_PART" apps/mobile/qa/run-device-qa.sh` prints 6 and
`grep -cx "  part_u731\|  part_u775" apps/mobile/qa/run-device-qa.sh` prints 2.

### C5. scripts/ci/qa_label.py (1 line, about line 91, the driver rule)

Old: `     r"iOS driver not ready in time|DeviceServerDiedException|MaestroDriverStartupException|"`

New: `     r"iOS driver not ready in time|DeviceServerDiedException|Device server died|MaestroDriverStartupException|"`

### C6. scripts/ci/test_qa_label.py (4 groups of tests)

Add `import re` and `import subprocess` to the imports (alphabetical, next to the others).

1. In class CloudMachine, right after test_port_refused:

```python
    def test_device_server_died_17_dec_is_a_cloud_fault(self):
        # machine-wait (F406 change 10): run 50126116294 (part u775 flow b, 17 Dec 2026): newer Maestro names the
        # driver death in words, before any step ran
        log = ("Device server died during 'deviceInfo' on emulator-5554 (1104ms since last byte): "
               "StatusRuntimeException: UNAVAILABLE\n##[error]Process completed with exit code 1.\n")
        got = qa_label.label_log(log)
        self.assertEqual(got["label"], qa_label.CLOUD)
        self.assertIn("Maestro's phone driver died or did not start", got["why"])
```

2. In class RetryList, after its existing test:

```python
    def test_every_driver_death_word_is_in_the_runner_and_the_labeller(self):
        # machine-wait (F406 change 10), family fix: a driver word added to one side only turns this red
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        i = text.index("\nmaestro() {")
        wrapper = text[i:text.index("\n}\n", i)]
        rule = dict(qa_label.CLOUD_RULES)["Maestro's phone driver died or did not start"]
        for word in ("DeviceServerDiedException", "MaestroDriverStartupException", "Device server died"):
            self.assertIn(word, wrapper, word)
            self.assertTrue(re.search(rule, word), word)

    def test_every_no_retry_part_names_itself(self):
        # machine-wait (F406 change 10): the uat chain calls these parts straight, not through upart, so each part
        # declares QA_ONE_TRY_PART on its own first `local` line; maestro() reads it
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        no_retry = qa_label.script_no_retry(text)
        self.assertTrue(no_retry)
        for p in no_retry:
            i = text.index(f"\npart_{p}() {{\n")
            first_local = next(ln for ln in text[i + 1:].splitlines()[1:] if ln.strip().startswith("local "))
            self.assertIn(f"QA_ONE_TRY_PART={p}", first_local, p)
```

3. A new class right after class RetryList:

```python
class MaestroWrapperRetries(unittest.TestCase):
    """machine-wait (F406 change 10): maestro() from run-device-qa.sh, run by bash with a fake maestro that fails."""
    DIED = ("Device server died during 'deviceInfo' on emulator-5554 (1104ms since last byte): "
            "StatusRuntimeException: UNAVAILABLE")  # run 50126116294, 17 Dec 2026

    def wrapper(self, said, one_try="", step=False, tod=True):
        """(calls of the fake maestro, everything the script printed)."""
        bash = shutil.which("bash")
        if not bash:
            self.skipTest("no bash on this machine (CI has it)")
        t = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, t, True)
        text = open(os.path.join(QA, "run-device-qa.sh"), encoding="utf-8").read()
        i = text.index("\nmaestro() {")
        fn = text[i + 1:text.index("\n}\n", i) + 2]
        os.makedirs(os.path.join(t, "bin"))
        os.makedirs(os.path.join(t, "tod"))
        files = {"said.txt": said + "\n",
                 os.path.join("bin", "maestro"): '#!/bin/bash\necho call >> "$PWD/calls"\ncat "$PWD/said.txt"\nexit 1\n'}
        if step:
            files[os.path.join("tod", "commands-flow.json")] = '{"metadata": {"status" : "COMPLETED"}}\n'
        call = 'maestro test --test-output-dir "$PWD/tod" "$PWD/flow.yaml"' if tod else 'maestro test "$PWD/flow.yaml"'
        files["run.sh"] = "\n".join([
            'log() { echo "LOG: $*"; }', "exact_on() { :; }", "free_maestro() { echo FREED; }",
            "qa_why() { WHY_START=0; }", "RESETS=0", 'OUT="$PWD/out"', 'PATH="$PWD/bin:$PATH"', fn, call, ""])
        for name, body in files.items():
            with open(os.path.join(t, name), "w", encoding="utf-8", newline="\n") as f:
                f.write(body)
        os.chmod(os.path.join(t, "bin", "maestro"), 0o755)
        r = subprocess.run([bash, "run.sh"], cwd=t, capture_output=True, text=True, timeout=60,
                           env=dict(os.environ, QA_ONE_TRY_PART=one_try))
        calls = os.path.join(t, "calls")
        n = len(open(calls, encoding="utf-8").read().splitlines()) if os.path.exists(calls) else 0
        return n, r.stdout + r.stderr

    def test_device_server_died_is_retried(self):
        n, said = self.wrapper(self.DIED)
        self.assertEqual(n, 2, said)
        self.assertIn("FREED", said)
        self.assertIn("freeing it and running the part once more", said)

    def test_failed_to_bind_is_retried(self):
        n, said = self.wrapper("Failed to bind to address 127.0.0.1:7001")
        self.assertEqual(n, 2, said)
        self.assertIn("FREED", said)

    def test_one_try_part_after_a_step_is_not_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12", step=True)
        self.assertEqual(n, 1, said)
        self.assertIn("it is not run again", said)
        self.assertNotIn("FREED", said)

    def test_one_try_part_before_any_step_is_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12")
        self.assertEqual(n, 2, said)
        self.assertIn("this one-try part runs the flow once more because nothing on the phone changed", said)

    def test_one_try_part_with_no_record_is_not_retried(self):
        n, said = self.wrapper(self.DIED, one_try="u12", tod=False)
        self.assertEqual(n, 1, said)
        self.assertIn("with no step record to read", said)

    def test_a_real_failed_step_is_never_retried(self):
        n, said = self.wrapper('Assertion is false: "Done" is visible\nDeviceServerDiedException')
        self.assertEqual(n, 1, said)
        self.assertNotIn("FREED", said)
```

(cwd and $PWD, not absolute paths: a Windows path's "C:" would break PATH in Git Bash; shutil.which avoids
Windows' System32 bash.) Red before the code: 8 FAIL (all new tests but test_a_real_failed_step_is_never_retried).

### C7. scripts/ci/test_faults.py

Imports: when the top of the file has no `import re` or no `import subprocess` line, add the missing one next to the
other imports. Then add this block right before the line `def scan_lines(since, rows):`:

```python
# machine-wait (F406 change 10): fault numbers never clash across branches. Each chat took "the highest number on
# my branch plus 1", so 4 numbers named different faults on different branches (18 Dec 2026).
RENUMBER = "run python3 scripts/ci/test_faults.py renumber"
TF_REF = r"(?<![A-Za-z0-9])TF-{}(?!\d)"


def git_out(root, *args):
    """stdout of one git command run in `root` (raises on failure)."""
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8",
                          check=True).stdout


def tf_number(rid):
    """The number in "TF-<n>", or None. PURE."""
    m = re.fullmatch(r"TF-(\d+)", str(rid or ""))
    return int(m.group(1)) if m else None


def same_fault(a, b):
    """True when two rows are one fault: they share a run id, or have the same date and signature. PURE."""
    if set(a.get("runs") or []) & set(b.get("runs") or []):
        return True
    return a.get("date") == b.get("date") and a.get("signature") == b.get("signature")


def next_number(*row_lists):
    """1 + the highest TF number in any of the row lists (1 when there is none). PURE."""
    nums = [tf_number(r.get("id")) for rows in row_lists for r in rows]
    return 1 + max([n for n in nums if n is not None] or [0])


def id_problems(rows, main_rows):
    """Lines for clashing fault numbers: a number on 2+ rows, or one main holds for another fault. PURE."""
    out, count = [], {}
    for r in rows:
        count[r.get("id")] = count.get(r.get("id"), 0) + 1
    for rid in sorted((k for k, n in count.items() if n > 1), key=str):
        out.append(f"{rid} is used by {count[rid]} rows in the fault log: {RENUMBER}")
    main_by_id = {m.get("id"): m for m in main_rows}
    named = set()
    for r in rows:
        rid, m = r.get("id"), main_by_id.get(r.get("id"))
        if m is not None and not same_fault(r, m) and rid not in named:
            named.add(rid)
            out.append(f"{rid} on this branch is another fault than {rid} on main "
                       f"({str(m.get('signature', ''))[:80]}): {RENUMBER}")
    return out


def rows_at(ref, root=ROOT):
    """The fault log's rows at a git ref; [] when the ref has no readable log."""
    try:
        return load(git_out(root, "show", f"{ref}:{LOG_PATH}"))
    except Exception:  # noqa: BLE001 a branch without a readable log takes no numbers
        return []


def land_refs(root=ROOT):
    """Every refs/remotes/origin/land/* ref; [] when git cannot list them."""
    try:
        return git_out(root, "for-each-ref", "--format=%(refname)", "refs/remotes/origin/land/").split()
    except Exception:  # noqa: BLE001
        return []


def taken_rows(root=ROOT):
    """The rows on origin/main and on every origin/land/* branch: their numbers are taken."""
    out = rows_at("refs/remotes/origin/main", root)
    for ref in land_refs(root):
        out += rows_at(ref, root)
    return out


def rewrite_added_lines(root, pairs, out=print):
    """Rewrite each (old, new) number in the lines this branch added to its other changed files. Returns the count."""
    if not pairs:
        return 0
    base = git_out(root, "merge-base", "HEAD", "refs/remotes/origin/main").strip()
    done = 0
    for name in git_out(root, "diff", "--name-only", base).splitlines():
        full = os.path.join(root, name)
        if not name or name == LOG_PATH or not os.path.isfile(full):
            continue
        added = set()
        for h in re.finditer(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@", git_out(root, "diff", "-U0", base, "--", name),
                             re.M):
            start = int(h.group(1))
            added.update(range(start, start + int(h.group(2) or 1)))
        if not added:
            continue
        try:
            with open(full, encoding="utf-8", newline="") as f:
                text = f.read().splitlines(keepends=True)
        except UnicodeDecodeError:
            continue
        changed = False
        for k in sorted(added):
            if k - 1 >= len(text):
                continue
            line = text[k - 1]
            for old, new in pairs:
                line = re.sub(TF_REF.format(re.escape(old[3:])), new, line)
            if line != text[k - 1]:
                out(f"  rewrote {name} line {k}: {text[k - 1].strip()[:80]}")
                text[k - 1] = line
                changed = True
                done += 1
        if changed:
            with open(full, "w", encoding="utf-8", newline="") as f:
                f.write("".join(text))
    return done


def renumber(root=ROOT, out=print):
    """Give each fault row whose number clashes a new number (machine-wait). Returns how many rows changed; -1 when
    the log has a line that is not a row (nothing is written then). The rules are in design D3."""
    path = os.path.join(root, LOG_PATH)
    with open(path, encoding="utf-8", newline="") as f:
        lines = f.read().splitlines(keepends=True)
    rows = []
    for i, line in enumerate(lines, 1):
        if not line.strip():
            rows.append(None)
            continue
        try:
            rows.append(json.loads(line))
        except ValueError:
            out(f"line {i} of {LOG_PATH} is not a fault row (a merge marker?): fix the file first; nothing was changed")
            return -1
    main_text = git_out(root, "show", f"refs/remotes/origin/main:{LOG_PATH}")
    main_lines = {x.rstrip("\r\n") for x in main_text.splitlines() if x.strip()}
    main_rows = load(main_text)
    main_by_id = {m.get("id"): m for m in main_rows}
    is_main = [r is not None and lines[i].rstrip("\r\n") in main_lines for i, r in enumerate(rows)]
    held = {r.get("id") for i, r in enumerate(rows) if is_main[i]}
    nxt = next_number([r for r in rows if r], main_rows, taken_rows(root))
    changes, rewritten = [], set()  # (old, new, line index, rewrite references)
    for i, r in enumerate(rows):
        if r is None or is_main[i]:
            continue
        rid, m = r.get("id"), main_by_id.get(r.get("id"))
        if m is not None and not same_fault(r, m):
            changes.append((rid, f"TF-{nxt:03d}", i, rid not in rewritten))
            rewritten.add(rid)
            nxt += 1
        elif rid in held:
            if m is not None:
                out(f"{rid}: this branch's line and main's line are one fault; keep one of the two lines by hand")
                continue
            changes.append((rid, f"TF-{nxt:03d}", i, False))
            nxt += 1
        else:
            held.add(rid)
    if not changes:
        out("nothing to renumber")
        return 0
    for old, new, i, refs in sorted(changes, key=lambda c: c[3]):  # own-number changes first, then rewrites
        sig = str(rows[i].get("signature", ""))[:60]
        if refs:
            for j, line in enumerate(lines):
                if rows[j] is not None and not is_main[j]:
                    fixed = re.sub(TF_REF.format(re.escape(old[3:])), new, line)
                    if fixed != line and j != i:
                        out(f"  rewrote {LOG_PATH} line {j + 1}")
                    lines[j] = fixed
            out(f"renumbered {old} -> {new} ({sig}): main holds {old} for another fault")
        else:
            lines[i] = re.sub(r'("id"\s*:\s*")' + re.escape(old) + '"', lambda mm: mm.group(1) + new + '"', lines[i],
                              count=1)
            out(f"renumbered {old} -> {new} ({sig}); references to {old} were not changed: they could mean the "
                f"first {old} row or this one, so fix them by hand")
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write("".join(lines))
    rewrite_added_lines(root, [(o, n) for o, n, _, refs in changes if refs], out)
    out("Commit messages that name an old number keep it: git history is not rewritten. Now commit and push.")
    return len(changes)
```

Edits to existing code in the same file:
- `def scan_lines(since, rows):` becomes `def scan_lines(since, rows, taken=()):`.
- In scan_lines, the line
  `    nxt = 1 + max([int(r["id"][3:]) for r in rows if str(r.get("id", "")).startswith("TF-")] or [0])` becomes
  `    nxt = next_number(rows, taken)  # machine-wait: numbers on main and on every land/ branch are taken too`.
- Every call of scan_lines outside the test files (`git grep -n "scan_lines(" -- scripts ':!scripts/ci/test_*'`)
  gets a third argument: `taken_rows()` inside test_faults.py, `<alias>.taken_rows()` in another module (the alias
  that module already uses for test_faults).
- In main(), the choices list `["scan", "report", "check", "overdue", "weekly", "minutes"]` gains `"renumber"`.
- In main(), right before the line `    if a.cmd == "check":` add:

```python
    if a.cmd == "renumber":  # machine-wait: fault numbers that clash with main's get new ones
        try:
            n = renumber()
        except subprocess.CalledProcessError as e:
            print(f"renumber could not run git ({' '.join(str(x) for x in e.cmd[:3])}): run git fetch origin, then "
                  f"try again")
            return 1
        return 1 if n < 0 else 0
```

- In the check block, right after the line `        bad += [("lock", p) for p in lock_commit_problems(rows)]` add:

```python
        main_rows = rows if a.ref == "origin/main" else rows_at("refs/remotes/origin/main")
        bad += [("id", p) for p in id_problems(rows, main_rows)]  # machine-wait: numbers that clash
```

### C8. scripts/ci/prepush_fast.py

Right after the end of the function unknown_hold (about line 175; before the next top-level `def`) add:

```python
def id_clash(ref, main_rows, pushed_rows, files):
    """None, or the refusal line when a push to land/ or main changes the fault log and its numbers clash with
    main's (machine-wait). PURE."""
    import land
    import test_faults as tf
    branch = ref[len("refs/heads/"):] if ref.startswith("refs/heads/") else ref
    if not (to_main(ref) or branch.startswith(land.LAND_PREFIX)) or FAULT_LOG not in files:
        return None
    probs = tf.id_problems(pushed_rows, main_rows)
    if not probs:
        return None
    return (f"prepush_fast: the push of {ref} is stopped: the fault log's numbers clash with main's.\n  "
            + "\n  ".join(probs))
```

At the call site (about line 512), right after the line
`        hold = unknown_hold(ref, main_rows, files, git("log", "-1", "--format=%B", sha), today)` add:

```python
        if not hold and FAULT_LOG in files:  # machine-wait: a number main holds for another fault stops the push
            hold = id_clash(ref, main_rows, tf.load(git("show", f"{sha}:{FAULT_LOG}")), files)
```

### C9. Tests for C7 and C8

scripts/ci/test_test_faults.py, a new class FaultIds at the end of the file (before `if __name__ == "__main__":`
when the file has it). It uses the module alias the file already uses for test_faults. Rows:

```python
A = {"id": "TF-123", "date": "2026-12-15", "workflow": "ci.yml", "signature": "main fault A", "runs": [1],
     "verdict": "WRONG_TEST", "what": "a", "lock": "owed:R-1"}
B = dict(A, date="2026-12-17", signature="branch fault B", runs=[2], what="b", lock="owed:R-2")
C = dict(A, id="TF-124", date="2026-12-16", signature="land fault C", runs=[3])
```

A temp git repo per test (tempfile.mkdtemp, removed by addCleanup; `git init -q`; `git config user.email
t@example.com`; `git config user.name t`; `git config core.autocrlf false`); files are written with newline="" and
the log is `"".join(json.dumps(r) + "\n" for r in rows)` at the module's LOG_PATH. "main" = commit the log [A] and
docs/main.md "main: TF-123 is fault A\n", then `git update-ref refs/remotes/origin/main HEAD`. "land" = from main,
`git checkout -q -b other`, commit the log [A, C], `git update-ref refs/remotes/origin/land/other HEAD`. "mine" =
`git checkout -q -b mine <main's commit>`.

| Test | Setup | Expected |
|---|---|---|
| test_id_problems_names_each_clash | no repo: id_problems([A, B], [A]); id_problems([B], [A]); id_problems([dict(A, lock="abc1234")], [A]); id_problems([dict(B, runs=[9], date=A["date"], signature=A["signature"])], [A]) | first: a line "TF-123 is used by 2 rows in the fault log: run python3 scripts/ci/test_faults.py renumber" and a line starting "TF-123 on this branch is another fault than TF-123 on main (main fault A)"; second: only the second kind; third and fourth: [] |
| test_next_number_reads_every_list | no repo: next_number([{"id": "TF-009"}], [A], [C, {"id": "x"}]); next_number() | 125; 1 |
| test_taken_rows_reads_main_and_land_branches | main, land | {r["id"] for r in taken_rows(root=...)} == {"TF-123", "TF-124"} |
| test_renumber_after_a_rebase | main, land, mine: log [A, B], docs/mine.md "B is TF-123\n", commit | renumber returns 1; the log's ids are ["TF-123", "TF-125"] and row 2's signature is "branch fault B"; docs/mine.md is "B is TF-125\n"; docs/main.md is unchanged; an output line holds "renumbered TF-123 -> TF-125"; a second renumber returns 0 and prints only "nothing to renumber" |
| test_an_edited_main_row_is_not_renumbered | main, mine: log [dict(A, lock="abc1234")], commit | renumber returns 0, prints "nothing to renumber"; the log is unchanged |
| test_two_branch_rows_with_one_number | main, mine: log [A, dict(B, id="TF-130"), dict(C, id="TF-130")], docs/mine.md "see TF-130\n", commit | renumber returns 1; the ids are ["TF-123", "TF-130", "TF-131"]; docs/mine.md is unchanged; an output line holds "were not changed" |
| test_renumber_stops_on_a_merge_marker | main, mine: the log text "<<<<<<< HEAD\n" + main's log | renumber returns -1; an output line holds "is not a fault row"; the file is unchanged |

scripts/ci/test_prepush_fast.py, a new class IdClashesStopPushes right after class UnexplainedRedsStopPushes, with
the same module alias (pf):

```python
class IdClashesStopPushes(unittest.TestCase):
    """machine-wait (F406 change 10): a pushed fault log that reuses a number main holds for another fault stops."""
    MAIN = [{"id": "TF-123", "date": "2026-12-15", "signature": "main fault A", "runs": [1]}]
    B = {"id": "TF-123", "date": "2026-12-17", "signature": "branch fault B", "runs": [2]}

    def hold(self, pushed, files=("docs/qa/test-faults.jsonl",)):
        return pf.id_clash("refs/heads/land/x", self.MAIN, pushed, list(files))

    def test_a_rebased_log_with_main_s_number_twice_stops(self):
        h = self.hold(self.MAIN + [self.B])
        self.assertIn("the fault log's numbers clash with main's", h)
        self.assertIn("TF-123 is used by 2 rows", h)
        self.assertIn("run python3 scripts/ci/test_faults.py renumber", h)

    def test_an_unrebased_row_with_main_s_number_stops(self):
        self.assertIn("TF-123 on this branch is another fault than TF-123 on main", self.hold([self.B]))

    def test_an_edited_main_row_passes(self):
        self.assertIsNone(self.hold([dict(self.MAIN[0], lock="abc1234")]))

    def test_a_new_number_passes(self):
        self.assertIsNone(self.hold(self.MAIN + [dict(self.B, id="TF-124")]))

    def test_a_push_that_does_not_change_the_log_passes(self):
        self.assertIsNone(self.hold([self.B], files=("README.md",)))

    def test_a_push_to_a_plan_branch_passes(self):
        self.assertIsNone(pf.id_clash("refs/heads/plan/x", self.MAIN, [self.B], ["docs/qa/test-faults.jsonl"]))
```

### C10. .github/workflows/ios.yml and scripts/ci/test_ios_flow_lint.py

ios.yml, in the step "Share picture on iPhone (Maestro, R-858)" (id share_r858, about lines 1134 to 1188):
1. `        timeout-minutes: 32` becomes `        timeout-minutes: 45`.
2. The line `            sudo date -u "$(date -u -v+1d +%m%d%H%M%Y.%S)"` (about line 1151) becomes
   `            sudo date -u "$(date -u -v+1d +%m%d%H%M%Y.%S)" && touch "$RUNNER_TEMP/r858-clock-ahead"`.
3. Right after the line `            sudo systemsetup -setusingnetworktime on >/dev/null 2>&1` that follows the
   `-v-1d` line (about line 1180), add `            rm -f "$RUNNER_TEMP/r858-clock-ahead"`.
4. Right after the share step's last line (before the next `      - name:` line), add:

```yaml
      - name: Put the Mac clock back after the share step (R-858)
        if: always() && steps.share_r858.outcome != 'skipped'
        continue-on-error: true
        timeout-minutes: 2
        run: |
          # machine-wait (F406 change 10): a share step stopped by its limit never reaches its own clock-back lines,
          # and every later step then ran one day ahead. The marker exists only while the clock is ahead.
          if [ -f "$RUNNER_TEMP/r858-clock-ahead" ]; then
            sudo date -u "$(date -u -v-1d +%m%d%H%M%Y.%S)"
            sudo systemsetup -setusingnetworktime on >/dev/null 2>&1
            rm -f "$RUNNER_TEMP/r858-clock-ahead"
            echo "clock put back: $(date -u)"
          else
            echo "the share step left the clock as it was"
          fi
```

test_ios_flow_lint.py, in class IosFlowSteps, 2 tests that read the same ios.yml text the class's other tests read
(about line 60; called `text` here):

```python
    def test_the_share_step_has_45_minutes(self):
        # machine-wait (F406 change 10): 1.4 x the slowest finished share step (31.4 min over 36 runs since
        # 18 Nov 2026), rounded up; 32 minutes stopped it 3 times in a month (the 3rd: run 50012009862 on 17 Dec)
        i = text.index("\n      - name: Share picture on iPhone (Maestro, R-858)\n")
        j = text.index("\n      - name: ", i + 1)
        self.assertIn("\n        timeout-minutes: 45\n", text[i:j])
        self.assertIn('rm -f "$RUNNER_TEMP/r858-clock-ahead"', text[i:j])

    def test_the_clock_goes_back_after_the_share_step(self):
        i = text.index("\n      - name: Share picture on iPhone (Maestro, R-858)\n")
        j = text.index("\n      - name: ", i + 1)
        self.assertTrue(text.startswith("\n      - name: Put the Mac clock back after the share step (R-858)\n", j))
        k = text.find("\n      - name: ", j + 1)
        clock = text[j:k if k > 0 else len(text)]
        for want in ("if: always() && steps.share_r858.outcome != 'skipped'", "continue-on-error: true",
                     "timeout-minutes: 2", 'if [ -f "$RUNNER_TEMP/r858-clock-ahead" ]', "-v-1d"):
            self.assertIn(want, clock)
        ahead = [ln for ln in text.splitlines() if "-v+1d" in ln]
        self.assertTrue(ahead)
        for ln in ahead:  # family fix: every clock-ahead line leaves the marker
            self.assertIn('&& touch "$RUNNER_TEMP/r858-clock-ahead"', ln)
```

### C11. Limits for 40 jobs and 5 Macs

- scripts/ci/phone_gate.py, about line 742. Old:
  `RERUN_RUNS = 3  # partial runs per phone at once: each builds the app, and the account runs 20 jobs at once`
  New (2 lines):
  `# GitHub Pro runs 40 jobs at once (18 Dec 2026): 6 partial runs per phone keep the share 3 of 20 had`
  `RERUN_RUNS = 6  # partial runs per phone at once: each builds the app`
- scripts/ci/release_preflight.py, about line 111. Old:
  `    """PURE. R-1069: the partial runs one phone needs ("only1;only2": up to 3, side by side); [] = one whole run."""`
  New (2 lines):
  `    """PURE. R-1069: the partial runs one phone needs ("only1;only2": up to phone_gate.RERUN_RUNS (6), side by`
  `    side); [] = one whole run."""`
- scripts/ci/qa_shards.py, about line 48. Old:
  `    # more emulators at the same time (11 jobs with canary + affected; a public repo runs 20 at once, free).`
  New (2 lines):
  `    # more emulators at the same time (11 jobs with canary + affected; GitHub Pro runs 40 at once, 18 Dec 2026).`
  `    # More shards would not end a whole run sooner: shard 1, the A..R chain, is the floor (machine-wait).`
- scripts/ci/test_phone_gate.py, in test_reruns_pack_into_at_most_three_runs_side_by_side: the 3 calls
  `pg.pack_runs(["j", "c", "u750"])`, `pg.pack_runs(["uatc", "u725", "u344", "u701", "u942", "w"])` and
  `pg.pack_runs(big)` get `, k=3` before their closing parenthesis (`pg.pack_runs([])` and
  `pg.pack_runs(big, k=1)` stay). Right after that test add:

```python
    def test_github_pro_allows_six_reruns_per_phone(self):
        # machine-wait (F406 change 10): GitHub Pro runs 40 jobs at once (18 Dec 2026); 6 re-runs per phone keep
        # the share of the account that 3 of 20 had
        self.assertEqual(pg.RERUN_RUNS, 6)
        big = ["uatc", "u725", "u344", "u788", "u792", "u366", "u952", "u673", "u576", "u782", "u194", "u454", "u891"]
        runs = pg.pack_runs(big)
        self.assertIsNotNone(runs)
        self.assertTrue(1 <= len(runs) <= 6, runs)
        self.assertEqual(sorted(p for r in runs for p in r.split(",")), sorted(big))
```

- .github/workflows/exercise-clips.yml line 3: `(up to 20 at once).` becomes `(up to 20 at once: half of GitHub
  Pro's 40, so build checks keep the rest).`; `max-parallel: 20` stays.
- .github/workflows/ios.yml about line 51: `the free plan runs 5 Macs at once` becomes `GitHub Pro also runs 5 Macs at
  once` (the rest of the line stays).
- docs/system-map/features.json: on the line with `"id":"F-server-602"` append `; GitHub Pro: 40 jobs at once, 5
  Mac` to the end of its "name" value and add `"scripts/ci/journeys_last.py:1"`, `"scripts/ci/machine_load.py:1"`
  and `"scripts/ci/prepush_fast.py:175"` to its "entry" list; on the line with `"id":"F-server-613"` add
  `"apps/mobile/qa/run-device-qa.sh:124"` and `"scripts/ci/qa_label.py:90"` to its "entry" list (entry line numbers
  are not checked: system_map.entry_file strips them).

### C12. scripts/ci/machine_load.py (new file, exactly this)

```python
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
```

Tests: scripts/ci/test_machine_load.py (new; its own folder first on sys.path; `import machine_load as ml`), with
`T = lambda hm: f"2026-12-22T{hm}:00Z"` and `J = lambda run, name, a, b, status="completed": {"run_id": run,
"name": name, "status": status, "started_at": a, "completed_at": b}`. A full check run is
`{"id": 1, "path": ".github/workflows/ci.yml", "run_attempt": 1, "conclusion": "success", "created_at": T("10:00")}`
with jobs [J(1, "journeys (1 of 3)", T("10:01"), T("10:30")), J(1, "panel", T("10:02"), T("10:41"))]. The fake get
answers {"jobs": <that run's jobs>} for a path holding "/jobs?" (run id from `re.search(r"runs/(\d+)/jobs", path)`)
and {"workflow_runs": <the runs>} for a path holding "actions/runs?created=".

| Test | Input | Expected |
|---|---|---|
| test_peak_counts_overlaps | [J(1, "a", T("10:00"), T("10:10")), J(1, "b", T("10:05"), T("10:20"))], over=1 | (2, 5.0) |
| test_an_end_sorts_before_a_start | [J(1, "a", T("10:00"), T("10:10")), J(1, "b", T("10:10"), T("10:20"))] | top 1 |
| test_dedupe_counts_a_job_once | the same J twice and J(2, "c", T("10:00"), None, status="in_progress") | 1 job |
| test_check_minutes_takes_only_full_checks | the full check run; the same with id 2 and conclusion "cancelled"; id 3 with run_attempt 2; id 4 with path ".github/workflows/land.yml"; id 5 a ci.yml success whose only job is "panel" | [41.0] |
| test_median_and_p90 | []; [5]; [1, 2, 3, 4]; list(range(1, 11)) | (None, None); (5, 5); (2.5, 4); (5.5, 9) |
| test_main_prints_three_lines | main(["2026-12-22"], get=fake, out=list.append) with the full check run | returns 0; 3 lines; line 1 holds "median 41.0 min, p90 41.0 min, over 1 checks"; line 3 == ml.BEFORE |
| test_main_with_no_full_check | no runs | returns 0; line 1 holds "no full build check ran"; 3 lines |
| test_main_refuses_a_wrong_day | main(["22-12-2026"], ...) | returns 2; line 1 starts "usage:" |

### C13. Docs

- docs/LANDING.md (about line 79): the text "to `journeys (3 of 3)` and `journeys-pictures`." becomes "to
  `journeys (3 of 3)`; the last part to end joins their pictures into one download."
- docs/LANDING.md, a new section at the end of the file:

```markdown
## A clash in the fault log's numbers (machine-wait, 18 Dec 2026)

Each fault in docs/qa/test-faults.jsonl has its own number, and a new number is 1 more than the highest on main
and on every land/ branch. A push whose fault log uses a number main holds for another fault stops with "the fault
log's numbers clash with main's". A rebase conflict in docs/qa/test-faults.jsonl: keep both sides' lines, finish
the rebase, run python3 scripts/ci/test_faults.py renumber, commit, push. renumber prints every number it changed
and every line it rewrote; commit messages keep their old numbers.
```

- The scenario "a code push runs every heavy job" in openspec/changes/faster-check/specs/test-trust/spec.md (and in
  openspec/specs/test-trust/spec.md once faster-check is archived) names the removed job: delete the text
  "journeys-pictures, " from its THEN line.
- The limits in other open specs (critic find 5; in each file `grep -rl` finds; after an archive the text sits in
  openspec/specs/test-trust/spec.md):
- faster-check scenario "two build checks side by side fit the account", THEN line. Old:
  `- **THEN** they need at most 9 machines, so two build checks fit in the 20 jobs GitHub runs at once for the account`
  New (2 lines):
  `- **THEN** they need at most 11 machines, so two build checks and two whole phone runs fit in the 40 jobs GitHub`
  `  Pro runs at once for the account (machine-wait, 18 Dec 2026)`
- release-gate-per-test requirement "The re-runs start side by side and the release waits for them": the text
  `into at most 3 partial runs per phone (every A..R chain part in one run)` becomes
  `into at most phone_gate.RERUN_RUNS (6) partial runs per phone (every A..R chain part in one run)`.
- its scenario "three runs": `- **WHEN** the parts to re-run are c, j and u750` becomes
  `- **WHEN** the parts to re-run are c, j and u750, packed with a limit of 3 runs per phone`.
- The system map's F-server-605 journey files: unchanged (about clip renders, which stay 20).

### C14. scripts/ci/land.py and scripts/ci/test_land.py (change 8 follow-ups)

land.py, 2 edits (keep each line's indentation):
- In phones_state() (about line 494) the line
  `paths = git("diff", "--name-only", mb, head, check=False).splitlines() if mb else []` becomes
  `paths = git("diff", "--no-renames", "--name-only", mb, head, check=False).splitlines() if mb else []`, with this
  comment line right above it:
  `# machine-wait (change 8 verify): --no-renames, so a renamed file counts under its old and its new path`.
- In state() (about line 746) the line
  `own = git("diff", "--name-only", own_base, head).splitlines() if own_base else None` becomes
  `own = git("diff", "--no-renames", "--name-only", own_base, head).splitlines() if own_base else None`, with the
  same comment line right above it.

test_land.py, 3 tests:
- test_state_with_no_merge_base_keeps_the_old_rule, in class OwedLocksHoldOnlyWhatTheyTouch right after
  test_state_hands_the_branch_own_files_to_the_hold (about line 381): a copy of that test whose fake git answers a
  "merge-base" call without "--is-ancestor" with "" (no merge base). It asserts that the hold got paths None, so
  every overdue lock holds the branch (the old rule).
- test_state_lists_both_paths_of_a_renamed_file, right after it: a copy of
  test_state_hands_the_branch_own_files_to_the_hold whose fake git answers the own-files `diff --name-only` call
  with "tests/old_test.py\ntests/new_test.py" when "--no-renames" is in its arguments and with "tests/new_test.py"
  alone otherwise. It asserts that the hold got both paths.
- test_phones_state_lists_both_paths_of_a_renamed_flow, in class PhonesBeforeLanding right after
  test_state_waits_for_phones_before_landing (about line 576): a copy of that test whose fake git also records the
  arguments of every "diff" call. It asserts that the `diff --name-only` call phones_state made holds
  "--no-renames".

## Files

The code commit (task 8.1) changes exactly: .github/workflows/ci.yml, .github/workflows/ios.yml,
.github/workflows/exercise-clips.yml, apps/mobile/qa/run-device-qa.sh, scripts/ci/journeys_last.py (new),
scripts/ci/machine_load.py (new), scripts/ci/test_journeys_last.py (new), scripts/ci/test_machine_load.py (new),
scripts/ci/test_faults.py, scripts/ci/prepush_fast.py, scripts/ci/qa_label.py, scripts/ci/phone_gate.py,
scripts/ci/release_preflight.py, scripts/ci/qa_shards.py, scripts/ci/test_cloud_checks_guard_main.py,
scripts/ci/test_qa_label.py, scripts/ci/test_test_faults.py, scripts/ci/test_prepush_fast.py,
scripts/ci/test_ios_flow_lint.py, scripts/ci/test_phone_gate.py, docs/LANDING.md, docs/system-map/features.json,
docs/changes/R-<n>.json (new), openspec/changes/machine-wait/clashes.txt (new), the faster-check and
release-gate-per-test spec files of C13 (or openspec/specs/test-trust/spec.md where they were archived),
openspec/changes/machine-wait/.openspec.yaml when task 0.2 added it, and each file that holds a scan_lines call
outside the tests (C7), plus scripts/ci/land.py and scripts/ci/test_land.py (C14).

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| ci.yml journeys job: permissions and 3 new steps | every code push's build check; the robot's CI gate; chats that read the pictures | still works: one set of pictures; still works: a cancelled run joins nothing | test_cloud_checks_guard_main.py test_downloads_keep_their_names and test_the_last_journeys_part_joins_the_pictures; the artifacts list of the land branch's CI run (task 8.4) |
| ci.yml: journeys-pictures job removed, tell-robot needs | the robot's run-end trigger (land.yml) | still works: the robot is told after every job | test_run_end.py (tell-robot needs every other job of ci.yml); the land.yml run after the branch's CI run (task 8.6) |
| ci.yml scope level "light" | docs-only pushes | still works: a light push skips the journeys | the existing scope tests in test_cloud_checks_guard_main.py; the first paperwork push's CI run on main (task 8.8) |
| run-device-qa.sh maestro() wrapper | every Android phone flow (qa-device.yml, the release gate, nightly) | still works: a real failed step is never retried | test_qa_label.py MaestroWrapperRetries.test_a_real_failed_step_is_never_retried |
| run-device-qa.sh part_u731 and part_u775 `local` lines | the 2 never-run-twice parts | still works: a green one-try part runs once | test_qa_label.py RetryList.test_every_no_retry_part_names_itself; the phone run of this commit (task 8.5) |
| qa_label.py driver rule | the fix list, the push holds (unknown_hold), the release gate's labels | the labeller calls the 17 Dec line a cloud fault | test_qa_label.py test_device_server_died_17_dec_is_a_cloud_fault and the existing label tests |
| test_faults.py scan, check, next number, renumber | the release preflight (fault report), the CI step R-928, chats | still works: the check of main's log | test_test_faults.py (every existing test) and FaultIds; `test_faults.py check --ref origin/main` prints "ok" |
| prepush_fast.py id_clash | every chat's push to land/ or main | still works: the overdue-unknown hold; still works: a push that does not change the fault log | test_prepush_fast.py UnexplainedRedsStopPushes (unchanged) and IdClashesStopPushes |
| ios.yml share step and the new clock step | the iPhone run: share pictures and every later step's date | still works: every share flow still runs | test_ios_flow_lint.py (existing tests and the 2 new ones); the ios.yml diff holds only the planned lines (task 4.2) |
| ios.yml comment "5 Macs" | the Mac groups | still works: Mac groups stay 5 | the ios.yml diff has no max-parallel line (task 4.2) |
| phone_gate.RERUN_RUNS 3 to 6 | release_preflight's partial runs; the robot's phone re-runs | still works: the release check's partial runs | test_phone_gate.py (the pack test with k=3 and the new test); the release tests in CI |
| land.py state() own-file list | the wait guard (owed_hold) on every land/ branch | still works: the robot's other rules | test_land.py (every existing test) and the 2 new state tests (C14) |
| land.py phones_state() file list | the phone planner (phone tests before landing) | still works: a branch without phone files lands as before | test_land.py PhonesBeforeLanding.test_state_without_phone_files_lands_as_before and test_phones_state_lists_both_paths_of_a_renamed_flow |
| exercise-clips.yml line 3 comment (max-parallel stays 20) | clip batches started by hand | still works: exercise clips render 20 at once | the 1-line diff (task 5.3) |
| features.json rows F-server-602, F-server-613 | the next plan's impact scan | (map) | json.load prints nothing (task 5.4) |
| docs/LANDING.md and the faster-check spec scenario | chats reading how landing works; the archived test-trust spec | still works: one set of pictures | the grep proofs of tasks 1.5 and 3.5 |
| faster-check and release-gate-per-test spec lines | the archived test-trust spec | the open specs say the new limits | the grep proof of task 5.5 |

## Who sees what

User states (new, returning, signed out, unverified, verified, paused, request pending, plan expired, no gym,
offline, slow network, app killed mid-step, second phone) do not apply: this change runs only on cloud machines in
GitHub Actions (Linux machines, Macs, cloud Android phones and the iPhone simulator) and in the push hook of a chat's
own copy of the code. No member, gym owner, staff, trainer or HQ screen, message or price changes.

| Who | What they see | What they can do |
|---|---|---|
| Owner | Build checks that end sooner; one pictures download per check, as today; a short report of the real speed gain before the change closes | Read the report; nothing to approve |
| A chat or the landing robot pushing work | A push that would reuse a fault number main holds for another fault stops at once, with the one command that fixes it | Run that command, commit and push again |
| The Android phone test runs | When the test driver on the cloud phone dies before a test's first step, that test gets one more try. In the two tests that never run twice, a death after a step gets no second try (it would repeat a phone-changing step): that run stays red and is labelled a cloud fault, never an app bug | Nothing: it happens by itself |
| The iPhone test run | The share-picture tests get 45 minutes instead of 32, and the Mac's clock is always put back afterwards | Nothing: it happens by itself |
| Members, gym owners, staff, trainers, HQ | Nothing changes | Nothing new |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| The last of the 3 journeys parts ends | The owner and chats reading test pictures | One pictures download for the whole check | The check's downloads list on GitHub | Within about 60 seconds of the last part's end (before: a median 5.4 minutes more, up to 15.8) |
| A push repeats a fault number main holds for another fault | The chat that pushed | "the fault log's numbers clash with main's" and the renumber command | The push itself stops with that line | At once (seconds) |
| The phone driver dies before a test's first step | The landing robot and the fix list | The test's one more try, then its real result; a cloud fault, never "unknown" | The phone run's log and its labels | In the same run |
| The latest weekday on 40 machines is measured, before verify | The owner | Minutes per check and the most machines used at once, against before | The build chat's final report | Once, before the change closes; again after the first busy weekday when that day was quiet |

## Source of truth and refresh

- Which journeys part is last: GitHub's job list for the run, read by each part at its end and again every 10
  seconds for up to 60 seconds while another part is ending.
- Fault numbers: the fault log on origin/main and on every origin/land/* branch, read by scan, check, renumber and
  the push hook (which reads main's copy as the chat last fetched it).
- The share step's limit and the clock: ios.yml and the marker file on the Mac, inside one job.
- Machine use: GitHub's run and job records, read once per measured day.
- No screens: nothing refreshes on a phone or a page.

## Android and iPhone

The driver-death retry lives in the Android phone runner only; the iPhone runner's Maestro calls in ios.yml keep
their own rules. The labeller's driver rule is shared, so "Device server died" is a cloud fault for both. The share
step's limit and the clock step are iPhone only. Machine limits: 40 jobs at once for every machine kind; Macs stay
5.

## Risks

- GitHub's step status can lag a few seconds. If two parts both see the other as still testing, nobody joins and the
  check keeps 3 part downloads (nothing is lost). Accepted: rare, and visible in the part's line.
- A re-run of one part sees the first attempt's join and joins nothing; its new part download stays (the old
  pictures job had a similar limit).
- A part stopped by its 30-minute limit never runs its decision step; if it ended last, nobody joins and the 3 part
  downloads stay (that part is red anyway; critic find 12).
- If GitHub shows a part's decision step more than 60 seconds late, both parts may join: the second merge finds no
  part downloads and fails quietly.
- Exercise-clip batches keep 20 at once (half of 40): a full batch of about 128 clips holds 20 machines for about
  16 minutes.
- A one-try part whose flows share one test-output folder: an earlier flow's COMPLETED step blocks a later flow's
  retry. Safe side: no second run on a changed phone.
- renumber rewrites the branch's added lines that name the old number; a line that meant main's fault changes too.
  Every rewritten line is printed so the chat can check it before committing.
- 40 machines exist only once the owner's upgrade is active; until then the peak stays at 20 and pro-gain.md says the
  planning chat measures again (D6).
- The 40-machine gain is a replay model until the measurement proves it.
