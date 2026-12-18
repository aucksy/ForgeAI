# test-trust (delta: release-gate-per-test)

## Purpose

A release re-runs only the tests that failed in the newest finished round, never a whole new round for one red test,
and never counts a test that did not really pass on the release commit.

## ADDED Requirements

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
- **WHEN** the parts to re-run are c, j and u750, packed with a limit of 3 runs per phone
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
