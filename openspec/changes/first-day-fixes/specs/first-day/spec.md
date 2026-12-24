# first-day: the first-day fixes for members (F394, I22, F420, G27, F465)

States that do not apply to all requirements: paused, plan expired, request pending (no gym membership logic is
touched except G27 and F465, which list theirs); second phone (each phone reads its own account and routines).

## ADDED Requirements

### Requirement: The welcome account wait has a limit (today: no limit) (F394)
While the phone reads its account at the first view, the welcome shows a spinner. When the read fails, or has not
answered after 15 seconds, the welcome shows "We couldn't open your account", the line "Your phone took too long to
load it. Try again, or sign in again.", and the buttons "Try again" and "Sign in again". Same on Android and iPhone.

#### Scenario: The read fails
- WHEN a new member opens the app and the account read throws
- THEN the welcome shows "We couldn't open your account" at once, with "Try again" and "Sign in again"

#### Scenario: The read never answers
- WHEN the account read has not answered after 15 seconds
- THEN the spinner is replaced by "We couldn't open your account" with both buttons

#### Scenario: Try again reads again
- WHEN the member taps "Try again"
- THEN the spinner shows at once, the account is read again from the phone (not a kept answer), and the 15-second limit starts again; a good read opens the normal next view

#### Scenario: A late answer does not undo a sign-in
- WHEN the member taps "Sign in again", signs in, and the first slow read answers afterwards
- THEN the member stays signed in; the late answer is ignored

#### Scenario: Sign in again
- WHEN the member taps "Sign in again"
- THEN the sign-in view shows (or the offline view when offline), and signing in there works as today

#### Scenario: App killed while stuck
- WHEN the app is closed on the stuck view and opened again
- THEN it reads the account again from the start

#### Scenario: still works: a signed-in member opens straight in
- WHEN a signed-in member opens the app and the read answers
- THEN no stuck view shows and the app opens as today

#### Scenario: still works: a new member sees Sign in
- WHEN a new member opens the app online and the read answers with no account
- THEN the sign-in view shows within a second, as today

### Requirement: Every iPhone phone-number pad has a Done bar (I22)
On iPhone, every box that opens the phone-number pad shows a bar above the pad with "Done", which closes the pad.
Android is unchanged.

#### Scenario: Welcome phone number on iPhone
- WHEN an iPhone member taps the phone number box on the welcome
- THEN the pad shows a "Done" bar, and tapping "Done" closes the pad so the button under it can be tapped

#### Scenario: Verify membership number on iPhone
- WHEN an iPhone member types a number on "Verify your gym membership"
- THEN the pad shows "Done", and "Done" closes it

#### Scenario: A new phone box without a Done bar is caught
- WHEN a developer adds a phone-number box without the Done bar
- THEN the walk test fails

#### Scenario: still works: Android number box
- WHEN an Android member types a number and presses the pad's go key
- THEN the step goes on as today, with no extra bar

### Requirement: A new routine shows Save routine first (F420)
His words (17 Dec 2026): "When you make a new routine, the main button saves it to your routines. You can still start
it after it is saved." A routine just made with "New routine" (still named "New routine" with no exercises when the
editor opens) shows "Save routine" as the main button and "Start routine" under it.

#### Scenario: Save a new routine
- WHEN a member taps "New routine", adds exercises and taps "Save routine"
- THEN the app waits for the last change to be kept, goes back to the Workout tab, and the routine is in the list

#### Scenario: Start after saving
- WHEN the member opens the saved routine again
- THEN "Start routine" is the main button, and it starts the workout

#### Scenario: A typed note is kept by Save
- WHEN the member types a note on an exercise and taps "Save routine" without leaving the note box
- THEN the note is saved before the editor closes

#### Scenario: Swipe back clears the new mark
- WHEN the member leaves a new routine by swiping back (iPhone) or the Android Back key, then opens it again with exercises
- THEN "Start routine" is the main button

#### Scenario: Empty new routine
- WHEN a new routine has no exercises
- THEN "Save routine" and "Start routine" are both disabled, and "Add exercise" is above them

#### Scenario: Save fails
- WHEN the last change could not be saved
- THEN "Couldn't save your last change. It is still shown here." shows with "Try again", and the screen stays

#### Scenario: Start a new routine straight away
- WHEN the member taps "Start routine" under "Save routine"
- THEN the workout starts as today (the routine is already kept)

#### Scenario: still works: edit an existing routine
- WHEN a member opens "Edit routine" on a routine with exercises
- THEN the screen shows "Start routine" as today, with no "Save routine"

