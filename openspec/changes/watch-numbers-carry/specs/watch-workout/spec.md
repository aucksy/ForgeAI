## ADDED Requirements

### Requirement: The next set takes the weight they really used, phone app closed
When a set was logged on the watch with other numbers than planned and the phone app is closed, the next set of the same exercise SHALL show the weight that they used, in the boxes, in the words on the watch and on the phone's card. It SHALL ask for its own goal of reps, never more than its plan when they did fewer. The new numbers are only shown: no button saves the old ones, and Done saves what stands in the boxes.
#### Scenario: N1 a heavier or a lighter weight
- **WHEN** the watch shows 60 kg x 8, they log 62.5 kg x 8 (or 57.5 kg x 8) and the phone app is closed
- **THEN** the next set shows 62.5 kg x 8 (or 57.5 kg x 8), Done saves these numbers, and the set after it shows them too
#### Scenario: N2 they change the weight for one set only
- **WHEN** they log set 1 with 62.5 kg and set 2 with the planned 60 kg
- **THEN** set 3 shows its own plan, 60 kg x 8
#### Scenario: N3 they stay at the old weight on a day with a higher weight
- **WHEN** the plan says 62.5 kg x 6, their previous workout was 60 kg x 10, and they log 60 kg x 10 (or 60 kg x 8)
- **THEN** the next set shows 60 kg x 10, because their own set had 10 reps at that weight
#### Scenario: N4 fewer or more reps
- **WHEN** they log 62.5 kg x 6, or 60 kg x 6, in place of 60 kg x 8, or 60 kg x 10
- **THEN** the next set shows 8 reps at the weight that they used: up to 2 more than just done, and never more than planned
- **AND** after 65 kg x 3 it shows 65 kg x 5
#### Scenario: N5 an exercise with no Target
- **WHEN** the exercise follows the previous workout only (60 kg x 8 in each set) and they log 57.5 kg x 10
- **THEN** the next set shows 57.5 kg x 10; after 60 kg x 10 it shows 60 kg x 9
#### Scenario: N6 a set with a weight of its own
- **WHEN** the next set is a warm-up, a back-off set, a drop set that they had in the previous workout, or a set with a number typed on the phone
- **THEN** it keeps its own numbers
- **AND** in a pyramid (75, 80, 85 kg) a set done as planned changes nothing, and after 77.5 kg in place of 75 the next set shows 77.5 kg
#### Scenario: N7 two drop sets in a row
- **WHEN** a new exercise has two drop sets in a row and they log the first one with 40 kg x 10
- **THEN** the second one shows 40 kg x 10; the first drop set after a normal set stays empty, as with the phone app open
#### Scenario: N8 superset, bodyweight, lb and two dumbbells
- **WHEN** the exercise is in a superset, has only reps, has added weight or assistance, is in lb, or counts each dumbbell or each side
- **THEN** the numbers come from the same exercise, a bodyweight move takes reps only, 135 lb stays 135 lb, and the words keep "each"
#### Scenario: N9 a new exercise, a timed set, a changed number of a set that waits
- **WHEN** the exercise is new, or the set is timed, or they tap Done again within 45 seconds with 57.5 kg
- **THEN** a new exercise copies the set above as before, a timed set stays as it is, and the next set shows 57.5 kg
#### Scenario: N10 the phone app opens again
- **WHEN** they open the phone app after sets with other numbers
- **THEN** each set is saved with its own numbers, and within 2 seconds the watch shows the numbers of the open app (the same weight; the reps can be one higher)
#### Scenario: still works: a set as planned
- **WHEN** they log a set with the numbers that the watch showed, with the phone app open or closed
- **THEN** the next set shows the same numbers as before this change on the watch and on the phone's live card, the rest after the set is as long as before, and the crown and both boxes work
#### Scenario: still works: the first sets of a new exercise
- **WHEN** an exercise has no numbers and they log each set on the watch with the phone app closed
- **THEN** all scenarios F1 to F17 of `watch-first-sets` hold, with a correction within 45 seconds and "All sets done" at the end of the workout
#### Scenario: still works: a plan from before the update
- **WHEN** the phone app was updated in the middle of a workout and was not opened since, or an old watch app is used with the new phone app
- **THEN** with the old plan the next set shows the planned numbers as before, an old watch app from 0.81.0 on shows and logs the new numbers, and nothing is lost

### Requirement: The phone keeps a watch set until the app has saved it
The phone SHALL forget a set that waits only after the app has written it to its storage. A set that is read again SHALL be saved once.
#### Scenario: S1 the app ends while it takes over the sets
- **WHEN** two sets wait, the app opens, reads them and is ended before its storage has them
- **THEN** the next start reads both again and saves each once, with its own numbers and its own time, and no rest starts
#### Scenario: S2 the save fails
- **WHEN** the storage refuses the save
- **THEN** the phone keeps the sets, and forgets them only after a save that worked
#### Scenario: S3 they untick a set in between
- **WHEN** they untick a set that came from the watch before the phone has forgotten it, and the app comes to the front again
- **THEN** it stays unticked, and it can be logged from the watch again
#### Scenario: S4 a set that comes in between
- **WHEN** another set waits by the time the phone forgets the ones it gave
- **THEN** only the given ones go, and the new one is saved at the next look
#### Scenario: S5 one set with the app open
- **WHEN** a set from the watch reaches the open app (or the one waiting set is read at the start) and the app is ended before the save
- **THEN** the next start saves it once, with its numbers and its time
#### Scenario: still works: a second Done and an old workout
- **WHEN** a late copy of a Done arrives after the app took the set, or the workout of a waiting set is over
- **THEN** no second set, no second rest, and nothing goes into another workout
- **AND** a late set is saved up to 3 hours after Done, and the note "Open MettleUp to save" comes and goes as before
