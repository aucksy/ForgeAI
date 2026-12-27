# test-trust Specification

## Purpose

An owed test lock (a fault-log row whose check is not built yet) puts pressure only where its fault can come back:
on land branches that change the files that fault comes back through. Robot, workflow, doc and plan work keeps
landing.

The phone tests a change touches also pass on its land/ branch before the landing robot moves main to it; for that
part the readers are the owner, Claude chats, the landing robot, the release check and the nightly runs.

User states (new, returning, signed out, verified, paused, offline, second phone and the rest) do not apply: this is
the landing robot in GitHub Actions; no member, owner, staff or HQ screen changes.

## Requirements

### Requirement: An owed lock expires after 7 days (today)

test_faults.owed_due SHALL be the row's date (or 11 Dec 2026 for older rows) plus 7 days, India dates. A row is
overdue when its lock starts "owed:" and its due day is before today (India time). R-993, owner 11 Dec 2026.

#### Scenario: a row due 18 Dec
- **WHEN** a row dated 2026-12-11 has lock "owed:R-932"
- **THEN** it is not overdue on 2026-12-18 and is overdue on 2026-12-19 (from 18 Dec 18:30 UTC)

### Requirement: Exemptions from the hold (today)

A release branch (land/release-*), a branch whose tip message has "Fixes red: <run id>", and a branch whose fault
log gives any overdue row a lock commit SHALL never be held by an owed lock.

#### Scenario: still works: a release branch lands
- **WHEN** a lock is overdue and land/release-0.86.0 is green
- **THEN** the robot lands it

#### Scenario: still works: a red-main fix lands
- **WHEN** a lock is overdue and a branch's tip says "Fixes red: 4812345"
- **THEN** the robot lands it

#### Scenario: still works: a branch that builds an overdue lock lands
- **WHEN** a lock is overdue and the branch's fault log gives one overdue row a lock commit
- **THEN** the robot lands it, whatever files it changes

### Requirement: Each row has a lock area

test_faults.lock_area SHALL give each row one area. A test fault (flow-scroll, flow-timing,
part-leans-on-earlier-part, new-test-not-run-alone, fixture-fixed-date, test-expects-old-words,
test-missing-native-stub, test-typecheck, outside-service-blip) of a phone workflow (qa-device.yml, qa-journeys.yml,
ios.yml, ios-release.yml) SHALL be "phone"; the same causes of any other workflow "tests"; card-paperwork "cards";
checker-reads-system-ui, checker-wrong-rule and whole-run-cancelled "checks"; every other cause "all".

#### Scenario: the areas of the real rows
- **WHEN** lock_area reads TF-071 (qa-device.yml, test-expects-old-words), TF-097 (ci.yml, fixture-fixed-date),
  TF-099 (ios-release.yml, card-paperwork) and an app-bug row
- **THEN** it gives "phone", "tests", "cards" and "all"

### Requirement: Each area names the files its fault comes back through

test_faults.in_area SHALL match: "phone": apps/mobile/src/, apps/dashboard/src/, apps/dashboard/e2e-live/,
apps/mobile/qa/ and .maestro/ (every folder in land.PHONE_DIRS); "tests": apps/, deploy/, packages/, supabase/ and any
.test or .spec JS or TS file; "cards": docs/changes/; "checks": test_faults.is_check_path; "all": every file.

#### Scenario: the phone area keeps up with the robot's phone folders
- **WHEN** test_land.py checks every folder in land.PHONE_DIRS
- **THEN** in_area("phone", ...) is true for each

#### Scenario: robot tests are not in the tests area
- **WHEN** in_area("tests", "scripts/ci/test_land.py") runs
- **THEN** it is false (robot tests are checks)

### Requirement: An overdue lock holds only the branches it touches

land.owed_hold SHALL hold a branch only for overdue rows whose area matches at least one of the branch's own changed
files (merge-base with main to the branch head). When those files are not known, every overdue row SHALL hold it.
The held line SHALL name only the rows that touch the branch, each with its area.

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
- **THEN** owed_hold gets the files of `git diff --name-only <merge-base> <head>`

#### Scenario: the replay on the real branches
- **WHEN** build/replay_hold.py runs after the edits for 19, 20, 21, 23 and 25 Dec
- **THEN** the old rule holds every waiting branch, and the new rule holds only branches with a phone or tests
  count above 0 (17 Dec plan run: 19 of 19 against 8 of 19 on 19 Dec)

### Requirement: Locks that already exist are written down

docs/qa/test-faults.jsonl SHALL give these rows their lock and add the proof to "what": TF-087, TF-095, TF-096:
ad982cbdc (R-1050 fixed-dates guard); TF-099, TF-100: 1ced2e0fd (R-1050 card_ready.py first in a release); TF-085
(verdict APP_BUG): "n/a: app bug". TF-070 and TF-097 SHALL stay owed: their named commits do not catch their fault.

#### Scenario: the log stays valid
- **WHEN** `python scripts/ci/test_faults.py check --ref WORKTREE` runs after the log edit, and `--ref HEAD` after
  the commit
- **THEN** each prints "ok": every lock commit exists and changes a check

#### Scenario: TF-070 and TF-097 stay owed
- **WHEN** the log edit has run
- **THEN** TF-070 still says "owed:R-932" and TF-097 "owed:R-1048"

#### Scenario: the branch lands before the deadline
- **WHEN** land/wait-guard is green before 18 Dec 18:30 UTC
- **THEN** the robot lands it under the old rule (no lock is overdue yet)

### Requirement: The fault report names what a late lock holds

test_faults.py report SHALL print "OVERDUE: the landing robot holds land branches that change <area>" on an overdue
owed row, and `test_faults.py overdue` SHALL add "; it holds land branches that change <area>". docs/LANDING.md SHALL
say the same rule.

#### Scenario: still works: the release check prints the fault report
- **WHEN** release_preflight.py prints the fault report as information
- **THEN** each OWED line still names the row, its card and due day, and an overdue one names its area

#### Scenario: still works: the pre-push hook
- **WHEN** prepush_fast.py checks a push (it imports land.LAND_PREFIX, land.is_release_branch, land.FIXES_RED_RE)
- **THEN** it works as before (test_prepush_fast.py passes)

#### Scenario: still works: the robot's other rules
- **WHEN** test_land.py runs (landing, rebasing, paperwork drift, phone tests before landing, direct-check)
- **THEN** every existing test passes unchanged

### Requirement: Whole rounds run every part to its end

