# watch-workout Specification

## Purpose

How a workout runs on the watch: sets, Done, the effort question, rests and their buzz, and what stays safe when the phone app or the watch app is closed. It also says when the watch asks for permissions, and that it never asks by itself in an open workout.

## Requirements

### Requirement: The effort question after Done (today)
When "Track RPE" is on in the phone app and the set is not a warm-up, the watch SHALL ask "How hard was it?" after Done. The
question closes after 4 seconds without an answer, or at once with a choice or with Skip. The set goes to the phone when the
question closes. With "Track RPE" off, or for a warm-up, the set goes at once.

#### Scenario: D1 a normal set with an effort answer
- **WHEN** the member taps Done on set 2 with 60 kg and 8 reps and picks 8
- **THEN** the phone saves set 2 with 60 kg, 8 reps and effort 8, and the watch shows "Saved" on the rest timer

### Requirement: Done keeps the set
At Done the watch SHALL keep the row, its boxes, the exercise name, the set number and count, the weight, the reps and the
time. When the effort question closes it SHALL send this set, whatever set the phone named in between. The effort question SHALL
show the set that will be sent. The kept set SHALL survive a rebuild of the watch screen. It SHALL go only to its own workout.

#### Scenario: D2 the same set is ticked on the phone during the effort question
- **WHEN** the member taps Done on set 2 on the watch, ticks set 2 on the phone inside the 4 seconds, and then picks an effort,
  taps Skip or waits
- **THEN** the watch sends set 2 with the numbers that it showed at Done, and the phone saves nothing more
- **AND** set 3 stays open on the phone and on the watch
- **AND** the watch keeps the rest that the phone started, starts no second rest and does not show "Not saved"

#### Scenario: D3 the effort answer when the phone was first
- **WHEN** the phone ticked the set during the effort question and the member then picks 9 on the watch
- **THEN** the phone does not store that 9, because it ignores a Done for a ticked set (this is what the phone does today)
- **AND** an effort typed on the phone stays as it is

#### Scenario: D4 the last set of an exercise is ticked on the phone during the effort question
- **WHEN** the kept set is set 4 of 4 of Bench Press and the phone already names Squat
- **THEN** no Squat set is sent, and the watch shows the screen "Next exercise" with the name Squat
- **AND** that screen has no line about the finished exercise (his words, R-368, 5 Nov 2026: "remove the 4 sets done line")

#### Scenario: D5 the phone moved on without ticking the kept set
- **WHEN** during the effort question the member unticks an earlier set on the phone, so that the phone names that earlier set
- **THEN** the watch still sends the set that he finished, and the phone ticks it

#### Scenario: D6 the workout is closed during the effort question
- **WHEN** the workout is finished or thrown away on the phone while the watch asks for the effort
- **THEN** the watch sends nothing, starts no rest and closes the question
- **AND** the next workout does not begin with "Not saved"

#### Scenario: D10 another workout is open when the question closes
- **WHEN** the member throws the workout away on the phone and starts a new one while the watch asks for the effort
- **THEN** the watch sends nothing, starts no rest, and shows neither "Saved" nor "Not saved"
- **AND** the question closes and the watch shows the first set of the new workout

#### Scenario: D7 "Not saved": the phone is out of reach after Done
- **WHEN** the member taps Done, the phone does not name another row and the set cannot be sent
- **THEN** the watch shows "Not saved" and its own rest runs from the moment of Done, as today

#### Scenario: D8 the watch screen is rebuilt during the effort question
- **WHEN** the watch app rebuilds its screen while the effort question is open
- **THEN** the same set with the same numbers and the same Done time is sent once

#### Scenario: still works: a number typed on the phone reaches the watch (D9)
- **WHEN** the member changes the reps of the open set on the phone before he taps Done on the watch
- **THEN** the watch shows the new reps, and Done sends them
- **AND** a number that he set on the watch stays

### Requirement: The kept set goes even when the screen goes
When the watch screen is closed during the effort question, the watch SHALL send the kept set at once, without an effort. When
the wrist goes down, the 4 seconds SHALL run on, and the set SHALL go at their end. The watch SHALL stay awake for this, but
never longer than 6 seconds after Done.

#### Scenario: D11 the watch screen is closed during the effort question
- **WHEN** the member goes to the watch face or to another app while the watch asks "How hard was it?"
- **THEN** the set goes once, at once, without an effort, and the rest runs from the moment of Done
- **AND** the question is not there when he opens MettleUp again

#### Scenario: D12 the wrist goes down during the effort question
- **WHEN** the member taps Done, lets his arm go down and touches nothing
- **THEN** the set goes without an effort 4 seconds after Done, or at once when the screen goes off, and not only when he raises his
  wrist again

### Requirement: A number typed on the phone during the question counts
For the kept set, a box that the member did not change on the watch SHALL take the phone's number when the phone sends another
number than it had at Done. A box that he changed on the watch SHALL keep the watch's number.

#### Scenario: D13 other reps are typed on the phone during the effort question
- **WHEN** he taps Done at 60 kg and 8 reps, and types 10 reps for the same set on the phone before the question closes
- **THEN** the question shows 60 kg and 10 reps, and the watch sends 60 kg and 10 reps
- **AND** if he had set the reps to 9 on the watch before Done, the watch sends 9

### Requirement: The watch opens once for each workout
When a workout starts on the phone and "Open MettleUp on my watch" is on, the watch SHALL open MettleUp once, or show one
"Workout started" card with one buzz if it could not open. The watch SHALL tell workouts apart by their start time. With the
switch off, it SHALL NOT open, SHALL NOT show the card and SHALL NOT buzz at a start. The quiet workout icon on the watch face
SHALL stay in both cases.

#### Scenario: S1 a start with the switch on
- **WHEN** a workout starts on the phone, in whichever order the start message and the workout item arrive
- **THEN** the watch opens once, or shows one card with one buzz
- **AND** the second signal does nothing

