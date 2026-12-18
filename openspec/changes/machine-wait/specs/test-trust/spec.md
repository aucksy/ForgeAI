# test-trust (delta: machine-wait)

## ADDED Requirements

### Requirement: Build-check journeys parts upload their own pictures and traces (today)

The build check (.github/workflows/ci.yml) SHALL run the admin journeys in 3 parts, "journeys (1 of 3)" to
"journeys (3 of 3)". Each part SHALL upload its pictures as dashboard-uat-pictures-<part> and, after a failure, its
traces as admin-journeys-traces-<part>. A light push SHALL skip the journeys and every join.

#### Scenario: still works: a light push skips the journeys
- **WHEN** a push changes only files that make the scope level "light"
- **THEN** the 3 journeys parts are skipped and no join runs

### Requirement: A finished build check offers one pictures and one traces download (today)

A finished check SHALL offer one pictures download named dashboard-uat-pictures (kept 7 days) and, after a red part,
one traces download named admin-journeys-traces (kept 3 days, each part in its own folder). A failed join SHALL
leave the part downloads in place and SHALL never turn the check red. (F406 part 3; change faster-check, R-1068,
17 Dec 2026, "Downloads keep their names".)

#### Scenario: a full check with every part green
- **WHEN** a code push runs the 3 journeys parts and all of them pass
- **THEN** the run's downloads list dashboard-uat-pictures once and no dashboard-uat-pictures-1, -2 or -3

#### Scenario: a check with a red part
- **WHEN** journeys (2 of 3) fails a test
- **THEN** the run's downloads list admin-journeys-traces once, with one folder per part that uploaded traces
- **AND** dashboard-uat-pictures once

### Requirement: The last journeys part joins the pictures

The separate build-check job "journeys-pictures" SHALL be gone. Each journeys part SHALL, after its own pictures
upload, run the step "Is this the last journeys part?" (scripts/ci/journeys_last.py, step id `last`, 3 minutes,
continue-on-error), which reads the run's job list from GitHub; the journeys job SHALL have the permissions
`actions: read` and `contents: read`. The download names SHALL stay dashboard-uat-pictures and admin-journeys-traces.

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

#### Scenario: a red part gets one traces download
- **WHEN** any part failed and the last part joins the pictures
- **THEN** it also joins the traces into admin-journeys-traces

#### Scenario: a green check has no traces join
- **WHEN** every part passed
- **THEN** the traces join is skipped in every part

#### Scenario: still works: one set of pictures
- **WHEN** a full build check ends on the land branch
- **THEN** its downloads list one dashboard-uat-pictures and no part download, as on main before this change, and
  its size is within 10% of the newest successful full check on main

#### Scenario: still works: the robot is told after every job
- **WHEN** a build check ends
- **THEN** the tell-robot job needs every other job of ci.yml (the list no longer names journeys-pictures) and the
  landing robot gets the run's end

### Requirement: Exactly one journeys part joins

A part SHALL NOT join when another part's step "One set of UAT pictures (dashboard-uat-pictures)" has started, or
has ended without being skipped, even when that part has ended. When two parts run the step "Is this the last
journeys part?" at once, the higher part number SHALL join. A part whose join was skipped SHALL count as ended. A
part SHALL join the traces only when it joins the pictures and some part failed.

#### Scenario: two parts decide at once
- **WHEN** part 1 has ended and parts 2 and 3 run the step "Is this the last journeys part?" at the same time
- **THEN** part 2 prints "part 2 of 3 is not the last to end: the last part joins the pictures" and joins nothing,
  and part 3 joins the pictures alone
- **AND** no part waits 60 seconds and no join step fails

#### Scenario: a part whose join was skipped counts as ended
- **WHEN** part 1 has ended and part 2's join step was skipped while part 2 is still ending
- **THEN** part 3 joins the pictures without waiting for part 2's end

