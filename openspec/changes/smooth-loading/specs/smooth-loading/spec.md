# smooth-loading

## ADDED Requirements

### Requirement: A page shows its first view in one step
A main page SHALL read all parts of its first view together and SHALL draw them in one update. It SHALL wait at most 800 ms for data on the phone and then show what it has. A failed read SHALL count as answered. A part with a place of its own that has not answered SHALL hold a grey place, and SHALL count as failed after 3 seconds. Once shown, a page SHALL never hide again.

#### Scenario: Member with about 500 workouts opens the app
- **WHEN** a member with about 500 workouts, routines and no open workout starts the app
- **THEN** the Workout tab comes in as one step, and Start does not move after that

#### Scenario: New member with no data
- **WHEN** a member with no workout and no routine opens the Workout tab
- **THEN** "Train by body part", "Routines", "New routine", "Find a plan" and the line "No routines yet. Make your own, or explore ready programs." come in as one step

#### Scenario: The answers come in any order
- **WHEN** the reads of the first view answer in any order
- **THEN** the page is drawn once and looks the same at the end

#### Scenario: Weak phone
- **WHEN** a read needs more than 800 ms
- **THEN** the page shows what it has after 800 ms, each part drawn can be tapped, and a grey place stays where Up next, "Train by body part" or the routines will come

#### Scenario: The way to train never stays away
- **WHEN** a new member with no routine opens the tab and the phone does not answer how he starts his workouts
- **THEN** a grey place shows, and after 3 seconds at the latest "Train by body part" with "Empty workout" stands there

#### Scenario: Save as routine, finished after the app was closed
- **WHEN** a member chose to save her workout as a routine, the phone closed the app, and she opens it again
- **THEN** the new routine is made once and shows in the list in the same visit

#### Scenario: A routine is dragged to a new place
- **WHEN** a member drags a routine or a folder to a new place
- **THEN** it stays there at once, and does not jump back while it is saved

#### Scenario: A read fails
- **WHEN** the routines cannot be read, also after the repeats
- **THEN** the tab shows its other parts, and "Couldn't load your routines" with "Try again" in the place of the routines

#### Scenario: No internet
- **WHEN** the phone has no internet at the start
- **THEN** the Workout tab shows the same first view, in the same time

#### Scenario: Reduced motion
- **WHEN** the member has turned motion down on the phone
- **THEN** no page and no card fades or slides

### Requirement: An open workout comes first
After a restart in the middle of a workout, the Workout tab SHALL show "Resume workout" as soon as the saved workout is read, and SHALL never show "Start" in its place. While the saved workout is not read yet, the place SHALL show neither. "Your earlier workout is saved" SHALL show only when the phone knows that a workout is kept.

#### Scenario: The app was closed in the middle of a workout
- **WHEN** a member had a workout open, the phone closed the app, and he opens it again
- **THEN** the first picture of the tab has "Workout in progress" and "Resume workout", and "Start" does not show there before it

#### Scenario: Resume is tapped at once
- **WHEN** he taps "Resume workout" while the targets of the workout are still being read
- **THEN** the button reacts at once and the workout opens within half a second

#### Scenario: Sets ticked while the app was closed
- **WHEN** she ticked 2 sets on the notification card or the watch while the app was closed, and opens the app
- **THEN** the card on the Workout tab shows no number of sets until these 2 are in, and in the workout each of them has the numbers that the card or the watch showed

#### Scenario: Discard is tapped at once
- **WHEN** he taps "Discard workout" and says yes while the workout is still being read
- **THEN** both buttons are off and "Resume workout" shows that it works, the workout is thrown away once within half a second, no notification card comes for it, and the tab shows the normal Up next

#### Scenario: The saved workout is broken
- **WHEN** the saved workout cannot be understood
- **THEN** the tab shows the normal Up next, and Start works

#### Scenario: The saved workout is slow to read
- **WHEN** the saved workout is not read after 3 seconds, and nobody knows yet whether there is one
- **THEN** its place stays grey, without "Start" and without the words "Your earlier workout is saved"

#### Scenario: The saved workout could not be read
- **WHEN** all three tries to read the saved workout failed
- **THEN** "Your earlier workout is saved" shows with "Try again", as today

#### Scenario: No open workout
- **WHEN** no workout is open
- **THEN** Start works as soon as it is seen

### Requirement: A reopened workout never saves a wrong number
After "Resume workout", a set SHALL show no suggested number, and a set with an empty box SHALL not be ticked, until the suggested numbers have answered or failed. No answer after 10 seconds SHALL count as failed. A number that shows SHALL not change by itself after that.

