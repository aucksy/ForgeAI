## ADDED Requirements

### Requirement: How a join starts (today)
A gym link, a typed code, a scan or a found number SHALL open "Join {gym}". The join SHALL wait for the WhatsApp proof. "Verify later" SHALL keep the gym on the Gym tab for 60 days.

#### Scenario: still works: join on the welcome
- **WHEN** a new member opens the app by the gym's link, signs in and verifies a number that is on the list
- **THEN** the Workout tab opens with "Your {gym} membership is verified."

#### Scenario: still works: a found gym joins without a second WhatsApp
- **WHEN** "Find my gym" finds the member's gym
- **THEN** "Join {gym}" shows the number as verified, and one tap joins

#### Scenario: still works: find my gym from the Gym tab
- **WHEN** a member opens "Verify with my phone number" on the Gym tab or on the MettleUp Plus page
- **THEN** the same form opens, and Back returns to where they came from

#### Scenario: still works: scan the QR again
- **WHEN** a member who is in the gym scans its QR
- **THEN** "You're already in {gym}." shows with "Check in now"

#### Scenario: still works: a waiting check-in link
- **WHEN** a check-in poster was scanned before the setup
- **THEN** its check-in still opens after the setup

#### Scenario: still works: other ways on the join form
- **WHEN** a new member taps "Not your gym? Other ways to start"
- **THEN** the other ways show, as now

#### Scenario: still works: a waiting request
- **WHEN** a request to the desk waits
- **THEN** the Gym tab shows the one waiting card with "Refresh", and no second way to ask

#### Scenario: still works: every way out of the welcome opens the Workout tab
- **WHEN** a member leaves the welcome by "Verify later", "Skip for now", a finished setup or a finished verify
- **THEN** the Workout tab opens, with no verify ask

#### Scenario: a gym link, then an account that has a profile and no gym (S05)
- **WHEN** a gym's QR opens the app on the welcome, and the member signs in to an account that has a profile and no gym
- **THEN** "Join {gym}" shows and stays; the Workout tab does not open over it

#### Scenario: "Not your gym?" after a gym link
- **WHEN** a gym link opened the app, and the new member taps "Not your gym? Other ways to start" and finishes the questions
- **THEN** the Workout tab opens, and that gym's join page does not show

#### Scenario: "Verify later", then a late answer of Play
- **WHEN** the member tapped "Verify later" for a gym, and Play answers after that
- **THEN** no screen opens; the Gym tab keeps its card

#### Scenario: a join, a leave or an erase while Play is asked
- **WHEN** the member joins or leaves a gym, or erases, before Play answers
- **THEN** the late answer changes nothing

#### Scenario: still works: a link of the member's own gym
- **WHEN** the link is of the gym that the member is in after the sign-in
- **THEN** the Workout tab opens

### Requirement: Android keeps asking Play for the gym (F483)
The app SHALL count Play's answer as read only when Play really answered. A failed, late or empty answer SHALL be asked again.

#### Scenario: opened from the home screen, Play is slow (his case F483)
- **WHEN** the app was installed from the gym's QR, is opened from its icon, and Play answers after 6 seconds
- **THEN** the sign-in screen shows without a wait of more than 3 seconds, and the gym's name comes in when Play answers; after sign-in "Join {gym}" opens

#### Scenario: Play fails at the first start
- **WHEN** Play gives an error, no service or an empty answer at the first start
- **THEN** nothing is marked as read, and the next start or return to the app asks again

#### Scenario: Play answers after the setup started
- **WHEN** the code comes while the setup questions show
- **THEN** the questions stay, and "Join {gym}" opens after "Start training"

#### Scenario: Play answers on a later day
- **WHEN** the app is set up with no gym, was installed less than 7 days ago, and Play answers now
- **THEN** "Join {gym}" opens one time, never twice; with a workout open it waits until the workout ends

#### Scenario: Play answers during a join
- **WHEN** the member scanned the QR, waits for WhatsApp, and Play answers now
- **THEN** no second join screen opens, and the running join goes on

#### Scenario: reset or erased on the welcome, came by the QR
- **WHEN** the owner reset the person, or the person tapped "Erase and start fresh", and the app was opened or installed by the gym's QR
- **THEN** the new member screens open, and after sign-in "Join {gym}" opens

