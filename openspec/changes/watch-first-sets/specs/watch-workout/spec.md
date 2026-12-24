## ADDED Requirements

### Requirement: A first-time set can be logged on the watch
The watch SHALL let the member log a set that has no numbers on the phone, as soon as he set every number that this set needs. It
SHALL NOT fill in a number of its own. A set with no boxes and no numbers SHALL say why its Done is grey. The phone SHALL save exactly the
numbers of the watch and SHALL then name the next set. When the set could not be saved, the watch SHALL keep his numbers in the boxes.

#### Scenario: F1 the first set of a brand-new member
- **WHEN** a member with an empty history starts a workout with Bench Press, sets 60 kg and 8 reps with the crown and taps Done, with the
  phone app open
- **THEN** the phone saves set 1 with 60 kg, 8 reps and the effort that he picked, and the rest starts at the moment of Done
- **AND** the watch shows set 2 with 60 kg and 8 reps in the boxes, and set 2 is not ticked

#### Scenario: F2 Done before the numbers are set
- **WHEN** both boxes are empty, or only the reps are set
- **THEN** Done is grey, the line says "Set weight and reps first" or "Set weight first", and a tap sends nothing

#### Scenario: F3 a new exercise for a returning member
- **WHEN** a member with 500 workouts adds an exercise that he never did, after an exercise that he knows
- **THEN** the known exercise shows its numbers as today, and the new one starts with empty boxes and can be logged

#### Scenario: F4 a warm-up with no numbers
- **WHEN** the first set of a new exercise is a warm-up, and he logs it with 20 kg and 10 reps
- **THEN** the warm-up is saved, and the watch asks for no effort
- **AND** the first working set has empty boxes, not 20 kg and 10 reps

#### Scenario: F5 reps only, added weight and assisted sets
- **WHEN** a new exercise has only a reps box, or a weight box that may stay empty (added weight, assisted)
- **THEN** Done lights up as soon as the reps are set, and an empty added weight is saved as none

#### Scenario: F6 a member who uses pounds
- **WHEN** he sets 135 lb and 5 reps and taps Done
- **THEN** the phone shows 135 lb and 5 reps for that set

#### Scenario: F7 a timed or distance set with no numbers
- **WHEN** the next set is a hold with no time on the phone
- **THEN** Done is grey and the line says "Log this set on your phone"
- **AND** a hold that has a time is logged with Done, as today

#### Scenario: F8 a superset or a drop set of a new exercise
- **WHEN** two new exercises are a superset, or a new exercise has a drop set
- **THEN** the sets come in the same order as on the phone, with no rest inside the round or before the drop set
- **AND** a drop set asks for its own weight: the box is empty and does not take the weight of the set above

#### Scenario: F9 "Not saved" keeps his numbers
- **WHEN** he set 60 kg and 8 reps for a first-time set, tapped Done, and the watch says "Not saved"
- **THEN** after OK the boxes of that set show 60 kg and 8 reps, not empty boxes, and Done is lit
- **AND** when the phone names the next set after all, the boxes show the next set's numbers

### Requirement: First-time sets are kept while the phone app is closed
When Android closed the phone app, the phone SHALL keep every set from the watch in order, start its rest and name the next set, up to 3 hours after
its card was last changed. When the next set has no numbers, the watch, its "Next" line and the phone's card SHALL all show the numbers that he logged for
the set above. The phone app SHALL save each kept set once, in order and at its own time.

#### Scenario: F10 two first sets with the phone app closed
- **WHEN** the phone app is closed, he logs set 1 with 60 kg and 8 reps and, 2 minutes later, set 2 with 62.5 kg and 8 reps, and opens the phone app an hour later
- **THEN** set 1 has 60 kg and 8 reps, set 2 has 62.5 kg and 8 reps, each with its own time, and set 3 is open
- **AND** no set is missing, none is there twice, and no rest starts when the app opens

#### Scenario: F11 what shows next with the phone app closed
- **WHEN** he logged set 1 of a new exercise with 60 kg and 8 reps and the phone app is closed
- **THEN** the watch shows "Next: set 2 of 3, 60 kg × 8" during the rest and set 2 with 60 kg and 8 reps in the boxes after it
- **AND** the phone's card says "Set 2 of 3 · 60 kg × 8", not "add reps in the app"
- **AND** after the last set of that exercise the watch shows the next exercise, with empty boxes when that one is new too, and "All sets done" at the end

#### Scenario: F12 the phone cannot name the next set
- **WHEN** the phone app is closed and its card is older than 3 hours, its list of sets is from before an app update, or the set is the 40th in the list
- **THEN** the watch shows "Not saved" after 10 seconds and then the same set with his numbers, and the phone shows its note for 10 minutes
- **AND** the phone keeps the set, and the rule for late sets saves it
- **AND** right after a phone app update in the middle of a workout, a first-time set stays grey on the watch until he opens the phone app, because the watch still has the old item

#### Scenario: F13 a set more than an hour after the one before
- **WHEN** the phone app is closed and he logs the next set 2 hours after the set before
- **THEN** the phone keeps it with its own time, starts its rest and names the next set, and the watch says "Saved"

