# Spec Delta

## Purpose

When a test run that the workflow key (GITHUB_TOKEN) started ends, the landing robot, the fix list and the
cloud-fault re-run start anyway, because GitHub raises no `workflow_run` event for such a run. No member, gym or HQ
screen is involved, so user states such as new, signed out, unverified, offline or second phone do not apply; the
readers are the owner, Claude chats, the landing robot, the fix list and the cloud-fault re-run.

## ADDED Requirements

### Requirement: What happens today when a robot-started run ends
Before this change, the end of a ci.yml, qa-device.yml, qa-journeys.yml or ios.yml run that github-actions[bot]
started SHALL start nothing: no land.yml run (the robot waits for its timer), no fix-me.yml run, no
qa-cloud-retry.yml run. A person's re-run of such a run SHALL start nothing either.

#### Scenario: The fix list stays empty (his reported case, 17 Dec 2026)
- **WHEN** the robot's phone run of a land/ branch ends
- **THEN** today fix-me.yml does not run (its last run was 16 Dec 2026 00:37 UTC), and the run is never recorded

### Requirement: The end of a robot-started run starts the robot, the fix list and the cloud re-run
A ci.yml, qa-device.yml, qa-journeys.yml or ios.yml run (or a try of it) started by github-actions[bot], not by a
timer, SHALL end with a job `tell-robot` that runs after every other job of that file, whatever their result, and
starts by workflow_dispatch on main, with this run's id and try number: land.yml when the run is on a land/ branch or
is a ci.yml run on main; fix-me.yml for a qa-device.yml run unless it was cancelled with no failed job;
qa-cloud-retry.yml for a qa-device.yml, qa-journeys.yml or ios.yml run with a failed job. It SHALL start nothing for a
run a person started (GitHub's own event starts the helpers then), and nothing for a run on a tag or another branch.
It SHALL never start a test run, it SHALL finish within about 90 seconds, and it SHALL never turn the run red: a start
GitHub refuses is not tried again, and the job prints a warning with the command to start it by hand.

#### Scenario: A robot phone run of a land branch passes
- **WHEN** the robot's qa-device.yml run of `land/x` ends with every job green
- **THEN** its tell-robot job starts land.yml with after_run = that run's id and fix-me.yml with run_id = that run's
  id, both on main, and no qa-cloud-retry.yml run; its summary lists both starts

#### Scenario: A robot phone run fails
- **WHEN** the robot's qa-device.yml run of `land/x` has a failed job
- **THEN** tell-robot starts land.yml, fix-me.yml and qa-cloud-retry.yml, each with that run's id

#### Scenario: An iPhone or journeys run
- **WHEN** the robot's ios.yml or qa-journeys.yml run of `land/x` ends
- **THEN** tell-robot starts land.yml, and qa-cloud-retry.yml only when a job failed; never fix-me.yml

#### Scenario: The nightly run on main
- **WHEN** a qa-device.yml run on main started by github-actions[bot] (nightly or qa-autostart) ends
- **THEN** tell-robot starts fix-me.yml (so the night counts toward "5 green nights"), qa-cloud-retry.yml when a job
  failed, and no land.yml

#### Scenario: The robot's own build check of main passes
- **WHEN** a ci.yml run on main started by github-actions[bot] (the robot's check of a commit it landed) ends, green or
  red
- **THEN** tell-robot starts land.yml, so a branch that waits for main's check (change 7a) lands at once, or is rebased
  and tested at once when main went red

#### Scenario: A cancelled run gets no fix list
- **WHEN** a robot qa-device.yml run is cancelled (the red canary, a newer push, a person) and no job failed
- **THEN** tell-robot starts land.yml for a land/ branch and no fix-me.yml run

#### Scenario: A robot build check of a land branch
- **WHEN** a ci.yml run on `land/x` started by github-actions[bot] ends, green or red
- **THEN** tell-robot starts land.yml only

#### Scenario: His case: a person's run is never told twice
- **WHEN** a person pushes to `land/x` and its ci.yml run ends, or a person starts a qa-device.yml run
- **THEN** tell-robot is skipped (its condition is false); GitHub's own workflow_run event starts land.yml, fix-me.yml
  and qa-cloud-retry.yml, as today; one run id gets one fix-list record

#### Scenario: A person re-runs a robot run
- **WHEN** a person re-runs a robot-started qa-device.yml run (github.actor stays github-actions[bot], and GitHub
  raises no workflow_run for it)
- **THEN** tell-robot runs at the end of the re-run and starts the helpers with the same run id and try 2;
  fix_me.record keeps the run once

#### Scenario: The cloud re-run re-runs a person's run
- **WHEN** qa-cloud-retry.yml (workflow key) re-runs a person's failed run, so github.triggering_actor of try 2 is
  github-actions[bot]
- **THEN** tell-robot runs at the end of try 2 and starts fix-me.yml with try 2, so the "red then green after a re-run"
  record is made

#### Scenario: The release's check of a tag
- **WHEN** the release check (phone_gate.py in release-apk.yml) starts ci.yml on a v* tag with the workflow key
- **THEN** that run's tell-robot runs, prints "nothing to start", and never turns the release's check red

#### Scenario: A timer run is not told
- **WHEN** ios.yml runs from its own timer (schedule), whoever last edited it
- **THEN** tell-robot is skipped: GitHub's own event comes for a timer run

#### Scenario: GitHub refuses a start
- **WHEN** GitHub answers 4xx to a start (a wrong input, no right), or 3 network tries fail, or 90 seconds have passed
- **THEN** tell-robot prints `::warning::could not start <file> (...). Start it by hand: gh workflow run <file> --ref
  main -f <input>=<id> ...` and the job ends green; the run's own result is unchanged

#### Scenario: still works: R-927, no new test run
- **WHEN** any run ends, told or not
- **THEN** nothing starts a qa-device.yml, qa-journeys.yml, ios.yml or ci.yml run from tell-robot; phone runs still
  start only through qa_dispatch.py and the robot

#### Scenario: still works: an old land branch
- **WHEN** a land/ branch was cut before this change landed (its own ci.yml and qa-device.yml have no tell-robot job)
- **THEN** its runs start nothing at their end, as today, and the robot reads them at its next timer run

### Requirement: The helpers read a run only after it has finished
land.yml, fix-me.yml and qa-cloud-retry.yml SHALL, when started with a run id, first wait until the told try of that
run has finished (asking every 15 seconds). When a newer try of the run is already going (a re-run), they SHALL stop
waiting at once, read nothing and end green: that try's own end tells them again. When GitHub refuses the read (4xx),
they SHALL stop at once. land.yml SHALL wait at most 5 minutes and then go on (its rules read a run that
is still going as "wait"). fix-me.yml SHALL wait at most 15 minutes, record only a run that ended "success" or
"failure", and end red after 15 minutes. qa-cloud-retry.yml SHALL wait at most 5 minutes, read only a run that ended
"failure", and end red after 5 minutes. A start with no run id (the timer, the workflow_run event, a person's start
without input) SHALL behave as today. Many starts at once SHALL not clash: land.yml keeps its concurrency group
`land` (one running and one waiting run; every run reads all land/ branches), fix-me.yml keeps its push retry, and
qa-cloud-retry.yml keeps one group per run id.

#### Scenario: fix-me reads a finished run
- **WHEN** fix-me.yml starts with run_id 7 while run 7's tell-robot job is still ending
- **THEN** its wait step prints "run 7 has finished (success)" within seconds, and the record step records run 7

#### Scenario: fix-me never records a cancelled run
- **WHEN** run 7 ended "cancelled"
- **THEN** the wait step prints "run 7 ended cancelled: nothing to read (this job reads only success, failure)", the
  record step is skipped and the job ends green

#### Scenario: The cloud re-run got there first
- **WHEN** fix-me.yml starts for try 1 of run 7, and qa-cloud-retry.yml has already started try 2 of run 7
- **THEN** fix-me's wait prints "run 7: try 2 is going; its own end tells again", the record step is skipped and the
  job ends green; try 2's tell-robot starts fix-me again when it ends

#### Scenario: The cloud re-run reads only a red run
- **WHEN** qa-cloud-retry.yml starts by hand with `-f run_id=<a green run>`
- **THEN** its wait step prints "... ended success: nothing to read (this job reads only failure)" and no run is
  re-run

#### Scenario: The cloud re-run of a robot run
- **WHEN** a robot-started qa-device.yml run failed on its first try because the cloud machine broke, and no newer run
  of that branch exists
- **THEN** qa-cloud-retry.yml (started by tell-robot) re-runs its failed jobs once, as R-884 does for a person's run;
  a second failure is not re-run again

#### Scenario: A burst of ends
- **WHEN** four told runs end within a minute
- **THEN** at most one land.yml run runs and one waits (GitHub may drop older waiting ones); the one that runs reads
  every land/ branch, so nothing is lost; each fix-me.yml and qa-cloud-retry.yml start handles its own run id

#### Scenario: still works: the robot's timer and event starts
- **WHEN** land.yml starts from its timer, a push to a land/ branch or a workflow_run event
- **THEN** it has no after_run, skips the wait step, and runs as today

### Requirement: A new listener is caught
The self-test of run_end.py SHALL fail when a workflow in .github/workflows starts on workflow_run of a told workflow
(CI, Device QA, iPhone build, Cross-role journeys) but is not one tell-robot can start, when a told workflow lacks
tell-robot or its needs miss a job of that file, or when a started workflow does not declare the input tell sends.

#### Scenario: A new job in ci.yml
- **WHEN** a change adds a job to ci.yml and not to tell-robot's needs
- **THEN** test_run_end fails with "add every new job to tell-robot's needs, so it runs last"

#### Scenario: A new workflow waits for the phone runs
- **WHEN** a change adds a workflow that starts on workflow_run of "Device QA (Android emulator)" and does not add it
  to run_end.plan and STARTED
- **THEN** test_run_end fails naming that file: "add it to run_end.plan and STARTED, or it never sees a run the robot
  started"