qa-device.yml SHALL NOT set QA_FAILFAST for any run. A red canary SHALL still cancel the whole round. The runner's
upart() SHALL print "PART <U> PASSED on its first try" when a u-part passes on its first try.

#### Scenario: a red part does not stop its piece
- **WHEN** part u750 fails twice in a piece of a whole round
- **THEN** the piece runs its later parts too, and each later u-part that passes prints its own green end line

#### Scenario: a red canary still stops the round (still works)
- **WHEN** the 0-canary piece fails, not only from cloud-machine faults
- **THEN** the step "A red canary stops the round" cancels the run, as before

### Requirement: Each phone lane starts from its newest finished round

For the default and owner phones the release check SHALL take as base the newest whole round on main on an ancestor
of the release commit (newest commit time first, then newest run) that ended green, red or timed out and whose plan
and build jobs passed. A cancelled round SHALL never be the base, and every cancelled round newer than the base SHALL
add the canary parts to the parts that must pass again.

#### Scenario: a red round is the base
- **WHEN** round 2 on commit C is red and round 1 on older commit A was green on its first try
- **THEN** round 2 is the base and only its red parts, and the parts the changes after C reach, must pass again

#### Scenario: a round made last on older code is not newer
- **WHEN** a round on older commit A was started after the round on commit C
- **THEN** the round on C is the base

#### Scenario: a round whose build failed says nothing
- **WHEN** the newest round's build job failed
- **THEN** the check passes over it, says why, and takes the next older round

#### Scenario: a round with one odd piece still counts
- **WHEN** the newest round has a piece with no job
- **THEN** the round is still the base, and every part of that piece must pass again

#### Scenario: the newest round cannot be read
- **WHEN** reading the newest red round's jobs fails
- **THEN** the release is blocked with a line naming that round and "could not be read", the report names the lane
  "re-check", and release_preflight starts no run for it

#### Scenario: a cancelled newer round
- **WHEN** a round newer than the base was cancelled
- **THEN** the canary parts (u444, u401) must pass again on the release commit

#### Scenario: a green whole round on the release commit (still works)
- **WHEN** a whole round on the release commit was green on its first try and nothing changed after it
- **THEN** the phone lane passes with nothing to re-run

### Requirement: The red parts come from each part's own end line

A piece that failed by itself on its first try, with a readable log, SHALL re-run every part except a part with its
own green end line ("PART <U> PASSED on its first try" or "FLAKY <U>:") and no red end line ("PART <U> FAILED
TWICE", "NO RETRY <U>:"). A piece SHALL re-run ALL its parts when it was cancelled or timed out (also a cancelled or
skipped job that GitHub kept no log for), has no job, or ran again after a re-run. When a FAILED piece's log cannot be
read, the release check SHALL name its round as unreadable, block the release ("re-check") and start nothing: a lost
log must never hide a real red (build find, 18 Dec 2026). A red or unknown part of the A..R chain SHALL bring the whole chain. A
piece that failed while every one of its parts shows its own green end line SHALL re-run all its parts. A piece whose
log does not show "status outside the u-parts: 0" (something outside its u-parts failed, such as the crash scan after
them, or the round is older than this change) SHALL re-run all its parts. A u-part whose function the runner cannot
find (exit 127) SHALL end red, and a command or function the shell cannot find anywhere in the run SHALL leave a
"[qa] COMMAND NOT FOUND" line and end the run red, outside the u-parts. When a
round's report job failed, the release check SHALL also re-run the parts that job's log names: a part that never ran;
every part of a piece that passed but whose evidence the job found wrong; and, when the round had more than 2
start-state resets, every part of each piece that had one (owner, 17 Dec 2026: "let's ensure that's not happening").
A cause SHALL count only from a line the part check printed itself ("shard check: ..." or "SHARD CHECK FAILED: ..."),
never from a step's script that the job log prints. It SHALL need a whole round, and say that "Re-run failed jobs" on
that round may clear it, only when that log names no cause the check knows, when a report step before the part check
(checkout, evidence download, evidence gather) did not end green, when no piece's evidence reached the part check,
when the report job timed out, was cancelled or is missing, or when a report step failed that the log does not explain;
when that log cannot be read, the check SHALL name the round as unreadable and start nothing, as for any round it
cannot read.

#### Scenario: only the red u-part
- **WHEN** a failed piece's log shows u750 FAILED TWICE, u702 PASSED on its first try and u439 FLAKY
- **THEN** only u750 (with the changed parts) must pass again; u702 and u439 count from the round

#### Scenario: a part that stopped halfway
- **WHEN** a failed piece's log shows clip began and no end line for it
- **THEN** clip must pass again

#### Scenario: a failure outside the u-parts (the crash scan)
- **WHEN** a failed piece's log shows u750 FAILED TWICE and u702 PASSED on its first try, and it ends with "status
  outside the u-parts: 1" because the crash scan after its parts found an app crash
- **THEN** every part of that piece must pass again, u702 too

#### Scenario: a u-part whose function is missing
- **WHEN** the runner calls part u1051 and its function is not in the runner (the shell says "command not found",
  exit 127)
- **THEN** the runner logs "PART U1051 FAILED: its function part_u1051 was not found (exit 127)", the piece ends red,
  and u1051 must pass again

#### Scenario: a function the runner cannot find outside upart
- **WHEN** a runner edit moved part_uat_core below its call (the runner calls it straight), or a helper inside u439 is
  gone
- **THEN** the run logs "[qa] COMMAND NOT FOUND: <name>" and ends with "status outside the u-parts: 1"; every part
  of that piece must pass again, and a partial run whose log has that line proves nothing

#### Scenario: a round older than this change
- **WHEN** a failed piece's log has no green end line at all
- **THEN** every part of that piece must pass again

#### Scenario: a red chain part
- **WHEN** chain part j is red and k to r passed after it
- **THEN** the whole A..R chain must pass again, in one run from part A

#### Scenario: red only in the report job, a part that never ran
- **WHEN** a round is red while every piece passed, and its report job names part u702 as a part that never ran
- **THEN** only u702 (with the changed parts) must pass again on the release commit; no whole round is needed

#### Scenario: red only in the report job, too many start-state resets
- **WHEN** a round is red while every piece passed, with 3 start-state resets in all: 2 in piece 8-x and 1 in piece 9-y
- **THEN** every part of pieces 8-x and 9-y must pass again on the release commit; no whole round is needed