#### Scenario: S2 a start with the switch off
- **WHEN** a workout starts on the phone and the switch is off
- **THEN** the watch does not open, shows no card and does not buzz
- **AND** the member sees the workout when he opens MettleUp himself, and the quiet icon is on the watch face

#### Scenario: S3 a second workout soon after the first
- **WHEN** the member throws away a workout and starts another one a minute later, also when the watch never got the "closed"
  item in between
- **THEN** the watch opens once for the second workout

#### Scenario: S4 a start message that comes late
- **WHEN** a start message arrives after its workout was finished, or for a workout older than the one that the phone named last
- **THEN** the watch does nothing

#### Scenario: S5 the phone app is updated during a workout
- **WHEN** a workout is open on the watch and the first item with a start time arrives for it
- **THEN** the watch notes the start time and does not open again

#### Scenario: S6 the watch is unlocked during a workout
- **WHEN** a locked member gets MettleUp Plus during a workout and the switch is on
- **THEN** the watch opens once, as today

#### Scenario: S7 the watch was out of reach at the start
- **WHEN** the watch comes back 3 minutes after the start
- **THEN** it opens or shows the card once with the switch on, and does nothing with the switch off

#### Scenario: S8 the workout is closed before the start card comes
- **WHEN** a workout is started and thrown away within 4 seconds, or the start message comes after the item that closed its workout
- **THEN** no "Workout started" card comes and the watch does not buzz

### Requirement: "Rest over" goes when the set is done
The "Rest over" card and the "Rest over" screen SHALL go together. Both SHALL go when the phone names another row, when a new
rest starts, or when the workout closes.

#### Scenario: R1 the set is ticked on the phone and no rest follows
- **WHEN** "Rest over" is up on the watch and the member ticks that set on the phone, with no rest after it
- **THEN** the card and the screen go in 2 seconds or less

#### Scenario: R2 the phone sends the same set again
- **WHEN** "Rest over" is up and the phone sends the same row with a changed weight
- **THEN** the card and the screen stay, because the set is not done

### Requirement: The end buzz follows the switch
Every rest SHALL buzz once at its end. The buzz SHALL come through Do Not Disturb only when "Ring through Do Not Disturb" is
on, for a rest that the phone started and for a rest that the watch started.

#### Scenario: R3 a rest that the watch started
- **WHEN** the switch is on, an earlier rest has ended, and the member logs a set on the watch with the phone out of reach
- **THEN** that rest's end buzz comes through Do Not Disturb

#### Scenario: R4 the switch is off
- **WHEN** the switch is off, or the watch has never heard about it
- **THEN** no rest end comes through Do Not Disturb

### Requirement: A rest that ended just before a restart is finished properly
When the watch app starts again and finds a saved rest that ended 5 seconds ago or less, it SHALL buzz once, show "Rest over"
and delete the rest. When the rest ended more than 5 seconds ago, it SHALL delete it without a buzz, as today. When the rest
still runs, it SHALL set its alarm and countdown again, as today.

#### Scenario: R5 a rest ended 2 seconds before the watch app started again
- **WHEN** the watch app starts and the saved rest ended 2 seconds ago
- **THEN** the watch buzzes once and the rest is deleted
- **AND** a second start, or a late alarm for the same rest, does not buzz again

#### Scenario: R6 a rest ended a minute before the restart
- **WHEN** the watch app starts and the saved rest ended 60 seconds ago
- **THEN** the rest is deleted and nothing buzzes

#### Scenario: still works: a rest that still runs after a restart (R7)
- **WHEN** the watch app starts and the saved rest ends in 40 seconds
- **THEN** the countdown is back and one buzz comes at its end

### Requirement: The rest buttons on the watch (today)
"-15", "+15" and "Skip" on the watch's rest timer SHALL change the watch's rest at once and tell the phone. "-15" SHALL never
end the rest sooner than one second from now.

#### Scenario: R8 minus 15, plus 15 and skip
- **WHEN** a rest has 10 seconds left and the member taps "-15", or taps "+15", or taps "Skip"
- **THEN** "-15" leaves one second, "+15" gives 25 seconds, and "Skip" deletes the rest with no buzz
- **AND** a tap with no rest running changes nothing

### Requirement: The watch says when the phone app is gone
When a phone is connected and no workout is open, the watch SHALL show "Get MettleUp on your phone" with its "Open on phone"
button after two checks in a row without the phone app's capability, but only if a check saw the capability after the last new
item from the phone. A new item or a start message SHALL keep this screen away until a check sees the capability again.

#### Scenario: P1 the phone app is removed
- **WHEN** a check saw the phone app after its last item, and the member removes MettleUp from the phone and opens it on the watch
- **THEN** the watch shows "Get MettleUp on your phone" after the second check, in about 30 seconds
- **AND** the screen goes at the next check after he installs the phone app again
- **AND** an item that is only read again from the store of the watch does not keep the screen away

#### Scenario: P2 one empty answer
- **WHEN** one check gets no capability and the next one gets it
- **THEN** the screen does not show

#### Scenario: P3 an old phone app without the capability
- **WHEN** the phone app has sent a workout or a rest but never had the capability
- **THEN** the screen does not show

#### Scenario: P5 the capability is empty but items still arrive
- **WHEN** a check saw the capability earlier, a new item from the phone arrives later, and then two checks get no capability
- **THEN** the screen does not show, because the phone app is there

#### Scenario: P4 the capability is lost during a workout
- **WHEN** a workout is open on the watch and two checks get no capability
- **THEN** the workout screens stay

### Requirement: The watch writes why it buzzed, opened or stayed quiet
The watch SHALL write one line in its own system log for each end buzz, each opening, each start card, each removed "Rest
over" card and each case where it did nothing on purpose, with the reason. These lines SHALL hold no name, weight, reps or
heart rate. They SHALL NOT go into the watch screen log that a member can send to us.

#### Scenario: G1 a line for each decision
- **WHEN** the watch buzzes at a rest's end, opens, posts or skips the start card, or removes "Rest over"
- **THEN** the system log has one line with the reason
- **AND** the watch screen log for support has no new line

### Requirement: The neighbours stay the same
The change SHALL NOT alter the screens and signals below.