#### Scenario: F14 two Dones for a set that the phone cannot place
- **WHEN** the phone keeps set 4 with 65 kg and 6 reps, and a second Done for set 4 comes 40 seconds after the first with 65 kg and 5 reps
- **THEN** the phone keeps 65 kg and 5 reps, with the time of the first Done
- **AND** when the second Done comes 90 seconds after the first with 70 kg and 5 reps, the phone keeps 65 kg and 6 reps. The watch shows "Not saved" and "Log this set on your phone" 10 seconds after it sent the set, and after OK it shows set 4 with his 70 kg and 5 reps and a lit Done
- **AND** the phone's note names the exercise and set 4 (with a long name and a larger text size, the end of the line is cut on the phone: R-1179 puts the set number first) and goes 10 minutes after the newest Done, and the kept set waits for the phone app up to 3 hours

#### Scenario: F15 a set that he unticked on the phone
- **WHEN** he logged a set on the watch, the phone app saved it, he unticks it on the phone and closes the app
- **THEN** he can log that set again on the watch, and it is saved with the new numbers

#### Scenario: F16 a corrected number while the phone app is closed
- **WHEN** the phone app is closed and has set 1 with 60 kg and 8 reps in its list, the watch says "Not saved" because the next set came late, and he taps Done for set 1 again with 62.5 kg, at most 45 seconds after the first Done
- **THEN** the phone keeps set 1 once, with 62.5 kg and 8 reps, the time of the first Done, and the effort of the first Done when he picked none now. The rest that runs does not start again
- **AND** the phone sends the next set again. In a new exercise it has 62.5 kg and 8 reps in the boxes, and the watch says "Saved"

#### Scenario: still works: a Done for a ticked set changes nothing (F17)
- **WHEN** the phone app is open and ticked set 1 of a new exercise with 60 kg and 8 reps, and a second Done for set 1 comes with 62.5 kg
- **THEN** set 1 keeps 60 kg, 8 reps, its effort and its time, and no rest starts
- **AND** when the item with set 2 is on the watch, it says "Saved" and shows "Next: set 2 of 3, 60 kg × 8" with 60 kg and 8 reps in the boxes: the numbers that were saved

#### Scenario: F18 a Done without a needed number does not hold the place
- **WHEN** the phone cannot name the next set and keeps a Done for set 4 that has reps and no weight (a watch app from before 0.81.0), or that has no watch numbers, and 3 minutes later a Done for set 4 comes with 60 kg and 8 reps
- **THEN** the phone keeps the second one, with its own time, and saves set 4 with 60 kg and 8 reps
- **AND** a complete Done never gives its place to one without numbers

### Requirement: A watch set that the phone reads late is saved
The phone app SHALL save a waiting watch set when it reads it up to 3 hours after Done reached the phone, only in the same open workout and only when
the set is there and open. A set with watch numbers SHALL get these numbers. A set without them SHALL get the numbers that the watch showed for it, also when the
phone would offer other numbers now. A set that carries no numbers SHALL be opened and not saved. The set SHALL get the time when Done reached the phone, and SHALL start no rest.

#### Scenario: K1 the phone app opens 20 minutes after the watch set
- **WHEN** the phone kept a watch set with 82.5 kg, 7 reps and effort 8, and its app opens 20 minutes later
- **THEN** the set is ticked with 82.5 kg, 7 reps and effort 8, and its time is when Done reached the phone, not when the app opened
- **AND** no rest starts, no note comes, and the next set stays open

#### Scenario: K2 another workout is open now
- **WHEN** the phone app reads a late watch set and the open workout is another one, a past workout or an edit, or the set was removed
- **THEN** nothing is saved in any workout, and nothing is shown

#### Scenario: K3 the set was ticked in the meantime
- **WHEN** the phone app reads a late watch set and that set is ticked already
- **THEN** its numbers, its effort and its time stay as they are, and nothing is shown

#### Scenario: K4 the set is older than 3 hours
- **WHEN** the phone app reads a watch set more than 3 hours after Done reached the phone
- **THEN** it saves nothing and shows nothing, as today

#### Scenario: K5 a number is missing in a late watch set
- **WHEN** a late watch set has reps but no weight, and the set showed no weight on the watch
- **THEN** the phone opens that set with "weight" missing and saves nothing
- **AND** it does not fill in the weight of the set above

#### Scenario: still works: a late Done that carries no numbers opens its set (K6)
- **WHEN** a Done is read 20 minutes late, and it has no watch numbers and names no numbers that the watch showed
- **THEN** the set opens with the sentence that exists, "The app opened more than 10 minutes after you tapped...", and is not ticked

#### Scenario: still works: a late watch set leaves the app's own pause alone (K7)
- **WHEN** the app paused the workout by itself after an idle hour, and a watch set from before that pause is read later
- **THEN** the set is saved, and the pause keeps its start and its "Count it"
- **AND** a watch set from after the start of that pause ends the pause at the moment of the set

