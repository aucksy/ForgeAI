# fix-list-kinds (delta: fixlist-per-kind)

## Purpose

The fix list (docs/qa/fix-me.json) holds the tests that passed only on their second try, for three kinds of test:
Android phone flows (kind `android`), iPhone flows (kind `iphone`) and admin panel tests (kind `panel`). Each release
check reads only its own kind.

User states: none apply. No member, owner, staff, trainer or HQ screen reads or shows the list; only the release checks
(phone_gate.py, deploy_gate.py), the fix-me job summary and Claude chats read it. Android and iPhone differ only in
which runs fill their part (qa-device.yml or ios.yml) and which release check reads it.

## ADDED Requirements

### Requirement: The Android fix list (today)

Before this change, fix-me.yml read every finished qa-device.yml run (workflow_run, or workflow_dispatch with
`run_id`). A flow red then green on the same commit SHALL be added to `entries` unless release_areas.json protects it;
a protected flow SHALL be added to `protected_reds` instead. An entry older than 7 days SHALL block the Android release;
a protected flow red then green 2 times in 7 days SHALL block it. An entry SHALL leave after 5 green nightly whole runs
in a row. phone_gate.py SHALL read the list at the Android release. This requirement stays true after the change, for
rows of kind android.

#### Scenario: still works: the Android record after a phone-test run
- **WHEN** a qa-device.yml run on main ends and a flow passed only on its second try
- **THEN** fix-me.yml's record job adds it to `entries` (unprotected) or `protected_reds` (protected) with the same
  words as before, and the new row has `"kind": "android"`

#### Scenario: still works: the Android words at the release
- **WHEN** the Android release reads an android entry older than 7 days
- **THEN** it prints "fix-me <flow> has been flaky for <N> days (more than 7): fix the test" (no kind word) and stops

### Requirement: Each row has a kind

Each entry and each protected red SHALL carry `"kind"`: `android`, `iphone` or `panel`. A row with no kind SHALL be read
as `android`. A row SHALL match only rows of its own kind, so the same flow file on Android and on iPhone counts apart.
The list file SHALL say in `_about` which kinds it holds, SHALL keep the iPhone and panel runs already read in
`"read"` as "<run id>.<try>", and SHALL keep the runs the sweep could not read in `"unread"`.

#### Scenario: rows written before this change
- **WHEN** the list holds rows with no `kind` (every row of 17 Dec 2026)
- **THEN** every check reads them as `android`, and no row is rewritten

#### Scenario: the same flow file on two platforms
- **WHEN** plus-monthly.yaml is flaky on Android and a flow of the same name is flaky on iPhone
- **THEN** the list holds two rows, one per kind, each with its own runs

### Requirement: iPhone runs on main and land/ branches are recorded

For each finished ios.yml run on main or a land/ branch (a whole run or the robot's trial), whose build job passed, the fix list SHALL read the
check groups from the build job's log (phone_gate.ios_groups_from_log) and the log of each group job
`checks (<group>)`. Each "FLAKY <name>" line SHALL record `<name>.yaml` as kind `iphone`, with its group and its trial
name as `part`. An iPhone flow that release_areas.json protects SHALL go to `protected_reds` (kind iphone), never to
`entries`. A group job cancelled or timed out before its first step SHALL be skipped (it has no log). A group that
passed SHALL show the verdict count "second tries: N" with N equal to its FLAKY names; when it does not, or a log
cannot be read, the read SHALL stop with an error naming the run, and nothing SHALL be saved for that run.

#### Scenario: an unprotected iPhone flow passes on its second try
- **WHEN** a group job of an iPhone run on main prints "FLAKY ios-r951-active" and the flow is not protected
- **THEN** `entries` gets ios-r951-active.yaml with kind iphone, its group and the run's start time

#### Scenario: a robot trial on a land/ branch
- **WHEN** the robot's iPhone trial on land/x prints "FLAKY ios-r942-backup" (a trial-only flow, never in a whole run)
- **THEN** it is recorded the same way as on main

#### Scenario: a protected iPhone flow passes on its second try
- **WHEN** a group job prints "FLAKY ios-r942-backup" (member data: protected)
- **THEN** `protected_reds` gets it with kind iphone and part ios-r942, and `entries` does not

#### Scenario: a protected iPhone flow is flaky twice in 7 days
- **WHEN** two iPhone runs on main within 7 days each print FLAKY for the same protected flow
- **THEN** the TestFlight upload stops with "protected iPhone flow <flow> was red then green 2 times in 7 days ...",
  and the Android release does not stop for it

#### Scenario: the build job failed
- **WHEN** an iPhone run's build job did not pass
- **THEN** the run is marked read and nothing else changes ("its build job did not pass, so no flow ran")

#### Scenario: a group was cancelled before it started
- **WHEN** a group job ended cancelled with no step (no Mac took it; run 49818635680 on 16 Dec 2026)
- **THEN** it is skipped with "group <g> was cancelled before it started (no log): not read", and the other groups
  are read

#### Scenario: the verdict line and the FLAKY lines disagree
- **WHEN** a group passed but its verdict says a number of second tries that differs from its FLAKY names (2
  against 1, or 2 against 0)
- **THEN** the read stops with "the reader no longer fits ios.yml", nothing is saved, and the next sweep reads the run
  again

#### Scenario: a log cannot be read
- **WHEN** GitHub answers an error for a group job's log
- **THEN** the read stops with "could not read the log of job '<name>' of run <id>"

### Requirement: Build checks on main and land/ branches record admin panel second tries

For each finished ci.yml run on main or a land/ branch, the fix list SHALL read every job that has the step "Admin journeys (phone, real
forms)" and ran it (one job today; three after change 3). Each "##[warning]FLAKY <file> > <title> passed on its second
try" line SHALL record `<file> > <title>` as kind `panel`. A panel test SHALL never be protected (the protected panel
specs get no second try). A run where no job ran the admin journeys SHALL be read and change nothing. A job whose
admin journeys passed SHALL print "Panel tests that passed on the second try: N" with N equal to its FLAKY lines; when
it does not, the read SHALL stop with an error naming the run.

