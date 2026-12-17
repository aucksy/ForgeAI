# Proposal: the robot, the fix list and the cloud re-run start after robot runs (F406 change 7b, card R-1077)

## Owner summary

**What you asked (16 Dec 2026, typed):** "I just do not want to say that a cloud test run failed because of a faulty
test ever again ... So you have my permission to make changes to achieve this goal." On 17 Dec you handed every
decision on this item to Claude (decision 39).

**What I found (17 Dec 2026, proven).** GitHub does not tell anyone when a test run ends if a robot started that run.
Since 16 Dec the robot starts almost every phone run. So three helpers that wait for "a run ended" stay asleep:
- **The fix list (serious).** It records every flaky phone test so it gets fixed. It has not recorded a run since 16
  Dec 00:37 UTC. It also misses the nightly runs on the main copy, so the "5 green nights" rule can never count.
- **The cloud re-run (serious, found while planning).** When a phone run fails because the cloud machine broke (not
  the app), a helper re-runs it once by itself (R-884). It never runs for robot, nightly or release-round runs. Those
  runs stay red, and a chat has to look and re-run them by hand.
- **The landing robot.** When its phone runs end, it waits for its timer: up to 30 minutes today, 15 after change 3.

**My view, in 3 lines.**
1. Each test run's last step tells the three helpers itself, but only for runs a robot started. Runs a person starts
   still get GitHub's own message, so no run is told twice.
2. Each helper waits until the run has really finished before it reads it, so it never reads half a run.
3. Nothing new can start a test run: the guard that only qa_dispatch.py starts phone runs (R-927) stays.

**What changes for each role.**
- You: nothing on screen. Changes land minutes after their phone runs pass, not up to 15 to 30 minutes later. The
  fix list fills again, so flaky tests are found and fixed. Fewer runs stay red because of a broken cloud machine.
- Claude chats: fewer red runs to re-run by hand; the robot's report comes sooner.
- Members, gym owners, staff, HQ: nothing.

**Time and money.** About 1 hour of cloud checks to build and prove. Rs 0. Each robot-started run adds one short end
job (under a minute) and starts 1 to 3 short helper runs (1 to 3 minutes each).

**Who sees what and the other side:** see design.md. No screen changes.

**Design:** no new design (no screen changes; workflows and one script).

**Questions:** none. Your yes (16 Dec) and decision 39 cover this change.

## Why

