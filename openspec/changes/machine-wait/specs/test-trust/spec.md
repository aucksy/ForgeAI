# test-trust (delta: machine-wait)

## Purpose

The cloud checks earn trust: no false reds, no lost pictures, fault numbers that never clash, and limits that fit
the account's machines (GitHub Pro from 18 Dec 2026: 40 jobs at once, 5 Macs). A build check spends its time on
checks, not on waiting for a machine.

User states (new, returning, signed out, unverified, verified, paused, request pending, plan expired, no gym,
offline, slow network, app killed mid-step, second phone) do not apply: this change runs only on cloud machines in
GitHub Actions (Linux machines, Macs, cloud Android phones and the iPhone simulator) and in the push hook of a chat's
own copy of the code. No member, gym owner, staff, trainer or HQ screen, message or price changes.

## ADDED Requirements

### Requirement: Build-check pictures and traces downloads (today)

The build check (.github/workflows/ci.yml) SHALL run the admin journeys in 3 parts, "journeys (1 of 3)" to
"journeys (3 of 3)". Each part SHALL upload its pictures as dashboard-uat-pictures-<part> and, after a failure, its
traces as admin-journeys-traces-<part>. A finished check SHALL offer one pictures download named
dashboard-uat-pictures (kept 7 days) and, after a red part, one traces download named admin-journeys-traces (kept 3
days, each part in its own folder). A failed join SHALL leave the part downloads in place and SHALL never turn the
check red. A light push SHALL skip the journeys and every join. (F406 part 3; change faster-check, R-1068,
17 Dec 2026, "Downloads keep their names".)

#### Scenario: a full check with every part green
- **WHEN** a code push runs the 3 journeys parts and all of them pass
- **THEN** the run's downloads list dashboard-uat-pictures once and no dashboard-uat-pictures-1, -2 or -3

#### Scenario: a check with a red part
- **WHEN** journeys (2 of 3) fails a test
- **THEN** the run's downloads list admin-journeys-traces once, with one folder per part that uploaded traces
- **AND** dashboard-uat-pictures once

#### Scenario: still works: a light push skips the journeys
- **WHEN** a push changes only files that make the scope level "light"
- **THEN** the 3 journeys parts are skipped and no join runs

### Requirement: The last journeys part joins the pictures

The separate build-check job "journeys-pictures" SHALL be gone. Each journeys part SHALL, after its own pictures
upload, run the step "Is this the last journeys part?" (scripts/ci/journeys_last.py, step id `last`, 3 minutes,
continue-on-error), which reads the run's job list from GitHub; the journeys job SHALL have the permissions
`actions: read` and `contents: read`. A part SHALL join the pictures only when every other part has ended. When
another part is past the start of its pictures upload but has not ended, the part SHALL ask again every 10 seconds
for up to 60 seconds and then join. A part SHALL join the traces only when it joins the pictures and some part
failed. A part that cannot read the job list, or finds fewer than the 2 other parts, SHALL NOT join, and the step
SHALL never turn the part red. A cancelled run SHALL NOT join. The download names SHALL stay dashboard-uat-pictures
and admin-journeys-traces.

#### Scenario: the last part joins
- **WHEN** parts 1 and 2 have ended and part 3 finishes its pictures upload
- **THEN** part 3's step prints "journeys_last: part 3 of 3 ends last: it joins the pictures" and part 3 joins them
- **AND** the run's downloads list dashboard-uat-pictures within about 1 minute of part 3's end (before: a median
  5.4 minutes more, up to 15.8, waiting for a machine)

#### Scenario: a part ends while another is still testing
- **WHEN** part 1 finishes its pictures upload and part 3 has not started its pictures upload
- **THEN** part 1's step prints "part 1 of 3 is not the last to end: the last part joins the pictures" and part 1
  joins nothing
- **AND** part 3 joins the pictures when it ends

