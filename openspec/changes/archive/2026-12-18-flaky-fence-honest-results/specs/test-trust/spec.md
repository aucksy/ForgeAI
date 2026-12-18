# Spec Delta

## Purpose

How a cloud test result is trusted: one second try where it is safe, true colours for iPhone runs, unexplained reds
that stop pushes after 2 days, and no green that tested nothing. No member, gym or HQ screen is involved, so user
states such as new, signed out, unverified or offline do not apply; the readers are the owner, Claude chats, the
landing robot and the release check.

## ADDED Requirements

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