#### Scenario: a piece red only because of its start-state resets
- **WHEN** piece 5-uat-b failed after 3 start-state resets on its phone and each of its parts shows its own green end
- **THEN** every part of piece 5-uat-b must pass again on the release commit

#### Scenario: a red piece and a part that never ran in a green piece
- **WHEN** piece 8-x is red in u750 only and the report job says u461 (in a green piece) never ran
- **THEN** u750 and u461 must pass again on the release commit, and no other part of piece 8-x

#### Scenario: red only in the report job, and its evidence did not arrive
- **WHEN** a round is red while every piece passed, and its report job's evidence download step failed, or its part
  check says "has no shard-done.txt" for every piece
- **THEN** a whole round on the release commit is needed, the block line says "red outside its pieces", and it says
  that "Re-run failed jobs" on that round may clear it

#### Scenario: red only in the report job, and its log names no known cause
- **WHEN** a round is red while every piece passed, and its report job's log prints the part check's script but no
  line the part check printed itself (the check did not run)
- **THEN** a whole round on the release commit is needed, the block line says "red outside its pieces", and it says
  that "Re-run failed jobs" on that round may clear it

#### Scenario: a red piece, and the report job timed out
- **WHEN** a round is red in piece 8-x, and its report job timed out or was cancelled (its part check never ran)
- **THEN** a whole round on the release commit is needed, and the block line says that "Re-run failed jobs" on that
  round may clear it

#### Scenario: red only in the report job, and its log cannot be read
- **WHEN** a round is red while every piece passed, and its report job's log cannot be read
- **THEN** the release check names the round as unreadable and starts nothing ("re-check")

### Requirement: A test-runner edit re-runs only the parts it touches

Owner, 17 Dec 2026: "if it keeps changing the test runner ... we are back into the full runs again and again. So
let's ensure that's not happening." The runner file apps/mobile/qa/run-device-qa.sh changed 32 times in the 7 days
to 17 Dec 2026, mostly to add or change one test part. An edit of the runner that changes only the lines of named
parts SHALL re-run only those parts on the release commit. Only an edit of the runner's shared lines (start-up,
install, waits, start-state reset, a part list that lost or moved a name, a helper more than 12 parts call, any line
outside a named part that no part's code owns) SHALL need a whole round. A helper function counts as the lines of
every part whose code calls it. A runner edit SHALL NOT ask for a journeys or iPhone run (they do not use the runner).
Each release check SHALL print how many runner edits since its base were part-only and how many were shared. A changed
or removed line that starts a part (`qa_runs <part>`) SHALL count as shared, except the start line of a part the same
edit adds. A helper of the uat chain SHALL ask for the uat chain itself (uatc), never for the chain with every u-part.
A runner that is among the changed files but whose diff or text git cannot give SHALL count as shared. Line numbers
SHALL be counted as git counts them.

#### Scenario: a new test part is added to the runner
- **WHEN** the only runner change since the base adds part u1051's lines
- **THEN** only u1051 must pass on the release commit; no whole round is needed

#### Scenario: one test part's lines change
- **WHEN** the only runner change since the base edits the lines of part u461
- **THEN** only u461 must pass again on the release commit; no whole round is needed

#### Scenario: a helper only one part calls changes
- **WHEN** the only runner change since the base edits a helper function that only part u461's code calls
- **THEN** only u461 must pass again on the release commit

#### Scenario: a runner edit asks for no iPhone or journeys run
- **WHEN** the only change since the base is a runner edit, part-only or shared
- **THEN** the release check asks for no journeys run and no iPhone trial because of it

#### Scenario: the runner's shared lines change
- **WHEN** a runner change since the base edits the app install or the start-state reset lines
- **THEN** a whole round on the release commit is needed, and the block line names the shared lines that changed

#### Scenario: a part's start line changes
- **WHEN** a runner change since the base deletes the `qa_runs u461` line, puts a new condition on it, or renames the
  function it calls
- **THEN** a whole round on the release commit is needed, and the block line names that line as shared

#### Scenario: a helper of the uat chain changes
- **WHEN** the only runner change since the base edits a helper that only the uat chain's own functions call
- **THEN** only the uat chain (uatc) must pass again; the release check does not ask for every u-part

#### Scenario: the runner's diff cannot be read
- **WHEN** the runner is among the changed files but git gives no diff or no text for it
- **THEN** a whole round on the release commit is needed, and the block line says "the runner's diff or text could
  not be read from git"

#### Scenario: still works: an app file on the whole-run list changes
- **WHEN** a change since the base edits apps/mobile/src/db/ code
- **THEN** a whole round on the release commit is needed, as before

### Requirement: A partial run counts only for what it proved

A green partial run on the release commit (or a paperwork-only commit just before it) SHALL count for the parts its
name lists plus the A..R chain parts the runner runs first, minus any part it logged as skipped; an unreadable log
SHALL prove nothing. A part that runs a protected test SHALL count only from a run green on its first attempt in which
it did not pass only on the runner's own retry ("FLAKY <U>:"). A u-part the run's name lists SHALL count only when
that run's log shows its own green end line and no red end line for it.

#### Scenario: a chain part brings in the earlier ones
- **WHEN** a green partial run named only part d
- **THEN** it proves a, b, c and d

#### Scenario: a skipped part
- **WHEN** a green partial run named br and u750 and logged "PART BR SKIPPED (partial run)"
- **THEN** it proves u750 only

#### Scenario: a named u-part that never ran
- **WHEN** a green partial run named u750 and u702, and its log shows "PART U750 PASSED on its first try" and no end
  line for u702
- **THEN** it proves u750 only; u702 must still pass

#### Scenario: a protected part that passed only on its retry
- **WHEN** a protected part's partial run logged "FLAKY U750:"
- **THEN** that run does not count for u750

### Requirement: The re-runs start side by side and the release waits for them

The check SHALL pack the parts to re-run into at most phone_gate.RERUN_RUNS (6) partial runs per phone (every A..R chain part in one run), give
them as "only1;only2" in its report, and ask for a whole round when one run would take over 240 minutes.
release_preflight.py SHALL start one run per item; for "fix-me list", "owner recheck" and "re-check" it SHALL start
nothing. While a blocked lane's partial runs are queued or running on the release commit, the check SHALL wait (up to
PHONE_WAIT_SECONDS) and look again.

#### Scenario: three runs
- **WHEN** the parts to re-run are c, j and u750
- **THEN** the report says "c,j;u750" and release_preflight starts two partial runs

#### Scenario: a fix-me blocker
- **WHEN** the report's missing list holds "fix-me list"
- **THEN** release_preflight starts no run for it and prints "fix-me list: needs a fix first"

