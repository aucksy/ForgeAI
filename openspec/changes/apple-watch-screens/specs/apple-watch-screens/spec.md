# Apple Watch screens

User states that do not apply, and why: no gym, unverified, verified, request pending, paused membership (the watch shows only the member's own workout, never gym
data); signed out shows as "nothing open". Every scenario runs in test builds only until step 4 switches the watch on. "He" = the member who trains.

## ADDED Requirements

### Requirement: Watch screens before this change (today)
Members with a Wear OS watch log sets on their watch. Members with an iPhone have no watch app. The iPhone has a rest alert and no countdown on the lock screen.

#### Scenario: still works: the Wear OS app
- WHEN this change is on main and a member uses a Wear OS watch
- THEN every screen, word and button of it is the same, and no file of the Wear OS app has changed

#### Scenario: still works: the iPhone app without a watch
- WHEN a normal iPhone build is made, or an iPhone has no Apple Watch
- THEN the build holds no watch app, and the app looks and works as before

#### Scenario: still works: the rest card and the rest alert on iPhone
- WHEN a rest is started, made longer, made shorter or ended on the phone
- THEN the rest bar in the app and the rest alert work as before

#### Scenario: still works: an older iPhone app
- WHEN the watch sends a rest button to an iPhone app that does not know that field
- THEN the phone reads the sets of the message as before and leaves its rest as it is

#### Scenario: still works: no lost and no double sets
- WHEN sets travel with lost, repeated and mixed-up messages, and the watch app ends at any point
- THEN each set reaches the phone one time, as in the link's own tests

#### Scenario: still works: the rows of a member with earlier numbers
- WHEN a member has numbers from earlier workouts for every set
- THEN each row shows the same numbers as before, and nothing is taken from the set above as long as each set is done as planned

#### Scenario: still works: a set as planned
- WHEN set 1 is planned with 60 kg × 8, he does 60 kg × 8 on the watch, and the phone is away
- THEN set 2 shows its own planned numbers and words, and Done saves them

#### Scenario: still works: an older app on one side
- WHEN only the iPhone app or only the watch app knows how a set follows the set above
- THEN each message is read, no set is lost, and the next set shows its planned numbers as before

#### Scenario: still works: the paired test of the link
- WHEN the watch app starts with the test argument of the link
- THEN the test page of the link runs as before

### Requirement: He picks the look on real pictures
The look SHALL be shown to Aakash as pictures of the real screens before any screen is joined to the phone.

#### Scenario: pictures need nothing else
- WHEN the picture job runs
- THEN it makes all pictures from one build in one Mac job of 40 minutes at most, with no phone, no link, no Apple account and no new App ID, and a red test of the link does not stop it

#### Scenario: the time gets short
- WHEN a simulator starts slowly, or the first watch does not start the app without an iPhone
- THEN the rest screens with options A and B on the 46 mm watch are made first, an iPhone is paired in the same run, and the report names each picture that is missing

#### Scenario: no wrong picture
- WHEN a screen has not said that it is ready, or its pictures still differ or stay empty after six tries
- THEN that picture is not kept, and the report names it as missing

#### Scenario: no text is cut
- WHEN the pictures of the 40 mm, 46 mm and 49 mm watch are checked
- THEN no text is cut, none overlaps another one, none touches Apple's clock or the edge, and a picture with two planted faults is reported

#### Scenario: he picks the look
- WHEN every find in the pictures is repaired or explained
- THEN he sees options A and B for the time, and part B starts only after his words stand in the Gate

#### Scenario: the pictures show the code that members get
- WHEN part B joins the screens to the link
- THEN the same page files are used, and new pictures differ from the approved ones only where this plan says so

### Requirement: A named set opens at its weight and reps
When the phone or the watch's own list names a set, the watch SHALL show its weight and reps boxes at once. There SHALL be no page with only the next numbers and an arrow.

#### Scenario: a set with weight and reps
- WHEN set 2 of 4 of Bench Press is next, with 20 kg and 15
- THEN he sees the exercise name, "Previous workout 20 kg × 15", 20 over "kg", 15 over "reps", and Done; no text says which set it is

#### Scenario: the next exercise after the final set
- WHEN the rest after the final set of an exercise is over, or there is no rest
- THEN the first set of the next exercise shows with "New exercise", its boxes and Done, and he can change both numbers at once

