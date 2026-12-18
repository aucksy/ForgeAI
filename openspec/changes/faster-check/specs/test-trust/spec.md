# test-trust (delta: faster-check)

## Purpose

The build check every change passes is fast and loses nothing; the landing robot stays inside GitHub's API budget; a
notes push never reaches main past the check that reads it.

## ADDED Requirements

### Requirement: The build check runs as parallel jobs and loses no step

ci.yml SHALL run the quick checks in the job `check` and the heavy checks in the jobs `mobile`, `mobile-zones`,
`panel` and `journeys` (3 parts) at the same time, and every step the one `check` job had on 16 Dec 2026 SHALL still
run in some job, under the same name and with the same command.

#### Scenario: a code push runs every heavy job
- **WHEN** a push changes a file under apps/
- **THEN** the CI run has the jobs check, mobile, mobile-zones, panel, journeys (1 of 3) to journeys (3 of 3),
  database and razorpay-test-mode, and each heavy job runs its steps

#### Scenario: still works: a light push inherits as before
- **WHEN** a push changes only docs/ and the branch's last full push run passed
- **THEN** `check` runs, the heavy jobs show "skipped" (never green), and the run carries `dashboard-dist` over

#### Scenario: a red test in one journeys part makes the run red
- **WHEN** one admin journey test fails in part 2 of 3
- **THEN** the job "journeys (2 of 3)" is red, the other parts finish, the CI run is red and the robot's RED line
  names the job

#### Scenario: no step was lost in the split
- **WHEN** test_cloud_checks_guard_main.py runs
- **THEN** every name in OLD_CHECK_STEPS is a step of some job, and every quick test file still runs in `check`

#### Scenario: the check is fast
- **WHEN** the CI run of a code push ends
- **THEN** each job's own time, with free machines, is at most 13 minutes (was "13 minutes from start to end"; planning
  chat decision, 18 Dec 2026, after verify: the start-to-end time also holds the wait for a free machine), against 35 to
  39 minutes before for the one build check job

#### Scenario: two build checks side by side fit the account
- **WHEN** test_cloud_checks_guard_main.py counts the jobs of one build check that run at the same time
- **THEN** they need at most 11 machines, so two build checks and two whole phone runs fit in the 40 jobs GitHub
  Pro runs at once for the account (machine-wait, 18 Dec 2026)

### Requirement: A newer push stops only its own branch's older check

ci.yml SHALL stop the older CI run of a land/ branch when a newer push to that branch starts one, and SHALL never stop
a run of main, a tag or a pull request.

#### Scenario: two quick pushes to a land branch
- **WHEN** a chat pushes twice to land/x within a minute
- **THEN** the first push's CI run ends "cancelled" and the second runs to its end

#### Scenario: still works: main keeps every run
- **WHEN** two notes pushes reach main within a minute
- **THEN** both CI runs run to their end

### Requirement: Downloads keep their names

The CI run SHALL provide `dashboard-dist` from the panel job, only when every panel step before it passed, and one
`dashboard-uat-pictures` download joined from the 3 journeys parts.

#### Scenario: still works: the deploy takes the built panel
- **WHEN** a full CI run passes
- **THEN** its downloads include `dashboard-dist`, and a later light push's `inherit` job carries it over

#### Scenario: a red panel check keeps the build back
- **WHEN** the panel typecheck or a panel unit test fails
- **THEN** the run has no `dashboard-dist` download from that run

#### Scenario: one set of pictures
- **WHEN** the 3 journeys parts end
- **THEN** the run has one download `dashboard-uat-pictures` with the pictures of all 3 parts, and after a failure one
  download `admin-journeys-traces` with each part's traces in its own folder

### Requirement: A push always runs the quick check that reads what it changes

The pre-push check SHALL run a quick step whenever the push changes a file that step reads (the fault log, the
tracker and store-truth files, the cards, the fixed-dates allow list), whatever the step's time on the laptop, up to
120 seconds; every docs/ path a quick step's own script names SHALL be either read (READS) or named as not read.

#### Scenario: a fault-log push
- **WHEN** a push changes docs/qa/test-faults.jsonl
- **THEN** the pre-push check runs "Test-fault log rows are valid (R-928)" before the push