#### Scenario: K8 a timed set is read late
- **WHEN** his plank has a Target of 65 seconds and the previous one was 60, he logged the 65 seconds with Done on the watch, and the closed phone app opens 20 minutes later, when its Targets are not back yet
- **THEN** the plank is ticked with 65 seconds, not 60, and with the time of Done, and no "not saved" sentence shows

#### Scenario: K9 the workout is not read back yet
- **WHEN** a watch set with numbers waits, and the phone app opens but cannot read the open workout back
- **THEN** the set stays with the phone and is saved the next time that the workout is there, up to 3 hours after Done
- **AND** when another workout is open by then, the phone lets the set go, saves nothing and opens nothing

#### Scenario: still works: the workout is finished on the phone while a watch Done is on its way (K10)
- **WHEN** he taps Finish on the phone and locks it, and then a watch Done for that workout reaches the phone
- **THEN** nothing is saved, and the phone's note says "That rest card was out of date, so nothing was saved.", as today
- **AND** when he starts a second workout after that, the old Done opens nothing, shows nothing and saves nothing in it

### Requirement: The rest screens draw when the digits change
On the bright screen, the rest countdown and the "Rest over" count-up SHALL draw when the shown second changes. The watch SHALL show every
second once: none skipped, none late by more than 0.1 seconds. The end buzz SHALL come as today, about 0.3 seconds after the end. The effort ring
SHALL keep its smooth movement. This requirement says nothing about battery.

#### Scenario: T1 a bright rest of 60 seconds
- **WHEN** a rest of 60 seconds runs on the bright screen
- **THEN** the clock wakes at most 63 times and shows each second once
- **AND** no second is skipped and the ring moves together with the digits

#### Scenario: T2 the rest is made longer in the middle
- **WHEN** the member taps "+15" while the countdown runs
- **THEN** the next change of the digits comes on the new end time's whole second, and no digit stays for 2 seconds

#### Scenario: T3 the count-up after a rest
- **WHEN** "Rest over" counts up on the bright screen
- **THEN** it draws once a second, and the next set's screen follows after 5 seconds, as today

#### Scenario: still works: the dim rest counts down (T4)
- **WHEN** the screen is dim during a rest, with the Always-on display on or off
- **THEN** the countdown moves every second and the buzz comes on time, as today

#### Scenario: still works: the end buzz comes on time without exact alarms (T5)
- **WHEN** the watch does not allow exact alarms and a rest ends while MettleUp is on the screen
- **THEN** the watch buzzes once, about 0.3 seconds after the end

#### Scenario: still works: the effort ring moves smoothly (T6)
- **WHEN** the watch asks "How hard was it?" while a rest from the set before still runs or "Rest over" counts
- **THEN** the ring empties in 4 seconds with 10 steps a second, as today

### Requirement: The neighbours of a first-time set stay the same
The change SHALL NOT alter the cards and screens below.

#### Scenario: still works: the phone's live workout card has no button (N10)
- **WHEN** a workout with a new exercise is open, with the phone app open or closed
- **THEN** the phone's card names the exercise and the set, with no "Complete set"
- **AND** before the first set it says "Set 1 of 3 · add reps in the app", as today

#### Scenario: still works: a normal set with the phone app closed (N11)
- **WHEN** the phone app is closed and he logs a set that has numbers
- **THEN** the phone saves it once with the shown numbers and names the next set and the next exercise, as today

#### Scenario: still works: "Complete set" on the watch's running rest card (N12)
- **WHEN** a rest runs and the next set has numbers of its own on the phone
- **THEN** the watch's rest card in its notifications has "Complete set", as today
- **AND** it has no "Complete set" when the next set is an open row, and the "Rest over" card has none in any case, as since 30 October 2026

#### Scenario: still works: a closed-app set ends a pause of the workout clock (N13)
- **WHEN** the workout was paused and he logs a first-time set on the watch with the phone app closed
- **THEN** the workout clock on the phone's card runs on from the moment of the set

#### Scenario: still works: the locked watch (N14)
- **WHEN** a member without MettleUp Plus starts his first workout
- **THEN** the watch gets no row and no boxes, and shows the lock screen as today

#### Scenario: still works: no rest before a drop set (N15)
- **WHEN** he logs the set before a drop set, with the phone app open or closed
- **THEN** no rest starts, and the watch names the drop set at once

#### Scenario: still works: the line that says which number is missing (N16)
- **WHEN** a weight and reps set has a weight and no reps, or reps and no weight
- **THEN** the line over the grey Done says "Set reps first" or "Set weight first", as today

#### Scenario: still works: the rest card on the phone after a set with the phone app closed (N17)
- **WHEN** the phone app is closed and he logs a set on the watch
- **THEN** the phone shows its rest card with the right rest and the next set, and rings once at the end

#### Scenario: still works: the next exercise shown on the watch (N18)
- **WHEN** he is at the last set of an exercise
- **THEN** the watch names the exercise that comes next, as today

#### Scenario: still works: "Rest over" stays until the set is done (N19)
- **WHEN** "Rest over" shows and he types numbers on the phone for that same set
- **THEN** "Rest over" stays for its 5 seconds and then shows that set with the typed numbers
- **AND** it goes when the phone names another set