#### Scenario: a set with no numbers
- WHEN a new member opens a set with empty boxes
- THEN the boxes show "—", the line says "Set weight and reps first", "Set reps first" or "Set weight first", and Done is grey and does nothing

#### Scenario: an empty set takes the numbers of the set above
- GIVEN a new member has logged set 1 with 60 kg × 8 on the watch, and the phone is away
- WHEN set 2 of the same exercise opens and has no numbers of its own
- THEN the orange line of the rest says "Next: 60 kg × 8 ›", the boxes show 60 kg and 8, he can change both, and Done works; a warm-up takes nothing, a drop set takes only from a drop set right above it, and nothing is taken when he changed between kg and lb

#### Scenario: the next set follows the weight that was used
- GIVEN sets 1 and 2 are planned with 60 kg × 8, and the phone is away
- WHEN he does set 1 with 62.5 kg × 8 on the watch
- THEN the orange line of the rest says "Next: 62.5 kg × 8 ›", set 2 opens with 62.5 kg and 8, and Done saves 62.5 kg × 8
- AND the same counts for a lighter weight, more or fewer reps, a superset, reps only, pounds, two dumbbells and a second drop set, with the same numbers as on the Android watch

#### Scenario: a set with numbers of its own keeps them
- WHEN the set after it is a warm-up, a back-off set, a lighter step of a pyramid, a hold, a drop set with its own previous numbers, or has a number typed on the phone
- THEN it keeps its planned numbers, whatever was done before it

#### Scenario: a set that never counted changes nothing
- WHEN Done could not be written on the watch, or the phone answers that the set was not saved
- THEN the next set shows the numbers that the phone sent, not the ones of that set

#### Scenario: his own number for the next set stays
- GIVEN the phone is away, set 2 took 57.5 kg × 8 from set 1, and he turned the reps to 10
- WHEN the phone comes back and its own rule says 57.5 kg × 9 for set 2
- THEN the reps stay at 10, and a box that he did not change shows the phone's number

#### Scenario: his number stays when the phone comes back
- GIVEN the phone is away, set 2 took 60 kg × 8 from set 1, and he turned the weight to 62.5 kg
- WHEN the phone comes back and sends 60 kg × 8 for set 2
- THEN the box keeps 62.5 kg, and Done saves 62.5 kg × 8

#### Scenario: a hold with no time
- WHEN a hold or a distance set has no time and no distance yet
- THEN Done is grey and does nothing, and the watch says "Log this set on your phone"

#### Scenario: a hold with no time while the phone is away
- WHEN the phone is out of reach, the next set is a hold with no time, and two sets with boxes stand behind it
- THEN the watch shows the first of these two sets and Done saves it, and the hold stays open on the phone

#### Scenario: Done saves the set that he saw
- WHEN set 2 is ticked on the phone while the watch still shows set 2, and he taps Done in that moment
- THEN the watch hands over set 2 with the numbers of set 2, never set 3

#### Scenario: a late second tap
- WHEN he double-taps "Skip", an effort number or "OK", and the next set opens under his finger
- THEN no set is logged: Done does nothing in the first second after its set appeared

#### Scenario: a number changes under his finger
- WHEN the phone changes the weight, the reps or the unit of the set on the page, and he taps Done less than 1 second later
- THEN nothing is logged; his next tap saves the numbers that he sees

#### Scenario: Done with no rest after it
- WHEN rest is "Off", or the next set is a drop set, and he taps Done
- THEN the page of the next set shows "Saved" in the place of the "Previous workout" line for 2 seconds, then that line again, and the name, the boxes and Done do not move
- AND with the phone not near it says "Saved on your watch", and after "Not saved" it says neither

#### Scenario: warm-up, drop set, timed set, weight only, reps only
- WHEN one of these sets is next
- THEN the line under the name says "Warm-up" or "Drop set", a timed set with a time shows its goal with no box and Done logs it as the phone shows it, and the other two show their one box

#### Scenario: the phone changes a number
- WHEN he changed the reps on the watch and then types another weight for the same set on the phone
- THEN the weight box takes the phone's number and the reps box keeps his

#### Scenario: the words are the words of the Android watch
- WHEN a screen exists on both watches
- THEN it uses the same words, and no word is shortened

### Requirement: The crown
The crown SHALL follow the rules of the Wear OS app.

#### Scenario: nothing tapped
- WHEN he turns the crown with nothing tapped
- THEN the reps change, the box that had the orange line from the start; on a set with weight only the weight changes; on a timed set nothing changes