#### Scenario: still works: "Workout saved" after Finish (N1)
- **WHEN** the member taps Finish on the phone
- **THEN** the watch shows "Workout saved" for about 4 seconds, and no rest buzzes after it

#### Scenario: still works: the watch keeps MettleUp in front during a workout (N2)
- **WHEN** a workout is open and the member raises his wrist
- **THEN** MettleUp is in front, dim or bright, and the quiet icon is on the watch face

#### Scenario: still works: the two numbers and the crown on the next set (N8)
- **WHEN** the member taps the weight or the reps on the watch and turns the crown
- **THEN** that number changes by one step for each click, and Done sends the changed numbers
- **AND** the next set starts with the phone's numbers, with nothing picked

#### Scenario: still works: a set logged with the phone app closed (N3)
- **WHEN** Android closed the phone app and the member taps Done on the watch
- **THEN** the phone starts the rest itself, names the next set to the watch and saves the set once when the app opens
- **AND** this holds for the last set of the workout too, however late the app opens

#### Scenario: still works: the phone's rest card and its one buzz (N4)
- **WHEN** a rest runs and ends with a watch connected
- **THEN** the phone shows one card, and the watch gives one end buzz, not two

#### Scenario: still works: Install on watch and Update on watch (N5)
- **WHEN** the member opens Settings, "Your watch"
- **THEN** the page shows the same install and update states as today for the same signals

#### Scenario: still works: the two switches in Settings and in a backup (N6)
- **WHEN** the member changes a switch, or restores a backup with a switch off
- **THEN** the switch shows the saved choice, and the watch follows that choice at the next start

#### Scenario: still works: the support log (N7)
- **WHEN** a member sends "Add my watch's screen log"
- **THEN** it holds the same kinds of lines as today

### Requirement: A named set always opens at its weight and reps
While a workout is open on the watch, the phone is near and the phone names a set, the watch SHALL show that set's weight and reps boxes with Done as soon as no rest, no "Rest over", no effort question and no "Not saved" is on the screen. After "Rest over" no other screen SHALL come before the boxes, and he SHALL NOT need a tap to reach them. "Not saved" SHALL go when he logs that set on the phone or the workout closes. The suggested weight SHALL have no part in this choice. The set line SHALL say "New exercise" on the first set of an exercise that comes after another one in the same workout. A late second tap on Done SHALL NOT log the next set.

#### Scenario: W1 the first set of the next exercise
- **WHEN** he logs the final set of Bench Press on the watch, the phone names Incline Press, set 1 of 3, and the rest ends
- **THEN** after "Rest over" the watch shows Incline Press, "New exercise", both boxes and Done, with no tap
- **AND** the crown changes the reps at once, and a tap on the weight box lets the crown change the weight

#### Scenario: W2 the suggested weight is raised
- **WHEN** the previous workout had 22.5 kg and the phone suggests 25 kg for that first set
- **THEN** the weight box holds 25 kg, he can turn it to 22.5 kg, and Done sends 22.5 kg
- **AND** the screen is the same with an equal, a lower or an empty weight

#### Scenario: W3 he logs the next sets on the phone
- **WHEN** he logs the final set of Bench Press on the watch, and then ticks set 1 and set 2 of Incline Press on the phone
- **THEN** after each rest the watch shows the boxes of the next set, with no set number and no words "New exercise"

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
- **THEN** the words "New exercise" do not show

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
- **THEN** the rest screen shows the name of the next exercise and "Next: " with its numbers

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
- **THEN** the first set of an exercise shows "Turn the crown for reps, tap for weight", with the words "New exercise" in the line above

#### Scenario: still works: an old phone app
- **WHEN** the phone app is older and sends no boxes
- **THEN** the watch shows the same screens as today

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
- **THEN** the watch shows "Next: 60 kg × 8" during the rest and set 2 with 60 kg and 8 reps in the boxes after it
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
- **AND** the phone's note names the exercise and set 4 (R-1179: the title is "Set 4 is not saved yet", the exercise is in the second line) and goes 10 minutes after the newest Done, and the kept set waits for the phone app up to 3 hours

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
- **AND** when the item with set 2 is on the watch, it says "Saved" and shows "Next: 60 kg × 8" with 60 kg and 8 reps in the boxes: the numbers that were saved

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