#### Scenario: a part that joins or joined means this part joins nothing
- **WHEN** another part's join step has started, or has ended without being skipped
- **THEN** this part joins nothing, whether or not that part has ended

### Requirement: A part waits a short time for a part that is about to decide

When another part has started its pictures upload but has not reached the step "Is this the last journeys part?",
or has passed it and its join step has not started, the part SHALL ask GitHub again every 10 seconds for up to 60
seconds, and then join.

#### Scenario: another part is between its upload and its decision
- **WHEN** part 1 has ended, part 3 runs its decision step, and part 2 has started its pictures upload but not its
  decision step
- **THEN** part 3 asks GitHub again every 10 seconds; when part 2 then runs its decision step, part 2 joins nothing
  and part 3 joins the pictures
- **AND** when part 2 still has not reached its decision step after 60 seconds, part 3 joins, and part 2 then sees
  part 3's join and joins nothing

### Requirement: A join never turns a part red

A part that cannot read the job list, or finds fewer than the 2 other parts, SHALL NOT join, and the step SHALL
never turn the part red. A cancelled run SHALL NOT join.

#### Scenario: GitHub cannot be read
- **WHEN** the step cannot read the run's job list
- **THEN** it prints "could not read the run's jobs", writes last=false and traces=false, the part stays green, and
  the part downloads stay as they are

#### Scenario: fewer parts found
- **WHEN** the run's job list holds fewer than the 2 other journeys parts
- **THEN** no part joins and the part downloads stay

#### Scenario: still works: a cancelled run joins nothing
- **WHEN** a newer push cancels the run
- **THEN** the step "Is this the last journeys part?" and both joins are skipped

### Requirement: Maestro driver deaths get one more try (today)

The Android phone runner (apps/mobile/qa/run-device-qa.sh, its `maestro` wrapper) SHALL free Maestro's driver and
run a red flow once more when the flow's console names a driver death (DeviceServerDiedException,
MaestroDriverStartupException) or its report names DeviceServerDiedException, and SHALL never run it again when the
flow failed a real step ("Assertion is false", "Element not found", "No visible element"). (R-375, 6 Nov 2026.)

#### Scenario: the driver did not start
- **WHEN** a red flow's console says "MaestroDriverStartupException"
- **THEN** the driver is freed and the flow runs once more

#### Scenario: still works: a real failed step is never retried
- **WHEN** a red flow's console says "Assertion is false" and also "DeviceServerDiedException"
- **THEN** the flow is not run again

### Requirement: The labeller calls driver deaths and busy ports cloud faults (today)

The labeller (scripts/ci/qa_label.py) SHALL call a driver death the cloud fault "Maestro's phone driver died or did
not start", and "Failed to bind" the cloud fault "a port was refused or busy".

#### Scenario: still works: a busy port is a cloud fault
- **WHEN** the labeller reads "Failed to bind to address 0.0.0.0/0.0.0.0:7001" next to a failure
- **THEN** the label is the cloud fault "a port was refused or busy"

### Requirement: The two phone-changing parts run once (today)

The two parts named in NO_RETRY in apps/mobile/qa/run-device-qa.sh (u775 and u731) SHALL run once as a whole part
(R-1069).

#### Scenario: still works: a green one-try part runs once
- **WHEN** a part named in NO_RETRY passes
- **THEN** it ran once: a partial phone run logs "PART <name> PASSED on its first try (it never runs twice)", and a
  whole phone run's uat job ends green with the part run once from its chain

### Requirement: A phone driver death before the first step gets its one more try

The wrapper SHALL also count "Device server died" (console or report) and "Failed to bind to address" (console) as
driver-death words, and the labeller's driver rule SHALL also match "Device server died". One test SHALL check that
the wrapper and the labeller's driver rule both name DeviceServerDiedException, MaestroDriverStartupException and
"Device server died".