#### Scenario: two parts end in the same second
- **WHEN** parts 2 and 3 are both past the start of their pictures upload and neither has ended
- **THEN** each asks GitHub again every 10 seconds; the part that sees the other ended joins alone
- **AND** when both still wait after 60 seconds, both join: one join wins, the other fails quietly, and the
  download holds the pictures of all 3 parts

#### Scenario: a red part gets one traces download
- **WHEN** any part failed and the last part joins the pictures
- **THEN** it also joins the traces into admin-journeys-traces

#### Scenario: a green check has no traces join
- **WHEN** every part passed
- **THEN** the traces join is skipped in every part

#### Scenario: GitHub cannot be read
- **WHEN** the step cannot read the run's job list
- **THEN** it prints "could not read the run's jobs", writes last=false and traces=false, the part stays green, and
  the part downloads stay as they are

#### Scenario: fewer parts found
- **WHEN** the run's job list holds fewer than the 2 other journeys parts
- **THEN** no part joins and the part downloads stay

#### Scenario: still works: one set of pictures
- **WHEN** a full build check ends on the land branch
- **THEN** its downloads list one dashboard-uat-pictures and no part download, as on main before this change, and
  its size is within 10% of the newest full check on main

#### Scenario: still works: the robot is told after every job
- **WHEN** a build check ends
- **THEN** the tell-robot job needs every other job of ci.yml (the list no longer names journeys-pictures) and the
  landing robot gets the run's end

#### Scenario: still works: a cancelled run joins nothing
- **WHEN** a newer push cancels the run
- **THEN** the step "Is this the last journeys part?" and both joins are skipped

### Requirement: Maestro driver deaths get one more try (today)

The Android phone runner (apps/mobile/qa/run-device-qa.sh, its `maestro` wrapper) SHALL free Maestro's driver and
run a red flow once more when the flow's console names a driver death (DeviceServerDiedException,
MaestroDriverStartupException) or its report names DeviceServerDiedException, and SHALL never run it again when the
flow failed a real step ("Assertion is false", "Element not found", "No visible element"). The labeller
(scripts/ci/qa_label.py) SHALL call a driver death the cloud fault "Maestro's phone driver died or did not start",
and "Failed to bind" the cloud fault "a port was refused or busy". (R-375, owner 6 Nov 2026.) The two parts named in
NO_RETRY SHALL run once as a whole part (R-1069).

#### Scenario: the driver did not start
- **WHEN** a red flow's console says "MaestroDriverStartupException"
- **THEN** the driver is freed and the flow runs once more

#### Scenario: still works: a real failed step is never retried
- **WHEN** a red flow's console says "Assertion is false" and also "DeviceServerDiedException"
- **THEN** the flow is not run again

#### Scenario: still works: a green one-try part runs once
- **WHEN** a part named in NO_RETRY passes in the phone run before landing
- **THEN** the log says "PART <name> PASSED on its first try (it never runs twice)" and the part ran once

### Requirement: A phone driver death before the first step gets its one more try

The wrapper SHALL also count "Device server died" (console or report) and "Failed to bind to address" (console) as
driver-death words, and the labeller's driver rule SHALL also match "Device server died". While a NO_RETRY part runs,
the runner SHALL set QA_ONE_TRY_PART to the part's name. In such a part a flow SHALL run once more only when it took
no step: no commands*.json under its test-output folder holds a step status COMPLETED or WARNED. When it took a
step, or the call has no test-output folder to read, the flow SHALL NOT run again and the log SHALL say so. Every
other part SHALL keep today's rule. One test SHALL check that the wrapper and the labeller's driver rule both name
DeviceServerDiedException, MaestroDriverStartupException and "Device server died".

#### Scenario: the 17 Dec line in a normal part
- **WHEN** a red flow's console holds "Device server died during 'deviceInfo' on emulator-5554 (1104ms since last
  byte): StatusRuntimeException: UNAVAILABLE" (TF-127) and QA_ONE_TRY_PART is empty
