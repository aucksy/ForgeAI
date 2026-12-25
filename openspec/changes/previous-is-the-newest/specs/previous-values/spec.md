# previous-values

## ADDED Requirements

### Requirement: With "Same routine", the routine's own number counts for 8 weeks
With "Same routine" on, a card SHALL show the routine's own newest workout with the exercise while it is at most 56 days old. When the routine has none, or its own is older and a newer workout with the exercise exists, the card SHALL show the newest workout, from any routine or an empty workout. The rule SHALL be the same for an exercise of the routine and for one that is added or swapped in.

#### Scenario: The owner's report of 21 December 2026
- **WHEN** an imported workout "Pull 2" of 17 Dec 2024 has Machine Lat Pulldown at 105 kg for 11, 9 and 7 reps, the member did it on 17 Dec 2026 in an empty workout at 80 kg, and adds it to a "Pull 2" workout on 21 Dec 2026
- **THEN** PREVIOUS shows 80 kg and the line says "Previous: 17 Dec · Morning workout"

#### Scenario: Two routines, two exercises at once, or a swap
- **WHEN** the member adds the exercise to "Pull 1" on one day and to "Pull 2" on the next, adds two exercises together, or swaps the first exercise for this one, with old workouts of 2024 under both names
- **THEN** each card shows the newest workout of its exercise

#### Scenario: An exercise of the routine with an own number of 2024
- **WHEN** the routine's own workout is from 2024 and another workout is 4 days old
- **THEN** the workout of 4 days ago shows

#### Scenario: Own number of 3 weeks ago, or of 5 weeks ago for an added exercise
- **WHEN** the routine's own workout is 21 days old, or the exercise was added to this routine 35 days ago, and another workout is 4 days old
- **THEN** the routine's own workout shows, with its Target; "Any workout" shows the one of 4 days ago

#### Scenario: Exactly 8 weeks
- **WHEN** the routine's own workout is 56 days old and another workout is newer
- **THEN** the routine's own still shows; at 57 days the newer one shows

#### Scenario: The old workout is the only one, or the exercise was never done
- **WHEN** the member's only workout with the exercise is from 2024, or there is none
- **THEN** the card shows the one of 2024 with its year, "Previous: 17 Dec 2024 · Pull 2"; with none, it has no PREVIOUS and no line

#### Scenario: An old workout is edited
- **WHEN** the member adds an exercise to a workout of 10 days ago
- **THEN** the routine as it is now decides which workouts are its own, the 8 weeks count back from that day, and no number of a later workout shows

### Requirement: The same exercise twice has one workout for each card
When an exercise is in a workout twice, the Target of each card SHALL be planned from the workout that its PREVIOUS shows, with "Same routine" and with "Any workout". The 8 weeks SHALL count from the exercise's newest workout in the routine, whichever card was done in it. A second card SHALL look for its own last sets in the exercise's newest 12 workouts, and with none there SHALL show the first card of the newest workout.

#### Scenario: The second card's own sets are 12 or more workouts back
- **WHEN** "Pull 2" of 2024 had the exercise twice, at least 12 workouts had it once since then, the newest with 80 kg, and the member starts a routine with it twice, or adds it twice
- **THEN** PREVIOUS, the Target and the weight box of the second card come from the newest workout

#### Scenario: The second card's own sets are fewer than 12 workouts back
- **WHEN** 11 workouts had the exercise once since then
- **THEN** PREVIOUS and the Target of the second card both come from the workout of 2024 that had it twice

#### Scenario: Only the second card is old
- **WHEN** the routine did the exercise once 10 days ago and twice in 2024, and another routine did it twice 4 days ago
- **THEN** both cards stay with this routine's own workouts, PREVIOUS and Target alike, at the start of the routine, after another exercise is added, and after it is removed; Up next and the AI coach name the same

### Requirement: The Target's weight fills the box of a machine that fell back
When a machine or cable shows a newer workout because the routine's own is over 8 weeks old, the weight box, the notification card and the watch SHALL show the Target's weight. The box SHALL stay empty and ask for the weight only when the machine was never done in this routine, or when the card has no Target.

#### Scenario: Target and weight box of a machine
- **WHEN** the newest workout of a machine (80 kg) replaces the routine's own of 2024
- **THEN** the Target is planned from the newest workout, the weight box and the watch show the Target's weight, and the notification does not say "add the weight in the app"

#### Scenario: A machine never done in this routine
- **WHEN** the member adds a machine that was only done in other workouts
- **THEN** PREVIOUS shows the newest workout, and the weight box is empty and asks for the weight, as today

#### Scenario: A member without suggested weights
- **WHEN** a member with no Targets adds a machine whose own workout is of 2024
- **THEN** PREVIOUS shows the newest workout, and the weight box is empty and asks for the weight

#### Scenario: An assisted machine without a Target
- **WHEN** an assisted machine was last done in this routine over 8 weeks ago, a newer workout has it, and the card has no Target
- **THEN** the weight box shows no 0 kg

#### Scenario: Pounds
- **WHEN** the member uses pounds and the newest workout replaces the routine's own of 2024
- **THEN** the box and the notification show the Target of the newest workout in lb

