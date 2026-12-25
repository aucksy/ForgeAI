# Spec: the first group of polish

States that do not apply to this change: a request that waits and a second phone. No rule about them changes, and no data moves.

## ADDED Requirements

### Requirement: The app answers each set tick at once
An open set SHALL show an empty box. A done set SHALL show a green box with a tick. The set is saved before any movement starts.

#### Scenario: she ticks a set
- **WHEN** a member taps the box of an open set with its numbers filled
- **THEN** the box is green in the first frame, green runs across the row within 240 ms, and the phone gives one firm buzz
- **AND** the rest timer starts at the same moment as before this change

#### Scenario: she ticks and unticks quickly
- **WHEN** she taps the box two times within 200 ms
- **THEN** the set is open, the row has no colour, and the saved state is open

#### Scenario: a number is missing
- **WHEN** she taps the box and the weight or the reps are missing
- **THEN** the box stays empty, the line of today says what is missing, and the phone gives the warning buzz

#### Scenario: touch vibration is off
- **WHEN** a member switched off touch vibration on her phone and she taps, ticks a set, leaves a number out or makes a record
- **THEN** the phone does not buzz, and each warning still has its words on the page, spoken by a screen reader

#### Scenario: the page opens with done sets
- **WHEN** a member opens a workout that has done sets, also after the app was killed
- **THEN** the rows are green without movement and without a buzz

### Requirement: Buttons and rows answer the finger
Each touch area of the workout page SHALL change its look within 100 ms after the finger goes down. A scroll SHALL never buzz.

#### Scenario: she presses a row and scrolls
- **WHEN** a finger goes down on a row and moves within 60 ms
- **THEN** the row does not flash and the phone does not buzz

### Requirement: The rest bar is easy to read and runs smoothly
The clock SHALL be 24 high with digits of equal width, and the line under it SHALL take one row at 360 wide and font 1.3.

#### Scenario: a rest runs with "In use" on
- **WHEN** a rest runs and "In use" opens after each set
- **THEN** the line says "In use: on", and a screen reader says "In use opens after each set"

#### Scenario: a rest runs with "In use" off
- **WHEN** a rest runs and "In use" does not open by itself
- **THEN** the line says the tap words of before this change

#### Scenario: she adds time or skips
- **WHEN** she taps +15, −15 or Skip while the bar still moves
- **THEN** the tap works at once and the colour goes to the true place

#### Scenario: the app comes back to the front
- **WHEN** the app was in the background for part of the rest
- **THEN** the clock and the colour show the time that is really left

### Requirement: The join buttons are always in view
"Join and verify with WhatsApp" SHALL stay at the bottom of the join page on both phones, on the welcome and on the page that a gym's QR code opens. "Verify later" SHALL stay under it, except while the keyboard is open and less than 200 of height is left for the form.

#### Scenario: a new member opens the join page
- **WHEN** an unverified new member opens the page at 360 wide and font 1.3
- **THEN** both buttons are in view without a scroll, and the last line of the form can be scrolled above them

#### Scenario: the owner's phone settings
- **WHEN** the page is open with a large display size and font 1.3, and she scrolls to its end
- **THEN** "Not your gym? Other ways to start" is whole above the buttons, and "Verify later" is whole above the bottom bar of the phone

#### Scenario: the keyboard is open
- **WHEN** she types in the last name box or in the phone box, on either of the two pages, on Android or on an iPhone
- **THEN** the box and the join button are both above the keyboard

#### Scenario: a small phone with the keyboard open
- **WHEN** the keyboard is open, no error shows, and less than 200 of height is left above the buttons
- **THEN** "Verify later" is hidden, the join button and the sharing line stay, and "Verify later" is back when the keyboard closes

#### Scenario: a verified member joins another gym
- **WHEN** a verified member opens the page
- **THEN** the one button that applies to her is at the bottom

#### Scenario: the page has no gym to show yet
- **WHEN** the gym is still loading, was not found, or the phone is offline
- **THEN** the page shows the words and buttons of before this change, and no join button

