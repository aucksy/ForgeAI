# Apple Watch link (iPhone app and Apple Watch app)

User states that do not apply, and why: no gym, request pending, unverified, verified (the link carries only the member's own
workout, never gym data); plan expired applies as "locked". Every scenario below runs in test builds only until the watch is
switched on in a later change.

## ADDED Requirements

### Requirement: Late watch taps from Wear OS on the Android phone (today)
The Android phone saves a set logged on the Wear OS watch up to 3 hours after the tap, at its own time, and ignores an older one
(R-1164, watch-first-sets). A set that the phone queued while the app was closed has no age limit. This change keeps both.

#### Scenario: still works: Wear OS watch link
- WHEN a set logged on a Wear OS watch is read by the Android phone within 3 hours, and another after more than 3 hours
- THEN the first is ticked and the second is ignored, exactly as before this change, and no message of the Wear OS watch link has changed

### Requirement: Done freezes the set and saves it on the watch first
At Done the watch SHALL write a new id, the row, the weight, the reps, the unit and the time to its outbox file before it sends anything.

#### Scenario: Done is saved before it is sent
- WHEN the member taps Done and the watch app ends before the message leaves
- THEN after the next start the set is in the outbox with the same id, numbers and time, and it is sent

#### Scenario: a phone tick during the effort question does not move the set
- WHEN Done was tapped for set 2, the effort question is open, and set 2 is ticked on the phone
- THEN the watch sends set 2 with its own id, never set 3

#### Scenario: the app ends during the effort question
- WHEN the watch app ends while the effort question is open
- THEN the set goes out without an effort at the next start

### Requirement: The outbox keeps a set until a final answer
A set SHALL leave the outbox only when the phone's answer for its id arrives. "Got it" from the phone is not an answer.

#### Scenario: phone away, three sets wait
- WHEN the phone cannot be reached and the member logs three sets
- THEN the watch moves to the next row each time, all three wait in order, and they reach the phone within 10 seconds after both apps can talk

#### Scenario: a lost message is sent again
- WHEN a message or its reply is lost
- THEN the same set with the same id is sent again, and the workout holds it once

#### Scenario: a repeated and a mixed-up delivery
- WHEN the phone receives the same set by both roads, or receives set 3 before set 2
- THEN each set is ticked once with its own numbers

#### Scenario: more than 100 sets wait
- WHEN 130 sets wait in the outbox
- THEN the oldest 100 are sent with the count of the rest, and the others follow after answers arrive

### Requirement: The phone keeps a set until it is saved
The iPhone SHALL store an arriving set in its inbox file before it replies, and SHALL remove it only after the saved workout was read back and the
id was written to the table of handled sets.

#### Scenario: the app is closed when the set arrives
- WHEN a set arrives and the app's JavaScript does not run
- THEN the set waits in the inbox file and is ticked, at its Done time, when the app next starts

#### Scenario: the app dies between the tick and the answer
- WHEN the app ends after the tick was saved and before the id was written
- THEN at the next start the row is already ticked with the same numbers, the answer is "already", and nothing is saved twice

#### Scenario: the save fails
- WHEN the phone cannot write the workout, the row shows as ticked on the screen, the set is tried again, and then the app is killed
- THEN no answer was sent at any of these steps, the set is still in the inbox and the outbox, and after the next start the row is ticked and saved once

#### Scenario: the saved workout cannot be read at start
- WHEN the app starts and reading its saved workout fails
- THEN the set waits without an answer, never "noWorkout", and is handled after a start that can read it

### Requirement: Every set gets one clear answer, whatever its age
The phone SHALL give each set exactly one of the answers in design.md section 3 and SHALL NOT drop a set without an answer.

#### Scenario: late set, workout still open
- WHEN a set arrives 25 minutes after Done, its workout is open and its row is not ticked
- THEN the row is ticked with the watch's numbers at the Done time, no rest starts, and the answer is "saved"

#### Scenario: a late set leaves the running rest alone
- WHEN set 2 from the watch arrives while the rest after set 3, ticked on the phone, is running
- THEN set 2 is ticked and that rest, its alert and its end time do not change

#### Scenario: set within 10 minutes starts the rest from Done
- WHEN a set with 90 seconds of rest arrives 20 seconds after Done
- THEN the rest ends 90 seconds after Done; when it arrives after 100 seconds, no rest starts

#### Scenario: several late sets together
- WHEN three sets arrive together
- THEN they are ticked in the order they were logged and only the newest can start a rest

#### Scenario: row already ticked with the same numbers
- WHEN the row was ticked on the phone with the same weight, reps, seconds and metres
- THEN nothing changes and the answer is "already"

#### Scenario: row already ticked with other numbers
- WHEN the row was ticked on the phone with 60 kg × 8 and the watch sends 62.5 kg × 8
- THEN the phone keeps 60 kg × 8, stores the watch's numbers beside it, and the answer is "differs" with 60 kg × 8

#### Scenario: timed set with another time
- WHEN a plank row was ticked on the phone with 45 seconds and the watch sends 60 seconds for it
- THEN the phone keeps 45 seconds and the answer is "differs"

#### Scenario: ticked on the phone, finished, then the watch copy arrives
- WHEN the member ticked the row on the phone, or saved it with "Save them" at Finish, and the watch's set for that row arrives after Finish
- THEN the answer is "already", or "differs" when the numbers differ, never "kept", and the finished workout does not change

#### Scenario: the row was removed on the phone
- WHEN the workout is open and the row is gone
- THEN the set is stored as kept, nothing is added to the workout, and the answer is "kept"

