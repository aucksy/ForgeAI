## ADDED Requirements

### Requirement: The next set takes the weight they really used, phone app closed
When a set was logged on the watch with other numbers than planned and the phone app is closed, the next set of the same exercise SHALL show the weight that they used, in the boxes, in the words on the watch and on the phone's card, unless it has a weight of its own (N6). It SHALL ask for its own goal of reps, and at the planned weight never more than its plan when they did fewer. Each button and Done save the new numbers.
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
- **THEN** the next set shows 8 reps at the weight that they used: up to 2 more than just done, and at the planned or a heavier weight never more than planned
- **AND** after 65 kg x 3 it shows 65 kg x 5, and after 40 kg x 12 it shows 40 kg x 12
#### Scenario: N5 an exercise with no Target
- **WHEN** the exercise follows the previous workout only (60 kg x 8 in each set) and they log 57.5 kg x 10
- **THEN** the next set shows 57.5 kg x 10; after 60 kg x 10 it shows 60 kg x 9
- **AND** for pull-ups with no weight, previous 12 and 8, after 13 it shows 9
#### Scenario: N6 a set with a weight of its own
- **WHEN** the next set is a warm-up, a back-off set, a drop set that they had in the previous workout, or a set with a number typed on the phone
- **THEN** it keeps its own numbers
- **AND** in a pyramid (75 kg x 8, 80 kg x 7, 85 kg x 6), after 75 kg x 7 or x 9 the next set shows 80 kg x 7, and after 77.5 kg x 8 in place of 75 it shows 77.5 kg x 8
- **AND** in a pyramid down (102.5 kg x 6, 90 kg x 8, 80 kg x 10), after 100 kg x 6 the next set shows 90 kg x 8 and the one after it 80 kg x 10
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
- **THEN** each set is saved with its own numbers, and within 2 seconds the watch shows the numbers of the open app (the same weight, except in a pyramid; the reps can be other ones, see "Known limits" in design.md)
#### Scenario: N11 "Complete set" in the watch's rest notification
- **WHEN** they log 62.5 kg x 8, or correct a set to 57.5 kg x 8 within 45 seconds, with the phone app closed, and a rest runs
- **THEN** "Complete set" in the watch's rest notification saves 62.5 kg x 8 (or 57.5 kg x 8), and a correction does not start the rest again and does not buzz
#### Scenario: N12 they open the phone app during the rest and type other numbers
- **WHEN** they log 62.5 kg x 8 with the phone app closed, open the phone app in that rest and type 50 kg x 10 in the next set, or type nothing and the app shows another hint there (57.5 kg x 9)
- **THEN** within 2 seconds "Complete set" in the watch's rest notification means what the phone app shows: it saves these numbers or opens the set on the phone, and never saves the numbers from before the app was opened
- **AND** the rest does not start again and does not buzz, and with the phone app closed the button still saves 62.5 kg x 8
#### Scenario: still works: a set as planned
- **WHEN** they log a set with the numbers that the watch showed, with the phone app open or closed
- **THEN** the next set shows the same numbers as before this change on the watch and on the phone's live card, the rest after the set is as long as before, and the crown and both boxes work
#### Scenario: still works: the first sets of a new exercise
- **WHEN** an exercise has no numbers and they log each set on the watch with the phone app closed
- **THEN** all scenarios F1 to F17 of `watch-first-sets` hold, with a correction within 45 seconds and "All sets done" at the end of the workout
#### Scenario: still works: a plan from before the update
- **WHEN** the phone app was updated in the middle of a workout and was not opened since, or an old watch app is used with the new phone app
- **THEN** with the old plan the next set shows the planned numbers as before, an old watch app from 0.81.0 on shows and logs the new numbers, and nothing is lost
#### Scenario: still works: no closed app, or no rest
- **WHEN** they log a set on the watch while the phone app is alive in the background, or in a routine with the rest off
- **THEN** the living app saves the set and names the next one itself, as before; with the rest off no rest starts, and the next set shows at once
#### Scenario: still works: the rest notification
- **WHEN** a rest runs after a set as planned, or with the phone app open, and they use "Complete set", "+15" or "-15" in the watch's rest notification
- **THEN** "Complete set" saves the next set with the numbers that it saved before this change, "+15" and "-15" move the end by 15 seconds, and the rest of the open app is the same
- **AND** a first set of a new exercise has no "Complete set" there, as before