### Requirement: The sharing switches stay in view before the join button
The button block SHALL hold one line that says which additional benefits are on, with "Change".

#### Scenario: all benefits are on
- **WHEN** she opens the page and has not touched the switches
- **THEN** the line above the join button says "Trainer coaching, live gym crowd and gym news are on." with "Change" beside it, without a scroll

#### Scenario: she switches one off
- **WHEN** she switches off the live gym crowd
- **THEN** the line says "Trainer coaching and gym news are on."

#### Scenario: she switches all off
- **WHEN** the switch "Additional benefits" is off
- **THEN** the line says "Additional benefits are off." and the block keeps its place

#### Scenario: she taps Change
- **WHEN** she taps "Change"
- **THEN** the keyboard closes, the page scrolls to the card "Additional benefits", and no switch has changed

### Requirement: A mistake on the join page is shown where it is
The page SHALL scroll to the box that needs her, and nothing SHALL be sent.

#### Scenario: the phone number is wrong
- **WHEN** she types 5 digits and taps the join button
- **THEN** the message T2 shows directly under the phone box, the box has a red border and the cursor, "Verify later" is in view also with the keyboard open, and nothing is sent

#### Scenario: the 18+ box is not ticked
- **WHEN** the page asks for the 18+ tick, the box is not in view, and she taps the join button
- **THEN** the page scrolls until the box is in view, the words of before this change stand at the button, and nothing is sent

#### Scenario: the internet comes back
- **WHEN** "No internet. Connect and try again." stands at the join button and the phone has internet again
- **THEN** the line goes away by itself within 2 seconds, what she typed stays, and no join starts without a tap

#### Scenario: another problem stands at the button
- **WHEN** the words at the join button name another problem and the internet goes and comes back
- **THEN** those words stay until her next tap

### Requirement: The first page says what she gets
The first page SHALL show the three lines of T3 and the Google G in its four colours.

#### Scenario: a signed-out member opens the app
- **WHEN** a member without an account opens the app at 360 wide and font 1.3
- **THEN** the lines and all sign-in buttons are in view

#### Scenario: the gym has no trainer workouts
- **WHEN** the gym does not have the trainer feature
- **THEN** the line about the trainer does not show

### Requirement: A check-in is clear from two metres
After a check-in the page SHALL show a green tick circle of 96, "You're checked in", the time with the gym, "Have a good workout" with her name, and the count of days this month when the gym has just answered with it.

#### Scenario: a member with an active plan checks in
- **WHEN** the server says yes
- **THEN** the tick jumps in within 400 ms, and the phone gives one success buzz
- **AND** the page says "12:14 pm at" with the gym, and "Have a good workout," with her name

#### Scenario: the visit has no time
- **WHEN** the gym answers without a time
- **THEN** the line under "You're checked in" shows only the name of the gym

#### Scenario: the count of days
- **WHEN** the gym answers within 2 seconds after the check-in with 3 days in the same month
- **THEN** the final line says "3 days at the gym this month." and nothing above it moves

#### Scenario: she checks in from another card
- **WHEN** she taps "Check in" on the card with the phone number, on "not on the list" or after a try that failed
- **THEN** that card stays until the gym answers, and a second tap does nothing

#### Scenario: a screen reader is on
- **WHEN** she taps "Check in" with a screen reader on
- **THEN** she hears "Checking you in…", the slow line when it shows, and "You're checked in" with the time and the gym, each one time

#### Scenario: the plan is not active
- **WHEN** the visit is recorded and no plan covers this day
- **THEN** the tick shows without a ring, the box "Your gym membership is not active today. Please see the desk." is directly under the time, and the phone gives the warning buzz

#### Scenario: she was already checked in
- **WHEN** she opens the check-in again on the same day
- **THEN** the tick shows without movement and without a buzz

#### Scenario: the internet is slow
- **WHEN** the gym does not answer within 4 seconds
- **THEN** the button says "Checking you in…" and the slow line shows under it
- **AND** at the time limit of today the message of today shows with "Try again"