### Requirement: The heart rate on the watch is the one of now
In an open workout the watch SHALL show a heart rate as live only when the newest reading of its sensor is a real number that the sensor does not call bad. A bad mark SHALL count only after the sensor gave a good mark since it started (it starts when MettleUp opens on the watch, and again each time the screen lights up). In each other state it SHALL show the previous good number in grey for at most 10 seconds, and then "Reading…", or at once "Check strap" when the sensor says that the watch is off the wrist. It SHALL NOT show a bare "—" while the sensor runs. This holds on the set page, on the effort question, on "Not saved", in the rest and on the app's own dimmed screen.
#### Scenario: H1 the strap is loose and the sensor marks its number as bad
- **WHEN** the watch showed 140 from a reading with a good mark, and the next reading is 75 with the mark "no contact" or "unreliable"
- **THEN** 140 stays in grey, 75 never shows, and 10 seconds after the reading of 140 the words "Reading…" show
- **AND** the next good reading, 138, shows at once in white
#### Scenario: H2 no good number yet
- **WHEN** the sensor says that it reads, and no reading came yet, or only 0
- **THEN** "Reading…" shows on the bright and on the dimmed screen, never "—" and never an empty place
#### Scenario: H3 the sensor sends 0 after a good number
- **WHEN** the watch showed 140 and the sensor then sends only 0
- **THEN** 140 stays in grey for 10 seconds after its own reading, and then "Reading…" shows
#### Scenario: H4 a watch that gives no mark
- **WHEN** a reading has no mark, an unknown mark, or the mark "low", "medium" or "high"
- **THEN** its number shows as live, as today
#### Scenario: H5 the watch comes off for a set and goes back on
- **WHEN** they take the watch off in a workout with the screen on, and put it back on after the set
- **THEN** the number goes and "Check strap" shows as soon as the sensor says so; back on the wrist "Reading…" shows, and then a new number
- **AND** the number from before never comes back, also when a late number came while the watch was off the wrist
- **AND** a watch that locks or goes dark when it comes off starts with "Reading…" when MettleUp is on the screen again
#### Scenario: H6 heart rate is not allowed, or is taken away in a workout
- **WHEN** they said no to heart rate, or switch it off in the watch's settings in the middle of a workout (Android then closes MettleUp on the watch), and open MettleUp again
- **THEN** no heart, no words and no "—" show, the steps stand alone in the middle of the rest, and the sets and the rest work
- **AND** a watch with no heart sensor shows the same
#### Scenario: H7 a watch that calls every number bad
- **WHEN** each number above 0 since the sensor started has the mark "no contact" or "unreliable"
- **THEN** its numbers show as live, as today, and the watch does not stay on "Reading…"
- **AND** each time the screen lights up again the first numbers show at once, as today, also when the sensor calls them bad
#### Scenario: H8 the phone is away
- **WHEN** the phone is away or its app is closed
- **THEN** the heart rate on the watch works as always, because it comes from the watch's own sensor
- **AND** the watch sends no heart rate to the phone, before, during or after the workout, and writes no heart rate in its log, only the word of the sensor's mark
#### Scenario: H9 the sensor does not work at all
- **WHEN** the watch says that heart rate is not available now, or refuses to start it
- **THEN** the bright screen shows a grey "—" and the dimmed screen shows no heart, as today
- **AND** numbers with a bad mark that still come do not change this when a good one came before; the next good number does
#### Scenario: H10 the sensor's state is unknown
- **WHEN** the sensor says that its state is unknown, and no number came yet
- **THEN** "Reading…" shows on the bright and on the dimmed screen, never "—" and never an empty place
#### Scenario: H11 a good and a bad reading come together
- **WHEN** one delivery has the reading 138 with a good mark and after it 75 with a bad mark
- **THEN** 138 shows in grey for 10 seconds, and 75 never shows
#### Scenario: still works: a steady pulse
- **WHEN** 60 good readings of the same number come in a minute
- **THEN** the number stays white for the whole minute, and the screen is drawn one time for it
#### Scenario: still works: the set page, the effort question and "Not saved"
- **WHEN** a good number comes and one of these three pages is open
- **THEN** the number shows there in white, at the same place and in the same style as before
#### Scenario: still works: the app's own dimmed screen
- **WHEN** "Always-on screen" is off and the app dims itself in a workout
- **THEN** the heart rate still shows there and changes, and after 12 minutes with no use and no change the app lets the screen go and the heart sensor stops
#### Scenario: still works: the watch's own dimmed screen
- **WHEN** "Always-on screen" is on and the watch dims
- **THEN** no heart rate shows and its sensor does not run; the rest still counts each second
#### Scenario: still works: heart rate and steps in the rest
- **WHEN** a rest runs and both are allowed
- **THEN** the heart rate stands left and the steps right, at the same places with a number, with "Reading…" and with "Check strap", and the steps go on after MettleUp was left and opened again
#### Scenario: still works: a phone change while the watch lies on a bench
- **WHEN** the sensor said for a minute that the watch is off the wrist, and they log a set on the phone
- **THEN** this does not keep the watch's screen on, as today
#### Scenario: still works: a screen reader
- **WHEN** a grey number shows
- **THEN** the screen reader says "last reading 140 beats per minute", and for "Reading…" and "Check strap" it says these words
#### Scenario: still works: leaving MettleUp
- **WHEN** in an open workout they go to the watch face or to another app, or the screen goes off, and come back
- **THEN** the heart sensor stops as today, and back in MettleUp "Reading…" shows and then a new number
#### Scenario: still works: without MettleUp Plus, and no workout
- **WHEN** the watch app is locked, or no workout is open and no rest runs
- **THEN** no heart rate shows and its sensor does not run
#### Scenario: still works: the watch's own Allow box
- **WHEN** they tap "Allow" for heart rate and answer the watch's own box
- **THEN** back in MettleUp the heart rate starts by itself in the next workout, and no question comes twice

### Requirement: The first questions of the watch app
The watch app MUST ask up to three things on pages of its own, each with "Allow" (or "Open settings") and "Not now": heart rate, rest alerts, and
"Alarms & reminders" on a watch where they are off. Each is asked one time, and only with no workout open.

#### Scenario: First opening with no workout
- **WHEN** a member opens the watch app for the first time and no workout is open
- **THEN** the pages come in this order, and an answered page does not come back

### Requirement: No question while a workout is open
The watch app MUST NOT show a question about heart rate, rest alerts or "Alarms & reminders" while a workout is open, with any phone app.

#### Scenario: First workout, the watch app was never opened
- **WHEN** a new member installs the watch app, does not open it, and starts a workout on his phone
- **THEN** the first page of the workout on his watch is his first set, and no question shows before the workout ends

#### Scenario: Every page of the workout
- **WHEN** questions are left and a workout is open: a set, a rest, "Rest over", the effort question, or "Not saved"
- **THEN** that page shows, and no question

#### Scenario: Phone away in a workout
- **WHEN** questions are left, a workout is open, and the phone is out of reach
- **THEN** the page of today shows (the rest, or "Phone not connected"), and no question

#### Scenario: The phone's link comes before the workout
- **WHEN** the phone opens the watch app and the workout arrives some seconds later
- **THEN** no question shows in between, and the set shows when it arrives

#### Scenario: The phone's link and no workout
- **WHEN** the phone opens the watch app and no workout arrives in 15 seconds
- **THEN** the first question shows after these 15 seconds

#### Scenario: The watch opens itself for a workout
- **WHEN** the phone's message about a new workout makes the watch app open itself, and the workout's data arrives some seconds later
- **THEN** no question shows in between

#### Scenario: The watch app is installed or opened in the middle of a workout
- **WHEN** a member opens the watch app by himself for the first time while a workout is open on his phone
- **THEN** the watch reads the phone's data first (2 seconds at most) and shows the set, and no question before it

