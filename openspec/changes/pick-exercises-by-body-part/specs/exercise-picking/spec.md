## ADDED Requirements

### Requirement: Add exercise in a workout (today)
Inside an open workout, "+ Add exercise" SHALL keep today's list: a forgiving search, "Recent" first, muscle and
gear filters, ticks for several exercises and one "Add n" button, "Did you mean" and "Create" offers, hidden
exercises left out. This change does not alter it.

#### Scenario: still works: add exercises mid-workout
- **WHEN** a member taps "+ Add exercise" in an open workout, ticks 2 exercises and taps "Add 2"
- **THEN** both are added to the workout, as today

#### Scenario: still works: swap an exercise
- **WHEN** a member opens "Swap exercise" on a card and taps another exercise
- **THEN** it swaps for this workout only, as today

### Requirement: Pick exercises screen
"Next" on the body-part card SHALL open a full screen titled "Pick exercises" with, from the top: a back control, a
search box "Search exercises", a row of 6 body-part chips (the ticked parts marked), the line "Tap each exercise you
want to do.", then one section per ticked part in the order Chest, Back, Shoulders, Arms, Legs, Core.

#### Scenario: the screen opens from Next
- **WHEN** the member ticks Chest and Arms on the card and taps "Next"
- **THEN** "Pick exercises" opens with the search box, the 6 chips (Chest and Arms marked), the line "Tap each exercise you want to do.", a Chest section and an Arms section

### Requirement: Sections list the most common exercises first
Each section SHALL list the 5 most common exercises of its part, most common first, then the link "See all <part>
exercises". An exercise belongs to the part of its first main muscle (Deadlift is Back, not Legs). Hidden exercises
SHALL be left out. Each row SHALL show the picture, the name and the equipment word.

#### Scenario: deadlift is a back exercise
- **WHEN** the member opens "Pick exercises" with Legs ticked and taps "See all leg exercises"
- **THEN** Deadlift is not in the Legs section; it is in the Back section

#### Scenario: most common first
- **WHEN** the member opens "Pick exercises" with Chest ticked
- **THEN** the Chest section lists Barbell Bench Press, Dumbbell Bench Press, Incline Dumbbell Press, Incline Barbell Press and Push-Up, in that order

#### Scenario: see all
- **WHEN** the member taps "See all chest exercises"
- **THEN** the Chest section shows every chest exercise in place, the common ones first and the rest A to Z, and the link is gone

#### Scenario: a hidden exercise
- **WHEN** the member hid Push-Up in Profile, Exercises
- **THEN** Push-Up is not in the Chest section and the next most common chest exercise takes its place

#### Scenario: picture opens the demo
- **WHEN** the member taps an exercise's picture
- **THEN** its demo opens, as in today's lists, and closing it returns to the same place with the ticks kept

### Requirement: One tap picks an exercise
A tap anywhere on a row SHALL tick that exercise and show its number (1 for the first pick, 2 for the next). A tap on a
ticked row SHALL untick it, and the numbers of the later picks SHALL move up by one. The order of the numbers SHALL be
the order of the workout.

#### Scenario: pick in order
- **WHEN** the member taps Barbell Bench Press, then Incline Dumbbell Press
- **THEN** they show 1 and 2

#### Scenario: untick the first pick
- **WHEN** the member unticks the exercise marked 1
- **THEN** the exercise that was 2 now shows 1

### Requirement: The picks tray and the start button
With one or more picks, a tray SHALL show above the button: each pick as a small picture with its number, in order. A
tap on a picture in the tray SHALL untick that pick. The button at the bottom SHALL read "Start workout",
greyed out and disabled, with no pick (his yes 18 Dec 2026, the same pattern as "Next" on the card), "Start workout (1 exercise)" with one, and "Start workout (n exercises)" with more. The
tray and the button SHALL stay in place while the list scrolls.

#### Scenario: no pick yet
- **WHEN** the member opens "Pick exercises" and nothing is ticked
- **THEN** the button at the bottom reads "Start workout", greyed out and disabled, and no tray shows

#### Scenario: start with picks
- **WHEN** the member picked 4 exercises and taps "Start workout (4 exercises)"
- **THEN** the workout opens with those 4 exercises in the picked order, each with 3 empty sets

#### Scenario: an exercise done before
- **WHEN** a picked exercise was done in an earlier workout
- **THEN** its 3 sets show the previous numbers as hints, as any new card does today

#### Scenario: double tap on start
- **WHEN** the member taps "Start workout" twice quickly
- **THEN** exactly one workout opens

#### Scenario: a workout is already open
- **WHEN** a workout is open (for example started from the home-screen widget) and the member taps "Start workout" on "Pick exercises"
- **THEN** the app asks as it does for every other start; "Resume" opens the open workout and nothing is replaced