#### Scenario: still works: rename kept on Back
- WHEN a member renames a routine and leaves with Back
- THEN the new name is kept

### Requirement: Skip for now on the older verify path lands on the Workout tab (G27)
Signed in, "Skip for now" on the older verify view (a join that was not held) finishes the welcome the same way as
"Verify later" on the held join: the app opens on the Workout tab (1b rule R-1103 #9). No setup questions.

#### Scenario: Skip for now, signed in
- WHEN a signed-in member joins a gym on the older path and taps "Skip for now" on the verify view
- THEN the app opens on the Workout tab, with no setup questions

#### Scenario: Skip for now shows no wrong note (negative)
- WHEN a signed-in member already in the gym taps "Skip for now" on the older verify view
- THEN no "Verify your number anytime on the Gym tab to join {gym}" note shows and no pending gym is saved

#### Scenario: still works: held join Verify later
- WHEN a member taps "Verify later" on the held join
- THEN the app opens on the Workout tab, as 1b built

#### Scenario: still works: test build not signed in
- WHEN a test build that is not signed in taps "Skip for now"
- THEN "Skip backup?" shows as today

### Requirement: Many members on one network can verify with WhatsApp (F465)
The member "verify with WhatsApp" (purpose 'member', the app) and the "Become a member" web page (purpose 'join')
share 200 starts an hour from one network address (about 70-100 members, since one member may use 2-3 starts; 60
until 24 Dec 2026). Each number keeps 1 a minute, 3 an hour and 5 a day. Past 200, the join page says (and the app, from the release that has design step 3) "Too
many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few
minutes." Owner PIN reset and gym sign-up (purposes
'pin' and 'signup') keep 10 an hour per address and their words. Web "Become a member" sends allow 100 a day per
address (today 10).

#### Scenario: The 11th member on gym Wi-Fi (the launch-day case)
- WHEN 10 members have verified from one address in the last hour and an 11th new number starts
- THEN the start is allowed

#### Scenario: 60 people join in one hour on the gym's Wi-Fi
- WHEN 120 starts came from one address in the last hour, some from the app and some from the join page
- THEN the next new number starts as usual

#### Scenario: The 201st on one network
- WHEN 200 starts came from one address in the last hour, the app and the join page counted together
- THEN the next is refused with BUSY_HERE, and the join page (English and Hindi), and the app from that release, show "Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes."

#### Scenario: One number tries too often (negative)
- WHEN one number starts a 4th time in an hour
- THEN it is refused with TOO_MANY, as today

#### Scenario: Slow network or offline
- WHEN the phone is offline at the start
- THEN the app shows "No internet. Connect and try again." as today

#### Scenario: a busy gym Wi-Fi never stops the owner
- GIVEN 200 members started to verify from one address in the last hour
- WHEN the owner asks for a PIN reset or a new gym signs up from that address
- THEN it starts as usual, because members and owners are counted apart

#### Scenario: still works: owner PIN reset and gym sign-up keep 10 an hour per address
- WHEN an 11th 'pin' or 'signup' start comes from one address in an hour
- THEN it is refused with TOO_MANY, and the panel shows its words as today

#### Scenario: Web join on gym Wi-Fi
- WHEN the 11th person on one Wi-Fi sends the "Become a member" page in a day
- THEN it is accepted (the limit is 100 a day per address)

#### Scenario: A busy address is logged
- WHEN a member or join start is allowed and the address already has 30 or more starts this hour
- THEN the server logs "busy address" with the count, never the number or the address

#### Scenario: Other side: the owner sees members join
- WHEN the 11th to 60th members verify on gym Wi-Fi
- THEN the owner's member list shows them verified at its next refresh, as for the first 10

### Requirement: One gym can take 100 new people a day
Owner, 22 Dec 2026: "Yeah, let's raise the limit to 100." The server SHALL accept 100 web join requests and 100 new
"Ask the desk to add me" requests per gym in 24 hours (30 before, 0173). The two are counted apart. The 3 a day per
phone number (web) and per app member (desk) stay.

#### Scenario: a busy launch day
- WHEN the 31st and the 100th person of the day send a web join or a desk request at one gym
- THEN each is accepted and the desk sees it as before

#### Scenario: over the limit (negative)
- WHEN the 101st person of the day sends one at that gym
- THEN it is refused with TOO_MANY, and another gym still takes people

#### Scenario: still works: one person keeps 3 a day
- WHEN one app member asks the desk a 4th time in a day
- THEN it is refused with TOO_MANY