#### Scenario: A quick tick after Resume
- **WHEN** the suggested weight is still being worked out and she taps the tick of a set she did not type in
- **THEN** the set stays open, the row says "Add the weight first" or "Add reps first" as today for an empty box, and nothing is saved

#### Scenario: Typed numbers
- **WHEN** she types the weight and the reps in that moment and taps the tick
- **THEN** exactly these numbers are saved

#### Scenario: Only the reps are typed on a move with extra weight
- **WHEN** she types only the reps of a weighted pull-up in that moment and taps the tick
- **THEN** the set stays open and asks for the weight; it is not saved with 0

#### Scenario: The suggested numbers arrive
- **WHEN** they are ready
- **THEN** they show in the open boxes, sets she typed or ticked stay as they are, and the rows of a card whose goal box has no tip stay in their place

#### Scenario: The suggested numbers cannot be read
- **WHEN** they fail or do not answer within 10 seconds
- **THEN** the open boxes show the numbers of the previous workout, as today without a suggestion, and do not change any more

#### Scenario: Done on the notification card or the watch in that moment
- **WHEN** she taps Done there while the numbers are still read
- **THEN** the phone keeps the tap and ticks the set when the numbers are there, once, with the numbers that the card or the watch showed

#### Scenario: Suggestions are off
- **WHEN** "Suggest my next weight and reps" is off, or her plan has no suggestions
- **THEN** the numbers of her previous workout show, without waiting for a suggestion

### Requirement: Nothing moves above what the member reads
After the first view, a card that comes late SHALL wait for the next visit to the page. Coming back to the tab SHALL count as a visit; coming back to the app SHALL count as a visit after 60 seconds or more. A card that is ready within the first picture of a visit SHALL show in that visit. A new number or text of a card on screen SHALL change in its place. The answer to a tap, a stopped backup, a verified membership, "added you as a member", a failed save, an error, a fee to pay and "Renew my plan" SHALL show at once.

#### Scenario: A late notice
- **WHEN** "What's new" is ready 2 seconds after the tab is shown
- **THEN** Start stays where it is, and "What's new" shows at the next visit to the tab

#### Scenario: A short way out is no visit
- **WHEN** a member opens the share sheet, a picker or a permission box and is back within 60 seconds
- **THEN** no card comes in and no card goes

#### Scenario: Back after a minute
- **WHEN** a member comes back to the app after 60 seconds or more and "What's new" was late before
- **THEN** it is part of the first picture of this visit, not of the one after it

#### Scenario: A gym added the member
- **WHEN** the desk adds a member's number and she opens the app
- **THEN** "Iron Gym added you as a member." with Join shows as soon as the phone knows it, in the same visit

#### Scenario: The muscle tip
- **WHEN** a member opens the app, trains and closes it, and the tip was slow to work out
- **THEN** the tip shows in the first picture of the next start, while her routines are the same

#### Scenario: The tip belongs to its routine
- **WHEN** a tip is on screen and she follows another plan
- **THEN** the tip goes at once, and "Add" never changes a routine she does not see

#### Scenario: A more important notice comes later
- **WHEN** the watch card is on screen and "Your plan ends" becomes ready
- **THEN** the watch card stays until it is closed or the member leaves the tab

#### Scenario: A notice is closed
- **WHEN** the member closes the notice on screen
- **THEN** it goes at once, and no other notice takes its place in the same visit

#### Scenario: The backup stopped
- **WHEN** the phone finds that the backup stopped
- **THEN** its card shows at once

#### Scenario: The gym set a workout of the day
- **WHEN** the phone already knows the gym's workout of this day
- **THEN** its card is part of the first view, also with no internet, and "Start this workout" works

#### Scenario: The kept workout belongs to one member
- **WHEN** the member of this phone changes, leaves the gym or erases the data
- **THEN** the kept workout goes, and the tab asks the gym for the new member

#### Scenario: The gym's workout comes late
- **WHEN** a new workout of the day arrives after the tab is shown
- **THEN** nothing moves, and the card shows at the next visit to the tab

#### Scenario: Return to a page
- **WHEN** a member comes back to a page he has seen
- **THEN** its content is there at once and changes in one step at most, without a grey or empty moment

### Requirement: One entrance for each page
Cards, headers, sections and charts SHALL have no entrance of their own. Only the page itself SHALL come in. Things that answer an act of the member, such as "Undo" and the record note, SHALL keep theirs.

#### Scenario: A page with many cards
- **WHEN** a member opens Charts or an exercise page
- **THEN** no card, header or chart slides in after the page

#### Scenario: Undo keeps its entrance
- **WHEN** a member adds an exercise from the muscle tip
- **THEN** the line with "Undo" comes in as today