#### Scenario: the re-runs are still running
- **WHEN** the release check runs while the red parts' partial runs run on the release commit
- **THEN** it waits, looks again every PHONE_POLL_SECONDS, and passes once they end green

### Requirement: The iPhone gate counts each group's newest result

Before TestFlight the iPhone check SHALL take as base the newest iPhone whole run on main on an ancestor whose build job
passed and whose every group job ended. Every name of a group that was red, cancelled, timed out or ran again, with its
IOS_NEEDS partner, SHALL need an iPhone trial green on its first try on the release commit.

#### Scenario: one red group
- **WHEN** the newest iPhone run is red only in group gym
- **THEN** the check asks for a trial with `only` = every name of group gym, and passes once that trial is green on
  its first try

#### Scenario: a 15-minute set-up failure
- **WHEN** the newest iPhone run's build job failed
- **THEN** the check passes over it and takes the next older run

### Requirement: Journeys count from their newest finished run

The journeys lane SHALL take the newest finished journeys run on an ancestor; when it is red, green only after a
re-run, or the changes since it reach the journeys, a green journeys run on the release commit SHALL be needed.

#### Scenario: a red journeys run
- **WHEN** the newest finished journeys run is red
- **THEN** the release is blocked until a journeys run on the release commit is green

### Requirement: The robot works out the phone tests a land branch touches
For a land/ branch whose own diff touches `apps/mobile/src/`, `apps/dashboard/src/`, `apps/mobile/qa/` or
`.maestro/ios/`, the landing robot SHALL run flows_to_check.py from main on the branch's files and SHALL turn its
plan into items: Android on both phones (a whole run when the plan is broad or has more than 12 parts, else a partial
run of the parts), iPhone trials (ios-r950 and ios-r1014 each alone, ios-store-shots never), and the journeys when
the plan names one. A branch that touches none of those folders, and every land/release-* branch, SHALL have no items.
A branch that edits the phone-test tools (land.PHONE_TOOLS, or a non-flow file under apps/mobile/qa/) and gets no
Android item SHALL get one whole Android run on profile default (F406, 18 Dec 2026).

#### Scenario: A change to an app screen
- **WHEN** a land/ branch changes a file under apps/mobile/src/ and flows_to_check.py gives parts a and c
- **THEN** the robot's items are a partial run `only=a,c` on profile default and one on profile owner, both on API 34

#### Scenario: A change that reaches most screens
- **WHEN** flows_to_check.py names a broad file, or gives 13 or more parts
- **THEN** the Android items are a whole run on profile default and a whole run on profile owner

#### Scenario: iPhone names that run alone
- **WHEN** the plan's iPhone names are ios-gate-qr, ios-r950 and ios-store-shots
- **THEN** the items are a trial `only=ios-gate-qr` and a separate trial `only=ios-r950`, and no store-pictures trial

#### Scenario: still works: a branch with no app or phone-test file
- **WHEN** a land/ branch changes only files under scripts/ and .github/
- **THEN** it has no phone items and lands after its build check passes, as before

#### Scenario: still works: a release branch
- **WHEN** land/release-0.86.0 changes the version line in apps/mobile/app.json while landing is paused
- **THEN** it has no phone items and lands as before

### Requirement: Runs carry the change key, and a clean rebase keeps it
The robot SHALL start each item on the branch with the input `key` = the first 12 characters of the stable patch-id
of the branch's diff from its merge-base with main. qa-device.yml, ios.yml and qa-journeys.yml SHALL end their run
name with ` [land <key>]` when `key` is set, and SHALL keep their run name unchanged when it is empty. The robot SHALL
count only runs whose title is exactly the item's title.

#### Scenario: A clean rebase
- **WHEN** the robot rebases a branch onto newer main and the branch's own diff stays the same
- **THEN** the key is the same and the phone runs already done still count

#### Scenario: The owner pushes a fix
- **WHEN** the branch owner pushes a new commit that changes the branch's diff
- **THEN** the key changes, the robot cancels the old-key runs still going, and starts new runs

#### Scenario: still works: runs started by hand or by the nightly
- **WHEN** the nightly starts qa-device.yml on main with profile owner and no key
- **THEN** its run name is exactly "Device QA (owner phone, api 34)" and the release check reads it as before

### Requirement: The robot lands only after every phone item passes
The robot SHALL land a branch (land or rebase_land) only when its phone verdict is pass. An item SHALL pass when a run
with its title succeeded, wait while one is queued or running, fail when one ended failure, timed_out or
startup_failure, be started again after one cancelled run, and fail after two cancelled runs. Any failed item SHALL
keep the branch and main untouched, and the robot log SHALL say `**<branch>: PHONES RED**` with the item, the run id
and its link.

#### Scenario: All phone runs pass
- **WHEN** the build check passed with main inside the branch and every phone item has a green run with the key
- **THEN** the robot lands the branch

#### Scenario: A phone run is red
- **WHEN** the build check passed and the Android owner-phone run with the key ended failure
- **THEN** the robot does not land the branch and its log names PHONES RED with that run's id and link

#### Scenario: A phone run is cancelled twice
- **WHEN** a phone item's run is cancelled, the robot starts it again, and that run is cancelled too
- **THEN** the item fails ("cancelled twice") and the branch is not landed

#### Scenario: A red canary cancels the whole run
- **WHEN** a whole Android run of the branch is cancelled by its own red canary (a failed job inside a cancelled run)
- **THEN** the item is red, not "cancelled", and the robot names that run under PHONES RED

#### Scenario: A change the phone tests cannot pass before it deploys
- **WHEN** the branch's newest commit message has the line "Phones-skip: needs the new server function"
- **THEN** the robot starts no phone run, writes "phone tests skipped: needs the new server function" in its log, and
  lands the branch once its build check passes

#### Scenario: Phone runs still going
- **WHEN** the build check passed but an iPhone trial with the key is still queued for a free Mac
- **THEN** the robot waits and lands nothing, and its log says which item it waits for

### Requirement: Phone runs start early and one journeys run at a time
The robot SHALL start missing items at the first robot run that sees the branch while its build check is waiting or
passed, not after the build check ends, and SHALL not start them while landing is paused. A push to a land/ branch SHALL start the robot; after a phone run on a land/ branch ends, the robot's
timer (every 30 minutes) or the next push SHALL start it (GitHub raises no event for runs the robot started with its
own key; planning answer 17 Dec 2026; the faster start is planned as its own change). The robot SHALL start a journeys item only when no
qa-journeys.yml run is queued or running anywhere, and at most one per robot run.

