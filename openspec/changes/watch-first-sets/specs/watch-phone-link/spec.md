## ADDED Requirements

### Requirement: A set with no numbers travels in the row that exists
When the next set has nothing to save on the phone and has a reps box, the phone SHALL send its row in `done`, with `open` true. When it has no reps box
(a timed or distance set with no numbers), `done` SHALL stay empty. The watch SHALL send an open row back only with `log`. The phone SHALL accept an open row
only with `log`, and SHALL save it only when every number that this set needs is there.

#### Scenario: L24 the item of a set with no numbers
- **WHEN** the next set has no typed number and no number from an earlier workout
- **THEN** the item has `done` with the row and `open` true, and the boxes with `eW` empty and `eR` -1
- **AND** a set with its own numbers goes in `done` with `open` false, as today, and a hold with no time has an empty `done`

#### Scenario: still works: an old watch app with a new phone app (L25)
- **WHEN** a watch app from 4 December 2026 or later (0.81.0, 0.86.0) gets the item of a set with no numbers, and he sets 60 kg and 8 reps
- **THEN** Done lights up and the phone saves the set, without an update of the watch app
- **AND** no "Complete set" button shows for this set, and no "Saved" shows before the phone names another set

#### Scenario: still works: an old phone app with a new watch app (L26)
- **WHEN** the phone app sends an empty `done` for a set with no numbers
- **THEN** Done stays grey, as today, and nothing is sent
- **AND** for a timed or distance set the line says "Log this set on your phone", which is true with every phone app

#### Scenario: still works: a set with nothing to save is refused (L27)
- **WHEN** a Done for an open row reaches the phone without `log`
- **THEN** the phone saves nothing and answers `/forge/nack/done`, and the watch shows "Not saved"

#### Scenario: L28 the workout is sent again while a first-time set shows
- **WHEN** he set 60 kg and 8 reps, and a switch changes on the phone, or the phone app starts again, or its MettleUp Plus lock opens
- **THEN** the new item has the same row in `done`, the boxes keep 60 kg and 8 reps, and Done stays lit
- **AND** when the set is on its way, the new item does not make the watch say "Saved"

#### Scenario: L29 a number is missing in the message
- **WHEN** a watch app from before 0.81.0 sends an open weight and reps set with reps and no weight, and the phone app is closed
- **THEN** the phone does not put it in its list, starts no rest and names no next set, so the watch does not say "Saved"
- **AND** the phone keeps it and shows its note, and the app opens that set with "weight" missing