### Requirement: The questions come when no workout is open
With no workout open the watch app MUST ask what is left, in the order heart rate, rest alerts, "Alarms & reminders". "Workout saved" MUST show first.

#### Scenario: Just finished
- **WHEN** the member taps Finish on his phone and questions are left
- **THEN** the watch shows "Workout saved" for 4 seconds, and then the first question that is left

#### Scenario: Discarded workout, or an older phone app
- **WHEN** the workout closes without "Workout saved"
- **THEN** the first question that is left shows at once
- **AND** a tap in the first half second does nothing

#### Scenario: He opens the app himself
- **WHEN** a member with questions left opens the watch app and no workout is open, also with the phone away
- **THEN** the first question that is left shows

#### Scenario: A workout starts in the middle of the questions
- **WHEN** a member has answered heart rate, sees "Rest alerts", and a workout starts on his phone
- **THEN** the set shows at once, and a tap in the first half second does not press Done
- **AND** after the workout "Rest alerts" comes back

#### Scenario: MettleUp is still in front at Finish
- **WHEN** alerts were never allowed, the arm was down in the workout, and the member taps Finish on his phone
- **THEN** MettleUp is in front, "Workout saved" shows, and then the first question that is left
- **AND** when he raises the arm the page is bright

#### Scenario: He does not look at the watch after the workout
- **WHEN** a question showed after a workout and the member did not answer it
- **THEN** it comes again when he opens the watch app, and after the next workout

### Requirement: The number on a question is true
The number MUST count only the questions that this watch shows in this round, and MUST go on where it was after a workout or after the app was ended.

#### Scenario: Three questions
- **WHEN** a new member has a watch where "Alarms & reminders" are off
- **THEN** the pages say "1 of 3", "2 of 3" and "3 of 3"
- **AND** no fourth question follows in the same opening

#### Scenario: Two questions
- **WHEN** "Alarms & reminders" are on already
- **THEN** the pages say "1 of 2" and "2 of 2"

#### Scenario: One question
- **WHEN** this watch has only one question to ask
- **THEN** the page has no number

#### Scenario: The app ends between two questions
- **WHEN** the member answered "1 of 3" and the watch app is ended, by him, by the watch or by a restart
- **THEN** the next page says "2 of 3"

#### Scenario: He allows one in the watch's settings
- **WHEN** a member allows something in the watch's settings before MettleUp asked for it
- **THEN** that page does not come, and the numbers count one less

### Requirement: Only an answer of the member counts
Each question MUST be asked one time by itself (R-1274). "Not now" and any answer in the watch's own box MUST count as the answer. A box that closed without an answer MUST NOT count.

#### Scenario: All answered
- **WHEN** a member allowed all, or answered every page before this version
- **THEN** he sees none of these questions again by itself (R-1274)

#### Scenario: Not now
- **WHEN** a member taps "Not now"
- **THEN** that page does not come back by itself, also after a new start (R-1274: the calm page has a button for it)
- **AND** on "Rest alerts" the "Alarms & reminders" page does not come either, as today

#### Scenario: A permission is taken away later
- **WHEN** a member allowed something on its page and takes it away in the watch's settings
- **THEN** MettleUp does not ask again by itself (R-1274: the calm page has a button for it)

#### Scenario: A workout closes the watch's own box
- **WHEN** the watch's own box is open after "Allow" and the phone opens MettleUp for a workout
- **THEN** the set shows, nothing is saved as answered, and the same question comes back after the workout with the same number

#### Scenario: A workout closes the watch's own box, without the phone's link
- **WHEN** the watch's own box is open, "Open MettleUp on my watch" is off (or the link was lost), and the workout's data arrives
- **THEN** the box closes, the set shows, nothing is saved as answered, and the question comes back after the workout

#### Scenario: He swipes the watch's own box away
- **WHEN** the member closes the watch's own box with a swipe
- **THEN** it counts as "Not now", and that question does not come back by itself (R-1274)

#### Scenario: A workout starts while he is in the watch's settings
- **WHEN** he tapped "Open settings" on "Alarms & reminders" and a workout brings MettleUp to the front before he changed anything
- **THEN** nothing is saved as answered, and the question comes back after the workout

#### Scenario: Back from the watch's settings
- **WHEN** he comes back from the watch's settings with no workout open, with or without a change there
- **THEN** that question counts as answered

#### Scenario: Two taps on Allow
- **WHEN** a member taps "Allow" two times quickly
- **THEN** one box opens, and only what he taps there counts

### Requirement: A rest ends with a buzz also without permissions
Without any permission the member MUST feel the end of his rest while his phone is near or MettleUp is in front. The heart rate stays away.

#### Scenario: MettleUp in front
- **WHEN** no permission is given, a rest ends, and MettleUp is on the watch's screen, bright or dim
- **THEN** the watch buzzes one time within 2 seconds after the end, and MettleUp has asked the watch to keep the phone's "Rest is over" away

#### Scenario: MettleUp closed, phone near
- **WHEN** no permission is given, a rest ends, and MettleUp is closed on a watch with Wear OS 5 or newer
- **THEN** the watch buzzes when the phone's message about the end comes
- **AND** MettleUp does not ask the watch to keep the phone's "Rest is over" away, so two buzzes are normal here

#### Scenario: MettleUp closed, phone away
- **WHEN** no permission is given, a rest ends, MettleUp is closed on a watch with Wear OS 5 or newer, and the phone is out of reach
- **THEN** the watch buzzes late by itself, up to 5 minutes after the end
- **AND** an alarm that comes later than that is silent

#### Scenario: The alerts question is still left
- **WHEN** a rest starts and the member has not answered the alerts question
- **THEN** MettleUp asks the watch to keep the phone's rest countdown away, so nothing buzzes at the start of a rest