#### Scenario: A new branch is pushed
- **WHEN** a chat pushes land/x with an app screen change
- **THEN** the robot run that the push starts dispatches the branch's phone items while its build check runs

#### Scenario: The nightly sees a land branch's journeys run
- **WHEN** a land branch's journeys run is in progress at the nightly start time
- **THEN** the nightly does not start a second journeys run and its report says the run is still running

#### Scenario: Journeys busy
- **WHEN** a branch needs the journeys and the nightly journeys run is in progress
- **THEN** the robot does not start them and starts them at a later robot run once none is running

#### Scenario: GitHub refuses one branch's phone start
- **WHEN** GitHub answers 422 to the phone start of one land/ branch
- **THEN** the robot prints "<branch>: the phone tests could not start (HTTPError: HTTP Error 422: ...: <GitHub's
  reason>)" and goes on with every other land/ branch

### Requirement: flows_to_check.py knows every iPhone trial and the Plus flows
flows_to_check.py SHALL map every trial name in ios.yml's check groups (21 names) to its flow files, SHALL read the
flows in `.maestro/ios/` like those in `apps/mobile/qa/`, and SHALL print the plan as JSON with `--json`.

#### Scenario: A Plus flow changes
- **WHEN** `.maestro/ios/plus-monthly.yaml` changes
- **THEN** the plan's iPhone names include ios-r899-plus

#### Scenario: A new trial name without a map
- **WHEN** ios.yml's check groups name a trial that IOS_TRIAL does not map
- **THEN** scripts/ci/test_flows_gate.py fails, naming it

#### Scenario: still works: the R-895 check on a change without Plus words
- **WHEN** a push changes an Android-only screen whose words no Plus flow uses
- **THEN** the R-895 check gives the same result as before this change

### Requirement: The pre-flight after landing does not repeat the branch runs
qa-autostart.yml SHALL skip its pre-flight when the landing robot started it, and SHALL say in its run summary that
the changed flows ran on the branch before landing. A version bump SHALL still start the whole round on both phones and
the journeys.

#### Scenario: The robot lands a flow change
- **WHEN** the robot lands a branch that changed apps/mobile/qa/f-test.yaml and starts qa-autostart.yml with live true
- **THEN** no qa-device.yml pre-flight starts and the summary says the flows ran before landing

#### Scenario: still works: a version bump
- **WHEN** the robot lands land/release-0.86.0 and starts qa-autostart.yml with live true
- **THEN** the whole round starts on both phones and the journeys start, as before

### Requirement: Unprotected panel tests and iPhone flows get one second try; protected ones do not
In CI, a panel test outside the protected specs SHALL run once more when red; an iPhone flow outside IOS_NO_RETRY
SHALL run once more after the app is installed again on the same simulator. A pass on the second try SHALL keep the
run green and SHALL be listed as FLAKY in the run summary. A test red on both tries SHALL stay red. Protected panel
specs, IOS_NO_RETRY flows and unit tests SHALL run once.

#### Scenario: An unprotected panel test fails once and then passes
- **WHEN** a panel test outside the protected project fails in the CI build check and passes on its retry
- **THEN** the build check is green and its summary lists the test as FLAKY with a warning

#### Scenario: A protected panel test fails once
- **WHEN** a panel spec in the protected project (for example the sell or renew spec) fails
- **THEN** it does not run again and the build check is red

#### Scenario: An unprotected iPhone flow fails once and then passes after a reinstall
- **WHEN** an iPhone flow outside IOS_NO_RETRY fails for a reason other than the driver starting, and passes after the
  app is installed again
- **THEN** the job is green, the log shows `FLAKY <flow>`, and the first try's log is kept outside the picture folders

#### Scenario: A protected iPhone flow fails once
- **WHEN** a flow in IOS_NO_RETRY (for example a Plus purchase or ios-r866-verify) fails
- **THEN** it does not run again and its job is red

#### Scenario: A unit test fails
- **WHEN** a vitest unit test fails
- **THEN** it runs once only and the build check is red

### Requirement: An iPhone job shows its true colour
Each iPhone flows job SHALL be red when any of its flow steps failed, or was skipped after a failed setup step, and
its summary SHALL name each such flow and its log. A job SHALL be green only when every flow ran and passed.

#### Scenario: A flow fails in a whole run
- **WHEN** ios-gate-qr fails in the gym job (it gets one try: gate flows are on the do-not-retry list)
- **THEN** the gym job is red and its summary names ios-gate-qr and maestro-gateqr.log

#### Scenario: The flows never ran
- **WHEN** the step "Install Maestro" fails and every flow step is skipped
- **THEN** the job is red and its summary says the flows did not run

### Requirement: An unexplained red stops pushes after 2 days
A fault-log row with verdict UNKNOWN, dated 2026-12-17 or later and dated 2 or more days before today (UTC), SHALL
be overdue. The pre-push hook SHALL refuse a push to main or a land/ branch while a row on origin/main is overdue,
naming each row, unless the push changes docs/qa/test-faults.jsonl or is exempt as land.py exempts (red-main fixes,
release branches).

#### Scenario: An unexplained red is 2 days old
- **WHEN** a chat pushes to main on 19 Dec 2026 and an UNKNOWN row is dated 17 Dec 2026
- **THEN** the push is refused with "Unexplained test reds: <id>. Write a verdict in docs/qa/test-faults.jsonl first."

#### Scenario: The push settles the row
- **WHEN** the refused chat changes that row's verdict in docs/qa/test-faults.jsonl and pushes
- **THEN** the push goes through

#### Scenario: An unexplained red is 1 day old
- **WHEN** an UNKNOWN row is dated yesterday
- **THEN** the push goes through

#### Scenario: An old unexplained red from before the change
- **WHEN** an UNKNOWN row is dated 16 Dec 2026 or earlier
- **THEN** it is never overdue

#### Scenario: Still works: a push with nothing overdue
- **WHEN** nothing is overdue
- **THEN** the pre-push hook runs its quick steps as before

### Requirement: No run shows green without testing
Test Lab SHALL be skipped while it is not set up, and SHALL never end green when it could not test. iPhone flows
SHALL NOT use steps the iPhone simulator ignores.

#### Scenario: Test Lab without its setup
- **WHEN** test-lab.yml starts and the repo variable TEST_LAB_READY is not true
- **THEN** the run is skipped (grey)