#### Scenario: the count is not there
- **WHEN** the count did not arrive within 2 seconds, is 0, is of another month, or the read failed
- **THEN** the line does not show, no older count shows in its place, and nothing waits for it

### Requirement: The finish page starts with the good news
A new record SHALL be the bold line of the kg card. The big total stays the largest number.

#### Scenario: one record
- **WHEN** a member finishes a workout with one lift that beat its best
- **THEN** the bold line says "New record:" with the exercise and the value in the words that the app uses for that record, and the total of the previous workout is a plain line

#### Scenario: one lift with more than one record
- **WHEN** one lift has a new heaviest weight and a new estimated 1-rep max
- **THEN** the bold line shows the heaviest weight

#### Scenario: a record without a kg card
- **WHEN** she finishes a run with a new longest distance
- **THEN** there is no bold record line, and the small line says "1 lift beat its best"

#### Scenario: a first workout
- **WHEN** she finishes her first own workout, also after the demo
- **THEN** no record line shows at any moment

#### Scenario: three records
- **WHEN** three lifts beat their best
- **THEN** the bold line says "3 lifts beat their best."

#### Scenario: she taps during the count
- **WHEN** the number still counts and she touches the page
- **THEN** the final number shows, and Done and Back work from the first frame

#### Scenario: she has a weekly goal
- **WHEN** a member with a goal of 3 finishes the second workout day of the week
- **THEN** the page says "This week: 2 of 3 workouts", the same as the Workout tab

#### Scenario: the goal comes from her plan
- **WHEN** she has no goal of her own and her plan has 3 workouts a week
- **THEN** the line counts against 3, the same as the Workout tab

#### Scenario: more than the goal
- **WHEN** she finishes the fourth workout day with a goal of 3
- **THEN** the page says "Weekly goal done: 4 workouts this week"

#### Scenario: a workout over midnight
- **WHEN** she starts on Sunday at 23:30 and finishes on Monday at 00:20
- **THEN** the line counts the week that ends on that Sunday

#### Scenario: two workouts on one day
- **WHEN** another workout was finished earlier on the same day
- **THEN** the line about the week does not show

### Requirement: A record is short and loud
The confetti SHALL take 900 ms with 20 pieces and SHALL never block a tap.

#### Scenario: she ticks the next set during the confetti
- **WHEN** a record card shows and she taps the next box
- **THEN** the set is done at once and the card stays 6.2 seconds in all

#### Scenario: the tick that makes a record
- **WHEN** one tap finishes a set, beats the previous total and makes a record
- **THEN** the phone gives one success buzz only

### Requirement: The target box shows what the set changed
The bar SHALL move to its new place within 380 ms, and the green words SHALL come up one time.

#### Scenario: she beats the previous total
- **WHEN** a tick takes the total over the previous one
- **THEN** the words are green at once, the tick jumps in, and the only buzz is the one of the tick

### Requirement: The safe button is first
When a workout is open, "Resume workout" SHALL be first and orange, and the delete button second.

#### Scenario: a workout with 2 done sets is open
- **WHEN** she starts another workout from any of the places that ask, and ticked warm-ups count too
- **THEN** the sheet says "You have a workout open with 2 done sets." and the second button says "Discard 2 sets and" with the action

#### Scenario: a workout without done sets is open
- **WHEN** no set is done and she typed nothing
- **THEN** the text has no number and the button says "Discard and start new" or "Discard it and" with the action

#### Scenario: only typed numbers
- **WHEN** no set is done and she typed a weight or reps
- **THEN** the text says "If you discard it, your typed numbers will be deleted."

#### Scenario: a past workout is being logged
- **WHEN** she types in a past workout with 2 done sets and starts another one
- **THEN** the sheet says "You are logging a past workout" and "It is not saved yet. Resume it, or discard it and go on. Discarding deletes its 2 sets.", and "Resume logging" is first

### Requirement: A break is not held against her
History and Profile SHALL not show a streak of zero after a first workout, and the Workout tab SHALL greet a member after a long break.

