## ADDED Requirements

### Requirement: A re-run never hides the first try
"Re-run failed jobs" copies the other jobs under the new attempt number. A copied job SHALL keep its own result, and a red
part or a scan find of an earlier attempt SHALL count as if no attempt followed it. Android and iPhone.

#### Scenario: a red piece is green after the re-run
- **WHEN** u942 is red in attempt 1 and "Re-run failed jobs" makes the whole round green
- **THEN** u942 needs its cause row and a green run on the release commit; no copied piece is asked again

### Requirement: A bug is open until its fix is in the release
A real app bug SHALL be on the owner's list, and block when it is serious, while its fix is not in the released commit: not
the fix commit itself, and no copy of it with the same git patch-id.

#### Scenario: the fix waits on another branch and the second try is green
- **WHEN** a must-pass red has an APP_BUG row whose fix commit is not in the release, and the part then passed
- **THEN** the bug is on the owner's list and the tag waits for his go

#### Scenario: the iPhone build holds a cherry-picked fix
- **WHEN** the build branch has a commit with the same patch as the fix commit
- **THEN** the bug counts as fixed in that release

### Requirement: Only the must-pass list blocks a release
The release check SHALL block only for: a red or unproven name in scripts/ci/must_pass.json, a red or unproven journeys
run, a blocking scan find, a fault in an item picked for this release, a serious app bug (lost data, money, access or
privacy), or a touched part that has not finished. No other failure SHALL block by itself.

#### Scenario: a chart test is red
- **WHEN** a part outside the list, of no item in this release, is red, with any cause or with no row
- **THEN** the check does not block by itself; a real or unknown fault goes on the owner's list, and the tag waits for his go

#### Scenario: the gym join test is red
- **WHEN** part u1014 is red
- **THEN** the check blocks and names one run with only u1014 on the same phone

#### Scenario: journeys are red
- **WHEN** the newest journeys run on an ancestor is red
- **THEN** the check blocks and asks for a journeys run

#### Scenario: a touched part outside the list did not run
- **WHEN** a watch file changed after the night round and its part has no finished run on the release commit
- **THEN** the check blocks and names that part

#### Scenario: a serious bug outside the list
- **WHEN** a part outside the list has an APP_BUG row with serious true
- **THEN** the check blocks

### Requirement: Every item picked for this release works
A red test or an open bug of an item whose code is in the release SHALL block it, in must_pass.json or not.

#### Scenario: a chart fix of this release is red
- **WHEN** this release holds a chart fix, and the flow that its card added is red
- **THEN** the check blocks and names the item

#### Scenario: an open bug on a feature of this release
- **WHEN** an open APP_BUG row names a card or tracker row in this release
- **THEN** the check blocks until the bug is fixed or the item is out of the release

#### Scenario: a chart test is red and no chart work is in this release
- **WHEN** the red flow belongs to no item of this release
- **THEN** the check does not block; the fault goes on the owner's list

### Requirement: The owner knows what is not working before the tag
After the owner says "release" and before the tag, the check SHALL give a plain list of every real app bug, unknown fault
and known open bug in that version, and the tag SHALL wait for his go when the list is not empty.

#### Scenario: nothing is wrong
- **WHEN** the list is empty or holds only faulty tests and cloud faults
- **THEN** the release goes on without waiting, and he is told that nothing is known to be broken

#### Scenario: a real bug outside the must-pass list
- **WHEN** the night round shows a real app bug in a chart
- **THEN** the list says what a member sees, on which phone, how many people it can touch, and a pick; no tag is accepted
  without his quoted go

#### Scenario: a known open bug that no test shows
- **WHEN** the version still has the iPhone fault of the typed numbers (F472)
- **THEN** it is on the list

#### Scenario: the cause is not known
- **WHEN** a red outside the must-pass list and the release items has an UNKNOWN row or no row
- **THEN** it does not block by itself; the list says that the cause is not known and gives a pick

#### Scenario: his go is for one version and one list
- **WHEN** the go line in the tag message names another version or another list, says "not go" or "stop", or has a time
  before the last release or in the future
- **THEN** the check blocks and prints the line to copy, with the version and the short code of the list filled in

#### Scenario: something no test has ever proven
- **WHEN** must_pass.json names a proof that has never been green
- **THEN** it is on the list at each release until its first green

#### Scenario: a run was cancelled
- **WHEN** a cancelled run on the release or in a newer round shows a red part
- **THEN** that red counts and needs its cause row, and no green of that run proves anything

#### Scenario: his go does not open the must-pass list
- **WHEN** a must-pass part is red and the tag message has his go line
- **THEN** the check still blocks

#### Scenario: he says stop
- **WHEN** he answers stop
- **THEN** no tag is made

### Requirement: One gym never sees another gym's members
The release SHALL need the database job of ci.yml green for the released supabase folder.

#### Scenario: a privacy test fails
- **WHEN** one file in supabase/tests does not end with RESULT PASS
- **THEN** nothing is published

