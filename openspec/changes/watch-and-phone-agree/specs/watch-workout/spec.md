## ADDED Requirements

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