#### Scenario: a panel test passes on its second try on main
- **WHEN** a build check on main prints "##[warning]FLAKY r448-uat.spec.mjs > R448-3 ... passed on its second try"
- **THEN** `entries` gets "r448-uat.spec.mjs > R448-3 ..." with kind panel

#### Scenario: the admin journeys run in three jobs
- **WHEN** a build check runs the admin journeys in the jobs "journeys (1 of 3)" to "journeys (3 of 3)"
- **THEN** every job's FLAKY lines are recorded once each

#### Scenario: still works: the one-job layout of today
- **WHEN** a build check runs the admin journeys in one job (before change 3 lands)
- **THEN** its FLAKY lines are recorded the same way

#### Scenario: a light build check
- **WHEN** a build check ran no admin journeys to the end (none in the run, or they were cancelled)
- **THEN** it is marked read with "no admin journeys ran to the end (a light run, or they were cancelled)" and
  nothing else changes

#### Scenario: the panel count does not match
- **WHEN** a job prints a second-try count that differs from its FLAKY lines, or passed and printed no count
- **THEN** the read stops with an error that names the run, and nothing is saved

#### Scenario: a run on another branch
- **WHEN** an iPhone run or build check ran on preview/, plan/ or as a pull request
- **THEN** it is never read ("the iPhone and panel lists read main and land/ branches only")

#### Scenario: a re-run of a run
- **WHEN** a finished run is run again with "Re-run failed jobs" (try 2)
- **THEN** the sweep reads try 2 once (its new FLAKY lines), the same FLAKY run read again never clears green days,
  and only first-try jobs give a green day

### Requirement: An iPhone or panel entry leaves after 5 green days

An iPhone or panel entry SHALL get a green day from a run on main that started after the entry's last FLAKY run, in
which it ran green on its first attempt: for iPhone, its group job passed on attempt 1 with no FLAKY line for it; for
panel, every admin-journeys job passed on attempt 1 and none printed it. One date SHALL count once. A new FLAKY run
SHALL clear its green days. After 5 green days the entry SHALL leave the list. Android nights SHALL never touch iPhone
or panel rows.

#### Scenario: five green days
- **WHEN** an iPhone entry's group passes on its first try on 5 different days after its last FLAKY run
- **THEN** the entry leaves the list, and the job line names it under "left the list after 5 green days"

#### Scenario: two green runs on one day
- **WHEN** two green runs on the same day include the entry
- **THEN** that day counts once

#### Scenario: a run that started before the last FLAKY run
- **WHEN** a green run started before the entry's last FLAKY run
- **THEN** it gives no green day

#### Scenario: flaky again
- **WHEN** an entry with 3 green days is flaky again
- **THEN** its green days are cleared and its 7-day age stays from the first time it was seen

#### Scenario: red or re-run admin journeys
- **WHEN** the admin journeys of a build check were red, or passed only on a re-run (attempt 2)
- **THEN** no panel entry gets a green day from it

#### Scenario: still works: Android nights
- **WHEN** the nightly whole phone run is green
- **THEN** only android entries count a green night; iPhone and panel rows do not change

### Requirement: The sweep reads every finished run on main and land/ branches once