#### Scenario: A member without MettleUp Plus rests
- **WHEN** his workout is locked on the watch (MettleUp Plus is needed), he never allowed alerts for the watch app, and a rest starts on the phone
- **THEN** MettleUp does not ask the watch to keep the phone's countdown away, as before this change, because the question about alerts cannot come to him
- **AND** when a workout opens without the lock and the question is still left, MettleUp asks the watch to keep the countdown away until he answers

#### Scenario: Not now to alerts, a rest starts
- **WHEN** a member said "Not now" to alerts and a rest starts
- **THEN** MettleUp does not ask the watch to keep the phone's rest countdown away, as today

#### Scenario: No heart rate
- **WHEN** heart rate was not asked yet and a rest runs
- **THEN** no number shows, and on the bright screen the small button "Turn on" stands at its place (R-1412); after "Don't allow" nothing marks the place

### Requirement: MettleUp stays in front in a workout without the alerts permission
While a workout is open, MettleUp is in front and the alerts permission is not given, MettleUp MUST keep the screen on and dim it itself, with any "Always-on screen" setting.

#### Scenario: Arm down with Always-on on
- **WHEN** alerts are not allowed, "Always-on screen" is on, a workout is open and the arm is down for 3 minutes
- **THEN** MettleUp is in front, dimmed, and not the watch face

#### Scenario: Not now to alerts
- **WHEN** a member said "Not now" to alerts and a workout is open
- **THEN** MettleUp stays in front in the same way, in every workout

#### Scenario: "Rest over" on the dimmed page
- **WHEN** a rest ends while MettleUp holds its own dimmed page
- **THEN** "Rest over" shows for 5 seconds and then the next set, not at the next full minute

#### Scenario: Alerts are allowed in a workout
- **WHEN** the alerts permission is given while a workout is open
- **THEN** the hold ends within 5 seconds, and the watch dims as today

#### Scenario: Sets logged on the phone before the heart rate question
- **WHEN** the heart rate question is not answered yet and the member logs his sets on the phone only
- **THEN** each change counts as use, and MettleUp is still in front after 12 minutes

#### Scenario: No use for 12 minutes, or Battery Saver
- **WHEN** nothing changes and nobody uses the watch for 12 minutes, or Battery Saver is on
- **THEN** MettleUp lets the screen go, as today

#### Scenario: The workout ends
- **WHEN** the workout is finished or discarded
- **THEN** the hold ends, and the watch turns its screen off or dims it by its own rule

### Requirement: The neighbours of the watch questions stay the same
Everything that shares a page, a message or a check with the questions MUST work as before.

#### Scenario: still works: the lock screen
- **WHEN** a member without MettleUp Plus on the watch has questions left
- **THEN** the MettleUp Plus page shows first, as today
- **AND** after that workout nothing is asked, also not when he opens the app himself, until a workout opens without the lock

#### Scenario: still works: the other pages with no workout
- **WHEN** no question is left and no workout is open
- **THEN** "New on your watch", "Phone not connected", "Get MettleUp on your phone" and "Start a workout on your phone" show in the order of today

#### Scenario: still works: the steps question
- **WHEN** heart rate, rest alerts and "Alarms & reminders" have their answers and the steps question is left
- **THEN** it shows at the next opening with no workout, without a number, and never before or directly after one of these

#### Scenario: still works: the first tap on Done after a question
- **WHEN** a workout takes the place of a question and the member taps Done after half a second
- **THEN** the set is logged

#### Scenario: still works: a kept set is sent
- **WHEN** the watch app was ended during the effort question and opens again within 10 minutes
- **THEN** the set goes to the phone, as R-1170 has it

#### Scenario: still works: the workout service after heart rate is allowed
- **WHEN** heart rate is allowed and a workout is open
- **THEN** the workout keeps MettleUp in front, as today

#### Scenario: still works: one buzz with permissions
- **WHEN** rest alerts and "Alarms & reminders" are allowed and a rest ends
- **THEN** the watch buzzes one time, on time, and MettleUp has asked the watch to keep the phone's countdown and "Rest is over" away

#### Scenario: still works: the watch's own dim state with alerts allowed
- **WHEN** alerts are allowed, "Always-on screen" is on, and the arm goes down in a workout
- **THEN** the watch dims MettleUp by itself, and MettleUp does not hold the screen

#### Scenario: still works: the app's own dim screen with Always-on off
- **WHEN** "Always-on screen" is off and a workout is open
- **THEN** MettleUp dims, wakes and lets the screen go as before

#### Scenario: still works: a rest after a restart
- **WHEN** the watch starts again while a rest runs, or up to 5 seconds after its end
- **THEN** the rest comes back, or buzzes one time; an older one is quiet

#### Scenario: still works: one opening for each workout
- **WHEN** a workout starts on the phone and no box is open on the watch
- **THEN** the watch app opens one time, and not at all with "Open MettleUp on my watch" off

#### Scenario: still works: the look of the three pages
- **WHEN** a question shows on a small or a large watch, bright or dim
- **THEN** only its number differs from the page of today (R-1274: the third page has its own title and picture)

#### Scenario: still works: the picture round
- **WHEN** the cloud picture round of the watch runs
- **THEN** its parts A to D give the same checks and pictures as before

States that do not apply: signed out, unverified, paused, request pending, plan expired, no gym (the watch app knows none of them; a member without MettleUp Plus is
"locked"); second phone (the questions belong to the watch).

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
- **WHEN** a watch set reached the phone after its workout was closed, its note "Set 2 is not saved yet" is up, and he starts a new workout within 10 minutes
- **THEN** the note goes at once, the card of the new workout shows when he leaves the app, and no set is saved into the new workout
#### Scenario: still works: a waiting set of the open workout
- **WHEN** a watch set waits while the saved workout is read back, or while he edits an old workout or logs a past one
- **THEN** it stays, and is saved once in its own workout, open or paused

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

