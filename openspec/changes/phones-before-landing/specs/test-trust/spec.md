# Spec Delta

## Purpose

The phone tests a change touches pass on its land/ branch before the landing robot moves main to it. No member, gym or
HQ screen is involved, so user states such as new, signed out, unverified or offline do not apply; the readers are
the owner, Claude chats, the landing robot, the release check and the nightly runs.

## ADDED Requirements

### Requirement: The robot works out the phone tests a land branch touches
For a land/ branch whose own diff touches `apps/mobile/src/`, `apps/dashboard/src/`, `apps/mobile/qa/` or
`.maestro/ios/`, the landing robot SHALL run flows_to_check.py from main on the branch's files and SHALL turn its
plan into items: Android on both phones (a whole run when the plan is broad or has more than 12 parts, else a partial
run of the parts), iPhone trials (ios-r950 and ios-r1014 each alone, ios-store-shots never), and the journeys when
the plan names one. A branch that touches none of those folders, and every land/release-* branch, SHALL have no items.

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