#### Scenario: the 17 Dec line in a normal part
- **WHEN** a red flow's console holds "Device server died during 'deviceInfo' on emulator-5554 (1104ms since last
  byte): StatusRuntimeException: UNAVAILABLE" (run 50126116294) and QA_ONE_TRY_PART is empty
- **THEN** the driver is freed and the flow runs once more
- **AND** the log says "Maestro's phone driver died or did not start before the flow ran (...); freeing it and
  running the part once more"

#### Scenario: the labeller calls the 17 Dec line a cloud fault
- **WHEN** the labeller reads that console line with no step record
- **THEN** the label is the cloud fault "Maestro's phone driver died or did not start", never UNKNOWN, so it holds
  no push

#### Scenario: a busy port
- **WHEN** a red flow's console says "Failed to bind to address" and QA_ONE_TRY_PART is empty
- **THEN** the driver is freed and the flow runs once more

#### Scenario: the words stay together
- **WHEN** a test reads the wrapper's text and the labeller's driver rule
- **THEN** both name DeviceServerDiedException, MaestroDriverStartupException and "Device server died"

### Requirement: A one-try part runs a dead flow again only when it took no step

part_u775 and part_u731 SHALL each declare QA_ONE_TRY_PART as a local set to its own name, so the rule holds when
upart runs them and when a whole phone run's chain calls them. In such a part a flow SHALL run once more only when
no commands*.json under its test-output folder holds a step status COMPLETED or WARNED; otherwise, or with no
test-output folder, it SHALL NOT run again and the log SHALL say so. Every other part SHALL keep today's rule.

#### Scenario: a one-try part whose flow took no step
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and no commands*.json under the test-output
  folder holds a COMPLETED or WARNED step
- **THEN** the driver is freed and the flow runs once more
- **AND** the log says "Maestro's phone driver died before the flow took a step (...); this one-try part runs the
  flow once more because nothing on the phone changed"

#### Scenario: a one-try part whose flow took a step
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and a commands*.json holds a COMPLETED step
- **THEN** the flow is not run again (a second run would repeat a phone-changing step on a changed phone)
- **AND** the log says "Maestro's phone driver died in one-try part <name> after the flow took a step, or with no
  step record to read (...); it is not run again"
- **AND** the part ends red and the labeller calls it the cloud fault "Maestro's phone driver died or did not
  start", never an app bug

#### Scenario: a one-try part with no step record
- **WHEN** QA_ONE_TRY_PART is set, the console names a driver death, and the call has no --test-output-dir
- **THEN** the flow is not run again and the log says "it is not run again"

#### Scenario: every one-try part names itself
- **WHEN** a test reads NO_RETRY and the first `local` line of each part function it names
- **THEN** each of those lines sets QA_ONE_TRY_PART to that part's name

#### Scenario: a one-try part in a whole phone run
- **WHEN** a whole phone run's uat chain calls part_u775 straight, not through upart, and its driver dies after a
  step
- **THEN** the flow is not run again, as in a partial run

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

#### Scenario: the next number sees the other branches
- **WHEN** main's highest number is TF-123 and a land branch holds TF-124
- **THEN** the next free number is TF-125

### Requirement: The fault check names clashing numbers

`test_faults.py check` SHALL also name a number used by 2 or more rows and a number main holds for another fault,
each line ending "run python3 scripts/ci/test_faults.py renumber".