### Requirement: The logo stays until there is a page
The start logo SHALL leave when a page can be drawn, and SHALL always leave after a fixed limit: 9 seconds after start-up is ready, and 15 seconds after the app is opened when start-up gives no answer. A gym's own opening SHALL not take longer than before. A check-in poster, a join link and a tap on a notification SHALL get no extra logo time.

#### Scenario: A normal start
- **WHEN** a member who is set up opens the app
- **THEN** the logo gives way to the full Workout tab, with no empty page between them

#### Scenario: The tab is slow
- **WHEN** the Workout tab is not ready 0.8 seconds after the app is up
- **THEN** the logo leaves and the tab shows what it has

#### Scenario: A check at the start hangs
- **WHEN** the question about the sign-in does not answer
- **THEN** the app opens after the present limits, and the logo leaves at the latest 9 seconds after start-up is ready

#### Scenario: Start-up itself hangs
- **WHEN** the phone has not opened the member's data 15 seconds after the start
- **THEN** the logo leaves and a plain page says "MettleUp is still starting" with "Try again"; her data is not touched, and the app opens by itself when the data answers

#### Scenario: A start from a notification
- **WHEN** a member taps a notification or the rest card while the app is closed
- **THEN** the logo leaves as early as before, and the page of the notification opens

### Requirement: The Gym tab opens from the phone
The Gym tab SHALL show the kept plan, hours, diet and offer at once and refresh them in their places. It SHALL wait at most 1.5 seconds. Its parts SHALL come together. It SHALL show one loading line at most.

#### Scenario: Gym member with a slow line
- **WHEN** a gym member with a kept plan opens the Gym tab on a slow line
- **THEN** his plan and "Check in" show together within 1.5 seconds, the fresh plan replaces the kept one in its place, and "Check in" does not move

#### Scenario: Gym member without internet
- **WHEN** the phone has no internet
- **THEN** the kept plan shows, the line "No internet. As of …" comes into its kept place when the gym cannot be reached, and "Check in" can be tapped and does not move

#### Scenario: Nothing kept and a weak signal
- **WHEN** a member opens the Gym tab for the first time and the gym has not answered after 1.5 seconds
- **THEN** a grey card holds the place of the membership above "Check in", and the membership comes into that place

#### Scenario: A fee or "Renew my plan" comes late
- **WHEN** a member opens the Gym tab on slow internet, and a fee, or "Renew my plan" for the first time on this phone, arrives after 3 seconds
- **THEN** the member sees it on this visit, right under "Check in", and "Check in" does not move
- **AND** at the next visit it stands in the membership card

#### Scenario: The plan's buttons were there at the visit before
- **WHEN** a member whose card showed "Pause my plan" or "Renew my plan" at the visit before opens the Gym tab
- **THEN** the page opens at once, a grey place of the same height stands in the membership card, and the buttons come into it when the gym answers; "Check in" and "Message your gym" do not move, and "Message your gym" does not change its words
- **AND** without internet the grey place goes

#### Scenario: "Renew my plan" on a good line
- **WHEN** a member with a kept plan opens the Gym tab for the first time after the app started, and the gym answers within 1.5 seconds
- **THEN** "Renew my plan" stands in the membership card in the first picture, and "Message your gym" does not move

#### Scenario: The gym's request for a report comes late
- **WHEN** the gym's request for a workout report arrives after the page is shown
- **THEN** "Check in" does not move, and the request shows at the next visit or after a pull to refresh

#### Scenario: A tap on a gym notification
- **WHEN** a member taps a push of the gym, for example about a payment
- **THEN** the part it is about shows in that visit

#### Scenario: First visit after a join
- **WHEN** nothing is kept on the phone yet
- **THEN** "Loading your gym…" shows after 0.3 seconds, alone, and all parts come in together after 1.5 seconds at the latest

#### Scenario: Back from Leaderboard or Shop
- **WHEN** a member goes to Leaderboard or Shop and back to "My gym"
- **THEN** his gym page is there at once, with no loading line

#### Scenario: A gym card comes late
- **WHEN** the busy hours arrive after the page is shown
- **THEN** "Check in" does not move, and the busy card shows at the next visit or after a pull to refresh

#### Scenario: Member without a gym
- **WHEN** a member has no gym
- **THEN** the page to join a gym comes in as today

### Requirement: A tap on Start is one change
The Workout tab SHALL stay as it was after a tap on Start until the workout page covers it. It SHALL show "Resume workout" when the member comes back to it.

#### Scenario: Start on a slow phone
- **WHEN** a member taps Start and the workout page needs 2 seconds
- **THEN** the page keeps "Up next" with the busy sign on Start, and then the workout opens

