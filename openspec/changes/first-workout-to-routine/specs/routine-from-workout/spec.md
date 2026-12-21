## ADDED Requirements

### Requirement: Finish sheet (today)
"Finish workout" on an open workout SHALL open the sheet "Finish workout?" with the facts line, the choice for
unticked sets, the end-time choice, a "Name" box (only for a workout with no routine, default a time-of-day name such
as "Evening workout"), "Note (optional)", the button "Finish workout" and "Keep going". A workout started from a
routine whose exercises changed gets "Update routine" on the summary (LW-11).

#### Scenario: still works: finish a routine workout
- **WHEN** a member finishes a workout started from a routine
- **THEN** the sheet shows "Finish workout" and "Keep going", no save choice, and the summary offers "Update routine" when the exercises changed, as today

#### Scenario: still works: finish an edit
- **WHEN** a member saves an edit of a past workout
- **THEN** no save choice shows, as today

### Requirement: Who gets the save choice
The Finish sheet SHALL offer the save choice only when all are true: the workout did not start from an existing
routine or a plan day (an empty or deleted routine id counts as none); it is not an edit of a past workout; one
exercise or more has a ticked set; no own routine has exactly the same exercises (any order); and the member has
fewer than 4 own routines, on any access level. Otherwise the sheet SHALL be as today.

#### Scenario: a new member's first workout
- **WHEN** a member with no routines finishes a workout started from "Pick exercises" with Chest and Arms exercises
- **THEN** the save choice shows

#### Scenario: same exercises as a routine
- **WHEN** a member finishes an empty workout whose exercises are exactly those of their routine "Chest & Arms"
- **THEN** no save choice shows and the button reads "Finish workout"

#### Scenario: Basic member at the routine limit
- **WHEN** a Basic member with 4 own routines finishes a new set of exercises
- **THEN** no save choice shows and no Plus pop-up opens at Finish

#### Scenario: Plus member with 4 routines
- **WHEN** a Plus member, or a member in the free month, with 4 own routines finishes a new set of exercises
- **THEN** no save choice shows, and the workout menu's "Save as routine" still works, as today

#### Scenario: gym plan routines do not count
- **WHEN** a Basic member who follows a gym plan with 6 routines and has 0 own routines finishes an extra workout
- **THEN** the save choice shows

#### Scenario: a repeat of a deleted routine
- **WHEN** a member repeats a past workout whose routine was deleted, and finishes it
- **THEN** the save choice shows

### Requirement: The choice is fixed when the sheet opens
The app SHALL work out the save choice and the name when the member taps "Finish workout", before the sheet opens.
When that takes more than 300 ms or fails, the sheet SHALL open as today. While the sheet is open, its buttons and
its default name SHALL NOT change.

#### Scenario: slow read
- **WHEN** reading the member's routines takes longer than 300 ms
- **THEN** the sheet opens with "Finish workout" and "Keep going", as today

### Requirement: The save choice in the sheet
With the save choice, the "Name" box SHALL be filled with the routine name, and under it the line "Save these exercises as
a routine to start them in one tap next time." SHALL show. The footer SHALL show "Save as routine and finish" (main
button; "Save routine and finish" when the long words do not fit), "Just finish" and "Keep going". Both finish buttons SHALL
save the workout with the name in the box.

#### Scenario: just finish
- **WHEN** the member taps "Just finish"
- **THEN** the workout is saved with the name in the box, no routine is made, and the summary opens

#### Scenario: narrow screen
- **WHEN** the sheet opens at his phone's large display size and the long words do not fit on one line
- **THEN** the main button reads "Save routine and finish"

#### Scenario: double tap on a finish button
- **WHEN** the member taps "Save as routine and finish" twice quickly
- **THEN** one workout and one routine are saved

#### Scenario: finish fails
- **WHEN** the workout cannot be saved
- **THEN** the sheet stays, nothing is saved, no routine is made, and the app's usual "Could not save" message shows, as today

### Requirement: The routine name
The routine name SHALL come from the body parts of the exercises with a ticked set (each exercise in the part of its
first main muscle), in the order Chest, Back, Shoulders, Arms, Legs, Core: one part gives its name, two give "Chest &
Arms", three give "Chest, Arms & Core", four or more give "Full body". The member can change it in the box.

#### Scenario: three body parts
- **WHEN** the ticked exercises cover Chest, Arms and Core
- **THEN** the name box shows "Chest, Arms & Core"

### Requirement: Name fallbacks
A workout that already has a name (a repeated or named quick workout) SHALL keep it in the box. With no body part
(cardio only), the time-of-day name SHALL be used. When an own routine already has the name, " 2" (then " 3") SHALL
be added.

#### Scenario: two body parts
- **WHEN** the ticked exercises are Barbell Bench Press, Incline Dumbbell Press and Triceps Pushdown
- **THEN** the name box shows "Chest & Arms"

#### Scenario: four body parts
- **WHEN** the ticked exercises cover Chest, Back, Legs and Core
- **THEN** the name box shows "Full body"

