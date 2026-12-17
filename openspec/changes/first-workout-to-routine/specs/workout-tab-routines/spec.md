## ADDED Requirements

### Requirement: Routines section (today)
The Workout tab's Routines section SHALL show the heading "Routines" with a new-folder button, "New routine" and
"Find a plan", the "Make your first routine" guide card (F186) for a member with no routines outside the demo, and the
folders with their routine cards. With no routines, it shows "No routines yet. Make your own, or explore ready
programs."

#### Scenario: still works: start a routine from its card
- **WHEN** a member taps "Start" on a routine card in the Routines section
- **THEN** the workout opens with the routine's exercises, as today

### Requirement: Where a routine came from
A routine saved from a finished workout (at Finish or on the summary) SHALL show, on its card in the Routines section,
the line "You did these exercises on <day>." where <day> is the weekday name ("Monday") when the workout was in the
6 days before, else the short date ("3 Nov"). The line SHALL go once the routine has been started and finished once.
The link SHALL be kept on the phone and in the backup.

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
A member with no own routines, whose previous empty workout is remembered (R-436), SHALL see in the Routines section,
in place of "No routines yet...", a card titled "<Weekday>’s workout" (the workout was in the 6 days before) or "Your
previous workout" (older), with the exercises' pictures, "Do it again" and "Save as routine".

#### Scenario: an older remembered workout
- **WHEN** the remembered workout is 9 days old
- **THEN** the card is titled "Your previous workout"


### Requirement: Buttons of the not-saved card
"Do it again" SHALL start the remembered workout exactly as "Start empty workout" does. "Save as routine" SHALL make a
routine from the remembered exercises and set counts, named by their body parts, in "My routines".

#### Scenario: coming back without saving
- **WHEN** a member tapped "Just finish" and "Not now" on Monday and opens the Workout tab on Wednesday
- **THEN** the body-part card is on top and the Routines section shows "Monday’s workout" with "Do it again" and "Save as routine"

#### Scenario: do it again
- **WHEN** the member taps "Do it again"
- **THEN** the workout opens with Monday's exercises and set counts and the line "We added the exercises from your last empty workout." with "Start blank", as today

#### Scenario: save it later
- **WHEN** the member taps "Save as routine" on that card
- **THEN** the card goes, and the routine "Chest & Arms" shows with "You did these exercises on Monday."

#### Scenario: a member with routines
- **WHEN** a member with one or more own routines opens the Workout tab
- **THEN** no "<Weekday>’s workout" card shows

### Requirement: The first-routine guide card waits for a first workout
The "Make your first routine" guide card (F186) SHALL show only to a member who has finished at least one workout,
has no routines, is outside the demo, and does not see the "<Weekday>’s workout" card. Skipping or finishing the guide
SHALL work as today.

#### Scenario: brand-new member
- **WHEN** a member with no workouts opens the Workout tab
- **THEN** the guide card does not show; the body-part card is the one way to start

#### Scenario: still works: the guide after a workout with nothing to repeat
- **WHEN** a member with finished workouts, no routines and no remembered empty workout opens the Workout tab
- **THEN** the guide card shows and opens the guide, as today