#### Scenario: Back from the workout
- **WHEN** the member closes the workout page with the arrow while the workout is open
- **THEN** the tab shows "Workout in progress" and "Resume workout"

#### Scenario: A workout that was started on the watch
- **WHEN** the Workout tab is on screen and the member starts a workout on the watch
- **THEN** the tab shows "Resume workout" within half a second

### Requirement: Profile opens as one picture
Profile SHALL show its title and buttons at once, and all other parts together. It SHALL wait at most 3 seconds.

#### Scenario: First visit with 500 workouts
- **WHEN** a member with 500 workouts taps Profile for the first time after the app started
- **THEN** grey shapes stand there after 0.3 seconds, then the whole page comes in one time, and nothing moves after that

#### Scenario: A part of Profile can not be read
- **WHEN** the chart can not be read
- **THEN** the page comes in with all other parts, and "Try again" stands in the place of the chart

### Requirement: The moves are counted
A cloud test SHALL film the main pages on Android and iPhone with animations on, and SHALL print, for each case, the total movement in dp, the movement of Start, Resume or Check in, the time to the first usable picture, the time from a tap on Start to the workout, the number of steps, and plain frames after the logo. It SHALL say "better", "worse" or "the same", and SHALL do so only when the noise between two runs of the same app is at most one third of the wanted gain.

#### Scenario: The counting is right
- **WHEN** the script reads four made films: one step, three late cards that push a button by 20 each, the same three without a pause, and only a turning spinner
- **THEN** it prints 0, 3, 1 and 0 steps, and 0, 60, 60 and 0 dp of movement

#### Scenario: A slow phone is filmed
- **WHEN** the test build waits a little before each read of the phone's data
- **THEN** the Workout tab, a quick "Resume workout" and the first visit to the Gym tab are filmed in that state

#### Scenario: Grey shapes do not hide a move
- **WHEN** grey shapes are on screen in the test build
- **THEN** they stand still, so each move of the page is counted

#### Scenario: Before and after
- **WHEN** the app of today and the repaired app are filmed on both phone settings
- **THEN** the report has one table with both, and says what was left out of the count

### Requirement: The other pages follow the same rule
Exercise page, library, routine page, routine editor, Profile, Charts, finish page, empty workout, Settings, calendar and Find my gym SHALL show their first view in one step.

#### Scenario: The library keeps its order
- **WHEN** a member opens the exercise library
- **THEN** his recent exercises are at the top in the first picture of the list, and the list does not change order

#### Scenario: The routine page
- **WHEN** a side read of a routine page is slow or fails
- **THEN** the page and "Start routine" show without it

#### Scenario: Profile in one step
- **WHEN** a member opens Profile for the first time after the start
- **THEN** the picture, chart, goal, months and badges come in as one step

#### Scenario: The finish page
- **WHEN** a member finishes a workout and his badge or his 100th workout is slow to read
- **THEN** "Workout complete" shows after 0.5 seconds at the latest, and the save does not wait

#### Scenario: Empty workout
- **WHEN** a member taps "Empty workout" and the phone remembers his exercises
- **THEN** the workout opens with them, or opens without them after 0.3 seconds

#### Scenario: Find my gym
- **WHEN** the phone knows the member's name
- **THEN** the form opens without the name box, and "Verify" does not move

### Requirement: The journeys around it stay
The journeys that use the changed parts SHALL work as before.

#### Scenario: still works: the rest timer and notification card after a restart
- **WHEN** the phone closed the app during a rest and the member opens it again
- **THEN** the rest shows as soon as the workout is open, a set ticked on the notification card is ticked, and the alert comes in time

#### Scenario: still works: the watch after a restart
- **WHEN** a set is ticked on the Android watch or the Apple Watch while the phone app is closed
- **THEN** it is in the workout after "Resume workout"

#### Scenario: still works: Resume from another page
- **WHEN** a member with an open workout starts the app from a link or opens a routine
- **THEN** he reaches his open workout as today

#### Scenario: still works: ticking a set in a normal workout
- **WHEN** a member ticks a set in a workout that was not closed, in an edit or in a past workout
- **THEN** the grey numbers of the row are saved, as before

#### Scenario: still works: the pause after an idle hour
- **WHEN** a workout had no set for an hour and the app is opened again
- **THEN** its clock is paused as before, and sets ticked while the app was closed are counted first

#### Scenario: still works: save as routine and the order of routines
- **WHEN** a member makes, renames, moves or deletes a routine or a folder
- **THEN** the list shows it at once, and a failed save says so