#### Scenario: Test Lab runs but cannot test
- **WHEN** Test Lab answers inconclusive, no quota or no phone free
- **THEN** the summary says "Not tested: <reason>" and the run ends cancelled or red, never green

#### Scenario: An iPhone flow uses airplane mode
- **WHEN** an iPhone flow file uses setAirplaneMode, toggleAirplaneMode or the Back key
- **THEN** the unit test for iPhone flow steps fails and names the file and the step

### Requirement: Still works for the runs around this change

The runs around the second-try and honest-result rules SHALL behave as they did before: first-time passes land as before, laptop runs keep 0 retries, a first-time iPhone pass runs once, the owed-lock hold is unchanged and the Android release build is not touched.

#### Scenario: Still works: a branch whose panel tests pass the first time lands as before
- **WHEN** a land branch's build check passes with no retry
- **THEN** the landing robot lands it exactly as before

#### Scenario: Still works: laptop runs keep 0 retries
- **WHEN** the panel tests run outside CI
- **THEN** a red test runs once

#### Scenario: Still works: an iPhone flow that passes the first time runs once and its job stays green
- **WHEN** every flow in an iPhone job passes on its first try
- **THEN** each runs once and the job is green

#### Scenario: Still works: the landing robot's owed-lock hold works as before
- **WHEN** a fault-log row owes a lock for more than 7 days
- **THEN** the robot holds other branches exactly as before

#### Scenario: Still works: the Android release build is not touched
- **WHEN** a release tag builds the Android app
- **THEN** release-apk.yml runs as before, and test-lab.yml is skipped while TEST_LAB_READY is not true

### Requirement: The words check gives the same answer with less work
The check that phone-test words, test ids and exercise names are still in the app SHALL give the same text and the same exit code as
before the speed-up. The test-id index and the variant notes SHALL share one read of the app files, and each phrase SHALL be looked up once in
one run. The one exception: an Android flow that only the slow YAML reader refuses is refused by the scroll lint of the same push.

#### Scenario: the same answer on three old commits
- WHEN the old and the new check read the same tree with `--all`, on two green commits and one red commit
- THEN the printed text is the same byte for byte, and the exit code is the same

#### Scenario: the fast reader cannot read a flow
- WHEN the fast YAML reader raises an error on a flow
- THEN the slow reader decides, and its error is the one that is printed

#### Scenario: a Python without the fast reader
- WHEN PyYAML has no C reader
- THEN the check runs with the slow reader and gives the same test ids

#### Scenario: a phrase that only looks like it is there
- WHEN a phrase has 4 or more words, each word is in the app, and three runs of consecutive words cannot build the phrase
- THEN the phrase is still refused

#### Scenario: still works: three words that stand apart
- WHEN a phrase has 3 words and each word is in the app, in another order
- THEN it still passes, as today (two cuts are allowed)

#### Scenario: a phrase that many flows look for
- WHEN the same phrase is looked up again in the same run
- THEN the answer comes from the memory

#### Scenario: a flow that only the slow reader refuses
- WHEN a changed Android flow holds a text that only the slow reader refuses
- THEN the scroll lint of the same push refuses it
- AND WHEN the flow is an iPhone flow, THEN this check refuses it, as before

#### Scenario: one read for the ids and the notes
- WHEN the check runs with `--all`
- THEN the app files are read one time for the test-id index and the variant notes together

#### Scenario: still works: a missing word is refused
- WHEN a flow looks for a word that the app no longer has
- THEN the check names the flow, the line and the word, and exits 1

#### Scenario: still works: a missing test id is refused
- WHEN a flow looks for a test id or an exercise name that the app no longer has
- THEN the check names the flow, the line and the id or the name, and exits 1

#### Scenario: still works: the notes of a word with two forms
- WHEN a flow looks for a word that the app picks by state
- THEN the note names the other form, its condition and its place, in the same order as before

#### Scenario: still works: the flows that use a word
- WHEN someone asks `--uses <word>`
- THEN the same flows are printed

### Requirement: No self-test is lost when the step is split
Every self-test line of the old step SHALL still run in the check job, after the same changes, and SHALL still stop a push that it refuses.

#### Scenario: still works: every self-test still runs in the check job
- WHEN the step list of ci.yml before and after the split is compared
- THEN each `unittest` line and `selector_check.py --all` stand in exactly one step, and both steps have the READS and the `if:` of the old step

#### Scenario: a tools self-test that does not finish
- WHEN the new step takes over 600 seconds before a push
- THEN the push is stopped, as with the old step

#### Scenario: still works: self-tests are left out when no script changed
- WHEN a push changes no file in scripts/ci
- THEN both steps say that their self-tests are left to the cloud

### Requirement: A step that comes near its limit says so
The check before a push SHALL print one line for a step that may never be skipped and that used more than half of its limit.

#### Scenario: a step uses more than half of its time
- WHEN a step with a limit of 600 seconds ends after 301 seconds
- THEN one line names the step, the seconds and the limit, and the answer of the push does not change

#### Scenario: a step with time to spare
- WHEN the same step ends after 299 seconds
- THEN no such line is printed

### Requirement: A crashed push check never lets a push reach main
The check before a push SHALL stop a push to main when the check itself fails. A push to another branch SHALL go on with a warning.

#### Scenario: a crash before the direct-to-main check
- WHEN a git question takes over its limit during a push to main
- THEN the push is refused with exit 1 and the words "run it again"

#### Scenario: the folder step fails on main
- WHEN the clean copy of the pushed commit cannot be made during a push to main
- THEN the push is refused with exit 1 and the words "run it again"

#### Scenario: a half-made folder is not a good folder
- WHEN `git worktree add` answers an error but the folder exists
- THEN the checks do not run on it, and the push gets the answer of a crash

#### Scenario: the push lines cannot be read
- WHEN the check crashes before it knows the branch
- THEN it exits 1

#### Scenario: a crash of the check mode is red
- WHEN `--ci-steps`, run by hand, crashes
- THEN it exits 1

#### Scenario: git answers an error
- WHEN git cannot list the changed files of a push to main
- THEN the push is refused; it is never "clean", and nothing is remembered

#### Scenario: a push line with spaces in the local name
- WHEN git gives a line whose local name holds spaces and whose target is main
- THEN the push gets every check of a push to main

#### Scenario: the pushed fault log cannot be read
- WHEN a push to main holds a fault log that is not readable
- THEN the push is refused

#### Scenario: a full disk
- WHEN the memory of clean checks cannot be written
- THEN the answer of the checks stands