#### Scenario: a box is tapped
- WHEN he taps the weight and turns the crown
- THEN the weight changes in its own steps, the box has the orange line, the text says "Turn the crown", and it stays picked until Done, the other box or another set

#### Scenario: the first turn after waking
- WHEN he turns the crown in the first 700 ms after the screen woke
- THEN no number changes

#### Scenario: one click for each value
- WHEN a turn changes the shown number, or meets a limit
- THEN he feels one click for each new number, and none at the limit

### Requirement: The effort question
After Done on a set that asks for the effort, the watch SHALL ask "How hard was it?" for 4 seconds.

#### Scenario: he answers, skips or waits
- WHEN he taps 8, taps "Skip", or does nothing for 4 seconds
- THEN the set leaves with effort 8, or with no effort, and the rest shows

#### Scenario: a double tap on Done
- WHEN he double-taps Done on a set that asks for the effort
- THEN the question stays open: a tap in its first half second does nothing

#### Scenario: a double tap on an effort number
- WHEN he double-taps "8" and the rest page opens under his finger, with "−15s" at that place
- THEN the set leaves with effort 8, and the rest keeps its length on the watch and on the phone

#### Scenario: no effort question after a warm-up
- WHEN he taps Done on a warm-up set and "Track RPE" is on
- THEN no question shows, and the set leaves at once

#### Scenario: no effort question after a timed or distance set
- WHEN he taps Done on a set with no box on the watch (a plank) and "Track RPE" is on
- THEN no question shows, the set leaves at once, and he can rate it on the phone

#### Scenario: the wrist goes down during the effort question
- WHEN the watch app stops being active while the question is open
- THEN the question closes, and the set leaves at once with no effort

### Requirement: The rest screen
The rest screen SHALL show Apple's clock, the exercise name with clear space under the clock, the countdown with "−15s" and "+15s", the previous numbers, the orange line, the heart rate left and the steps right. It SHALL have no Skip button.

#### Scenario: a rest with all numbers
- WHEN a rest runs, and heart rate and steps are there
- THEN all parts show in the approved look, with the name and the previous numbers of the next set, and the edge line gets shorter with the time

#### Scenario: no heart rate and no steps before step 4
- WHEN the working screens run before Apple Health is added
- THEN the bottom of the rest screen is empty, and no number is made up

#### Scenario: the orange line ends the rest
- WHEN he taps "Next: 62.5 kg × 8 ›" after it was there for 1 second
- THEN the rest ends on the watch at once, the set opens at its boxes with no "Rest over" in between, and the phone's rest ends within 2 seconds

#### Scenario: the rest does not come back
- WHEN he ended the rest with the phone away, or an older message of the phone arrives 1 second after the tap, or he ended two rests one after another with the phone away
- THEN the rest screen does not open again, and a phone that comes back before the end of that rest ends its rest too

#### Scenario: a message on its way does not end the rest
- WHEN he taps Done and a message with no rest arrives before the phone has his set
- THEN the rest of that set goes on

#### Scenario: the next set has no numbers, or no set is left
- WHEN the next set has no numbers, or all sets are done
- THEN the line says "Next set ›" or "End rest ›", so a rest can always be ended

#### Scenario: -15s and +15s reach the phone
- WHEN he taps "+15s" two times and the message arrives two times
- THEN the watch shows 30 seconds more at once, and the phone's rest ends 30 seconds later, one time, within 2 seconds

#### Scenario: a rest button that arrives with its set
- WHEN he taps Done and then "+15s" with the phone away, and both reach the phone in one message
- THEN the phone ticks the set, starts its rest and makes it 15 seconds longer, one time

#### Scenario: +15s when the first end is already over on the phone
- WHEN he taps "+15s" with 1 second left, or he taps it with the phone away and the phone comes back after the first end of the rest
- THEN the rest runs to its new end on the watch and on the phone, and the phone alerts at the new end

#### Scenario: the same set on both sides
- WHEN he ticks a set on the phone, taps Done for the same set on the watch 5 seconds later, and then taps "+15s"
- THEN the set is saved one time, both sides count the same rest, and it is 15 seconds longer on both

#### Scenario: the iPhone app starts again during a rest
- WHEN iOS ended the iPhone app during a rest and the app starts again
- THEN the rest on the watch goes on to its end, and "+15s", "−15s" and the orange line still reach the phone

