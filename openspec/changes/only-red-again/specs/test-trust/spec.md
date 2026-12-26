## ADDED Requirements

### Requirement: Only the red phone tests run again after a test repair
When a push to a land/ branch changes only phone-test flow files, the landing robot SHALL keep every part that finished
green on the same app with unchanged flow files, and SHALL start only the other parts.

#### Scenario: One repaired test
- **WHEN** one part was red, its flow is repaired, and the app is unchanged
- **THEN** only that part runs, and the robot's summary names what was kept and what runs again, with the reason

#### Scenario: A shared flow is repaired
- **WHEN** the repaired file is used by several parts
- **THEN** all those parts run again and the others keep their pass

#### Scenario: The app or a phone tool changed on the branch
- **WHEN** the push changes the app, a phone-test tool or a flow that no part is known for
- **THEN** every part runs again

#### Scenario: The repair brings its lock
- **WHEN** the push also changes a check script that no phone run uses, or a code test of the app
- **THEN** the green parts still count, and the checks of ci.yml test that script

#### Scenario: An iPhone Plus flow is repaired
- **WHEN** a file of `.maestro/ios/` is repaired
- **THEN** only the iPhone name ios-r899-plus runs again, and no Android part does

#### Scenario: A Preview run used another phone size
- **WHEN** a green owner run has its own phone setting ("env font=1.0,width=411") in its name
- **THEN** it is no proof for the link, and it hides no result of the owner's own size

#### Scenario: A Preview link after a repaired test
- **WHEN** a Preview round was red in some parts, and only those parts ran again green on the repaired commit
- **THEN** the link goes out; the other parts count from the first round, when the branch's app and their flows are the same

#### Scenario: A result cannot be proven
- **WHEN** a run was cut off, found a crash, or its log is gone
- **THEN** its parts run again

#### Scenario: An older run of the same app still goes
- **WHEN** the repair is pushed while that run goes
- **THEN** it is not cancelled, its untouched parts count, and only the changed parts start

#### Scenario: A release after a landing
- **WHEN** the release check runs, and a whole round on a land/ branch tested a commit that is an ancestor of the release
  commit
- **THEN** that round is the base of the check, as a round on main is: its reds stay red, only what changed after it runs
  again, and no second whole round starts on the same app

#### Scenario: still works: a release from a round on main
- **WHEN** the newest whole round that is an ancestor of the release commit ran on main (the night round)
- **THEN** that round is the base, and a round of a land/ branch whose commit is no ancestor of the release counts nowhere

#### Scenario: The release check itself changed after the full round
- **WHEN** only papers and the 4 files of the release check changed between the commit of a full round and the release commit
- **THEN** each run of that commit still counts, on whatever branch it ran, and ci.yml must be green on the changed check
- **WHEN** any other script, test, workflow or app file changed too
- **THEN** the round counts only as a round on main or of a landing does

#### Scenario: A changed test of a page that is switched off
- **WHEN** a card of the release changed the test file of a page that the owner switched off (PAGE_IS_OFF, and the reason in
  whole-run-allowlist.json)
- **THEN** the check does not ask for a run of that file, and any other test file that nothing runs still stops the release