#### Scenario: Play does not say when the link was tapped
- **WHEN** the install is less than 7 days old and Play gives a gym code but no tap time
- **THEN** "Join {gym}" opens on the welcome; a set-up app with no gym only shows its card on the Gym tab; a phone in another gym sees nothing

#### Scenario: updated from 0.86, set up with no gym
- **WHEN** the phone holds the read mark of the older app, was installed less than 7 days ago, and Play gives a gym code
- **THEN** no screen opens; with an account the Gym tab shows the card "Join {gym}"; with no account nothing shows, and Play is asked again at the next start

#### Scenario: a phone backup put the old mark back
- **WHEN** a new install, set up in a gym, holds a mark that is older than the install, and Play gives the code of another gym with a fresh tap
- **THEN** the switch screen of the other gym opens one time

#### Scenario: still works: a stale gym link is ignored
- **WHEN** Play says that the link was tapped more than 7 days before the install (his case F358)
- **THEN** the normal welcome shows

#### Scenario: after a join, Leave gym or erase
- **WHEN** the member joined a gym, left it, or erased the app's data
- **THEN** an old Play answer never brings a gym back

#### Scenario: update from an older version
- **WHEN** a member of the launch week has no gym, installed less than 7 days ago, and updates
- **THEN** the app asks Play one more time, and only the card "Join {gym}" shows on the Gym tab; no screen opens by itself

#### Scenario: the code cannot be saved
- **WHEN** the phone refuses to save the gym code
- **THEN** Play's answer is not marked as read

### Requirement: iPhone asks for the gym one time (F481)
After a sign-in with no gym and no gym link, the iPhone app SHALL open "Find your gym" one time, for a new and for a saved profile.

#### Scenario: Apple sign-in, the account has a profile with no gym (his case F481)
- **WHEN** the member installs the app, signs in, and the account already has a profile with no gym
- **THEN** the app opens and "Find your gym" shows on top

#### Scenario: Apple sign-in, new account
- **WHEN** a new member signs in and answers the setup questions
- **THEN** "Find your gym" shows after "Start training"

#### Scenario: the phone closes the app on Find your gym
- **WHEN** the app closes before the member finished or skipped
- **THEN** "Find your gym" shows at the next start, for 7 days

#### Scenario: skip
- **WHEN** the member taps "Skip" or Back, swipes back, or scans and then taps "Verify later"
- **THEN** the Workout tab opens, and "Find your gym" does not open by itself again

#### Scenario: verify later on the join screen
- **WHEN** the member came by a link and tapped "Verify later"
- **THEN** "Find your gym" does not show

#### Scenario: no account
- **WHEN** the person uses the app without an account
- **THEN** "Find your gym" does not show by itself

#### Scenario: Android
- **WHEN** an Android member signs in with no gym
- **THEN** the app opens as now; the Gym tab holds the ways to join

### Requirement: The Gym tab always leads to the newest journey (F482)
From every start, a member whose number is on no list SHALL reach "Become a member" and "Ask the desk to add me".

#### Scenario: number on no list, scan the QR (his case F482)
- **WHEN** no gym has the number, and the member taps "Scan the QR code at your gym", scans, and taps "Join {gym}"
- **THEN** the app joins with no second WhatsApp and shows "Become a member" and "Ask the desk to add me"

#### Scenario: the join runs with a kept number
- **WHEN** the number was verified a moment ago, and the member taps "Join {gym}" or "Switch to {gym}"
- **THEN** the page shows a spinner with "Verifying your number…" until the answer comes, never an empty page, and no line about a WhatsApp message

#### Scenario: "Switch to {gym}" with a kept number
- **WHEN** a member who has a gym verified her number a moment ago, and taps "Switch to {gym}"
- **THEN** her number is in the box with "You verified this number a moment ago. You do not need WhatsApp again.", the button says "Join {gym}", and no line speaks of a WhatsApp message; with another number the button is "Verify with WhatsApp"

#### Scenario: number on no list, type the code
- **WHEN** no gym has the number, and the member types the gym's code
- **THEN** the same screens show, also when a remembered gym's card is on the Gym tab

#### Scenario: number on no list, the member has a gym
- **WHEN** a member who has a gym opens "Find my gym", and no gym has her number
- **THEN** the page says "Your number is not on the list" with the line of the Gym tab card, "Try another number" and, for adults, "Ask the desk to add me", which sends the number that she verified just now; a sent request opens the Gym tab; "Type a gym code" does not show