#### Scenario: the streak is broken
- **WHEN** a member with 48 workouts has no week in a row
- **THEN** the first card of History says "Workouts", 48, "in total", and Profile shows Workouts and Records without a Streak number

#### Scenario: a long time without a workout
- **WHEN** the previous workout was more than 7 days before
- **THEN** the second card says "Previous workout" and its date, with the year when it is not this year

#### Scenario: she comes back after 14 days
- **WHEN** a member without a plan from a trainer opens the Workout tab
- **THEN** the line T15 shows above the next workout until she finishes one, and it never says how many days she was away

#### Scenario: the warm line never comes in late
- **WHEN** the date of her previous workout is not in the first view of the Workout tab
- **THEN** the line does not show in that visit, and Start stays at its place

### Requirement: The week that runs does not look bad
The workout chart on Profile SHALL start at zero and draw the period that still runs as a dashed line with an open dot.

#### Scenario: a week that is not finished
- **WHEN** she opens Profile on a Wednesday
- **THEN** the final part is dashed and the words say "This week so far:" with the value and its unit, for example "49,800 kg"

#### Scenario: she picks an older point
- **WHEN** she taps an older point of the chart
- **THEN** "This week so far" is hidden and the chart does not move

#### Scenario: a Monday without a workout
- **WHEN** the week has no workout yet
- **THEN** no "so far" line shows and the line of the chart does not fall to zero

### Requirement: Pages, cursor and switch look like the phone
Pages SHALL use the page change of the phone. On Android the cursor SHALL have the colour of the look, and each switch SHALL be 52 wide and 32 high.

#### Scenario: a page on the iPhone
- **WHEN** she opens a page on an iPhone and pulls from the left edge
- **THEN** the page came in from the right and goes back with the finger

#### Scenario: an open workout on the iPhone
- **WHEN** she pulls from the left edge in an open workout
- **THEN** the workout stays open

#### Scenario: Restore finds nothing
- **WHEN** she taps "Restore purchases" and Apple finds no plan
- **THEN** the title and the text of T12 show without a cut at the largest text size that we test

### Requirement: The gym logo opens once a day
The gym logo SHALL show in full one time a day, and never over an open workout.

#### Scenario: the second start on one day
- **WHEN** a gym member starts the app again on the same day
- **THEN** the logo fades out within 160 ms after the app is ready

#### Scenario: a workout is being opened again
- **WHEN** the app was closed with a workout open, and it starts again and is still reading that workout
- **THEN** no logo shows over it, and the logo can still show in full later that day

### Requirement: Waits are quiet and honest
Loading shapes SHALL be visible in the light look. Without internet the gym pages SHALL say that the workouts are saved. An import SHALL show its true count.

#### Scenario: the light look loads
- **WHEN** a page loads in the light look
- **THEN** the shapes differ from the card behind them

#### Scenario: the internet goes and comes back
- **WHEN** the phone has no internet for 2 seconds on the Gym tab
- **THEN** the grey line T17 shows, and after the internet is back it goes and the page loads by itself
- **AND** this counts as a new visit, so the cards that waited may come in

#### Scenario: the reload fails
- **WHEN** the internet is back and the load by itself fails
- **THEN** the failure words of before this change show with "Try again"

#### Scenario: Wi-Fi without internet
- **WHEN** the phone is connected but no answer comes
- **THEN** the failure words of before this change stay with "Try again" until a load works, and T17 does not show

#### Scenario: gym messages without internet
- **WHEN** she opens the gym messages without internet and has messages on the phone
- **THEN** the line says "No internet. These are your earlier messages."

#### Scenario: an import of 512 workouts
- **WHEN** the import runs
- **THEN** the page says "140 of 512 workouts" with the true number, and at the end "All 512 workouts are here." with the date of the first workout in the file

#### Scenario: an import that leaves some out
- **WHEN** 14 of the 512 workouts have no sets
- **THEN** the page says "498 of 512 workouts are here. The others have no sets in the file." and never "All"