### Requirement: "Not now" is not for ever
With no workout open, the page "Start a workout on your phone" SHALL show at most one quiet button for a thing that is off on the watch and whose first question is answered. The order SHALL be: rest alerts ("Turn on rest alerts"), heart rate ("Turn on heart rate"), Alarms & reminders ("Get alerts on time"), steps ("Turn on steps"). A tap SHALL open the same question again, or the watch's settings when Android does not ask any more. This button of the calm page SHALL never show in a workout, on another page or beside a first question, and no question SHALL open by itself because of it. After "Not now" on a page that the button opened, the button for heart rate or steps SHALL rest for 30 days; the button for rest alerts SHALL be back at the next opening.
#### Scenario: V1 a member said "Not now" on the first day
- **WHEN** they said "Not now" to rest alerts and heart rate, no workout is open, and MettleUp shows the calm page
- **THEN** "Turn on rest alerts" stands under the two texts, as an outlined button, and nothing else on the page changes its words
- **AND** the same for a thing that they allowed and then switched off in the watch's settings
#### Scenario: V2 the same question again
- **WHEN** they tap "Turn on rest alerts"
- **THEN** the page "Rest alerts" shows with no number ("1 of 3"), and "Allow" opens the watch's own box
- **AND** after Allow the calm page is back without that button, and the next rest shows the watch's own card and buzzes
- **AND** after "Not now", or "no" in the box, the calm page shows the next thing that is off (after rest alerts: heart rate, not "Get alerts on time") or no button; at the next opening "Turn on rest alerts" is there again
#### Scenario: V17 "Not now" to heart rate or steps rests for 30 days
- **WHEN** they tap "Turn on heart rate" or "Turn on steps" on the calm page and then say "Not now"
- **THEN** that button is not there for 30 days, also after a new start, and after 31 days it is there again
- **AND** "Turn on rest alerts" does not rest: a rest with no alert is the biggest loss. Something that was switched on and off again in between is offered at once
#### Scenario: V3 Android does not ask any more
- **WHEN** they refused two times in the watch's own box, or switched it off in the watch's settings, and tap the button
- **THEN** the page has "Open settings" in place of "Allow", and it opens the switch or MettleUp's page in the watch's settings
- **AND** when "Allow" is still there and opens no box, the calm page is back with the same button, and the next tap on it shows the page with "Open settings"
- **AND** back from there with the thing on, the button is gone; with it still off, the button is there again
#### Scenario: V4 nothing to offer
- **WHEN** everything is allowed, or what is off cannot be used (no heart sensor, a watch that cannot count steps), or the member is locked or had a locked workout last
- **THEN** no button shows, and the page is the page of today
#### Scenario: V5 a workout comes
- **WHEN** a workout starts on the phone while the button, the opened question, the watch's box or the watch's settings are on screen
- **THEN** the first set shows at once, a tap in the first half second logs nothing (whatever page of MettleUp stood there before), nothing is saved as answered, and in the workout there is no question and none of these buttons (a rest has its own small button for heart rate or steps that were never answered, R-1412)
- **AND** when the phone opened the watch app, the button comes only after the same 15 seconds as a first question
#### Scenario: V6 the page stays calm
- **WHEN** the button comes on a small or a large watch, bright or dim, also when the watch says only a moment later whether it can count steps
- **THEN** the button does not flash up and go again, the texts do not move, the button is whole and clear of the clock and the round edge, and the dim page takes no tap
#### Scenario: still works: the first questions
- **WHEN** a new member opens MettleUp, answers, closes the box with a swipe, or a workout closes the box
- **THEN** each question comes by itself one time, with the same true number, only with no workout open, the steps question at the next opening, and the phone's card is copied to the watch only while alerts are not allowed
#### Scenario: still works: the calm page with nothing off
- **WHEN** nothing is off
- **THEN** the page looks as before, to the pixel
#### Scenario: still works: the other pages with no workout open
- **WHEN** "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp on your phone" or the lock page shows, and rest alerts are off
- **THEN** that page is the page of today, with no button of this change

### Requirement: The third question has its own name
The question about Alarms & reminders SHALL have the title "Alerts on time", a clock as its picture, and the line "Turn on Alarms & reminders so the buzz is not late."
#### Scenario: V7 the questions of the first day
- **WHEN** a new member goes from "Rest alerts" to the next question
- **THEN** they read "Alerts on time" with a clock and "Open settings", so it is plain that this is another question

### Requirement: Each of the two buttons has its own finger area
On each question "Allow" (or "Open settings") and "Not now" SHALL each have a finger area of 48 dp. Allow's SHALL go up and "Not now"'s down, and they SHALL not overlap. A press SHALL be drawn on the round button only. Both buttons SHALL be drawn 56 px high of the design of 456 px, with at least 9.5 dp free between them.
#### Scenario: V8 a wet finger between the two
- **WHEN** a finger lands on or near the upper half of "Not now", or on or near the lower half of "Allow", on the smallest watch
- **THEN** the button that is nearer answers, and no point belongs to both
#### Scenario: still works: "Not now" as a button
- **WHEN** a question about heart rate, rest alerts, Alarms & reminders or steps shows, bright or dim
- **THEN** both buttons are equally wide, whole on the glass, "Not now" has its outline and the words of today, and the dim page takes no tap

### Requirement: The rest shows a long exercise name whole
When the name does not fit in one line on the rest page, it SHALL stand in two lines over the countdown, whole up to about 60 letters, on each round watch from 384 px. A name that fits in one line SHALL stay as it is.
#### Scenario: V9 Single-Arm Overhead Dumbbell Extension
- **WHEN** a rest runs and the next set belongs to "Single-Arm Overhead Dumbbell Extension", or to "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)" with its 62 letters, bright or dim
- **THEN** the whole name stands in two lines, the clock is as far above it as above a short name, and the countdown, −15s and +15s stand where they always stand
- **AND** an own name of as many wide letters ("WIDE GRIP MACHINE CHEST PRESS WITH SLOW MOVEMENT AND LONG PAUSE") may end in "…" in the second line, and does not touch the countdown
#### Scenario: still works: the rest page
- **WHEN** a rest runs with a short name, "All sets done" or "Saved" in the name's place, with heart rate and steps
- **THEN** each part has the place and the size of before