#### Scenario: clean-up is slow
- WHEN the clean copy cannot be removed after the checks
- THEN the answer of the checks stands: 0 stays 0 and 1 stays 1

#### Scenario: still works: a crash on a land/ push
- WHEN the check crashes during a push to land/ or lab/
- THEN the push goes on with exit 0 and a line that starts with "prepush_fast (R-993) CRASHED, push allowed"

#### Scenario: still works: a clean push to main
- WHEN every check passes on a push of notes to main
- THEN the push goes on with exit 0

#### Scenario: still works: code straight to main is refused
- WHEN the direct-to-main check says no
- THEN the push is refused with exit 2

#### Scenario: still works: the after-merge hook
- WHEN the after-merge mode, where its hook is switched on, finds a problem
- THEN it prints it, and the merge stays

#### Scenario: a new commit pushed from an old folder
- WHEN the pushed commit is up to date, but the folder that types the push holds older files of scripts/ci or scripts/githooks than main
- THEN the push is refused with exit 1, the files are named, and the command that brings main in is shown

#### Scenario: still works: a branch that changes the push check
- WHEN the folder has main and an own edit of the push check, saved in a commit or not
- THEN the push goes on

### Requirement: How plans are sorted (today)
Before this change, every robot that asks "is this file paperwork?" SHALL treat a file under openspec/ as code: the
build check's scope runs a full check for a plan push to main; the landing robot treats main moved by a plan as code
drift and rebases and re-tests every waiting land/ branch; the laptop's landing lock refuses a non-.md plan file
(`.openspec.yaml`, `openspec/config.yaml`) on a direct push to main; the release check counts a plan commit after the
tested commit as not paperwork; the release scope asks for a whole phone run for `openspec/config.yaml`. The landing
robot's change key already leaves openspec/ out.

#### Scenario: A plan push today makes waiting branches build again (his reported case, 17 Dec 2026)
- **WHEN** a commit that changes only openspec/changes/<id>/ files and docs/review-approval.json reaches main while
  land/ branches wait for the robot
- **THEN** today the robot rebases each waiting branch and starts its full build check again (logged 17 Dec: runs
  49896572869, 49896562455, 49896550234 and the rows after them)

### Requirement: Plans are paperwork for the build check and the landing robot
A file whose path starts with `openspec/` SHALL count as paperwork wherever the build check's scope counts
paperwork, exactly like `docs/`. A push that changes only paperwork (now including plans) SHALL be a light build
check when an earlier full check of the same code exists on that branch: a push run, or a full run started by hand
or by the landing robot (workflow_dispatch); a pull-request run SHALL never be borrowed. A plan file SHALL pass the
laptop's landing lock on a direct push to main, and the pre-push check SHALL treat a plan-only push as paperwork.
When main moved only by paperwork (now including plans), the landing robot SHALL judge main by its tip's build check,
looking past commits that only save the fix-me list (`docs/qa/fix-me.json`) and have no build check of their own (at
most 25 commits): passed = rebase and land at once, then start ci.yml on main for the landed commit (as today);
still running = wait (new behaviour: no rebase and no new build check on the branch; the robot starts again when
main's build check passes); failed, or any other commit with no check = rebase and test, as before. Within one robot
run, once the robot has moved main, a later branch SHALL be rebased and tested, never landed at once. A file moved
from code into a paperwork folder SHALL count as code. A path that only looks like the plan folder (for example
`openspecs/` or `apps/openspec/`) SHALL stay code. Any change that also holds a code file SHALL stay a full check.

#### Scenario: A plan-only push to main is a light check
- **WHEN** a push to main changes only `openspec/changes/<id>/tasks.md`, `openspec/config.yaml`,
  `docs/changes/R-1076.json` and `PROGRESS.md`, and main's newest full check before it is a push run or the robot's
  check of a commit it landed, with only paperwork after it
- **THEN** its build check is light (it names the run it inherits), and no heavy step runs when that run passed

#### Scenario: still works: the first plan push after a fast-forward landing
- **WHEN** the robot last landed a branch by moving main to the branch's own tested commit (no check ran on main), and
  a plan-only push follows
- **THEN** that push runs the full check ("no earlier full run was found on main"), as today; the next plan push
  borrows it

#### Scenario: A pull-request run is never borrowed
- **WHEN** the newest ci.yml run listed for the branch is a pull-request run
- **THEN** the scope never reads it and looks further, or runs the full check

#### Scenario: A plan push no longer re-tests waiting branches
- **WHEN** a land/ branch is green on its own commit, main moved since its base only by a plan push, and main's tip
  build check passed
- **THEN** the robot rebases the branch and lands it at once ("main had moved only by paperwork"), with no new build
  check on the branch, and starts ci.yml on main for the landed commit (as today)

#### Scenario: A plan push while main's tip check is still running
- **WHEN** main moved only by a plan push and main's tip build check has not finished
- **THEN** the robot shows the branch as "wait", does not rebase it and starts no build check on it (new behaviour);
  when main's build check passes, GitHub starts the robot at once (land.yml listens for the end of a passed CI run on
  main) and it lands the branch

#### Scenario: Two branches wait at one plan push
- **WHEN** two green land/ branches both see main moved only by paperwork, and the robot lands the first one in a run
- **THEN** the second one is rebased onto the new main and its build check starts; it lands at a later robot run once
  that check is green, never untested in the same run

#### Scenario: A fix-me list save with no build check of its own
- **WHEN** main's tip only changes `docs/qa/fix-me.json`, pushed by fix-me.yml with the workflow key (no build check),
  and the commit below it has a passed build check
- **THEN** the robot counts main as green and lands a green waiting branch at once, with no new build check

#### Scenario: still works: a store-claims save is tested again
- **WHEN** main's tip only changes `docs/release/store-truth.json`, pushed with the workflow key (no build check)
- **THEN** the robot does not count main as green: it rebases and tests the branch, because the store-claims check on
  every push reads that file

#### Scenario: still works: a red main is tested again
- **WHEN** main moved only by paperwork and main's tip build check (or the one below a fix-me list save) failed
- **THEN** the robot rebases the branch and starts its build check, as before

#### Scenario: still works: a code commit below a paperwork tip
- **WHEN** main's tip is a fix-me list save with no check, and the commit below it has no check either
- **THEN** the robot does not count main as green (it rebases and tests the branch, as before)

