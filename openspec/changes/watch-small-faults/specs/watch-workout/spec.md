## ADDED Requirements

### Requirement: The watch offers the phone's effort choices
"How hard was it?" on the watch SHALL offer the same choices in the same order as the phone: 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5 and 10. All nine SHALL be whole on each round watch from 384 px, and the set line, "6 easy · 10 max" and "Skip" SHALL keep their place.
#### Scenario: X1 he picks 9.5
- **WHEN** a workout is open with "Rate how hard each set felt" on, he taps Done on a working set (kg or lb) and then 9.5
- **THEN** one message goes with effort 9.5, and the phone shows 9.5 for that set, also when its app is older or was closed
#### Scenario: X2 the page on each watch
- **WHEN** the question shows on a round watch from 384 px to 480 px, bright or dim
- **THEN** 6 to 7.5 stand on the first line where they stood before and 8 to 10 on the second, no number is cut, no button touches another one or the ring, and a tap on the dim screen picks nothing
#### Scenario: X8 a timed or distance set
- **WHEN** he taps Done on a set with no number on the watch (a plank) and the phone asks for the effort
- **THEN** the watch does not ask "How hard was it?"; the set goes to the phone at once, and he can rate it there

#### Scenario: still works: the effort question
- **WHEN** he taps Skip, or touches nothing for 4 seconds, or the set is a warm-up, or the switch is off
- **THEN** the set goes without an effort as before, and a warm-up or a workout with the switch off has no question

### Requirement: A rest that ended after "-15" buzzes once
When a rest ended on the watch, the phone's answer for the same rest (the same start, an end at most 7.5 seconds after the watch's own) SHALL NOT start the countdown or the buzz again. A later end or another rest SHALL run as before.
#### Scenario: X3 minus 15 near the end
- **WHEN** 15 seconds or less are left, he taps "-15" on the watch, and the phone's answer comes after the watch's end
- **THEN** the watch buzzes once and stays at "Rest over", bright or dim, also when the phone then says that its rest ended
#### Scenario: X4 plus 15 right after the end
- **WHEN** the watch says "Rest over" while the phone's rest still runs, and he taps "+15 s" there, or the next set starts a new rest
- **THEN** the countdown runs again on the watch and buzzes at its end
#### Scenario: still works: the rest buttons
- **WHEN** he taps "-15", "+15" or the bottom line in the middle of a rest, with the phone near or away
- **THEN** the rest gets shorter, longer or ends at once, and a rest that runs out buzzes once

### Requirement: A set outlives the watch app
A set with the effort question SHALL be kept on the watch's storage from Done until it has reached the phone or he taps OK on "Not saved". When the app starts again within 10 minutes of Done, the same workout is open and the phone still asks for that set, the watch SHALL send it once, without an effort, with the numbers and the time of Done.
#### Scenario: X5 the app is ended during the question
- **WHEN** the system ends the watch app while it asks "How hard was it?", and he opens MettleUp on the watch 1 minute later
- **THEN** the set goes to the phone with his numbers (kg or lb), the watch says "Saved" or shows the rest that is left, and no question comes back
- **AND** when the phone is away, the watch says "Not saved", his numbers are in the boxes, and the set stays kept until he taps OK; the same when the phone was away as his arm went down and the app was ended after that
#### Scenario: X6 nothing is sent twice or in the wrong workout
- **WHEN** the app starts again after 10 minutes, or the workout is closed or another one is open (also when the watch hears of it only at this start), or the set went already
- **THEN** nothing is sent
- **AND** when he went on with the phone meanwhile (he logged that set, logged a later one and left this one open, or deleted the row), nothing is sent, the watch does not say "Saved", and a rest that runs is left alone
#### Scenario: still works: the screen closes or is built again during the question
- **WHEN** he leaves MettleUp, lets his arm go down, or the watch builds the screen again while it asks
- **THEN** the set goes once, as in D8, D11 and D12 of `watch-and-phone-agree`

### Requirement: A new workout has its own card on the phone
When a workout starts on the phone, a watch set of an older workout that still waits there SHALL be let go at once, with its note.
#### Scenario: X7 a new workout after a set that came too late
- **WHEN** a watch set reached the phone after its workout was closed, its note "Open MettleUp to save ..." is up, and he starts a new workout within 10 minutes
- **THEN** the note goes at once, the card of the new workout shows when he leaves the app, and no set is saved into the new workout
#### Scenario: still works: a waiting set of the open workout
- **WHEN** a watch set waits while the saved workout is read back, or while he edits an old workout or logs a past one
- **THEN** it stays, and is saved once in its own workout, open or paused