GitHub does not raise the `workflow_run` event for a run that GITHUB_TOKEN started ("events triggered by the
GITHUB_TOKEN ... will not create a new workflow run"). Since R-1067 (16 Dec 2026) the landing robot starts the phone
runs of every land/ branch with GITHUB_TOKEN, and the nightly, qa-autostart and release-round runs are started the
same way. Three workflows start only on that event:
- `fix-me.yml` (R-1050, R-1070): its last run was 16 Dec 2026 00:37 UTC. The fix-list-records build stopped at its
  task 3.1 for this reason (17 Dec).
- `qa-cloud-retry.yml` (R-884): it has no other trigger at all, so it is blind for every robot-started run.
- `land.yml` (R-929, R-1067): it also has a timer (every 30 minutes; every 15 after change 3), so the robot is only
  late.
Checked 17 Dec: a person's re-run of a robot run keeps `github.actor` = github-actions[bot] and raised no
workflow_run either (run 49948247015), so those re-runs are blind today too.

## What Changes

- New `scripts/ci/run_end.py` with two commands: `tell` (the last job of a run: starts land.yml, fix-me.yml and
  qa-cloud-retry.yml on main by workflow_dispatch with this run's id) and `wait` (the first step of those helpers:
  waits until that run has finished). Self-test `scripts/ci/test_run_end.py`, run in ci.yml.
- A last job `tell-robot` in ci.yml, qa-device.yml, qa-journeys.yml and ios.yml. It runs only for a run started by
  github-actions[bot] in its own file (and for a try a robot re-ran; never for a timer run; it finishes within about 90 seconds), after every other job, and never
  turns the run red.
- What it starts (pure `run_end.plan`): land.yml for a run on a land/ branch, and for a passed robot build check on
  main (so a branch that waits for main lands at once, change 7a); fix-me.yml for every qa-device run; qa-cloud-retry
  for a phone run with a failed job. Never a test run.
- `land.yml`: input `after_run` and a first step that waits up to 5 minutes for that run to finish.
- `fix-me.yml`: a first step that waits up to 15 minutes and records only a run that ended green or red (timeout 15
  -> 30 minutes).
- `qa-cloud-retry.yml`: a workflow_dispatch trigger with input `run_id`, a first step that waits up to 5 minutes and
  reads only a run that ended red (timeout 10 -> 15 minutes).

## Mentor view

- Right problem: yes, and bigger than first seen. The fix list and the cloud re-run are both quality nets, and both
  have been off for robot runs since 16 Dec. That is the opposite of his F406 goal (fewer faulty-test reds).
- Whole family: every workflow that starts on `workflow_run` of a test run was checked (land.yml, fix-me.yml,
  qa-cloud-retry.yml). No other workflow listens to the phone runs or the build check.
- Simpler ways considered:
  - The robot (land.py) starts fix-me when it reads a finished phone run. Rejected: it misses the nightly and
    release-round runs, and the cloud re-run.
  - A personal key (PAT) for the robot, so its runs raise events. Rejected: a key he must make and renew, and every
    robot push would then start every push workflow.
  - A timer for fix-me and the cloud re-run. Rejected: late by design, and a re-run must come soon to help.
- Risk: a run told twice. Closed: `tell` does nothing for a person's run (those get the event), and fix_me.record is
  safe to run twice for one run id (it keeps each run once).
- Risk: a loop. `tell` starts only land.yml, fix-me.yml and qa-cloud-retry.yml, never a test run (a test asserts
  it). land.yml itself starts phone runs and build checks, as today; those stay bounded by land.py's own retry
  limits, which this change does not touch.
- Risk: two helpers race on one run: the cloud re-run can start try 2 before fix-me reads try 1. Closed: each helper
  waits for the try it was told about, and steps aside when a newer try is going (its end tells again).
- What not to build: no change to the robot's rules, the phone runs or qa_dispatch.py.
- My recommendation: build it after change 3 (faster-check) AND change 7a have landed. Change 3 rewrites ci.yml's
  jobs, and tell-robot must wait for every job. Change 7a makes the robot look past fix-me saves; without it, every
  fix-me save this change makes would re-test every waiting branch. Task 0.1 checks both.

## Agreed-behaviour lock

- 6 Dec 2026, R-927: qa-device.yml runs start only through qa_dispatch.py (and the robot). Kept: run_end starts no
  test run (test test_it_never_starts_a_test_run).
- 6 Dec 2026, R-929 (owner: "Just ensure you fix this for good without compromising on accuracy of releases"): main
  moves only to a tested commit. Kept: the robot's rules are untouched; it only starts sooner, after the run finished.
- R-884 (the cloud-fault re-run): a run that failed only because the cloud machine broke is re-run once, by itself, never twice.
  Kept: qa_label.cloud_retry() still checks attempt 1, own repo, red, and no newer run.
- R-1050 and R-1070 (the fix list): every finished phone run is recorded on the fix list once. Kept, and now
  true for robot runs too.
- 16 Dec 2026, F406 (his words above). 17 Dec 2026, decision 39: Claude decides.

## Root cause

What happened: fix-me and the cloud re-run stopped seeing most phone runs on 16 Dec. Stage that should have caught
it: the impact map of change R-1067 (phones-before-landing), which moved the start of phone runs from a person's push
to the robot (GITHUB_TOKEN). Why it missed: the map listed the workflows the robot starts, not the workflows that
start on the END of those runs; and no rule says "a run started by GITHUB_TOKEN raises no event". Gap type:
TOKEN-RUN-SILENT (a workflow that waits for workflow_run never sees runs the workflow key started). Fix to the stage:
test_run_end.Wiring fails when a workflow that starts on workflow_run of a told workflow cannot also be started by
tell (its inputs), or when a told workflow lacks the tell-robot job with every other job in its needs. Proof: the new
tests fail on today's main (task 1.2: "FAILED (failures=2, errors=2)" with the script and no workflow edits).

## Out of scope

- Plans as paperwork and the robot's wait for main: change 7a (plans-are-paperwork, R-1076).
- Back-filling the fix list for the runs it missed since 16 Dec: fix-me.yml's existing back-fill (R-1070 task 3.2).
- The robot's own build check of a landed commit as a light check: a follow-up named in 7a.

## Removals

None.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None in openspec/specs today. The requirements go under the in-flight capability `test-trust` (used by changes 1 to
4 and 7a), as ADDED requirements in `specs/test-trust/spec.md`.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Chat: local_16e560bc-e242-44c5-9d10-6a7e38271da7 side session (plan chat for changes 7a and 7b)
- Source: my find (F406, 17 Dec 2026; fix-list-records build stop at task 3.1)
- Critic review: see review.md
- Preview: no: no change to the Android app
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC); decision 39 (17 Dec 2026): Claude decides every step of F406
- No new design: no screen changes; workflows and scripts only