#### Scenario: Red phones still show while main's check runs
- **WHEN** a branch's phone tests are red and main's tip build check is still running
- **THEN** the robot shows "PHONES RED" for it (not "wait"), and after 24 h it is on the stuck list, as today

#### Scenario: A file moved from code into the notes is code
- **WHEN** main moved by a commit that moves `apps/mobile/src/x.ts` to `docs/x.ts`
- **THEN** the robot counts the drift as code: it rebases and tests the branch

#### Scenario: A plan with code is still code
- **WHEN** a push changes `openspec/changes/<id>/tasks.md` and `scripts/ci/ci_scope.py`
- **THEN** its build check is full, and main moved by it counts as code drift for waiting branches

#### Scenario: A look-alike folder is code
- **WHEN** a push changes `openspecs/a.md` or `apps/openspec/a.ts`
- **THEN** its build check is full

#### Scenario: A plan's .openspec.yaml goes straight to main
- **WHEN** a chat pushes a commit with only `openspec/changes/<id>/.openspec.yaml` and `proposal.md` straight to main
- **THEN** the laptop's landing lock lets it through, and the pre-push check treats it as paperwork

#### Scenario: still works: docs, cards and top-level notes
- **WHEN** a push changes only `docs/CLAUDE-NOTES.md`, `docs/changes/R-887.json` and `PROGRESS.md`
- **THEN** it is paperwork exactly as before (light check, direct push allowed, paperwork drift)

#### Scenario: still works: docs that code reads stay code
- **WHEN** a push changes `docs/legal/privacy.body.html` or `docs/system-map/findings.jsonl`
- **THEN** its build check is full, as before

#### Scenario: still works: the change key
- **WHEN** a land/ branch's own diff holds app code and a plan folder
- **THEN** its phone-test change key is the same as for the app code alone (the key already leaves openspec/ out)

### Requirement: A plan after the tested commit asks the release for nothing new
The release check SHALL count a file under `openspec/` (and `notes/`, so every build-check paperwork folder agrees) as paperwork, both for the phone runs and for the build
check, so a commit that adds or changes only plans between the commit the phone runs and the build check tested and
the release commit SHALL carry their results over. The release scope SHALL sort notes and plans before its whole-run list and never ask for a phone run for them.
A plan commit that also changes app code SHALL still need the runs, as today.

#### Scenario: A plan saved after the last phone run
- **WHEN** the compare from the tested commit to the release commit lists only `openspec/changes/x/tasks.md` (added)
  and `openspec/config.yaml` (modified)
- **THEN** the release check reads "paperwork" for both files, for the phone runs and for the build check, and asks
  for no new run

#### Scenario: A plan with app code still needs the runs
- **WHEN** that compare also lists `apps/mobile/src/lib/whatsNew.ts`
- **THEN** the release check reads "NOT paperwork" and asks for the runs, as before

#### Scenario: The planning rules file needs no whole run
- **WHEN** a release's changes include `openspec/config.yaml`
- **THEN** the release scope marks it "not shipped" and asks for no phone run for it

#### Scenario: A plan about the watch asks for no whole run
- **WHEN** a release's changes include `openspec/specs/wear/spec.md` (it also matches the whole-run list's
  `*/wear/*`)
- **THEN** the release scope marks it "not shipped (notes or plans)"; `apps/mobile/android/wear/src/x.kt` still needs
  the whole run

#### Scenario: A plan push never cancels a running whole phone run
- **WHEN** a whole phone run is asked for while another whole run is running, and only plans changed since that run's
  commit
- **THEN** qa_dispatch refuses it with "REFUSED (R-927) ... only paperwork or phone-test files changed since", as it
  does for notes today

#### Scenario: still works: what ships is never paperwork
- **WHEN** the compare lists `apps/mobile/android/app/src/main/AndroidManifest.xml` or
  `.github/workflows/release-apk.yml`
- **THEN** the release check reads "NOT paperwork", as before

### Requirement: The guard watches the plan folder and every top-level folder
The build check's scope guard SHALL search code for the plan folder as it does for docs: a code line (not a comment, and not a note at the end of the line)
that writes out an `openspec/...` path, or quotes the bare name `openspec` (a walk or a join over the folder), SHALL
count as reading plans, and the guard SHALL fail naming that path and the reading file when that path is paperwork
and not on the read-by-code list. The guard SHALL also fail, naming the folder, when a top-level folder of the repo is
in neither the paperwork list nor the code list, with the words "Add it to CODE_DIRS (any doubt is code), or to
PAPER_DIRS only when no test, build or deploy step reads it." On 17 Dec 2026 the guard SHALL pass on main with this
change: 0 paths not covered and 0 folders unsorted.

#### Scenario: A test that starts to read a plan is caught
- **WHEN** a commit adds `apps/dashboard/test/zz-plan-reader.test.ts` holding
  `readFileSync(join(ROOT, 'openspec/config.yaml'), 'utf8')`
- **THEN** the guard fails with "openspec/config.yaml is read by ['apps/dashboard/test/zz-plan-reader.test.ts'] but a
  push changing only it would skip the heavy checks" and exit code 1

#### Scenario: A walk over the plan folder is caught
- **WHEN** a code line is `walk(join(ROOT, 'openspec'))`
- **THEN** the guard counts the whole plan folder as read

#### Scenario: A comment that names a plan is not a read
- **WHEN** a code file holds only the comment `// see openspec/changes/plans-are-paperwork`
- **THEN** the guard does not count it as a read

#### Scenario: A note at the end of a code line is not a read
- **WHEN** a workflow line is `timeout-minutes: 5  # R-1 (openspec/changes/x)` or a code line ends
  `// see openspec/changes/x/tasks.md`, or a screen holds `{/* R-1: openspec/changes/x */}`
- **THEN** the guard does not count it as a read; `cat openspec/config.yaml # print the rules` still counts

#### Scenario: A line that only cites a plan in a title
- **WHEN** a test title holds `openspec/changes/x` (not a note) and the guard fails on it
- **THEN** the guard also prints "a line above names a plan (openspec/). If it only cites the plan (a test title, a
  message), cite its card number (R-...) instead."

#### Scenario: A new top-level folder must be sorted
- **WHEN** a commit adds `newfolder/a.txt`
- **THEN** the guard fails with "newfolder/ is a top-level folder in neither PAPER_DIRS nor CODE_DIRS" and exit
  code 1

#### Scenario: still works: the guard on today's main
- **WHEN** the guard runs on main with this change
- **THEN** it prints "0 not covered" and "0 top-level folders in neither list" and exits 0
