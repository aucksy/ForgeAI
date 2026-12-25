## ADDED Requirements

### Requirement: A weight that he did not change stays exact
When a set comes from the watch with the weight that the watch's box showed for this row, the phone SHALL save the row's own kilos, as a tick on the phone does. Any other weight SHALL be saved as he saw it on the watch. Sets that were saved before this change SHALL stay as they are.
#### Scenario: Z1 a planned set in pounds
- **WHEN** 22.5 kg is planned, he uses pounds, the watch says 49.6 lb, and he taps Done with no change of the weight, with the phone app open, closed, or read up to 3 hours later
- **THEN** 22.5 kg is saved, and the set shows 49.6 lb in pounds and 22.5 kg in kilos
- **AND** the same for a row of 45.359 kg that the watch shows as 45.36 kg
#### Scenario: Z2 another weight
- **WHEN** he turns the crown to 50 lb, or the phone's row has another weight by the time the set arrives
- **THEN** the number that he saw on the watch is saved: 50 lb as 22.68 kg
#### Scenario: Z3 the same dumbbell is no record
- **WHEN** his heaviest weight for an exercise is 32.5 kg, 32.5 kg is planned again, he uses pounds, the watch says 71.7 lb, and he taps Done on the watch
- **THEN** 32.5 kg is saved, and there is no "Heaviest weight" record for it, on the phone, in the summary or in the history
#### Scenario: Z4 a watch set and a phone set count as one weight
- **WHEN** he uses pounds and does one set of 22.5 kg with a tick on the phone and one with Done on the watch
- **THEN** both sets have the same weight, and the next target counts them as two sets of one weight
#### Scenario: Z5 the app opens from the note
- **WHEN** a watch set of 22.5 kg waits, he taps the note, and MettleUp starts new, before it has the targets of this workout back
- **THEN** 22.5 kg is saved, and not a number made from the workout before
#### Scenario: still works: a weight that he changed
- **WHEN** he logs sets in kilos or pounds, with an empty box, a weighted or assisted exercise, or reps only
- **THEN** each set is saved once, with the same numbers as before this change

### Requirement: The tip says what the crown does
On the first set of an exercise the watch's one-time tip SHALL say first that the crown works at once: "Turn the crown for reps, tap for weight"; for a set with reps only "Turn the crown to change the reps"; for a set with a weight only "Turn the crown to change the weight". It SHALL be one whole line on each round watch from 384 px. When it shows and when it goes for good SHALL not change.
#### Scenario: Z6 the first set of an exercise
- **WHEN** a member who has not used the crown 3 times opens the first set of Bench Press, a push-up or a weight-only set
- **THEN** he reads the tip for the boxes that he sees, a turn of the crown changes the number that the tip names first, and a tap on the weight lets the crown change the weight
#### Scenario: still works: the other lines over the boxes
- **WHEN** a number is missing, a number is being changed, it is the second set, a warm-up, a drop set or a new exercise, or the watch is dim
- **THEN** the same words stand there as before ("Set reps first", "Turn the crown", "Previous workout …", "Warm-up", "Drop set", "New exercise"), the dim watch shows no tip, and no line says "Set x of y"

### Requirement: The watch says that a set is being saved
From Done until the phone answers, the set page SHALL show "Saving…" over the boxes when no rest runs. It SHALL stand in the line of "Previous workout …" or the tip, and no other part SHALL move.
#### Scenario: Z7 Done with no rest after it
- **WHEN** he taps Done on a set with no rest (a drop set, a superset, rest off), with the phone near, slow or away, bright or dim
- **THEN** "Saving…" shows at once and Done is grey; then "Saved · Next set" takes its place, or "Not saved" shows after at most 10 seconds
- **AND** when a rest follows, the rest shows at once as before, with no "Saving…"
#### Scenario: still works: "Saved" after "Saving…"
- **WHEN** the phone has taken the set and no rest comes
- **THEN** "Saved · Next set" shows for 2 seconds, Done sleeps for the first second, and then the next set is there with its own line

### Requirement: Done is always a button for a screen reader
On the bright screen Done SHALL be read as a button with the name "Done", and as switched off while it is grey. A grey Done SHALL take no tap.
#### Scenario: Z8 a grey Done with a screen reader
- **WHEN** a member with a screen reader touches a grey Done, while a set is being saved or a number is missing
- **THEN** he hears "Done", that it is a button and that it is off, and he can read the reason in the line over the boxes
#### Scenario: still works: a grey Done with a number missing
- **WHEN** the reps or the weight are missing, or the set can only be logged on the phone
- **THEN** Done is grey, "Set reps first", "Set weight first", "Set weight and reps first" or "Log this set on your phone" stands over the boxes, and a tap logs nothing

### Requirement: "Not now" is a button of its own
On the questions about heart rate, rest alerts, Alarms & reminders and steps, "Not now" SHALL have an outline and the same width as the button over it. At least 9.5 dp SHALL be free between the two, and both SHALL be whole on each round watch from 384 px.
#### Scenario: Z9 a wet finger on the first day
- **WHEN** a new member with a wet finger taps the lower half of "Allow", or the upper half of "Not now", on the smallest watch
- **THEN** the button that he touched is the one that answers, and both look like buttons, the filled one first
#### Scenario: still works: the questions
- **WHEN** he taps Allow or Not now, a workout is open, or the watch is dim
- **THEN** the questions come one time, in the same order, with the same words and numbers ("1 of 3"), never during a workout, and the dim page takes no tap

### Requirement: The phone's note names the set first
When a watch set waits for the phone app, the title of the note SHALL begin with the set ("Set 4 is not saved yet", "Drop set 1 …", "Warm-up 1 …") and the second line SHALL begin with the exercise name. The set SHALL be whole at the owner's text size (1.3), whatever the name. The note SHALL name no time, because the set is saved for up to 3 hours. The app's own note about a set that it could not log SHALL have the same form. In F14 of `watch-first-sets` this takes the place of the words about the end of the line.
#### Scenario: Z10 a long name at the owner's text size
- **WHEN** set 4 of "Single-Arm Overhead Dumbbell Extension" comes from the watch while the phone app is closed and the phone cannot place it
- **THEN** the note says "Set 4 is not saved yet" and under it "Single-Arm Overhead Dumbbell Extension. Open MettleUp to save it."; closed, only the end of the second line can be cut; opened out, all of it is there; a tap opens MettleUp and the set is saved
#### Scenario: still works: the note and the live card
- **WHEN** the note is up and he taps it, swipes it away, waits 10 minutes, or starts a new workout
- **THEN** the note goes, the card of the open workout comes back, and the set is saved as in F12 and F14