#### Scenario: name already used
- **WHEN** the member already has a routine "Chest & Arms" with other exercises
- **THEN** the name box shows "Chest & Arms 2"

#### Scenario: cardio only
- **WHEN** the only exercise is Treadmill Run, finished in the evening
- **THEN** the name box shows the time-of-day name, as today ("Evening workout")

#### Scenario: a repeated workout keeps its name
- **WHEN** a member repeats their past workout "Morning pump" (no routine) and taps "Finish workout"
- **THEN** the name box shows "Morning pump", and a saved routine is called "Morning pump"

### Requirement: Saved as a routine
After "Save as routine and finish", the workout SHALL be saved first, then the routine SHALL be made in "My routines"
(never a followed plan) with the workout's exercises in order and each one's working-set count (ticked sets, not
warm-ups or drop sets). The summary SHALL show "Saved as a routine" with the name, the exercises, "Rename" and "Next
time, find it in "My routines" on the Workout tab.". "Rename" opens a box with "Save" that renames the routine only.

#### Scenario: save and finish
- **WHEN** the member taps "Save as routine and finish" with the name "Chest & Arms"
- **THEN** the summary shows "Saved as a routine", "Chest & Arms", its exercises, "Rename" and "Next time, find it in "My routines" on the Workout tab.", and the routine is in "My routines"

#### Scenario: rename on the summary
- **WHEN** the member taps "Rename", types "Push day" and taps "Save"
- **THEN** the routine is called "Push day" and the workout keeps the name "Chest & Arms"

#### Scenario: the routine cannot be saved
- **WHEN** the workout is saved but the routine cannot be made
- **THEN** the summary shows "Couldn't save the routine. Your workout is saved." with "Try again", which finishes the same routine (never a second one)

#### Scenario: the limit is reached at the same moment
- **WHEN** a Basic member's 4th routine was made on another screen between the sheet and the save
- **THEN** the routine is not made, the summary shows "Couldn't save the routine. Your workout is saved." with no "Try again" and no pop-up, and the workout stays saved

#### Scenario: app closed before the summary
- **WHEN** the app is closed after "Save as routine and finish" and before the summary opens
- **THEN** the routine is made the next time the summary or the Workout tab opens, once

#### Scenario: offline
- **WHEN** the member saves and finishes with no network
- **THEN** the workout and the routine are saved on the phone and reach the backup later, as any routine does

### Requirement: Ask again after Just finish
After "Just finish", a member with no own routines (an empty routine id counts as none) SHALL see on the summary a
card "Will you do these exercises again?" with the line "Save these exercises as a routine to start them in one tap
next time.", the exercises, a name box (the routine name), "Save as routine" and "Not now". A member with own
routines SHALL NOT see it.

#### Scenario: just finish with no routines
- **WHEN** a member with no routines taps "Just finish" on a workout started from "Start empty workout"
- **THEN** the summary shows "Will you do these exercises again?" with "Save as routine" and "Not now"

#### Scenario: just finish with routines
- **WHEN** a member with one own routine taps "Just finish"
- **THEN** no save card shows on the summary

#### Scenario: still works: test flows that finish a workout
- **WHEN** a test flow taps "Finish workout" or "Just finish" in the sheet
- **THEN** the workout is saved and the summary "Workout complete" opens, and no routine is made

### Requirement: Buttons of the ask-again card
"Save as routine" SHALL make the routine as above and turn the card into "Saved as a routine". "Not now" SHALL close
the card for this summary.

#### Scenario: not now
- **WHEN** the member taps "Not now"
- **THEN** the card closes, no routine is made, and the workout stays saved

### Requirement: One orange card on the finish screen of every workout
(Owner yes, 19 Dec 2026, his finds R-1103 #10/#11, pick A "every workout".) The workout summary SHALL show the kg lifted
once, inside the orange card: the workout's name with "done", "Your first workout" (first workout only), the kg lifted
in large type, the comparison line, and time and sets. The separate grey "Kg lifted today" card SHALL NOT show, and the
orange card's facts line SHALL NOT repeat the kg. The "Saved as a routine" card SHALL show the routine name in a box with
"Rename" beside it, as agreed board 8.

#### Scenario: first workout
- **WHEN** a member finishes their first workout (1,240 kg lifted)
- **THEN** one orange card shows "<parts> done", "Your first workout", "1,240 kg", "Your number to beat next time." and the time and sets, and no other card shows the kg

#### Scenario: later workout, more than the previous one
- **WHEN** a member finishes a workout that lifted 45 kg more than the previous one of its kind
- **THEN** the orange card shows the kg, "+45 kg more than previous", the "Previous: <kg> in <workout>" line that opens that workout, and "See each exercise"

#### Scenario: a lighter day
- **WHEN** a member finishes a lighter workout than the previous one
- **THEN** the orange card shows the kind line the kg card shows today, never red

#### Scenario: still works: saved as a routine
- **WHEN** a member taps "Save as routine and finish"
- **THEN** under the orange card, "Saved as a routine" shows the routine name in a box with "Rename" beside it, the exercises, and "Next time, find it in "My routines" on the Workout tab."