#### Scenario: still works: a plan sent by the gym
- **WHEN** the gym sends or changes a plan while the tab is open
- **THEN** its folder shows as before

#### Scenario: still works: Add, Swap, Undo and "Not now" on the muscle tip
- **WHEN** a member taps "Add", "Swap", "Not now" or "Undo" on the tip
- **THEN** the routine and the tip change at once, as before

#### Scenario: still works: routine start
- **WHEN** a member taps Start on Up next or on a routine
- **THEN** the workout opens with its exercises and targets, not slower than before

#### Scenario: still works: empty workout start
- **WHEN** a member taps "Empty workout"
- **THEN** the workout opens, also when the remembered exercises cannot be read

#### Scenario: still works: train by body part
- **WHEN** a member has 0, 1, or 2 and more routines
- **THEN** "Train by body part" stands where it stands today for each of them

#### Scenario: still works: the Hevy or Strong card and the help video
- **WHEN** a new member opens the Workout tab
- **THEN** "Coming from Hevy or Strong?" is at the end and the help video is in its place

#### Scenario: still works: What's new, plan ends and backup stopped cards
- **WHEN** one of these cards is due and ready at the start
- **THEN** it shows above Up next in the first view, with the same order of importance

#### Scenario: still works: membership verified and the link answer
- **WHEN** a member verifies his membership or opens a wrong link
- **THEN** the answer shows at once on the Workout tab

#### Scenario: still works: Join from "added you"
- **WHEN** a member taps Join or "Not now" on "Iron Gym added you as a member."
- **THEN** the join opens or the card goes, as before

#### Scenario: still works: leave gym and erase forget the kept gym workout
- **WHEN** a member leaves the gym or erases all data
- **THEN** no gym workout shows on the Workout tab

#### Scenario: still works: every screen looks the same when it is still
- **WHEN** a screen has come in
- **THEN** it has the same cards, sizes, colours and words as before

#### Scenario: still works: join pages and the onboarding welcome
- **WHEN** a new member goes through the welcome, Find my gym or a join link
- **THEN** each step comes in and works as before

#### Scenario: still works: restore sign-in, welcome and start-up error
- **WHEN** the app starts with a stored account and no sign-in, on a new phone, or with a start-up error
- **THEN** the sign-in page, the welcome or the error page shows after the logo, and never the Workout tab first

#### Scenario: still works: gym logo opening
- **WHEN** a member of a gym with its own look starts the app
- **THEN** the gym's logo comes as early and shows as long as before, then the tab

#### Scenario: still works: a join link, a check-in poster and a notification from a cold start
- **WHEN** a member opens one of them while the app is closed
- **THEN** its page opens as today, and the logo does not stay longer than before

#### Scenario: still works: check in and verify your membership
- **WHEN** a gym member opens the Gym tab
- **THEN** "Check in" and "Verify your membership" work, and "Check in" never stands alone first

#### Scenario: still works: Leaderboard and Shop
- **WHEN** a member opens Leaderboard or Shop, or the first product list arrives
- **THEN** each part shows its content as today

#### Scenario: still works: claim an offer
- **WHEN** a member claims an offer
- **THEN** the result shows at once on the card

#### Scenario: still works: renew, pause, pay and report
- **WHEN** a member taps "Renew my plan", "Pause my plan", pays a fee or answers the gym's request for a report
- **THEN** each opens and answers as before, and "Renew my plan" under a locked "Ask a trainer" still opens the plan list

#### Scenario: still works: the store build reads as before
- **WHEN** the app is not a test build
- **THEN** no read waits, and the grey shapes shimmer as before

#### Scenario: still works: suggestions off
- **WHEN** a member with "Suggest my next weight and reps" off opens or reopens a workout
- **THEN** each open row shows the set of her previous workout, as before

#### Scenario: still works: the rest bar
- **WHEN** a member ticks a set and a rest starts, also right after "Resume workout"
- **THEN** the rest bar counts down, and −15, +15 and Skip work as before

#### Scenario: still works: following another plan
- **WHEN** a member follows another plan and goes back to the Workout tab
- **THEN** Up next names the routine of the new plan in the first picture

#### Scenario: still works: a change of member
- **WHEN** another account signs in or another person sets up this phone
- **THEN** the Workout tab and the Gym tab show only what belongs to the new member, as before

#### Scenario: still works: Save my data file
- **WHEN** start-up failed with an error
- **THEN** the error page shows "Try again", "Save my data file" and "Details", as before

#### Scenario: still works: a tap on a gym notification
- **WHEN** a member taps a push of the gym, with the app open or closed
- **THEN** the Gym tab opens on "My gym" as before