#### Scenario: an import of one workout
- **WHEN** the file has one workout
- **THEN** the page says "Your workout is here." with its date

### Requirement: Less motion shows the end at once
With "less motion" on, each part of this change SHALL show its final picture in the first frame and keep its buzz.

#### Scenario: less motion is on
- **WHEN** she ticks a set, finishes a workout and checks in with "less motion" on
- **THEN** nothing moves, no confetti falls, and the words and colours are the same as without it

### Requirement: Everything around it stays
The neighbours of the changed parts SHALL work as before.

#### Scenario: still works: a tick from the watch
- **WHEN** the watch ticks a set
- **THEN** the phone shows it green and the watch shows the next set within 2 seconds

#### Scenario: still works: the end of the rest
- **WHEN** a rest ends with the app open, in the background or killed
- **THEN** the bell, the buzz and the card on the lock screen come at the same time as before

#### Scenario: still works: discard an open workout
- **WHEN** she taps the second button
- **THEN** the open workout is deleted and the new one opens, as before

#### Scenario: still works: the monthly report
- **WHEN** she opens the monthly report
- **THEN** its words about lifts that beat their best are as before

#### Scenario: still works: finish without a record
- **WHEN** a workout has no record
- **THEN** the bold line is the one of before, for example "Lighter than previous. Every workout counts."

#### Scenario: still works: check-in from the poster
- **WHEN** she scans the poster at the door
- **THEN** the check-in opens and the panel shows the visit as before

#### Scenario: still works: a living streak
- **WHEN** her streak is 6 weeks
- **THEN** the card says "Streak", 6 weeks, "in a row"

#### Scenario: still works: the body weight chart
- **WHEN** she opens body weight
- **THEN** its scale does not start at zero and no line is dashed

#### Scenario: still works: sign in
- **WHEN** she taps a sign-in button on the first page
- **THEN** the sign-in opens as before

#### Scenario: still works: the welcome after a join
- **WHEN** a member has just joined a gym
- **THEN** the welcome of the gym shows in full, also when the logo was already shown on that day

#### Scenario: still works: the buzz on the iPhone
- **WHEN** she taps, ticks a set or gets a warning on an iPhone
- **THEN** the buzz is the same as before

#### Scenario: still works: the effort sheet
- **WHEN** she picks an effort for an open set in the sheet
- **THEN** the set is done and its box makes the larger jump of before, one time

#### Scenario: still works: the In use page
- **WHEN** she ticks a set on the "In use" page
- **THEN** the set is done and the row behind it is green

#### Scenario: still works: the lock screen card
- **WHEN** a rest runs and the phone is locked
- **THEN** the card shows the same time as the bar and its buttons work as before

#### Scenario: still works: the rest on the watch
- **WHEN** she adds 15 seconds on the phone
- **THEN** the watch shows the new time within 2 seconds

#### Scenario: still works: log a past workout from the calendar
- **WHEN** a workout is open and she logs a past one from History
- **THEN** "Resume workout" opens the open one, and the second button goes on to the past one

#### Scenario: still works: an edit of a saved workout is open
- **WHEN** she starts a workout while an edit of a saved workout is open
- **THEN** the sheet says that the saved workout stays as it was, and "Resume editing" opens the edit

#### Scenario: still works: start from the exercises she picked
- **WHEN** a workout is open, she picks exercises and taps "Start workout"
- **THEN** "Resume workout" opens the open one, and nothing in it has changed

#### Scenario: still works: a record from the watch
- **WHEN** the watch ticks a set that is a record
- **THEN** the phone shows the record card one time, as before

#### Scenario: still works: the goal line on the Workout tab
- **WHEN** she opens the Workout tab after a workout
- **THEN** its line "This week: 2 of 3 workouts" is as before

#### Scenario: still works: the check-in page of another day
- **WHEN** the page was left open and it is the next day
- **THEN** it goes back to "Check in", as before