### Requirement: The phone shows the amount the desk asked for
The journeys SHALL prove the amount of a payment request on the member's phone.

#### Scenario: the desk asks a member to pay
- **WHEN** the desk sends a payment request of a fixed amount to one member
- **THEN** that member's plan card shows the same amount, and another member sees no request

### Requirement: A crash always blocks
A blocking scan find SHALL stop the release in every part, on the list or not.

#### Scenario: a crash in a part that then passed
- **WHEN** the scan of a piece names a crash, a freeze, or a database or app-start error
- **THEN** the check blocks until the release has a fix commit and a green run of the piece's parts

#### Scenario: the scan never ran
- **WHEN** a piece has no scan line
- **THEN** its parts count as not proven

### Requirement: Each must-pass red has a cause before the tag
A red part that is must-pass or a release item SHALL have a cause row before the tag, also when it then passed.

#### Scenario: red then green with no row
- **WHEN** a must-pass part failed and then passed on the same commit and no row names the run
- **THEN** the check blocks and asks for the row, not for a new run

#### Scenario: two unknown causes
- **WHEN** a must-pass part has two UNKNOWN rows in 7 days
- **THEN** the check blocks

#### Scenario: a must-pass test was faulty
- **WHEN** the row says WRONG_TEST and only the other phone is green
- **THEN** the check asks for one run of that part on the same phone

### Requirement: The release commit is the night-tested commit
The release SHALL use the commit of the newest finished night round by default.

#### Scenario: only notes and the version changed since the night round
- **WHEN** the night round is green and only notes, What's new and the version line changed
- **THEN** no phone run is asked for

### Requirement: The release run repeats no green test
The release run SHALL rely on the build check of its commit and SHALL NOT run those tests again.

#### Scenario: the build check is not green
- **WHEN** ci.yml is red or absent for the release commit
- **THEN** nothing is published

### Requirement: The update keeps a saved workout
The release run SHALL fail when a workout saved in the previous version is not shown after the update.

#### Scenario: update in place
- **WHEN** the new version installs over the previous one, on Android or on iPhone
- **THEN** the app is running and the saved workout is shown; anything else fails the release

### Requirement: Still works around the release check
The checks beside the release check SHALL work as before.

#### Scenario: still works: the owner's approval
- **WHEN** no quoted approval is in the tag message
- **THEN** the tag guard refuses, as today

#### Scenario: still works: the panel deploy
- **WHEN** a panel test is on the fix list for more than 7 days
- **THEN** the panel deploy check blocks, as today

#### Scenario: still works: the landing robot
- **WHEN** a land/ branch changes a part
- **THEN** the robot runs the same phone items as before this change

## MODIFIED Requirements

### Requirement: The red parts come from each part's own end line
Every part, old and new, SHALL write its own end line, and the release check SHALL count each part from it.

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
never from a step's script that the job log prints. It SHALL need a whole round, and say
never to use "Re-run failed jobs", only when that log names no cause the check knows, when a report step before the part check
(checkout, evidence download, evidence gather) did not end green, when no piece's evidence reached the part check,
when the report job timed out, was cancelled or is missing, or when a report step failed that the log does not explain;
when that log cannot be read, the check SHALL name the round as unreadable and start nothing, as for any round it
cannot read. When every phone piece passed and only the report job is red, the check SHALL ask for "Re-run failed jobs"
on that round and not for a whole round, unless the report job was already red in a second try.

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
- **WHEN** a part of the A..R chain is red
- **THEN** only that part is asked for (the runner walks the chain from A to it); chain parts with a green end line stay
  passed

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
- **THEN** no phone part runs again for it: the check says to press "Re-run failed jobs" on that round (only its report
  job runs; the phone pieces keep their own first results) and starts nothing. Red there a second time = a whole round

#### Scenario: red only in the report job, and its log names no known cause
- **WHEN** a round is red while every piece passed, and its report job's log prints the part check's script but no
  line the part check printed itself (the check did not run)
- **THEN** no phone part runs again for it: the check says to press "Re-run failed jobs" on that round (only its report
  job runs; the phone pieces keep their own first results) and starts nothing. Red there a second time = a whole round

#### Scenario: a red piece, and the report job timed out
- **WHEN** a round is red in piece 8-x, and its report job timed out or was cancelled (its part check never ran)
- **THEN** a whole round on the release commit is needed, and the block line says to start a new run, never
  "Re-run failed jobs"

#### Scenario: red only in the report job, and its log cannot be read
- **WHEN** a round is red while every piece passed, and its report job's log cannot be read
- **THEN** the release check names the round as unreadable and starts nothing ("re-check")

#### Scenario: one old part of a piece is red
- **WHEN** piece 2-gym-backup is red only because u1014 is red
- **THEN** only u1014 is asked for, and br, inv, invf, p0, m, uh and ur stay passed

#### Scenario: no end line
- **WHEN** a part has no end line
- **THEN** that part counts as not proven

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
- **WHEN** a must-pass part is red and then green on the same commit
- **THEN** it counts, and the first red needs a cause row before the tag