#### Scenario: -15s near the end
- WHEN he taps "−15s" two times with 5 seconds left
- THEN the rest ends 1 second later, and the watch app goes on

#### Scenario: the watch app ends during a rest
- WHEN the watch app ends or the watch restarts during a rest that he started on the watch, with the phone away
- THEN the same rest runs on at the next start, with his "+15s"

#### Scenario: a rest button for another rest
- WHEN the phone already has a newer rest
- THEN the button of the old rest changes nothing there

#### Scenario: Rest over
- WHEN the rest runs to its end by itself while the watch app is on the screen
- THEN "Rest over" shows for 5 seconds with the next set, and then the boxes open

### Requirement: The dim screen
With the wrist down the screen SHALL stay readable, with no orange fill, and our app SHALL draw at most one time a minute, and two times more: when a rest ends and 5 seconds after it.

#### Scenario: a dim rest
- WHEN the wrist goes down during a rest
- THEN the name, the countdown written by Apple, the previous numbers and the next line stay at their places in grey, with no buttons; on the set screen only a box that he tapped keeps a thin line

#### Scenario: a tap on the dim screen only wakes it
- WHEN he taps the place of Done or "+15s" on the dim screen
- THEN the screen wakes, and no set is logged and no rest changes

#### Scenario: Rest over on the dim screen
- WHEN a rest ends at 10:41:10 with the wrist down
- THEN "Rest over" shows at that moment, not at 10:42, in grey on black, never orange, and the set opens 5 seconds later

### Requirement: Start and end of a workout, and the phone away
Each screen SHALL have its moment, and the watch SHALL go on when the phone is away.

#### Scenario: start and end of a workout
- WHEN he starts a workout on the phone, and later finishes it, also in the middle of a rest
- THEN the watch shows the first set within 2 seconds when its app is open, then "Workout saved" for 4 seconds, then "Start a workout on your phone"

#### Scenario: the phone is away
- WHEN the phone is out of reach during a workout and he logs three sets
- THEN the boxes, Done, the effort and the rest go on, "Saved on your watch" shows for 2 seconds on the rest after each set, and no page says "Not saved"

#### Scenario: all sets are done
- WHEN no set is left, or the workout has no exercise yet
- THEN the watch says "All sets done. Tap Finish on your phone." or "Add an exercise on your phone."

#### Scenario: nothing open
- WHEN no workout is open, or he is signed out on the phone
- THEN the watch says "Start a workout on your phone" and what to open

#### Scenario: phone not connected
- WHEN the watch app never heard from the phone and cannot reach it
- THEN it says "Phone not connected" and "Keep your phone near you with Bluetooth on."

#### Scenario: the phone app is too old
- WHEN the phone answers that it cannot read the sets of this watch app
- THEN the watch says "Update your phone app" and "Your sets are safe on your watch. Update MettleUp on your iPhone to send them.", and the sets stay on the watch

#### Scenario: locked
- WHEN the phone says that he needs MettleUp Plus
- THEN the watch shows the phone's words and no set

### Requirement: A set that was not saved is never forgotten
A page about a set that the phone did not save, or saved in another way, SHALL stay with the numbers of the set until he taps OK.

#### Scenario: the workout is gone
- WHEN the phone answers that the workout is no longer there, or that it cannot read the set
- THEN the watch says so with "62.5 kg × 8", and the page stays until OK

#### Scenario: three sets of one deleted workout
- WHEN three sets wait and the phone answers that their workout is no longer there
- THEN one page says "3 sets not saved" with all three sets and their numbers, and one OK closes it

#### Scenario: he logs the set on the phone after all
- WHEN "Not saved" shows for a set and he logs that set on the phone
- THEN the page goes by itself; when the workout closes without that set, the page stays until OK

#### Scenario: the phone needs the weight
- WHEN the phone keeps a set because its weight is missing, and the set is still in the workout
- THEN the watch says "Weight needed" and "This set needs a weight. Add it on your phone.", and never that the set was removed

#### Scenario: the app ends while a notice waits
- WHEN the watch app ends or the watch restarts before he tapped OK
- THEN the same page with the same numbers shows at the next start

#### Scenario: the notice cannot be written
- WHEN the watch cannot write its file at the moment of the answer
- THEN the set stays in the outbox, and the phone's answer comes again

#### Scenario: Done cannot be written
- WHEN the watch cannot write the set at Done
- THEN it says "Not saved" and "Log this set on your phone" with the numbers, and never "Saved"