#### Scenario: still works: check-in after a declined request
- **WHEN** the gym declined her request to join and she taps "Check in"
- **THEN** the kind words of before show

#### Scenario: still works: the plan card on the Gym tab
- **WHEN** she opens the Gym tab after a check-in
- **THEN** her plan and the days this month show as before

#### Scenario: still works: the shop list without internet
- **WHEN** she opens the shop list without internet
- **THEN** the kept list shows with its age, as before

#### Scenario: still works: the bag without internet
- **WHEN** she opens the bag without internet
- **THEN** her things are in it and its words are as before

#### Scenario: still works: the bell on the Gym tab
- **WHEN** a new gym message came and she opens the Gym tab
- **THEN** the bell shows its count as before

#### Scenario: still works: a warning on another page
- **WHEN** an import, a backup or a sign-in fails
- **THEN** its words show as before, with the warning buzz when touch vibration is on

#### Scenario: still works: start a routine
- **WHEN** a workout is open and she taps "Start routine"
- **THEN** the sheet comes one time, also after two quick taps

#### Scenario: still works: the Progress tab
- **WHEN** she opens the Progress tab after a record
- **THEN** the count of lifts is the same as before

#### Scenario: still works: the share picture
- **WHEN** she shares a workout with a record
- **THEN** the picture has the same numbers and words as before

#### Scenario: still works: check-in at a gate on the iPhone
- **WHEN** a member scans the gate code with an iPhone
- **THEN** the check-in opens and the gate opens as before

#### Scenario: still works: the Plus page
- **WHEN** she opens the MettleUp Plus page
- **THEN** its words are as before, apart from T12 on the iPhone

#### Scenario: still works: the strength chart
- **WHEN** she opens the chart of one lift
- **THEN** its scale, its dots and its target line are as before

#### Scenario: still works: cancel a sign-in
- **WHEN** she cancels the Google sheet
- **THEN** she is back on the first page and each button works

#### Scenario: still works: join from an invite link
- **WHEN** a verified member opens an invite link
- **THEN** the form fills as before and the join button is in view

#### Scenario: still works: a number that is verified already
- **WHEN** she verified her number a moment ago and opens the join page
- **THEN** her number is in the box, the button says "Join" with the name of the gym, and no WhatsApp opens

#### Scenario: still works: welcome back on a new phone
- **WHEN** a member signs in on a new phone and no gym code came back
- **THEN** the page "Welcome back" shows her name, "Verify with WhatsApp" and "Verify later", and no line "Not your gym?"

#### Scenario: still works: the page waits for WhatsApp
- **WHEN** she taps the join button and WhatsApp opens
- **THEN** the button says "Opening WhatsApp…" and keeps its height, and a second tap does nothing

#### Scenario: still works: verify later
- **WHEN** she taps "Verify later"
- **THEN** she does not join, and the Gym tab remembers the gym and the name that she typed

#### Scenario: still works: the join page without internet
- **WHEN** the phone goes offline on the join page and comes back
- **THEN** "You're offline" shows, then the form comes back by itself with what she typed

#### Scenario: still works: the video row on the join page
- **WHEN** a member who is not verified scrolls to the end of the form
- **THEN** the video about joining is the last thing there, and a verified member does not see it

#### Scenario: still works: the phone sign-in on the welcome
- **WHEN** she types her number on the phone sign-in
- **THEN** the page scrolls, and its box and button stay above the keyboard as before

#### Scenario: still works: typing a gym code on the welcome
- **WHEN** she types a gym code on the page "Join your gym" of the welcome
- **THEN** the join page of that gym opens as before

#### Scenario: still works: the setup steps of the welcome
- **WHEN** she goes through the setup steps
- **THEN** each step scrolls, and "Start training" opens the app as before

#### Scenario: still works: verify with WhatsApp
- **WHEN** she comes back from WhatsApp while the app starts again
- **THEN** the answer about her number shows after the opening, as before

#### Scenario: still works: the offer of the gym icon
- **WHEN** the offer waits for the opening
- **THEN** it comes at the same moment as before
