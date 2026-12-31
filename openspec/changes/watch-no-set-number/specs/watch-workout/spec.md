## ADDED Requirements

### Requirement: The Android watch says which set it is (today)
Before this change the watch SHALL show the phone's label: "Set 2 of 4" on the set page, "Next: set 3 of 4, ..." or "Next: final set, ..." on the rest screen, "Set 3 of 4" on "Rest over", and "Bench Press, set 3" in its alert.
#### Scenario: today
- **WHEN** a member with an older watch app trains with any phone app
- **THEN** the watch shows the set number, because the phone still sends it

### Requirement: No page and no alert of the Android watch says which set it is
The watch SHALL NOT show the number of a set, how many sets there are, or "final set", bright, dim, in its own alert or to a screen reader. It SHALL still say "Warm-up", "Drop set" and "New exercise" when that is true, and "Previous workout ..." word for word. The pages that only a phone app from before 3 Nov 2026 opens SHALL stay as they are. This replaces the lines with a set number in `watch-weight-reps-always`, `watch-first-sets` and `watch-rest-screen`.
#### Scenario: N1 a normal set
- **WHEN** the phone names "Set 2 of 4" with previous numbers
- **THEN** the set page shows the exercise name, "Previous workout 20 kg × 15", both boxes and Done, and nothing between the name and the previous line
- **AND** the boxes and Done stand where they stood, no text is larger than before, and the name stays at its place when "Previous workout ..." changes to "Turn the crown" or "Saved · Next set"
#### Scenario: N2 a warm-up
- **WHEN** the phone names "Warm-up 1 of 2"
- **THEN** the pill under the name says "Warm-up"
#### Scenario: N3 a drop set
- **WHEN** the phone names "Set 4 of 4 · drop"
- **THEN** the line under the name says "Drop set"
#### Scenario: N4 a new exercise
- **WHEN** the first set of an exercise comes after another exercise
- **THEN** the line says "New exercise"; before a warm-up "New exercise" with the pill "Warm-up"; before a drop set "New exercise · Drop set"
#### Scenario: N5 the rest screen
- **WHEN** a rest runs and the next set has numbers, also when it is the final set
- **THEN** the bottom line says "Next: 62.5 kg × 8", "Next: warm-up, 20 kg × 10" or "Next: drop set, 40 kg × 10"
- **AND** a screen reader says the same words one time, then "End the rest and open the next set"
#### Scenario: N6 the next set has no numbers
- **WHEN** a rest runs and the next set is known but has no numbers
- **THEN** the line says "Next set", "Next: warm-up" or "Next: drop set", and a tap ends the rest
#### Scenario: N7 rest over
- **WHEN** the rest ends
- **THEN** the watch shows "Rest over", the previous line and the next numbers, with "Warm-up" or "Drop set" over them only when that is true
- **AND** when the next set is the first one of another exercise, "New exercise" stands there, alone or with "Warm-up" or "Drop set" as on the set page
- **AND** a first-time normal set with no numbers shows only "Rest over", then its boxes after 5 seconds
#### Scenario: N8 Done with no rest
- **WHEN** the phone saves a set and no rest comes: a normal set with rest "Off", a warm-up before a warm-up with rest "Off", or a drop set before a drop set, also with the same numbers
- **THEN** the set page shows "Saved · Next set" in the place of the previous line for 2 seconds, then the previous line again; the name, the boxes and Done do not move
- **AND** a tap on Done in the first second after "Saved · Next set" logs nothing
- **AND** after "Not saved" the set page does not show "Saved · Next set" for that set, unless the phone answers late that it saved it
#### Scenario: N9 the alert of the watch
- **WHEN** a rest starts or ends and the phone sent "Bench Press, set 3"
- **THEN** the watch's own card says "Next: Bench Press"
#### Scenario: N10 the pictures
- **WHEN** a visitor opens the website or the Play Store page after the release
- **THEN** no watch picture shows a set number
#### Scenario: N11 the dim screen
- **WHEN** the watch dims on the set page, in a rest or on "Rest over"
- **THEN** it shows the same words, without the arrow and without "End rest", as before
#### Scenario: still works: the phone's card
- **WHEN** a workout is open
- **THEN** the phone's live card and notification still say "Set 3 of 4 · 62.5 kg × 8", and an older watch app still gets that label
#### Scenario: still works: the tip
- **WHEN** a new member opens the first set of an exercise on the watch
- **THEN** "Turn the crown for reps, tap for weight" stands in the place of the previous line, and not on set 2
#### Scenario: still works: what a grey Done says
- **WHEN** a box is empty, a box is picked, or the set must be logged on the phone
- **THEN** the watch says "Set reps first", "Turn the crown" or "Log this set on your phone" over the boxes, as before
#### Scenario: still works: a long name
- **WHEN** the exercise has a very long name
- **THEN** it stands whole on at most two lines on the set page, and the boxes keep their place
#### Scenario: still works: a tap on the bottom line
- **WHEN** they tap the bottom line of the rest screen
- **THEN** the rest ends and the next set opens; in the first 3 seconds after Done with no answer from the phone there is no line, then "End rest"
#### Scenario: still works: "Saved" on the rest page
- **WHEN** the phone saves a set and a rest starts
- **THEN** "Saved" stands in the place of the exercise name for 2 seconds, in the same look and at the same place as before
#### Scenario: still works: "Rest over"
- **WHEN** a rest ends
- **THEN** "Rest over" shows for 5 seconds, then the boxes of the next set, with no tap
#### Scenario: still works: no set is left
- **WHEN** all sets are done, or the workout has no exercise yet
- **THEN** the watch says "All sets done. Tap Finish on your phone." or "Add an exercise on your phone.", as before
#### Scenario: still works: the alert
- **WHEN** a rest ends
- **THEN** the watch buzzes once, and its card has the same title, buttons and time as before
#### Scenario: still works: the cloud checks
- **WHEN** the watch run reads a dim rest screen
- **THEN** it knows that screen by "Next: " or "Next set", and each script gives the watch the alert text that the phone sends

**States that do not apply:** signed out, unverified, paused membership, plan expired and no gym (the watch shows a workout, not a membership); second phone (one phone is paired). Phone away: the watch shows the set that it knows, as before, with these words. A paused workout timer: the same words.
