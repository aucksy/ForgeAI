# workout-boxes

## ADDED Requirements

### Requirement: New routine shows Save routine first

#### Scenario: Save a new routine
- **WHEN** a member taps "New routine", adds an exercise and taps "Save routine"
- **THEN** the Workout tab opens and lists the routine

#### Scenario: Save a new routine as a member with a plan
- **WHEN** a member who follows a plan saves a new routine in "My routines"
- **THEN** the "My routines" folder is open on the Workout tab and shows the routine, and every other folder is open or shut as before

#### Scenario: Start a new routine straight away
- **WHEN** the member taps "Start routine" under "Save routine"
- **THEN** the workout starts, and the routine is kept

#### Scenario: Empty new routine
- **WHEN** a new routine has no exercises
- **THEN** both buttons are off

#### Scenario: A note fails, then the name saves
- **WHEN** a typed note could not be saved, and the name was saved after it
- **THEN** "Save routine" keeps the page open, the line "Couldn't save your last change. It is still shown here." shows, and "Try again" saves the note

#### Scenario: A typed note is kept by Save
- **WHEN** the member types a note and taps "Save routine" while the note box is still open
- **THEN** the note is saved before the page closes

#### Scenario: Swipe back clears the new mark
- **WHEN** the member leaves with Back or a swipe, and opens the routine again
- **THEN** "Start routine" is the main button

### Requirement: iPhone number in the middle

#### Scenario: a typed number on iPhone
- **WHEN** an iPhone member types a weight, reps, speed, incline or level
- **THEN** the number sits in the middle of the box, as the grey number does

#### Scenario: Android does not change
- **WHEN** an Android member types a number
- **THEN** the box looks the same as before

### Requirement: A box shows only what it saves

#### Scenario: a number above the top
- **WHEN** a member types 45 as incline
- **THEN** the box keeps 4, and 4 is saved

#### Scenario: a second decimal point
- **WHEN** a member types "8.5."
- **THEN** the box keeps 8.5, and 8.5 is saved

#### Scenario: a tick from the Incline box
- **WHEN** a member types a speed, incline or level and ticks the set while the cursor is still in that box
- **THEN** the number pad closes, and the typed number is saved with the set

#### Scenario: body fat of 150
- **WHEN** a member types 150 as body fat and saves
- **THEN** nothing is saved, and the app says "Body fat: type a number from 1 to 75, like 18.5."

### Requirement: The neighbours stay the same

#### Scenario: still works: edit an existing routine
- **WHEN** a member opens a routine that has exercises
- **THEN** only "Start routine" shows, and each change is saved at once

#### Scenario: still works: type, tick and select-all in a set box
- **WHEN** a member taps a filled box, types, ticks the set, or drags the page from the box
- **THEN** the number is selected, replaced, saved, and the page scrolls, as before

#### Scenario: still works: a treadmill set keeps speed, incline and level
- **WHEN** a member logs 8.5 km/h, 2 % and level 5
- **THEN** History shows all 3

#### Scenario: still works: other measures have no top
- **WHEN** a member types a waist of 150
- **THEN** it is saved
