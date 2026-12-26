# test-trust (delta: quick-cloud-check)

## ADDED Requirements

### Requirement: The quick checks before a push can run in the cloud
A push to `check/<topic>` SHALL run the checks of a push to the branch it stands for on a cloud machine, and nothing else. It SHALL never put
code on main.

#### Scenario: a green cloud check
- WHEN a chat runs `quick_check.py <topic>` and every check is clean
- THEN it prints PASS and the push command, and the cloud run leaves a note with the commit and its base

#### Scenario: a red cloud check
- WHEN a check fails in the cloud
- THEN the command names every failed part, up to 120 lines, says how many lines are left out, and prints no push command

#### Scenario: a red log with colours
- WHEN the failed step printed coloured text
- THEN the failed part is still shown, without the colour codes

#### Scenario: a cancelled cloud check
- WHEN a newer push to the same check branch stops the run
- THEN the command says "cancelled" and prints no push command

#### Scenario: no answer
- WHEN no finished run is there after 15 minutes
- THEN the command says that a normal push still works, with the checks on the laptop

#### Scenario: a check that did not finish in the cloud
- WHEN a check crashes, runs out of time or cannot find where the branch starts
- THEN the cloud check is red

#### Scenario: a check branch starts nothing else
- WHEN a commit goes to check/
- THEN only the quick check starts: no full build check, no phone, no Mac

#### Scenario: parts of the gym panel that do not fit together
- **WHEN** a push to check/ changes, removes or renames a file that the panel's typecheck reads (its source, its unit tests,
  packages/, deploy/panel/*.js or a package file)
- **THEN** the quick check runs the same typecheck and the same unit tests of the panel as ci.yml, a fault in one of them
  makes it red, and the other quick checks still run

#### Scenario: a push that does not touch the gym panel
- **WHEN** no such file changed
- **THEN** the typecheck does not run and nothing is installed for it

#### Scenario: a wrong name
- WHEN the topic is a release, holds a slash, or is land, try, build or lab
- THEN nothing is pushed and the command shows how to use it

### Requirement: Only an exact green cloud check skips the steps on the laptop
A push to land/, try/, build/ or lab/ SHALL skip the quick steps on the laptop only when the newest cloud check of the same commit, on the same base, for
the same kind of branch, is green. In each other case the steps SHALL run on the laptop.

#### Scenario: the second push with a proof
- WHEN the checked commit goes to its branch and its base is the one in the note
- THEN no quick step runs on the laptop, and the hook names the cloud run

#### Scenario: a red, cancelled or running check is no proof
- WHEN the newest cloud check of the commit is not green
- THEN the steps run on the laptop, and the hook says why

#### Scenario: another commit
- WHEN the commit changed after the check, or main was joined in
- THEN the steps run on the laptop

#### Scenario: an old base
- WHEN the note names another base than the push
- THEN the steps run on the laptop

#### Scenario: another kind of branch
- WHEN a commit that was checked for land/ goes to lab/, try/ or build/
- THEN the steps run on the laptop

#### Scenario: no internet
- WHEN GitHub gives no answer, gh is missing or the answer is strange
- THEN the steps run on the laptop

### Requirement: Still works around the cloud check
The checks, the refusals and the landing of today SHALL stay as they are for each push that has no proof.

#### Scenario: still works: a push without a cloud check
- WHEN a chat pushes to land/ as before
- THEN the quick steps run on the laptop, and a red step stops the push

#### Scenario: still works: main and a release
- WHEN a push goes to main or to land/release-<version>
- THEN no cloud check is asked, all steps run on the laptop, and code straight to main is refused

#### Scenario: still works: the fault log's hold
- WHEN the fault log holds a push and the commit has a green cloud check
- THEN the push is stopped

#### Scenario: still works: the full build check
- WHEN a commit goes to land/, build/ or main
- THEN the full build check starts as before, also after a green cloud check

#### Scenario: still works: a branch made from another branch
- WHEN a left-over check/ branch holds a commit that a lab/ branch does not have
- THEN the lab/ branch is not told to join it, and the rule for real source branches stays

## MODIFIED Requirements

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
- **THEN** the pre-push hook runs its quick steps as before, except when an exact green cloud check of the commit skips them
