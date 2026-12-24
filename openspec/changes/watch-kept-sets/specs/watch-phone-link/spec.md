## ADDED Requirements

### Requirement: A set from the watch stays with the phone until the app has saved it
A set that the phone keeps for its app SHALL stay on the phone's storage until the workout with its tick is saved. The app SHALL save it once, in its own workout, with the numbers, the effort and the time of Done. A set that the app does not save SHALL be let go at once. One set that the app cannot tick because of an error SHALL NOT stop the start of the app or the other sets.
#### Scenario: S1 the phone app ends before it has saved the sets
- **WHEN** he logged 2 sets on the watch with the phone app closed, the phone app starts, takes them over and is ended before its save, and he opens it again
- **THEN** both sets are ticked, each once, with their numbers, effort and time
#### Scenario: S2 the phone app ends right after a Done
- **WHEN** the phone app is open or in the background, a Done comes from the watch or the phone's card, and the app is ended before its save
- **THEN** the next start ticks that set once with the same numbers, also when the Done was 10 minutes to 3 hours old; no rest starts
#### Scenario: S3 two starts quickly after each other
- **WHEN** the app is started, ended and started again within seconds, before or after the save
- **THEN** each set is ticked once, and the phone keeps nothing after the save
#### Scenario: S4 the save fails
- **WHEN** the phone cannot save the workout (storage full)
- **THEN** the set stays with the phone, the app shows its save line as today, and after a later save the phone lets the set go
- **AND** when the phone could not keep the set and he unticks it, no later look of the app ticks it again
#### Scenario: S5 a set that he unticks stays unticked
- **WHEN** a set from the watch is ticked and he unticks it, deletes it, finishes the workout or throws it away, and the app is ended at any moment after that
- **THEN** no later start ticks it again
- **AND** when he taps Done for the unticked set on the watch again, it is saved
#### Scenario: S6 a set of an older workout
- **WHEN** the phone still keeps a set of a workout that is closed, and a new workout is open
- **THEN** the set is let go, nothing is saved into the new workout and nothing opens
#### Scenario: S7 Done again after "Not saved"
- **WHEN** a Done came with the phone app open, that app ended before its save, the watch says "Not saved", and he taps Done again for that set, with the phone app closed or just opening
- **THEN** the phone starts the rest and names the next set as for a first Done, and the set is saved once, with the numbers and the effort of the new Done
#### Scenario: S8 one set cannot be ticked
- **WHEN** the phone keeps 3 sets, and ticking the first one goes wrong in the app
- **THEN** the app starts, the other 2 sets are saved, and the first one stays with the phone and is tried again at each later look
- **AND** the phone lets it go when he ticks it by hand and that is saved, when he deletes the set, or when another workout is open
#### Scenario: still works: a second Done for a set that waits already
- **WHEN** the phone app is closed, the closed phone took the first Done itself, the watch says "Not saved" because the answer did not reach it, and he taps Done again
- **THEN** with the same numbers nothing starts again; with other numbers (corrected within 45 seconds) the set, the next set and "Complete set" in the watch's rest notification get them, and the rest runs on
#### Scenario: still works: sets logged with the phone app closed
- **WHEN** he logs sets on the watch with the phone app closed, corrects one within 45 seconds (a corrected set), or taps Done for the same set again later (a late second Done)
- **THEN** the phone starts the rest and names the next set, and its app saves each set once in the right order, as before
#### Scenario: still works: a Done with the phone app open
- **WHEN** a Done comes with the phone app open: a normal one, one that is read 10 minutes to 3 hours later (the late set), one with a missing weight ("Add reps first"), one whose numbers on the phone changed, or a second one
- **THEN** the phone ticks the set and starts the rest, saves it late with no rest, opens the set with its line, opens the set, or does nothing, as before

### Requirement: The watch redraws the heart line only for a new number
The watch SHALL draw for a heart reading only when the number, its colour or its words change.
#### Scenario: H1 the same number again
- **WHEN** the sensor sends the same number each second, bright or on the app's own dim screen
- **THEN** the screen is not drawn for it, the number stays in its live colour, and "Reading…" comes 10 seconds after the readings stop
#### Scenario: still works: the heart line
- **WHEN** the number changes, the strap slips, the watch is taken off, or readings stop and come back
- **THEN** the new number, the grey number, "Reading…" after 10 seconds and then the number again show as before
#### Scenario: still works: the rest screen and its buzz
- **WHEN** a rest runs and ends on the bright screen (countdown, "Rest over") or on the dim one (dim countdown)
- **THEN** each second shows once, the dim countdown runs, and the watch buzzes once at the end, as before

### Requirement: A question waits for the workout at a second opening
When MettleUp is opened again on a kept watch screen with no workout open, a question SHALL come after 3 seconds, and not at all when a workout opens in that time.
#### Scenario: Q1 a workout is on its way
- **WHEN** a question is still to answer, he opens MettleUp on the watch a second time, and the new workout reaches the watch within 3 seconds
- **THEN** no question shows before the set
- **AND** with no workout the question shows after 3 seconds, and at once when he comes back from the watch's own Allow box or from its settings for a question
#### Scenario: still works: the questions on a new watch
- **WHEN** he opens MettleUp on the watch for the first time, or the phone's link opens it
- **THEN** the first question comes at once, or 15 seconds after the link, each one is asked once, and none stands over a workout
