# workout-note-whole

These states change nothing here: signed out, unverified, paused, request pending, plan expired, no gym, offline, slow network. The note is on the phone.

## ADDED Requirements

### Requirement: An imported note does not repeat the workout's name (today)
A workout from a Hevy or Strong file can keep its name as line 1 of its note. The workout page and "Share as text" leave that line out.

#### Scenario: still works: an imported note without its repeated name on the workout page and in share as text
- **WHEN** an imported workout "Push 1" has the note "Push 1", then "felt strong"
- **THEN** the workout page and "Share as text" show only "felt strong"

#### Scenario: an imported note that is only the name
- **WHEN** an imported workout "Push 1" has the note "Push 1"
- **THEN** no note shows

### Requirement: A note that the member typed shows whole
The app SHALL show every line of a note on a workout that the member logged in the app.

#### Scenario: line 1 is the workout's name
- **WHEN** a member logged the workout "Push 1" in the app with the note "Push 1", then "felt strong"
- **THEN** the workout page and "Share as text" show both lines

#### Scenario: the note is only the workout's name
- **WHEN** a member logged the workout "Push 1" in the app with the note "Push 1"
- **THEN** the note "Push 1" shows

#### Scenario: a past workout, or a workout moved to another day
- **WHEN** the member logged it with "Log a past workout", or changed its date later
- **THEN** the note still shows whole

#### Scenario: a second phone
- **WHEN** the member signs in on a new phone and the workouts come back
- **THEN** the note shows as on the first phone, because the start and end times come back in full