- **THEN** the driver is freed and the flow runs once more
- **AND** the log says "Maestro's phone driver died or did not start before the flow ran (...); freeing it and
  running the part once more"

#### Scenario: the labeller calls the 17 Dec line a cloud fault
- **WHEN** the labeller reads that console line with no step record
- **THEN** the label is the cloud fault "Maestro's phone driver died or did not start", never UNKNOWN, so it holds
  no push

#### Scenario: a one-try part whose flow took no step
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and no commands*.json under the test-output
  folder holds a COMPLETED or WARNED step
- **THEN** the driver is freed and the flow runs once more
- **AND** the log says "Maestro's phone driver died before the flow took a step (...); this one-try part runs the
  flow once more because nothing on the phone changed"

#### Scenario: a one-try part whose flow took a step
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and a commands*.json holds a COMPLETED step
- **THEN** the flow is not run again
- **AND** the log says "Maestro's phone driver died in one-try part <name> after the flow took a step, or with no
  step record to read (...); it is not run again"

#### Scenario: a one-try part with no step record
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and the call has no --test-output-dir
- **THEN** the flow is not run again and the log says "it is not run again"

#### Scenario: a busy port
- **WHEN** a red flow's console says "Failed to bind to address" and QA_ONE_TRY_PART is empty
- **THEN** the driver is freed and the flow runs once more

#### Scenario: the words stay together
- **WHEN** a test reads the wrapper's text and the labeller's driver rule
- **THEN** both name DeviceServerDiedException, MaestroDriverStartupException and "Device server died"

### Requirement: Every fault row has its own number in one file (today)

The fault log (docs/qa/test-faults.jsonl) SHALL hold one row per fault, each with its own number TF-<n>. The test
test_the_committed_log_is_valid (the CI step "Test-fault log rows are valid (R-928)") SHALL fail when two rows in the
log share a number. A new fault SHALL get the next free number (R-928).

#### Scenario: two rows with one number
- **WHEN** a branch's fault log holds two rows numbered TF-130
- **THEN** the CI step "Test-fault log rows are valid (R-928)" fails

#### Scenario: still works: the check of main's log
- **WHEN** `python3 scripts/ci/test_faults.py check --ref origin/main` runs on main's log
- **THEN** it prints "ok"

### Requirement: Fault numbers never clash across branches