### Requirement: "Saved" does not name the wrong set
When the phone has saved a set and no rest comes, the set page SHALL say "Saved · Next set" for 2 seconds. The rest page SHALL say "Saved". Nothing SHALL move, and Done SHALL sleep for the first second.
#### Scenario: V10 Done with no rest
- **WHEN** they tap Done on a set with no rest after it, and the phone saves it
- **THEN** "Saved · Next set" stands over the numbers of the next set for 2 seconds, whole, bright and dim
#### Scenario: V11 a long name and a new exercise
- **WHEN** the next set is the first one of another exercise whose name needs two lines
- **THEN** the line says "Saved · New exercise" for 2 seconds in place of "Saved · Next set", and "New exercise" stands over the previous line as soon as that is gone; with a short name "New exercise" and "Saved · Next set" both show
#### Scenario: V12 "New exercise" on the dim screen
- **WHEN** the watch is dim and the next set is the first one of another exercise
- **THEN** "New exercise" is as bright as "Drop set"
#### Scenario: still works: Done with no rest
- **WHEN** a set is being saved, a tip, "Warm-up", "Drop set", "Previous workout …" or "Set reps first" belongs to the page, or "Rest over" shows
- **THEN** the words are those of before, the name, the boxes and Done do not move, a second tap in the first second logs nothing, and a set that was not saved never shows "Saved · Next set"

### Requirement: The buttons of the rest card can be told apart
On the watch's own rest card "Complete set" SHALL have a tick, "+15s" a plus and "Skip" a skip picture. The middle one SHALL have the words of the rest page.
#### Scenario: V13 a glance at the card
- **WHEN** a rest runs, alerts are allowed, and the member opens the rest card on the watch face
- **THEN** they see three different pictures, "Complete set", "+15s" and "Skip"
#### Scenario: still works: what the buttons of the rest card do
- **WHEN** they tap one of the three, or the next set has no numbers of its own
- **THEN** the set is ticked, 15 seconds come on top, or the rest ends, on both devices; a set with no numbers shows only "+15s" and "Skip"; the phone's own card still says "+15 s"

### Requirement: An empty box stays empty
When a set comes from the watch without a weight, and the watch got its numbers with the set, the phone SHALL save what the watch showed: no weight, or no help. The hint of now SHALL count only when the watch got no numbers. A card that says "no hint" counts as an empty box.
#### Scenario: V14 the first pull-up with no help
- **WHEN** the plan says no help (or no added weight), the watch shows an empty weight box, MettleUp has just started on the phone, and they tap Done on the watch
- **THEN** the set reaches the phone with the numbers that the watch showed at Done, and it is saved with no help, not with the 5 kg of the workout before
- **AND** the same with the app open, closed, or read up to 3 hours later
- **AND** the same when MettleUp opens on the phone while the watch still asks "How hard was it": only a weight that they type on the phone in that time fills the box
#### Scenario: still works: a weight that the watch showed
- **WHEN** a set comes with a weight, in kilos or pounds, from the watch or as "Complete set" from a card, or the member typed a weight on the phone's row, or a normal exercise has no weight anywhere
- **THEN** the saved number is that of before: the weight of the watch, the typed weight, or the row opens and asks for the weight

### Requirement: A number that they turned on the watch stays
A number that the member turned on the watch SHALL stay in its box until that set is done. A number that they did not touch SHALL follow the phone. A number that they type on the phone for the same set after that SHALL win in its box. When the phone changes between kilos and pounds, its own weight SHALL stand in the box: a number SHALL never be saved in another unit than the one it was turned in.
#### Scenario: V18 the phone app opens after the turn
- **WHEN** they turn the reps of the next set from 8 to 10 on the watch, and then open MettleUp on the phone, which sends 9 reps (first the hint of the workout before, a moment later the target)
- **THEN** the box still says 10, also after the second number, and Done saves 10 reps
- **AND** the same for the weight, in kilos and pounds, and when the plan of this set changes because they typed a number for another set
#### Scenario: V19 a number typed on the phone after the turn
- **WHEN** they turned the reps on the watch, and then type other reps for the same set on the phone
- **THEN** the watch shows the typed reps, and a weight that they turned on the watch stays
#### Scenario: V20 The phone changes from kilos to pounds while a weight was turned on the watch
- **WHEN** they turned the weight to 60 kg and the reps to 10 on the watch, and then change kilos to pounds on the phone before Done (or pounds to kilos)
- **THEN** the box shows the phone's weight in pounds, never "60 lb", the reps still say 10, and Done saves what the boxes show
- **AND** when they had already tapped Done, the set goes as 60 kg, and after "Not saved" the box shows the phone's weight in pounds
#### Scenario: still works: a number that they did not touch
- **WHEN** the phone sends another number for the set on the watch, and the member did not turn that box (also when they only tapped it), or a set was not saved and they tap OK, or the effort question stands there
- **THEN** a box that they did not touch shows the phone's number, "Not saved" gives their own numbers back, and the effort question changes no number that they turned

### Requirement: A rest and the phone link come back as they were
A running rest SHALL have its alarm and its card again after the watch restarts, MettleUp is updated, or Alarms & reminders is switched on. One empty answer about the phone SHALL change nothing; two in a row SHALL show "Phone not connected".
#### Scenario: V15 the watch restarts in a rest
- **WHEN** the watch restarts, or MettleUp is updated, 40 seconds before the end of a rest
- **THEN** the card is there again, once, and the watch buzzes at the end; for a rest that ended a minute before, nothing shows and nothing buzzes
#### Scenario: V16 one empty answer
- **WHEN** the watch looks for the phone and gets no answer one time
- **THEN** the page does not change; after the second empty answer "Phone not connected" shows, and the first answer with a phone takes it away at once
#### Scenario: still works: the link to the phone
- **WHEN** the phone is away, comes back, or has no MettleUp
- **THEN** "Phone not connected" comes about 3 seconds after the first empty answer, and "Get MettleUp on your phone" as before

States that do not apply: signed out, no gym, request pending, plan paused or expired (the watch app knows none of them; a member without MettleUp Plus is "locked", V4); second phone (all of this belongs to one watch).