fix-me.yml SHALL run the job `sweep` every 2 hours (cron '41 */2 * * *'). It SHALL list the finished ios.yml and ci.yml
runs on main and land/ branches created since 3 days ago, never before 2026-12-17, read each run and try not in
`"read"` oldest first (at most 60 of each kind per sweep; the rest the next sweep), and save and push the list. A run it cannot read SHALL be named in the job log ("could not
read <kind> run <id>"), SHALL be kept under `"unread"` with the reason (every report shows it until a later read
succeeds, so it is never dropped quietly), SHALL be tried again by the next sweeps, and SHALL make the job end red
after the rest is saved. The record job SHALL
not run on the schedule.

#### Scenario: a run started by the workflow key
- **WHEN** the landing robot started a build check on main (no workflow_run event follows)
- **THEN** the next sweep, at most about 2 hours 20 minutes later, reads it

#### Scenario: a run the sweep cannot read
- **WHEN** one run's log answers an error
- **THEN** the other runs are saved, the job log says "could not read panel run <id>: nothing recorded for it", the
  run is kept under "unread" and the report shows "Not read (admin panel): 1 run(s) ...", and the job ends red
  (exit 3)

#### Scenario: two jobs push at once
- **WHEN** the record job and the sweep job push the list at the same time
- **THEN** the one that lost the race reads main again and records again (at most 5 tries), and nothing is lost

#### Scenario: an iPhone run from before the second-try lines
- **WHEN** a sweep would look back before 2026-12-17
- **THEN** it asks GitHub only for runs created on or after 2026-12-17

#### Scenario: still works: landing while the sweep commits
- **WHEN** the sweep pushes docs/qa/fix-me.json to main while land/ branches wait
- **THEN** the landing robot counts it as paperwork and lands a green branch after a rebase, with no new test run

#### Scenario: still works: change 7b's start of the record job
- **WHEN** change 7b (robot-starts-after-phones) lands before or after this change
- **THEN** both edits of fix-me.yml apply, the sweep job keeps its 20-minute limit and the record job keeps 7b's wait step

### Requirement: Each release check reads only its own kind

The Android release (phone_gate.py) SHALL read only android rows. The TestFlight upload started by the release command
(scripts/release.py runs phone_gate.py --ios) SHALL read only iphone rows, print them with "iPhone: " in front (its
protected reds of the last 7 days too), and stop on an iphone block even when the iPhone trial and newest run are
green. Every iPhone or panel block SHALL be printed once and followed by the way-out line "What to do: fix the test.
When the fix is on main, delete its row from docs/qa/fix-me.json on main in a commit that names the fix (or wait for 5
green days), then run this check again." The admin panel deploy (deploy_gate.py panel) SHALL read only panel rows of origin/main's list and
stop on a panel block; a list it cannot read SHALL stop the deploy. The hq and gate deploys SHALL not read the list.
`fix_me.py check` SHALL still read every kind.

#### Scenario: a flaky panel test never stops the app release
- **WHEN** a panel entry is 10 days old
- **THEN** the Android release and the TestFlight upload do not stop for it, and the panel deploy stops with
  "FAIL: fix-me admin panel <test> has been flaky for 10 days (more than 7): fix the test"

#### Scenario: an old iPhone entry stops TestFlight only
- **WHEN** an iphone entry is older than 7 days
- **THEN** the TestFlight upload stops with "::error::iPhone: fix-me iPhone <flow> has been flaky for <N> days (more
  than 7): fix the test", and the Android release and the panel deploy do not stop for it

#### Scenario: the stop says the way out
- **WHEN** the TestFlight upload or the panel deploy stops on a fix-list block
- **THEN** each block is printed once, and the last line is the way-out line

#### Scenario: the iPhone part shows its protected reds
- **WHEN** a protected iPhone flow was red then green once in the last 7 days (all 44 iPhone flows are protected today)
- **THEN** the TestFlight upload and every report print "Protected iPhone flows red then green in the last 7 days (2
  times blocks):" and the flow with "1 time(s)", and the upload goes on

#### Scenario: a new panel entry
- **WHEN** a panel entry is 2 days old
- **THEN** the panel deploy prints it and goes on

#### Scenario: the panel deploy cannot read the list
- **WHEN** origin/main has no readable docs/qa/fix-me.json
- **THEN** the panel deploy stops with "FAIL: could not read docs/qa/fix-me.json on origin/main (...): run git fetch
  and deploy again"

#### Scenario: still works: the TestFlight upload with no iPhone entry
- **WHEN** the list has no iphone row and the newest iPhone run is green
- **THEN** the TestFlight upload goes on, and prints "iPhone: Fix-me list (iPhone): empty."

#### Scenario: still works: hq and gate deploys
- **WHEN** Claude deploys the hq or gate Worker
- **THEN** deploy_gate.py does not read the fix list

#### Scenario: the other side: who is told
- **WHEN** a release check stops on a fix-list block
- **THEN** the person who runs the release (the owner or a Claude chat) sees the stop line in the release run or the
  deploy output at once, naming the test and "fix the test"; members, gym owners and HQ see nothing
