## ADDED Requirements

### Requirement: Routines section (today)
The Workout tab's Routines section SHALL show the heading "Routines" with a new-folder button, "New routine" and
"Find a plan", the "Make your first routine" guide card (F186) for a member with no routines outside the demo, and the
folders with their routine cards. With no routines, it shows "No routines yet. Make your own, or explore ready
programs."

#### Scenario: still works: start a routine from its card
- **WHEN** a member taps "Start" on a routine card in the Routines section
- **THEN** the workout opens with the routine's exercises, as today

#### Scenario: still works: make a routine by hand
- **WHEN** a member taps "New routine"
- **THEN** the routine editor opens, as today

### Requirement: Where a routine came from
A routine saved from a finished workout (at Finish, on the summary or from the not-saved card) SHALL show on its card
the line "You did these exercises on <day>.": the weekday ("Monday") when the workout's start day was in the 6 days
before, else the short date ("3 Nov", with the year when not this year). The line SHALL go once the routine is
started and finished once. The link SHALL be kept on the phone and in the backup.

#### Scenario: saved routine on the next open
- **WHEN** a member saved "Chest & Arms" on Monday and opens the Workout tab on Wednesday
- **THEN** the "Chest & Arms" card shows "You did these exercises on Monday."

#### Scenario: an older routine
- **WHEN** the routine was saved 10 days ago and not started since
- **THEN** the line shows the date, for example "You did these exercises on 3 Nov."

#### Scenario: started once
- **WHEN** the member starts "Chest & Arms" from its card and finishes it
- **THEN** the line no longer shows

#### Scenario: restored backup
- **WHEN** a member restores a backup on a new phone
- **THEN** the line shows on the same routines as before

### Requirement: The workout that is not saved yet
A member with no own routines, whose previous empty workout is remembered (R-436), SHALL see a card directly under
"New routine" and "Find a plan" (whatever folders exist; in place of "No routines yet..." when there are none):
"<Weekday>’s workout" (in the 6 days before) or "Your previous workout" (older), with the exercises' pictures, "Do it
again" and "Save as routine". The demo SHALL NOT show it.

#### Scenario: an older remembered workout
- **WHEN** the remembered workout is 9 days old
- **THEN** the card is titled "Your previous workout"

#### Scenario: a member who follows a gym plan
- **WHEN** a member with 0 own routines follows a gym plan and has a remembered workout
- **THEN** the card shows under "New routine" and "Find a plan", above the gym plan's folder

#### Scenario: the demo
- **WHEN** the demo is on
- **THEN** no not-saved card shows

### Requirement: Buttons of the not-saved card
"Do it again" SHALL start the remembered workout exactly as "Start empty workout" does. "Save as routine" SHALL make a
routine from the remembered exercises and set counts, named by their body parts, in "My routines".

#### Scenario: coming back without saving
- **WHEN** a member tapped "Just finish" and "Not now" on Monday and opens the Workout tab on Wednesday
- **THEN** the body-part card is on top and the Routines section shows "Monday’s workout" with "Do it again" and "Save as routine"

#### Scenario: do it again
- **WHEN** the member taps "Do it again"
- **THEN** the workout opens with Monday's exercises and set counts and the line "We added the exercises you did on Monday." with "Start blank"

#### Scenario: save it later
- **WHEN** the member taps "Save as routine" on that card
- **THEN** the card goes, and the routine "Chest & Arms" shows with "You did these exercises on Monday."

#### Scenario: a member with routines
- **WHEN** a member with one or more own routines opens the Workout tab
- **THEN** no "<Weekday>’s workout" card shows

### Requirement: The first-routine guide card is retired
The "Make your first routine" guide card (F186) SHALL no longer show on the Workout tab. Its code and its 4-step guide
stay in the app, unused by the tab. "New routine" and "Find a plan" SHALL work as today.

#### Scenario: brand-new member
- **WHEN** a member with no workouts opens the Workout tab
- **THEN** the guide card does not show; the body-part card is the one way to start

#### Scenario: member with workouts and no routines
- **WHEN** a member with finished workouts, no routines and no remembered workout opens the Workout tab
- **THEN** the guide card does not show, and the Routines section shows "No routines yet. Make your own, or explore ready programs."
