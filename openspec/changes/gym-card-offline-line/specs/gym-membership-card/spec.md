## ADDED Requirements

### Requirement: Kept answer shows offline (today)

The Gym tab's "My membership" card SHALL keep the last answer saved on the phone, per member, and with no
internet SHALL show that kept answer with the line "No internet. As of <time> today." (or "No internet. As of an
earlier day: ask the desk if unsure."). A kept "Verify your membership" answer SHALL never show again, online or
offline (R-917). Pause, renew, report and pay rows SHALL NOT show on a kept answer.

#### Scenario: Offline with a usable kept answer

- **WHEN** a member with a kept plan opens the Gym tab with no internet
- **THEN** the card shows the kept plan and "No internet. As of <time> today."
- **AND** no "Pause my plan", "Renew my plan", report or pay rows show

#### Scenario: Offline with a kept "Verify your membership"

- **WHEN** the kept answer is "Verify your membership" and the phone has no internet
- **THEN** the kept answer is not shown and the card keeps what was on screen (a re-check) or shows nothing

### Requirement: Every save of the offline copy keeps what this build shows

Every part of the member app that saves the "My membership" offline copy (the Gym tab card, the gym reminders' read,
the Workout tab's "Your plan ends" card) SHALL save the answer this build shows for the server's answer: in a test
build, the made-up answer when one is set, else the "found" and pass stand-ins, else the server answer unchanged.

#### Scenario: His case: made-up "declined", the server says "Verify your membership"

- **WHEN** a test build has the made-up answer "declined" and the gym's server answers NO_PHONE
- **AND** the gym reminders' read saves after the Gym tab card
- **THEN** the kept copy is "declined", not "Verify your membership"
- **AND** with no internet the Gym tab shows the declined card with "No internet. As of <time> today."

#### Scenario: The save order no longer matters

- **WHEN** the card saves "declined" and the reminders' read saves later in the same visit
- **THEN** the kept copy is still "declined"

#### Scenario: After the made-up "found" verify

- **WHEN** a test build's verify took the made-up "found" answer and the server still answers NO_PHONE
- **THEN** every writer keeps the stand-in plan "Test plan (stand-in)"

#### Scenario: Pass stand-in build

- **WHEN** a test build carries the pass stand-in and the server sends the plan "QA pass stand-in: FITPASS"
- **THEN** every writer keeps the pass "FITPASS" with no plan

#### Scenario: Offline or slow read saves nothing

- **WHEN** the reminders' read gets no answer (offline or timeout)
- **THEN** the kept copy is left as it was

#### Scenario: U1014 offline stage passes on the first try

- **WHEN** the cloud phone test part u1014 runs 3 times on the owner profile and 3 times on the default profile
- **THEN** its offline stage finds "No internet. As of ..." on the first try in all 6 runs

#### Scenario: U1014 on iPhone

- **WHEN** the iPhone trials ios-r1014 (made-up "found", then "declined", then "no plan") and ios-r917 (the found
  stand-in) run on the change
- **THEN** both pass, because the iPhone runs the same shared code and saves through the same rule

### Requirement: Store builds unchanged

In a store or GitHub release build (no made-up answer, no stand-ins) the rule SHALL hand back the server's answer
itself, unchanged, so members see and keep exactly what they did before.

#### Scenario: No made-up answer keeps the server answer

- **WHEN** no made-up answer is set and the server answers NO_PHONE
- **THEN** the kept copy is NO_PHONE ("Verify your membership"), as today

#### Scenario: A made-up link in a build that is not a test build is ignored

- **WHEN** the "declined" link arrives in a build that is not a test build
- **THEN** the server's answer is kept

#### Scenario: Only a test build can set a made-up answer

- **WHEN** the app's code is searched for every place that sets a made-up "My membership" answer
- **THEN** the only one is the test link handler, inside its test-build check

#### Scenario: Store-build inputs return the very same answer

- **WHEN** the rule gets a server answer with no made-up answer, no pass stand-in and no "found" gym
- **THEN** it returns that same answer object

### Requirement: Neighbours keep working

The change SHALL NOT alter what any other screen, reminder, test flow or the gym panel does in a store build.

#### Scenario: still works: the store-build offline card

- **WHEN** a store-build member with a plan opens the Gym tab offline
- **THEN** the kept plan and "No internet. As of <time> today." show, as before

#### Scenario: still works: gym reminders follow the plan

- **WHEN** the gym's answer changes (a renewal at the desk) and the reminders read again
- **THEN** "plan ends" reminders follow the new answer, as before

#### Scenario: still works: every test that loads the reminders

- **WHEN** the unit tests that load the gym reminders run in CI (erase, leave, background job, trainer sharing)
- **THEN** they load and pass with no new mocks

#### Scenario: still works: the Workout tab plan-ends card

- **WHEN** a store-build member's plan ends within a week
- **THEN** "Your plan ends on <day>. Renew at the front desk." shows and a renewal at the desk removes it, as before

#### Scenario: still works: the Gym tab card online

- **WHEN** the Gym tab reads a plan, a pass, a declined or waiting request, or no plan yet
- **THEN** the card shows the same words and buttons as before, in store and test builds

#### Scenario: still works: MettleUp Plus follows the kept plan

- **WHEN** a plan or pass on the gym's list is kept
- **THEN** MettleUp Plus treats the member as covered, as before

#### Scenario: still works: check-in, Bring a friend and Ask a trainer read the kept copy

- **WHEN** check-in, Bring a friend or Ask a trainer read the kept copy
- **THEN** they read the same answer the Gym tab showed, as before in store builds

#### Scenario: still works: app start sets the test flags

- **WHEN** the app starts
- **THEN** the plan's test switch, the join-proof flag and the new pass flag are set before the first screen draws,
  and all three are false in a store build

#### Scenario: still works: the made-up answers in test builds

- **WHEN** a test build gets mettleup://qa-plan?mship=declined, waiting, noplan or off
- **THEN** the Gym tab and check-in show the same made-up answers as before