### Requirement: The note goes with PREVIOUS when PREVIOUS left an old workout
With "Same routine", when a card shows a newer workout because the routine's own is over 56 days old, its note SHALL be the note of the workout that PREVIOUS names, and there SHALL be no note when that workout has none. In every other case the note SHALL be found as before this change. A routine's own note SHALL come first, as today.

#### Scenario: The newest workout replaces the old one
- **WHEN** the routine's own workout of 2024 has the note "seat on 4" and the newest workout has the note "seat on 6"
- **THEN** the card shows "seat on 6"

#### Scenario: The newest workout has no note
- **WHEN** the routine's own workout of 2024 has the note "seat on 4" and the newest workout has none
- **THEN** the card has no note

#### Scenario: An easy week and only warm-ups after the newest workout
- **WHEN** PREVIOUS left the routine's workout of 2024, and the workout it names, with the note "seat on 6", is followed by an easy week and by a workout with only warm-ups, each with another note
- **THEN** the card shows that workout and "seat on 6"

### Requirement: A workout that is opened again shows one workout for each card
When a saved workout is opened again, a card with no ticked set SHALL read PREVIOUS again with the rule of now. A card with a ticked set SHALL keep its numbers and its Target, also when that set was done with "Done" on the notification or the watch while the app was closed. Rows, typed numbers and the note SHALL stay. PREVIOUS and the Targets together SHALL hold the workout for at most 3 seconds.

#### Scenario: No ticked set
- **WHEN** a workout was saved with PREVIOUS of 2024, the app is updated, and the workout is opened again
- **THEN** the card shows the newest workout, and its Target and weight box come from the same workout

#### Scenario: A ticked set
- **WHEN** one set of that card was ticked before the update
- **THEN** the card keeps PREVIOUS of 2024, its Target is planned from the same workout, and the set stays ticked

#### Scenario: "Done" pressed while the app was closed
- **WHEN** the member pressed "Done" on the notification for a set of that card while the app was closed, and opens the app
- **THEN** the set is saved with the numbers the notification showed, and the card keeps PREVIOUS of 2024 and its Target

#### Scenario: The history cannot be read
- **WHEN** the reading of the history does not end
- **THEN** the workout opens after 3 seconds, as it was saved

### Requirement: The setting says the rule
The line under "Same routine" SHALL say when the numbers and the note come from another workout, in the words of design D7.

#### Scenario: The member opens "Previous numbers"
- **WHEN** the member reads the choice "Same routine"
- **THEN** the line says "The first time in a routine, Previous and Target come from your newest other workout with this exercise. If you have not done it in this routine for 8 weeks but did it in another workout since then, Previous, Target and notes come from that workout."

### Requirement: Neighbours of PREVIOUS stay as they are
The change SHALL NOT alter the numbers of "Any workout" and empty workouts, records, charts or reports.

#### Scenario: still works: the setting page, body-weight moves and renaming a routine
- **WHEN** a member changes the setting, does a push-up, or renames a routine
- **THEN** the choice applies from the next workout, the push-up reads every workout, and the routine keeps its history

#### Scenario: still works: an added exercise keeps this routine's own fresh number
- **WHEN** a member adds an exercise with 60 kg of 6 days ago in this routine and 80 kg of 2 days ago in another one
- **THEN** PREVIOUS and the Target are from the 60 kg under "Same routine"

#### Scenario: still works: the routine's own recent number, first time in a routine, and warm-up and drop rows
- **WHEN** a routine starts with its own number of 3 weeks ago, with an exercise that is new in it, or with numbers of another workout
- **THEN** the own number shows, the new exercise shows the latest other workout, and no warm-up or drop row of another workout is copied

#### Scenario: still works: an edit shows only numbers before that day
- **WHEN** a member edits a workout of 10 days ago
- **THEN** no number of a later workout shows

#### Scenario: still works: ticked sets, typed numbers and a paused workout, opened again
- **WHEN** the app is closed with a workout open, paused or not, and opened again
- **THEN** its ticked sets, typed numbers and time are as they were

#### Scenario: still works: a routine's own note, and a cleared note stays away
- **WHEN** the routine has its own note, or the member cleared the note in the newest workout
- **THEN** the routine's note shows, or no note

#### Scenario: still works: no note goes away outside this fault
- **WHEN** the setting is "Any workout" and the newest workout is an easy week or has only warm-ups, or the setting is "Same routine" and the routine's own number is at most 8 weeks old or is the only one, or it is the first time in the routine
- **THEN** the note is the same as before this change: the easy week's or the warm-up workout's, the routine's own, or none the first time

#### Scenario: still works: Up next, the start screen and the Profile goal
- **WHEN** the routine of Up next has its own recent workouts
- **THEN** their Targets are the same as before this change

#### Scenario: still works: the AI coach names the same Target as Up next
- **WHEN** a member asks the AI coach about the next workout
- **THEN** it names the same Targets as Up next, also when a Target now comes from the newest workout

#### Scenario: still works: the notification card, the watch and the finish screen
- **WHEN** a member does a routine with its own recent numbers
- **THEN** all three show the same numbers as the card on the phone
