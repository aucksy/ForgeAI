# smooth-loading

## ADDED Requirements

### Requirement: A page shows its first view in one step
A main page SHALL read all parts of its first view together and SHALL draw them in one update. It SHALL wait at most 800 ms for data on the phone and then show what it has. A failed read SHALL count as answered. Once shown, a page SHALL never hide again.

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
- **THEN** the page shows what it has after 800 ms, each part drawn can be tapped, and a grey place stays where Up next or the routines will come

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
After a restart in the middle of a workout, the Workout tab SHALL show "Resume workout" as soon as the saved workout is read, and SHALL never show "Start" in its place. While the saved workout is not read yet, the place SHALL show neither.

#### Scenario: The app was closed in the middle of a workout
- **WHEN** a member had a workout open, the phone closed the app, and he opens it again
- **THEN** the first picture of the tab has "Workout in progress" and "Resume workout", and "Start" does not show there before it

#### Scenario: Resume is tapped at once
- **WHEN** he taps "Resume workout" while the targets of the workout are still being read
- **THEN** the button reacts at once and the workout opens within half a second, with every ticked set

#### Scenario: Discard is tapped at once
- **WHEN** he taps "Discard workout" and says yes while the workout is still being read
- **THEN** the workout is thrown away once, and the tab shows the normal Up next

#### Scenario: The saved workout is broken
- **WHEN** the saved workout cannot be understood
- **THEN** the tab shows the normal Up next, and Start works

#### Scenario: The saved workout is slow to read
- **WHEN** the saved workout is not read after 3 seconds
- **THEN** its place shows "Your earlier workout is saved" with "Try again", not "Start"

#### Scenario: No open workout
- **WHEN** no workout is open
- **THEN** Start works as soon as it is seen

### Requirement: Nothing moves above what the member reads
After the first view, a card that comes late SHALL wait for the next visit to the page. Coming back to the tab or to the app SHALL count as a visit. A new number or text of a card on screen SHALL change in its place. The answer to a tap, a stopped backup, a verified membership, a failed save and an error SHALL show at once.

#### Scenario: A late notice
- **WHEN** "What's new" is ready 2 seconds after the tab is shown
- **THEN** Start stays where it is, and "What's new" shows at the next visit to the tab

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
- **THEN** its card is part of the first view, also with no internet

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
The start logo SHALL leave only when a page can be drawn, and SHALL always leave after a fixed limit.

#### Scenario: A normal start
- **WHEN** a member who is set up opens the app
- **THEN** the logo gives way to the full Workout tab, with no empty page between them

#### Scenario: The tab is slow
- **WHEN** the Workout tab is not ready 0.8 seconds after the app is up
- **THEN** the logo leaves and the tab shows what it has

#### Scenario: A check at the start hangs
- **WHEN** the question about the sign-in does not answer
- **THEN** the app opens after the present limits, and the logo leaves at the latest 9 seconds after start-up is ready

### Requirement: The Gym tab opens from the phone
The Gym tab SHALL show the kept plan, hours, diet and offer at once and refresh them in their places. It SHALL wait at most 1.5 seconds. Its parts SHALL come together. It SHALL show one loading line at most.

#### Scenario: Gym member with a slow line
- **WHEN** a gym member with a kept plan opens the Gym tab on a slow line
- **THEN** his plan and "Check in" show together within 1.5 seconds, and the fresh plan replaces the kept one in its place

#### Scenario: Gym member without internet
- **WHEN** the phone has no internet
- **THEN** the kept plan shows with its age line as today, and "Check in" can be tapped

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

### Requirement: The moves are counted
A cloud test SHALL film the main pages on Android and iPhone with animations on, and SHALL print the number of steps after the first picture, the time until the page is still, plain frames after the logo, and the movement of Start or Resume.

#### Scenario: The counting is right
- **WHEN** the script reads three made films: one step, three late cards that push a button by 60, and only a turning spinner
- **THEN** it prints 0, 3 and 0 steps, and 0, 60 and 0 moved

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
- **THEN** the rest goes on, a set ticked on the notification card is ticked, and the alert comes in time

#### Scenario: still works: the watch after a restart
- **WHEN** a set is ticked on the Android watch or the Apple Watch while the phone app is closed
- **THEN** it is in the workout after "Resume workout"

#### Scenario: still works: Resume from another page
- **WHEN** a member with an open workout starts the app from a link or opens a routine
- **THEN** he reaches his open workout as today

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
- **THEN** the gym's logo shows for its full time, then the tab

#### Scenario: still works: a join link from a cold start
- **WHEN** a member opens a join link while the app is closed
- **THEN** the join page opens as today, and the logo does not stay

#### Scenario: still works: check in and verify your membership
- **WHEN** a gym member opens the Gym tab
- **THEN** "Check in" and "Verify your membership" work, and "Check in" never stands alone first

#### Scenario: still works: Leaderboard and Shop
- **WHEN** a member opens Leaderboard or Shop, or the first product list arrives
- **THEN** each part shows its content as today

#### Scenario: still works: claim an offer
- **WHEN** a member claims an offer
- **THEN** the result shows at once on the card