#### Scenario: another number on the join screen
- **WHEN** the member changes the number on "Join {gym}"
- **THEN** WhatsApp verifies the new number

#### Scenario: the proof is older than 15 minutes
- **WHEN** the member scans 20 minutes after the verify
- **THEN** the join asks for WhatsApp again, with no error

#### Scenario: "Become a member" long after the verify
- **WHEN** the proof was 14 minutes old at the join and the member taps "Become a member" 6 minutes later
- **THEN** the card asks to verify the number again; the tap never fails without words

#### Scenario: another person on the same phone
- **WHEN** a member verified a number, signed out or erased, and another person signs in
- **THEN** the first person's number is not filled in and not used

#### Scenario: the gym does not use MettleUp
- **WHEN** no gym has the number
- **THEN** "Recommend MettleUp to my gym", "Try another number" and "Not now" are still there

#### Scenario: a found gym refuses the link
- **WHEN** "Find my gym" found the gym, and the link of the number is refused after the join
- **THEN** the newest cards show; the app never opens as if all is right

#### Scenario: joined, number not on the list, later
- **WHEN** the member opens the Gym tab after "Skip for now"
- **THEN** the card says that the number is not on the list, and it offers "Verify with WhatsApp" and, for adults, "Ask the desk to add me"

#### Scenario: under 18
- **WHEN** the member is under 18
- **THEN** the join stops with the present words, and nothing is sent

#### Scenario: too many people on the gym's Wi-Fi (F465)
- **WHEN** the network's limit is reached
- **THEN** the app says "Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes."; the web page says its own line in the page's language

#### Scenario: still works: other refusals keep their words
- **WHEN** the number itself was tried too often
- **THEN** "This number was tried too many times today. Try again tomorrow." shows

#### Scenario: still works: the owner's limit is unchanged
- **WHEN** an owner resets a PIN or signs up a gym
- **THEN** the limit is 10 an hour, as now

### Requirement: A join survives a closed app
A join that waits for WhatsApp SHALL come back when the phone closed the app.

#### Scenario: closed in WhatsApp, app already set up
- **WHEN** the member started a join in the set-up app, sent the message, and the phone closed the app
- **THEN** the next start opens "Join {gym}" with the waiting card, and the join goes on by itself; a join from a check-in poster ends at the check-in, one from the Gym tab on the Gym tab

#### Scenario: closed, and the message was never sent
- **WHEN** the app opens after the code of the message ended
- **THEN** no screen opens by itself, and the Gym tab shows "Join {gym}" with the typed name

#### Scenario: a switch was held
- **WHEN** the phone closed the app during a switch to another gym
- **THEN** the member stays in the old gym, and nothing changed

### Requirement: The desk hears of every join
Each join SHALL tell the desk in about 2 minutes, with the member's first name and if the number is on the list.

#### Scenario: a member joins from the Gym tab
- **WHEN** a member joins from any start
- **THEN** the desk gets one alert with the words of design S1, and no phone number in it

#### Scenario: the member asks the desk at once
- **WHEN** the member taps "Ask the desk to add me" before the joined alert went out
- **THEN** the desk gets the ask alert only

### Requirement: A test proves the start that it names
CI SHALL refuse a start of a join whose only proof begins inside the app.

#### Scenario: the old proof is refused
- **WHEN** the start table names ios-gate-qr.yaml for the iPhone install, or uat-rel-r966-referrer.yaml for "opened from the icon"
- **THEN** the flow lint fails and names the start and the flow

#### Scenario: still works: today's flows pass the lint
- **WHEN** the lint reads all flows of main with the new table
- **THEN** it passes

### Requirement: First-day repairs (F394, I22, G27)
The welcome SHALL always offer a way on.

#### Scenario: the account cannot be read
- **WHEN** the start screen waits 15 seconds or the read fails
- **THEN** "We couldn't open your account" shows with "Try again" and "Sign in again"

#### Scenario: iPhone number pad
- **WHEN** a member types a phone number on an iPhone, on any screen
- **THEN** a "Done" bar closes the pad

#### Scenario: skip for now after a join on the welcome
- **WHEN** a signed-in member taps "Skip for now"
- **THEN** the Workout tab opens, with no setup questions and no note that asks to verify