#### Scenario: the replay on the real branches
- **WHEN** `test_faults.py check --ref <branch>` runs for every origin/land/* branch
- **THEN** every number a branch uses for another fault than main's is named (the plan found 4)

### Requirement: A push with clashing fault numbers stops

A push to land/ or main that changes the fault log SHALL stop while the pushed log has a clash, naming the numbers
and "run python3 scripts/ci/test_faults.py renumber". A push to any other branch SHALL go on.

#### Scenario: a push that reuses main's number stops
- **WHEN** a push to land/x changes the fault log and its TF-123 row is another fault than main's TF-123
- **THEN** the push stops with "the fault log's numbers clash with main's", naming TF-123 and "run python3
  scripts/ci/test_faults.py renumber"

#### Scenario: an edited row is not a clash
- **WHEN** a branch fills in the lock of main's TF-123 (the same runs)
- **THEN** the push goes on

#### Scenario: a push to a plan branch goes on
- **WHEN** a push to plan/x changes the fault log and its TF-123 row is another fault than main's TF-123
- **THEN** the push goes on; the push of the land branch that carries the row stops it later

#### Scenario: still works: the overdue-unknown hold
- **WHEN** a push carries an overdue UNKNOWN fault row
- **THEN** the existing hold still stops it with its own line (the clash check runs only when that hold found
  nothing)

#### Scenario: still works: a push that does not change the fault log
- **WHEN** a push changes no line of docs/qa/test-faults.jsonl
- **THEN** no clash check runs and the push goes on as before

### Requirement: renumber gives clashing rows new numbers

`test_faults.py renumber` SHALL give each clashing row a new number in file order. For a clash with main it SHALL
rewrite the old number in the log's lines that are not main's and in the lines this branch added to its other
changed files. For two branch rows with one number the first SHALL keep it and only the later row's own number SHALL
change, with a warning that references were not changed.

#### Scenario: renumber after a rebase
- **WHEN** the log holds main's TF-123 and the branch's TF-123 for another fault, and a line the branch added to
  another file names TF-123
- **THEN** renumber gives the branch row the next free number, rewrites that added line, leaves main's lines
  untouched, and prints each change

#### Scenario: two branch rows with one number
- **WHEN** two rows that are not on main both have TF-130
- **THEN** the first keeps TF-130, the second gets the next free number, references to TF-130 stay as they are, and
  the output says to fix them by hand

### Requirement: renumber says what it did

renumber SHALL print each change, print "nothing to renumber" when there is none, and say that commit messages keep
the old numbers. docs/LANDING.md SHALL say what to do on a rebase conflict in the fault log.

#### Scenario: nothing to renumber
- **WHEN** no number clashes
- **THEN** renumber prints "nothing to renumber" and changes no file

#### Scenario: the landing guide says what to do
- **WHEN** a chat meets a rebase conflict in docs/qa/test-faults.jsonl
- **THEN** the section "A clash in the fault log's numbers" of docs/LANDING.md tells it to keep both sides' lines,
  finish the rebase, run python3 scripts/ci/test_faults.py renumber, commit and push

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

### Requirement: The iPhone share-picture step has room

The share step's limit SHALL be 45 minutes (1.4 times the slowest finished run, 31.4 minutes over 36 runs since
18 Nov 2026, rounded up), pinned by a test.

#### Scenario: a slow share run finishes
- **WHEN** the share flows take 40 minutes
- **THEN** the step ends by itself (limit 45 minutes)

#### Scenario: the pin of the limit
- **WHEN** a test reads ios.yml
- **THEN** the share step has "timeout-minutes: 45"

### Requirement: The Mac clock always goes back after the share step

The line that moves the Mac clock ahead SHALL also create the marker file $RUNNER_TEMP/r858-clock-ahead; the share
step's clock-back lines SHALL remove it. The step "Put the Mac clock back after the share step (R-858)", right after
the share step, SHALL run whenever the share step was not skipped (continue-on-error, 2 minutes) and SHALL put the
clock back when the marker is there. A test SHALL pin this.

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

#### Scenario: the pin of the clock step
- **WHEN** a test reads ios.yml
- **THEN** the clock step comes right after the share step, and every clock-ahead line creates the marker

### Requirement: Every limit sized for the account's machines fits 40 jobs and 5 Macs

GitHub Pro (owner, 18 Dec 2026: "yeah I will pay"; "it should be used to its fullest") runs 40 jobs at once and 5
Macs. scripts/ci/phone_gate.py RERUN_RUNS (partial phone re-runs per phone at once) SHALL be 6. One build check
SHALL use at most 11 machines at once, pinned by a test. The iPhone workflow's Mac groups SHALL stay as they are.

#### Scenario: phone re-runs per phone
- **WHEN** the release check packs 13 partial phone parts with the default limit
- **THEN** it gets 1 to 6 runs that hold every part once

#### Scenario: the build check's machine guard
- **WHEN** a test counts one build check's machines, leaving out scope, inherit and tell-robot
- **THEN** the count is at most 11

#### Scenario: still works: Mac groups stay 5
- **WHEN** ios.yml on the land branch is compared with main
- **THEN** no max-parallel line and no Mac group changed

#### Scenario: still works: the release check's partial runs
- **WHEN** the release preflight packs a phone's re-runs
- **THEN** it packs up to RERUN_RUNS (6) runs and the existing pack tests pass with an explicit limit of 3

### Requirement: Exercise clips keep half of the machines

.github/workflows/exercise-clips.yml SHALL keep rendering at most 20 clips at once (max-parallel 20), half of
GitHub Pro's 40, so build checks keep the other half; its comment SHALL say why.

#### Scenario: still works: exercise clips render 20 at once
- **WHEN** a clip batch is started by hand
- **THEN** up to 20 clips render at once, and build checks started meanwhile still find free machines

### Requirement: The account's machine limits are written where people read them

Comments that name the account's machine limit SHALL say 40 jobs at once, and 5 Macs for the iPhone workflow. The
system map row F-server-602 SHALL say "GitHub Pro: 40 jobs at once, 5 Mac". The open specs of faster-check and
release-gate-per-test SHALL name the 11-machine guard and RERUN_RUNS.

#### Scenario: the open specs say the new limits
- **WHEN** the specs of faster-check and release-gate-per-test (or openspec/specs/test-trust, once they are
  archived) are read
- **THEN** one build check needs at most 11 of the 40 jobs GitHub Pro runs at once, and the re-runs per phone are
  RERUN_RUNS (6)

### Requirement: machine_load.py reads one day's machine use

scripts/ci/machine_load.py <YYYY-MM-DD> SHALL only read GitHub run records and SHALL print 3 lines: the day's full
build checks (a ci.yml run, first try, success or failure, with a journeys part; minutes from the run's start to its
last job's end; median, p90 and count), the most jobs running at once and the minutes with more than 20 running
(each job once; an end sorts before a start at the same second), and the numbers before GitHub Pro.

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

### Requirement: The gain on 40 machines is measured

Before verify, the build chat SHALL run machine_load.py once for the latest weekday (Monday to Friday, UTC) that
has ended and SHALL write its 3 lines to openspec/changes/machine-wait/pro-gain.md. When that day's peak is 20 or
less, pro-gain.md SHALL also say that the planning chat measures again on the first busy weekday. Verify and archive
SHALL NOT wait for a busy day. The build chat's final report SHALL give the owner the result in plain words.

#### Scenario: a busy day on 40 machines
- **WHEN** the latest weekday's peak is above 20
- **THEN** pro-gain.md holds its 3 lines, and the report gives the owner the minutes per check against 40.8 before
  and the most machines used at once

#### Scenario: a quiet day
- **WHEN** the latest weekday's peak is 20 or less
- **THEN** pro-gain.md holds its 3 lines and the line "The planning chat measures again on the first busy weekday.",
  and verify goes on

### Requirement: The phone planner counts a renamed file under its old and its new path

The phone planner's file list (scripts/ci/land.py phones_state()) SHALL read the branch's changed files with
`git diff --no-renames --name-only`, so a renamed phone flow or test reaches it under its old and its new path.

#### Scenario: a renamed phone flow
- **WHEN** a land branch renames a phone flow
- **THEN** the phone planner reads the branch's files with --no-renames, so both paths reach it

#### Scenario: still works: the robot's other rules
- **WHEN** the landing robot's existing tests run (scripts/ci/test_land.py)
- **THEN** every one passes

#### Scenario: still works: a branch without phone files lands as before
- **WHEN** a land branch changes no phone file
- **THEN** the robot lands it without phone runs, as before

## MODIFIED Requirements

### Requirement: An overdue lock holds only the branches it touches

land.owed_hold SHALL hold a branch only for overdue rows whose area matches at least one of the branch's own changed
files (merge-base with main to the branch head; a renamed file counts under its old and its new path). When those
files are not known, every overdue row SHALL hold it. The held line SHALL name only the rows that touch the branch,
each with its area.

#### Scenario: a phone-test lock holds a branch that changes app code or phone tests
- **WHEN** TF-071 (qa-device.yml) is overdue and a green branch changes apps/mobile/src/app/a.tsx,
  apps/dashboard/src/x.tsx, apps/dashboard/e2e-live/support.mjs, apps/mobile/qa/uat-x.yaml or .maestro/ios/ios-x.yaml
- **THEN** the robot holds it with "held: 1 fault-log lock(s) owed past 7 days touch this branch: TF-071 (... holds
  branches that change app code or phone tests (...))"

#### Scenario: a phone-test lock lets other work land
- **WHEN** TF-071 is overdue and a green branch changes only scripts/ci, .github/workflows, deploy/panel/worker.js,
  docs or openspec files
- **THEN** the robot lands it as if no lock were overdue

#### Scenario: an iPhone fault holds both phone-test folders
- **WHEN** TF-119 (ios.yml, flow-timing) is overdue
- **THEN** a branch that changes apps/mobile/qa/sub-inuse-close.yaml or .maestro/ios/sub-ios-inuse-close.yaml is
  held

#### Scenario: a unit-test lock holds branches that change app or server code or a JS test
- **WHEN** a ci.yml fixture-fixed-date row is overdue
- **THEN** a branch that changes deploy/panel/payBudget.test.mjs, deploy/panel/pay.js, apps/mobile/src/a.ts or
  supabase/migrations/1.sql is held, and one that changes only scripts/ci/land.py and scripts/ci/test_land.py lands

#### Scenario: a card lock holds branches that change a card
- **WHEN** a card-paperwork row is overdue
- **THEN** a branch that changes docs/changes/R-1.json is held and a branch that changes only scripts lands

#### Scenario: a checker lock holds branches that change checks
- **WHEN** a checker-wrong-rule row is overdue
- **THEN** a branch that changes scripts/ci/tap_lint.py, .github/workflows/ci.yml or apps/mobile/qa/r705_narrow.py
  is held, and one that changes only apps/mobile/src or docs/qa/test-faults.jsonl lands

#### Scenario: a cause with no area still holds every branch
- **WHEN** a lint-not-run-before-push, doc-list-missing-row, app-bug or unknown row is overdue
- **THEN** every branch is held, as before this change

#### Scenario: files not known keep the old rule
- **WHEN** owed_hold gets no file list (paths None), or state() finds no merge base, or its git diff fails
- **THEN** every overdue row holds the branch

#### Scenario: the robot passes the branch's own files
- **WHEN** state() checks a green branch for an owed-lock hold
- **THEN** owed_hold gets the files of `git diff --no-renames --name-only <merge-base> <head>`

#### Scenario: a renamed test
- **WHEN** a land branch renames tests/old_test.py to tests/new_test.py
- **THEN** owed_hold gets both paths

#### Scenario: the replay on the real branches
- **WHEN** build/replay_hold.py runs after the edits for 19, 20, 21, 23 and 25 Dec
- **THEN** the old rule holds every waiting branch, and the new rule holds only branches with a phone or tests
  count above 0 (17 Dec plan run: 19 of 19 against 8 of 19 on 19 Dec)