#### Scenario: late set, workout already finished
- WHEN a set arrives after Finish and its row was not saved in that workout
- THEN the finished workout, its records and its summary do not change, the set is stored as kept with that workout, and the answer is "kept"

#### Scenario: the workout was discarded
- WHEN the phone has read its database and the workout of the set is neither open nor finished on it
- THEN nothing is saved and the answer is "noWorkout" with the set's numbers

#### Scenario: a number is missing
- WHEN the row needs a weight and the set has none
- THEN no 0 kg is made up, the set is stored as kept, and the answer is "kept"

#### Scenario: the member unticks a watch set
- WHEN a set from the watch was saved, the member unticks it, and the same id arrives again
- THEN the row stays unticked and the first answer is repeated

#### Scenario: the phone is correcting an old workout
- WHEN a set arrives while the member edits a past workout, the app is still starting, or Finish is still saving
- THEN the set waits without an answer, the edited workout does not change, and the set is handled when that ends

#### Scenario: a set that cannot be read
- WHEN a set has no row id or a weight of 5000
- THEN nothing is saved and the answer is "unreadable"

#### Scenario: a Done time in the future
- WHEN the Done time is later than the phone's clock
- THEN the phone uses its own time now, and saves the set

### Requirement: The phone's state reaches the watch whole and in order
The phone SHALL send settings, the lock, the workout id, up to 40 rows, the rest and the answers in one message with a saved counter.

#### Scenario: older message arrives after a newer one
- WHEN a message with a lower counter from the same phone arrives
- THEN the watch ignores it

#### Scenario: clock moved back
- WHEN the phone's clock is set back two hours and the workout changes
- THEN the counter still rises and the watch shows the change

#### Scenario: reinstall or a new phone
- WHEN the iPhone app is installed again, or its data is copied to another iPhone
- THEN it has a new install id and the watch accepts its next message, also when its counter is lower; an old message read again from the watch's own storage changes nothing

#### Scenario: a setting changes with no rest running
- WHEN the member changes "Ring through Do Not Disturb" with no rest running
- THEN the next message carries the new setting, and the end of a rest never clears it

#### Scenario: member without MettleUp Plus
- WHEN the free part applies
- THEN the message carries the lock words and no rows and no rest, and sets logged before the lock are still saved

#### Scenario: new member with no earlier numbers
- WHEN a member with no history has a workout of three exercises with three sets each, and the phone goes out of reach
- THEN the watch holds all nine rows, with empty weight and reps, in the phone's order

#### Scenario: no watch app on this iPhone
- WHEN Apple says that no watch app is installed for this iPhone
- THEN the phone sends nothing and notes no rows, but a set that waits on the phone is still handled
- AND when the watch app is installed in the middle of a workout, the rows of that workout are noted and sent at that change, or when the app comes to the front

### Requirement: Old and new versions understand each other
Every message SHALL carry a version. The phone SHALL accept sets from every older version.

#### Scenario: watch app newer than the phone app
- WHEN a set has a version the phone does not know
- THEN the answer is "update" and the set stays in the outbox

#### Scenario: unknown field
- WHEN a message has a field the reader does not know
- THEN the reader uses the rest of the message

### Requirement: Watch data follows the workouts on the phone
"Erase or start over" SHALL empty the inbox file and both link tables, make a new install id, and tell the watch that no workout is open. Loading the demo SHALL empty both tables. Signing
out SHALL keep them, because the workouts stay on the phone too.

#### Scenario: erase, then a late set of the old member
- WHEN the phone was erased and the watch still sends a set of the old workout
- THEN the answer is "noWorkout", the new person's workouts do not change, and the phone keeps only the set's id, the answer and the time

#### Scenario: demo loaded, then a late set of the old workout
- WHEN the demo replaced the member's workouts and the watch still sends a set of the old workout
- THEN the answer is "noWorkout" and no demo workout changes

#### Scenario: signed out while sets wait
- WHEN the member signs out, or another person signs in, with no erase, and a set for the open workout arrives
- THEN the set goes to the workout it was logged for, and to no other

#### Scenario: still works: load the demo
- WHEN someone loads the demo
- THEN it loads as before, also on Android, where the link tables were never made

#### Scenario: still works: sign out
- WHEN a member signs out
- THEN the workouts stay on the phone and the rest of today's sign-out is unchanged

#### Scenario: still works: erase or start over
- WHEN a member uses "Erase or start over" on Android, or on an iPhone build without the watch
- THEN all of today's steps run and the new step ends at once with no error; the same on an iPad, where Apple has no watch link

#### Scenario: a backup restored on a new phone, then the watch sends an old set again
- GIVEN a workout with the set ticked came back from a backup or the cloud copy, and this phone has handled no watch set yet
- WHEN the watch sends that set again
- THEN the workout keeps its number of sets: the answer is "already" when the workout is still open, and "kept" when it is finished

#### Scenario: still works: backup, restore and cloud copy
- WHEN a member makes a backup, restores it, or the cloud copy runs
- THEN the contents are the same as before; the two link tables are in none of them

### Requirement: Phone screens keep their behaviour
The iPhone and Android apps SHALL behave as before when no Apple Watch link is on.

#### Scenario: still works: tick on the phone starts the rest timer, record alert and superset step
- WHEN a member ticks a set on the phone, from the effort sheet, the hold timer or the rest card
- THEN the rest timer, the record alert and the move to the superset partner work as before

#### Scenario: still works: open workout restored at app start and alert taps
- WHEN the app starts with an open workout, or the member taps a rest alert
- THEN the workout is restored and its screen opens as before

#### Scenario: still works: Android live workout card and rest card
- WHEN a workout runs on Android
- THEN the live workout card and the rest card show and act as before