#### Scenario: still works: a notes push that changes nothing a check reads
- **WHEN** a push changes only docs/CLAUDE-NOTES.md
- **THEN** the pre-push check skips the slow steps as before

#### Scenario: a step that reads the change but hangs
- **WHEN** a push changes a file a step reads and that step took over 120 seconds on the laptop last time
- **THEN** the pre-push check leaves it to land CI and says why

#### Scenario: a new docs file in a quick step's script
- **WHEN** a quick step's script starts to name a docs/ path that is in neither READS nor NAMED_NOT_READ
- **THEN** test_prepush_fast.py fails and names the script, the step and the path

### Requirement: Journeys a push reaches are a note only where the landing robot runs them

The R-895 step SHALL list the cross-role journeys a push reaches and SHALL NOT fail for them on a land/ branch that is
not a release branch and whose tip has no "Phones-skip:" or "Fixes red:" line, and on the robot's own re-check of a
landed commit on main (workflow_dispatch). Everywhere else it SHALL still fail a push that reaches a journey without
updating it or naming it in "Journeys-checked:". It SHALL still fail everywhere a push that removes words a flow, spec
or unit test expects, or changes a line a unit test pins.

#### Scenario: R-687 again, on a land branch
- **WHEN** a push to land/x changes the desk's Yes words that journeys J4 and J5 use, with no "Journeys-checked:"
  line and no skip line
- **THEN** the step passes and its summary says "Journeys that check what you changed: J4, J5. The landing robot runs
  them on this land branch before it lands"

#### Scenario: a skip line keeps the old rule
- **WHEN** the same push's tip says "Phones-skip: <why>" or "Fixes red: <run>", or the branch is land/release-<v>
- **THEN** the step fails with "journey J4 checks what you changed" and the "Journeys-checked:" fix text, because the
  robot runs no phone test for that push

#### Scenario: still works: a direct push to main keeps the old rule
- **WHEN** a push straight to main ("Direct to main because:") reaches journey J4
- **THEN** the step fails unless the push updates J4 or names it in "Journeys-checked:"

#### Scenario: the robot's re-check of a landed commit
- **WHEN** the robot starts ci.yml on main for a commit it landed
- **THEN** the step lists the journeys and does not fail for them

#### Scenario: still works: removed words still fail
- **WHEN** a push removes words a phone flow still checks
- **THEN** the step fails and names the flow

### Requirement: The landing robot stays inside GitHub's API budget

land.py SHALL read each GitHub list once per robot run, read one runs list per phone workflow for every branch and
the branch's own runs before it starts a phone run, park a branch with no push for 72 hours only when fewer than 300
calls are left this hour, start no phone run under 100 calls left this hour, and end every report with its call count.

#### Scenario: many branches, one list
- **WHEN** a robot run reads the Device QA runs of land/a and land/b
- **THEN** it makes one API call for both

#### Scenario: an old run is never started twice
- **WHEN** a branch's phone run is older than the newest 100 runs of its workflow
- **THEN** the robot asks GitHub for that branch's own runs, finds it, and starts nothing

#### Scenario: an old branch on a low hour
- **WHEN** a CI run's end starts the robot, its first reads show 50 calls left, and land/old has had no push for 4
  days
- **THEN** the robot spends no API call on land/old and lists it as parked; the next timer run reads it

#### Scenario: still works: an old branch with calls to spare
- **WHEN** a CI run's end starts the robot, 900 calls are left, and land/old has had no push for 4 days
- **THEN** the robot reads land/old as before

#### Scenario: still works: a release branch is never parked
- **WHEN** land/release-0.86.0 has had no push for 4 days
- **THEN** every robot run reads it

#### Scenario: low budget
- **WHEN** GitHub says 5 calls are left this hour and a branch has a phone run to start
- **THEN** the robot starts none, says so, still cancels that branch's runs of an older push, and still lands
  branches that are ready

#### Scenario: the timer
- **WHEN** no build check or phone run ends for an hour
- **THEN** the robot still runs from the timer, which land.yml sets to minutes 7, 22, 37 and 52 (GitHub may start a
  timer run late or drop one when busy)