#### Scenario: start fails
- **WHEN** the workout cannot be opened (the phone's storage refuses)
- **THEN** the screen stays with the picks kept and shows the app's usual start error "Couldn't start the workout. Try again."; a new tap on the button tries again

### Requirement: Change the body parts on the same screen
A tap on an unticked chip SHALL add that part's section in its body order and scroll to it. A tap on a ticked chip
SHALL remove its section. Removing a section SHALL NOT untick any picked exercise: picks stay in the tray and keep
their numbers. With every chip unticked, all 6 sections SHALL show.

#### Scenario: add a part on the exercise screen
- **WHEN** the member opened Chest and Arms, then taps the "Back" chip
- **THEN** a Back section appears between Chest and Arms and the list scrolls to it

#### Scenario: remove a part that has picks
- **WHEN** the member picked Triceps Pushdown from Arms, then unticks the "Arms" chip
- **THEN** the Arms section goes, and Triceps Pushdown stays in the tray with its number and counts in the button

#### Scenario: every chip off
- **WHEN** the member unticks the last ticked chip
- **THEN** all 6 sections show, each with its 5 most common exercises

#### Scenario: the card follows the chips
- **WHEN** the member changed the chips and goes back to the Workout tab
- **THEN** the card's tiles show the same parts as the chips

### Requirement: Two rows of pills on Pick exercises
(Owner, 19 Dec 2026: "two rows of pills ... I want to see these two rows of pills somehow used in the current
implementation"; built after his yes "Yes, merge it", 19 Dec 2026 20:02 IST.) The screen SHALL show two rows of pills
that scroll sideways. Row 1: "All body parts", then the 6 body parts, lit as ticked (the same as the chips above:
a tap adds or removes that part's section; "All body parts" unticks them all, so all 6 sections show). Row 2, shown when
the listed exercises use more than one kind of equipment: "All equipment", then Barbell, Dumbbell, Machine, Cable,
Bodyweight, Other. One equipment SHALL be on at a time; it keeps only that equipment in every section and in the
search, and "All equipment" turns the filter off. A section with none of that equipment SHALL say "None of the
<part> exercises use this equipment. Tap “All equipment” to see them again." Picks, their numbers and the start
button SHALL NOT change when a pill is tapped.

#### Scenario: equipment filter
- **WHEN** the member opened Chest and Arms and taps "Dumbbell"
- **THEN** both sections list only dumbbell exercises, most common first

#### Scenario: a section with none of that equipment
- **WHEN** the member opened Core and taps an equipment no core exercise uses
- **THEN** the Core section says "None of the core exercises use this equipment. Tap “All equipment” to see them again."

#### Scenario: picks stay
- **WHEN** the member picked Bench Press, then taps "Dumbbell"
- **THEN** Bench Press stays in the tray with its number, and the start button still counts it

### Requirement: Search on the pick screen
Typing in the search box SHALL replace the sections with today's forgiving search over every exercise (any order,
plurals, one typo, Hindi and Hinglish body words), where a tap ticks and unticks as in the sections. Clearing the box
SHALL bring the sections back with the picks kept. When nothing matches, "Did you mean" and "Create “<typed>”" SHALL
show as today. "Create" SHALL start the workout with the picks and open the new-exercise form for this workout, which
adds the new exercise when saved.

#### Scenario: search and pick
- **WHEN** the member types "lat pull" and taps Lat Pulldown
- **THEN** Lat Pulldown gets the next number and joins the tray

#### Scenario: clear the search
- **WHEN** the member clears the search box
- **THEN** the sections show again with every pick kept

#### Scenario: create from search
- **WHEN** the member types a name no exercise has and taps "Create “<typed>”"
- **THEN** the workout opens with the picks, and the new-exercise form opens with the typed name; Save adds it to this workout

### Requirement: Leaving the pick screen
Back (the screen's back control, Android's back button, or the iPhone swipe from the left edge) SHALL return to the
Workout tab without starting anything. The picks and parts SHALL stay while the app stays open.

#### Scenario: back and return
- **WHEN** the member picked 2 exercises, goes back, then taps "Next" again
- **THEN** "Pick exercises" opens with the same 2 picks and numbers

#### Scenario: exercises cannot be read
- **WHEN** the exercise list cannot be read from the phone
- **THEN** the screen shows the app's usual load error "Couldn't load your exercises" with "Try again", which reads the list again

### Requirement: First-workout set hint
In a member's first workout ever (no finished workout before), the first set row of the first exercise SHALL show the
hint "Do your set, then tap this box." pointing at its tick box, until any set is ticked or the workout ends. It SHALL
NOT show in any later workout, in an edit of a past workout, or on the watch.

#### Scenario: first workout shows the hint
- **WHEN** a member with no finished workouts starts any workout with at least one exercise
- **THEN** the first set row shows "Do your set, then tap this box."

#### Scenario: the hint goes after a tick
- **WHEN** the member ticks any set
- **THEN** the hint goes and does not come back in this workout

#### Scenario: no hint later
- **WHEN** a member with one finished workout starts a workout
- **THEN** no hint shows

#### Scenario: still works: watch shows the picked workout
- **WHEN** a member with the MettleUp watch app starts a workout from "Pick exercises"
- **THEN** the watch shows the exercises and sets as for any phone workout, and ticks from the watch save as today
