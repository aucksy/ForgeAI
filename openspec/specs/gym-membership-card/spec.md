# gym-membership-card Specification

## Purpose

The Gym tab's "My membership" card shows the member's plan or request state, and keeps a copy on the phone so it can
still show it offline with "No internet. As of <time>". This spec says which answer is kept and when it shows.

## Requirements

### Requirement: The kept membership copy is the answer the card shows

Every part of the app that keeps "My membership" on the phone (the Gym tab card, the gym reminders' read, the Workout
tab's plan-ends card) SHALL keep the answer the Gym tab card shows for the server's answer: in QA builds the made-up
answer when one is set, else the server's answer with the QA pass and "found" stand-ins; in store builds the server's
answer unchanged.

#### Scenario: QA declined, the reminders' read lands last, then offline

- **WHEN** a QA build has the made-up answer "declined" and the server answers NO_PHONE
- **AND** the gym reminders' read saves its answer after the card's
- **THEN** the phone keeps the declined answer
- **AND** offline, the card shows the kept declined card with "No internet. As of <time>."

#### Scenario: QA waiting and no plan are kept the same way

- **WHEN** the made-up answer is "waiting" or "noplan"
- **THEN** the reminders' read keeps that answer, not the server's

#### Scenario: online shows no "No internet" line

- **WHEN** the gym's server answers
- **THEN** the card shows the fresh answer with no "No internet. As of ..." line

#### Scenario: store build keeps the server's answer

- **WHEN** no made-up answer and no stand-in is set
- **THEN** the reminders' read keeps the server's answer unchanged

#### Scenario: still works: gym reminders and the plan-ends card

- **WHEN** a member with a running plan opens the app online
- **THEN** the gym reminders and the Workout tab's plan-ends card follow the kept plan as before

#### Scenario: accepted limits (QA builds only)

- **WHEN** the app is killed or the background job reads in a fresh start
- **THEN** the made-up answer (kept in memory only) is gone and the server's answer is kept again, as before
- **AND** a kept stand-in plan shows offline without its "Test build" line (the kept row has no test mark), as before