Two rows SHALL be the same fault when they share a run id or have the same date and the same signature. The next
free number SHALL be 1 plus the highest number in the log read, on origin/main and on every origin/land/* branch.
`test_faults.py check` SHALL also name a number used by 2 or more rows and a number main holds for another fault,
each line ending "run python3 scripts/ci/test_faults.py renumber". A push to land/ or main that changes the fault log
SHALL stop while the pushed log has such a clash, naming the numbers and that command. `test_faults.py renumber`
SHALL give each clashing row a new number in file order; for a clash with main it SHALL rewrite the old number in the
log's lines that are not main's and in the lines this branch added to its other changed files; for two branch rows
with one number the first SHALL keep it and only the later row's own number SHALL change, with a warning that
references were not changed. It SHALL print each change, print "nothing to renumber" when there is none, and say that
commit messages keep the old numbers. docs/LANDING.md SHALL say what to do on a rebase conflict in the fault log.

#### Scenario: the next number sees the other branches
- **WHEN** main's highest number is TF-123 and a land branch holds TF-124
- **THEN** the next free number is TF-125

#### Scenario: a push that reuses main's number stops
- **WHEN** a push to land/x changes the fault log and its TF-123 row is another fault than main's TF-123
- **THEN** the push stops with "the fault log's numbers clash with main's", naming TF-123 and "run python3
  scripts/ci/test_faults.py renumber"

#### Scenario: an edited row is not a clash
- **WHEN** a branch fills in the lock of main's TF-123 (the same runs)
- **THEN** the push goes on

#### Scenario: renumber after a rebase
- **WHEN** the log holds main's TF-123 and the branch's TF-123 for another fault, and a line the branch added to
  another file names TF-123
- **THEN** renumber gives the branch row the next free number, rewrites that added line, leaves main's lines
  untouched, and prints each change

#### Scenario: two branch rows with one number
- **WHEN** two rows that are not on main both have TF-130
- **THEN** the first keeps TF-130, the second gets the next free number, references to TF-130 stay as they are, and
  the output says to fix them by hand

#### Scenario: nothing to renumber
- **WHEN** no number clashes
- **THEN** renumber prints "nothing to renumber" and changes no file

#### Scenario: the replay on the real branches
- **WHEN** `test_faults.py check --ref <branch>` runs for every origin/land/* branch
- **THEN** every number a branch uses for another fault than main's is named (the plan found 4)

#### Scenario: still works: the overdue-unknown hold
- **WHEN** a push carries an overdue UNKNOWN fault row
- **THEN** the existing hold still stops it with its own line (the clash check runs only when that hold found
  nothing)

#### Scenario: still works: a push that does not change the fault log
- **WHEN** a push changes no line of docs/qa/test-faults.jsonl
- **THEN** no clash check runs and the push goes on as before

### Requirement: The iPhone share-picture step runs under its own limit (today)

The step "Share picture on iPhone (Maestro, R-858)" (id share_r858) in .github/workflows/ios.yml SHALL run the share
flows under continue-on-error and its own step limit, inside its job's 330-minute limit. It SHALL move the Mac clock
one day ahead for the flows that need the next day and put it back afterwards (R-858).

#### Scenario: still works: every share flow still runs
- **WHEN** the share step runs
- **THEN** it runs flow a, moves the clock ahead, runs flow b and the picture-only flows (life, life-lock, push,
  life-swipe) and puts the clock back, the same flows as before this change

#### Scenario: a red share flow never turns the iPhone run red
- **WHEN** a share flow fails
- **THEN** the iPhone job goes on (continue-on-error)

### Requirement: The iPhone share-picture step has room and puts the clock back

The share step's limit SHALL be 45 minutes (1.4 times the slowest finished run, 31.4 minutes over 36 runs since
18 Nov 2026, rounded up). The line that moves the Mac clock ahead SHALL also create the marker file
$RUNNER_TEMP/r858-clock-ahead, and the step's own clock-back lines SHALL remove it. A step "Put the Mac clock back
after the share step (R-858)" right after the share step SHALL run whenever the share step was not skipped
(continue-on-error, 2 minutes) and SHALL put the clock back when the marker is there. Every line in ios.yml that
moves the Mac clock ahead SHALL create the marker. A test SHALL pin the 45 minutes and the order of the two steps.

#### Scenario: a slow share run finishes
- **WHEN** the share flows take 40 minutes
- **THEN** the step ends by itself (limit 45 minutes)

#### Scenario: the limit stops the share step
- **WHEN** the limit stops the share step after the clock moved ahead
- **THEN** the next step puts the clock back and prints "clock put back: <date>", and every later step runs on the
  real date

#### Scenario: a share step that ended by itself
- **WHEN** the share step ends by itself
- **THEN** the next step prints "the share step left the clock as it was"

#### Scenario: a skipped share step
- **WHEN** the share step did not run
- **THEN** the clock step does not run

#### Scenario: the pin
- **WHEN** a test reads ios.yml
- **THEN** the share step has "timeout-minutes: 45", the clock step comes right after it, and every clock-ahead line
  creates the marker

### Requirement: Every limit sized for the account's machines fits 40 jobs and 5 Macs

GitHub Pro (owner, 18 Dec 2026: "yeah I will pay"; "it should be used to its fullest") runs 40 jobs at once and 5
Macs. scripts/ci/phone_gate.py RERUN_RUNS (partial phone re-runs per phone at once) SHALL be 6.
.github/workflows/exercise-clips.yml SHALL render up to 40 clips at once (max-parallel 40). One build check SHALL
use at most 11 machines at once, pinned by a test. Comments that name the account's machine limit SHALL say 40 jobs
at once, and 5 Macs for the iPhone workflow. The iPhone workflow's Mac groups SHALL stay as they are. The system map
row F-server-602 SHALL say "GitHub Pro: 40 jobs at once, 5 Mac".

#### Scenario: phone re-runs per phone
- **WHEN** the release check packs 13 partial phone parts with the default limit
- **THEN** it gets 1 to 6 runs that hold every part once

#### Scenario: exercise clips
- **WHEN** a clip batch is started by hand
- **THEN** up to 40 clips render at once

#### Scenario: the build check's machine guard
- **WHEN** a test counts one build check's machines, leaving out scope, inherit and tell-robot
- **THEN** the count is at most 11

#### Scenario: still works: Mac groups stay 5
- **WHEN** ios.yml on the land branch is compared with main
- **THEN** no max-parallel line and no Mac group changed

#### Scenario: still works: the release check's partial runs
- **WHEN** the release preflight packs a phone's re-runs
- **THEN** it packs up to RERUN_RUNS (6) runs and the existing pack tests pass with an explicit limit of 3

### Requirement: The gain on 40 machines is measured

scripts/ci/machine_load.py <YYYY-MM-DD> SHALL only read GitHub run records and SHALL print 3 lines: the day's full
build checks (a ci.yml run, first try, success or failure, with a journeys part; minutes from the run's start to its
last job's end; median, p90 and count), the most jobs running at once and the minutes with more than 20 running
(each job once; an end sorts before a start at the same second), and the numbers before GitHub Pro. It SHALL be run
on the first weekday after landing whose peak is above 20; its lines SHALL go to
openspec/changes/machine-wait/pro-gain.md before verify, and the planning chat SHALL tell the owner the result in
plain words.

#### Scenario: a busy day on 40 machines
- **WHEN** it runs for a day whose peak is above 20
- **THEN** it prints the 3 lines and they go to pro-gain.md

#### Scenario: a day with no full build check
- **WHEN** no full build check ran that day
- **THEN** line 1 says "no full build check ran" and lines 2 and 3 still print

#### Scenario: an end and a start in the same second
- **WHEN** one job ends in the same second another starts
- **THEN** the peak counts 1, not 2

#### Scenario: a job listed twice
- **WHEN** the job lists hold the same job twice
- **THEN** it counts once

#### Scenario: a wrong day
- **WHEN** the argument is not a date like 2026-12-22
- **THEN** it prints the usage line and exits 2

### Requirement: A branch with no merge base keeps the old hold rule (today)

When git finds no merge base between main and a land branch, the landing robot's state() SHALL hand the owed-lock
hold no file list (None), and every overdue lock SHALL hold that branch (the rule before change wait-guard). A test
of its own SHALL pin this (change wait-guard's verify, 17 Dec 2026).

#### Scenario: no merge base
- **WHEN** git merge-base prints nothing for main and the branch's head
- **THEN** state() hands the hold paths None and every overdue lock holds the branch

### Requirement: A renamed file counts under its old and its new path

The robot's own-file list for a land branch (state()) and the phone planner's file list (phones_state()) SHALL list
a renamed file under both its old and its new path (`git diff --no-renames`), so a renamed test or flow still gets
the checks and holds of both places.

#### Scenario: a renamed test
- **WHEN** a land branch renames tests/old_test.py to tests/new_test.py
- **THEN** the owed-lock hold gets both paths

#### Scenario: a renamed phone flow
- **WHEN** a land branch renames a phone flow
- **THEN** the phone planner reads the branch's files with --no-renames, so both paths reach it

#### Scenario: still works: the robot's other rules
- **WHEN** the landing robot's existing tests run (scripts/ci/test_land.py)
- **THEN** every one passes

#### Scenario: still works: a branch without phone files lands as before
- **WHEN** a land branch changes no phone file
- **THEN** the robot lands it without phone runs, as before
