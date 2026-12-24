## ADDED Requirements

### Requirement: A named set always opens at its weight and reps
While a workout is open on the watch, the phone is near and the phone names a set, the watch SHALL show that set's weight and reps boxes with Done as soon as no rest, no "Rest over", no effort question and no "Not saved" is on the screen. After "Rest over" no other screen SHALL come before the boxes, and he SHALL NOT need a tap to reach them. "Not saved" SHALL go when he logs that set on the phone or the workout closes. The suggested weight SHALL have no part in this choice. The set line SHALL say "New exercise" on the first set of an exercise that comes after another one in the same workout. A late second tap on Done SHALL NOT log the next set.

#### Scenario: W1 the first set of the next exercise
- **WHEN** he logs the final set of Bench Press on the watch, the phone names Incline Press, set 1 of 3, and the rest ends
- **THEN** after "Rest over" the watch shows Incline Press, "New exercise · Set 1 of 3", both boxes and Done, with no tap
- **AND** the crown changes the reps at once, and a tap on the weight box lets the crown change the weight

#### Scenario: W2 the suggested weight is raised
- **WHEN** the previous workout had 22.5 kg and the phone suggests 25 kg for that first set
- **THEN** the weight box holds 25 kg, he can turn it to 22.5 kg, and Done sends 22.5 kg
- **AND** the screen is the same with an equal, a lower or an empty weight

#### Scenario: W3 he logs the next sets on the phone
- **WHEN** he logs the final set of Bench Press on the watch, and then ticks set 1 and set 2 of Incline Press on the phone
- **THEN** after each rest the watch shows the boxes of the next set, "Set 2 of 3" and "Set 3 of 3", with no words "New exercise"

#### Scenario: W4 the end of a rest with a tap
- **WHEN** he taps the bottom line of the rest screen after the final set of an exercise
- **THEN** the watch shows the boxes of the first set of the next exercise

#### Scenario: W5 no rest after the final set
- **WHEN** the exercise has no rest time and he taps Done on its final set
- **THEN** Done is grey until the phone names the next set, and then the watch shows the boxes of the new exercise
- **AND** a second tap on Done in that time, or in the first second after "Saved", sends nothing

#### Scenario: W6 a superset
- **WHEN** he does a superset of two exercises with 3 sets each
- **THEN** each set opens at its boxes, and only set 1 of the second exercise says "New exercise"

#### Scenario: W7 the exercise starts with a warm-up
- **WHEN** the next exercise starts with "Warm-up 1 of 2"
- **THEN** the set line says "New exercise" beside the warm-up pill, and set 1 after the warm-ups does not say it

#### Scenario: W8 the first exercise of a workout
- **WHEN** a workout starts, also when an earlier workout ended with another exercise
- **THEN** the set line says "Set 1 of 3" with no words "New exercise"

#### Scenario: W9 the watch app starts in the middle of a workout
- **WHEN** the watch app was closed and opens at set 1 of the third exercise
- **THEN** the boxes show at once; the words "New exercise" may be missing

#### Scenario: W10 the dim screen
- **WHEN** the screen dims on the first set of a new exercise
- **THEN** it shows the same line and numbers in the dim look, and a tap only wakes it

#### Scenario: W11 "Not saved", and he logs the set on the phone
- **WHEN** the phone could not take a set, the watch says "Not saved", and he logs that set on the phone
- **THEN** "Not saved" goes by itself, and the watch shows the rest or the boxes of the next set
- **AND** it stays while the phone still names the same set, until he taps OK

#### Scenario: still works: a late answer after "Not saved"
- **WHEN** the phone gives no answer for 10 seconds, the watch says "Not saved", and then the phone names the next set
- **THEN** the watch says "Saved" for 2 seconds, as today

#### Scenario: still works: the rest after the final set
- **WHEN** the final set of an exercise is logged on the watch
- **THEN** the rest screen shows the name of the next exercise and "Next: set 1 of 3" with its numbers

#### Scenario: still works: "Rest over"
- **WHEN** a rest runs to its end
- **THEN** "Rest over" shows for 5 seconds, and then the set

#### Scenario: still works: the final set is ticked on the phone in the effort question
- **WHEN** the final set of Bench Press waits for its effort on the watch and he ticks it on the phone
- **THEN** no Squat set is sent and none is ticked, and after the rest the watch shows the boxes of Squat

#### Scenario: still works: his numbers
- **WHEN** a set is not saved, or he types a number on the phone after he touched a box on the watch
- **THEN** the boxes hold the same numbers as before this change

#### Scenario: still works: all sets are done
- **WHEN** the final set of the workout is logged
- **THEN** the watch says "All sets done" and "Tap Finish on your phone", in the rest and after it

#### Scenario: still works: the tip on the first set of an exercise
- **WHEN** a member has not changed a number three times yet
- **THEN** the first set of an exercise shows "Tap a number, then turn the crown", with the words "New exercise" in the line above

#### Scenario: still works: an old phone app
- **WHEN** the phone app is older and sends no boxes
- **THEN** the watch shows the same screens as today
