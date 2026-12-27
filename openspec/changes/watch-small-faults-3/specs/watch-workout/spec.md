## ADDED Requirements

### Requirement: "Not now" is not for ever
With no workout open, the page "Start a workout on your phone" SHALL show at most one quiet button for a thing that is off on the watch and whose first question is answered. The order SHALL be: rest alerts ("Turn on rest alerts"), heart rate ("Turn on heart rate"), Alarms & reminders ("Get alerts on time"), steps ("Turn on steps"). A tap SHALL open the same question again, or the watch's settings when Android does not ask any more. The button SHALL never show in a workout, on another page or beside a first question, and no question SHALL open by itself because of it. After "Not now" on a page that the button opened, the button for heart rate or steps SHALL rest for 30 days; the button for rest alerts SHALL be back at the next opening.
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
- **THEN** the first set shows at once, a tap in the first half second logs nothing (whatever page of MettleUp stood there before), nothing is saved as answered, and in the workout there is no button and no question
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
