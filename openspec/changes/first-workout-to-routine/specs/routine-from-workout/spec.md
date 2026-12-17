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
The Finish sheet SHALL offer the save choice only when all of these are true: the workout was not started from a
routine or a plan day; it is not an edit of a past workout; at least one exercise has a ticked set; no routine of the
member's own has exactly the same exercises (in any order); and one more own routine fits (Plus, or Basic with fewer
than 4 own routines). Otherwise the sheet SHALL be as today.

#### Scenario: a new member's first workout
- **WHEN** a member with no routines finishes a workout started from "Pick exercises" with Chest and Arms exercises
- **THEN** the save choice shows

#### Scenario: same exercises as a routine
- **WHEN** a member finishes an empty workout whose exercises are exactly those of their routine "Chest & Arms"
- **THEN** no save choice shows and the button reads "Finish workout"

#### Scenario: Basic member at the routine limit
- **WHEN** a Basic member with 4 own routines finishes a new set of exercises
- **THEN** no save choice shows and no Plus pop-up opens at Finish

#### Scenario: Plus member with many routines
- **WHEN** a Plus member with 12 own routines finishes a new set of exercises
- **THEN** the save choice shows

#### Scenario: gym plan routines do not count
- **WHEN** a Basic member who follows a gym plan with 6 routines and has 0 own routines finishes an extra workout
- **THEN** the save choice shows

### Requirement: The save choice in the sheet
With the save choice, the "Name" box SHALL be filled with the routine name, and under it the line "Save it as a
routine to start it in one tap next time." SHALL show. The footer SHALL show "Save as routine and finish" (main
button), "Just finish" and "Keep going". Both finish buttons SHALL save the workout with the name in the box.

#### Scenario: just finish
- **WHEN** the member taps "Just finish"
- **THEN** the workout is saved with the name in the box, no routine is made, and the summary opens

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
With no body part (cardio only), the time-of-day name SHALL be used. When an own routine already has the name, " 2"
(then " 3") SHALL be added.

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

### Requirement: Saved as a routine
After "Save as routine and finish", the workout SHALL be saved first, then the routine SHALL be made in "My routines"
(never a followed plan) with the workout's exercises in order and each exercise's working-set count. The summary
SHALL show a card "Saved as a routine" with the name, the exercises, "Rename" and the line "Next time, find it under
Routines on the Workout tab.". "Rename" SHALL turn the name into a box with "Save"; "Save" renames the routine only.

#### Scenario: save and finish
- **WHEN** the member taps "Save as routine and finish" with the name "Chest & Arms"
- **THEN** the summary shows "Saved as a routine", "Chest & Arms", its exercises, "Rename" and "Next time, find it under Routines on the Workout tab.", and the routine is in "My routines"

#### Scenario: rename on the summary
- **WHEN** the member taps "Rename", types "Push day" and taps "Save"
- **THEN** the routine is called "Push day" and the workout keeps the name "Chest & Arms"

#### Scenario: the routine cannot be saved
- **WHEN** the workout is saved but the routine cannot be made
- **THEN** the summary shows "Couldn't save the routine. Your workout is saved." with "Try again", which tries to make the routine once more

#### Scenario: the limit is reached at the same moment
- **WHEN** a Basic member's 4th routine was made on another screen between the sheet and the save
- **THEN** the routine is not made, the app's usual Plus pop-up for routines shows, and the workout stays saved

#### Scenario: offline
- **WHEN** the member saves and finishes with no network
- **THEN** the workout and the routine are saved on the phone and reach the backup later, as any routine does

### Requirement: Ask again after Just finish
After "Just finish", a member with no own routines SHALL see on the summary a card "Will you do these exercises
again?" with the exercises, a name box (the routine name), "Save as routine" and "Not now". "Save as routine" makes the
routine as above and turns the card into "Saved as a routine". "Not now" closes the card for this summary. A member
with one or more own routines SHALL NOT see this card.

#### Scenario: just finish with no routines
- **WHEN** a member with no routines taps "Just finish"
- **THEN** the summary shows "Will you do these exercises again?" with "Save as routine" and "Not now"

#### Scenario: just finish with routines
- **WHEN** a member with one own routine taps "Just finish"
- **THEN** no save card shows on the summary

#### Scenario: still works: test flows that finish a workout
- **WHEN** a test flow taps "Finish workout" or "Just finish" in the sheet
- **THEN** the workout is saved and the summary "Workout complete" opens, and no routine is made
