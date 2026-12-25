# join-answers

## ADDED Requirements

### Requirement: Welcome back only for an account that exists (F474)
Before "Welcome back", the Android app SHALL ask the server about the saved account. Only a clear server answer SHALL change what opens. Only a reset by the owner SHALL erase. No network fault SHALL erase or skip anything.

#### Scenario: a reset test member installs the app again (owner's case F474)
- **WHEN** "Start as a new member" deleted the account and the app starts with the old saved data
- **THEN** the new member screens open, and nothing of the old member shows

#### Scenario: still works: Welcome back for a real account
- **WHEN** the account exists
- **THEN** "Welcome back" shows, and a sign-in brings the workouts back

#### Scenario: no internet or a server fault
- **WHEN** the phone is offline, the server is slow, gives an error, or does not know this question
- **THEN** "Welcome back" shows and nothing is erased

#### Scenario: internet comes back on Welcome back
- **WHEN** "Welcome back" opened offline and the internet returns while no sign-in is running
- **THEN** the app asks once more and follows the answer

#### Scenario: the account is gone, but not by a reset
- **WHEN** the server says that the account is gone
- **THEN** nothing is erased, the app opens with everything that was on the phone, the one-time sign-in screen with "Not now" shows, and a new sign-in works

#### Scenario: a workout after the reset
- **WHEN** the account was reset and the phone holds a workout that started after the reset
- **THEN** nothing is erased, and the app opens as for an account that is gone

#### Scenario: the new set-up opens the app
- **WHEN** a reset phone was erased and the person finishes the new member screens
- **THEN** the app opens, with no empty page and no "Welcome back"

#### Scenario: the erase fails
- **WHEN** the erase of a reset phone fails
- **THEN** "Welcome back" shows and the app does not stop

#### Scenario: still works: delete my account keeps workouts
- **WHEN** a member uses "Delete my account"
- **THEN** their workouts stay on the phone, as now

#### Scenario: old app updated after a reset (possible cause a)
- **WHEN** 0.84 was signed in, the account was reset, and the new version is installed over it
- **THEN** the new member screens open

#### Scenario: old data put back by phone backup (possible cause b)
- **WHEN** the account was reset, the app was deleted, and phone backup puts the old data back
- **THEN** the new member screens open

### Requirement: The Welcome back journey has a right end for every button
Each way in and each button of "Welcome back" SHALL end as the table in design D6 says, with the saved profile and the workouts kept.

#### Scenario: sign in on a kept phone
- **WHEN** a real member signs in with Google or their phone number on "Welcome back"
- **THEN** the app opens with their workouts, routines and gym as they were

#### Scenario: use without an account
- **WHEN** a real member picks "Use without an account", or "Start a workout" with no internet
- **THEN** the app opens with all workouts; after "Start a workout" the next start asks again

#### Scenario: kept phone opened by the gym's QR
- **WHEN** a member leaves "Welcome back" and the QR opened the app
- **THEN** a member in the gym sees "You're already in {gym}."; a join that the gym removed becomes a fresh join form

#### Scenario: empty phone, member is on the gym's list
- **WHEN** a returning member verifies with WhatsApp
- **THEN** the Workout tab opens with "Your {gym} membership is verified."

#### Scenario: empty phone, member is not on the list
- **WHEN** a returning member came by the QR, is not on the list, asks the desk, and the desk adds them
- **THEN** after "Refresh", or when the app opens again, the Workout tab opens with the verified card, and their old workouts are there

#### Scenario: no gym has the number
- **WHEN** no gym has the verified number and no gym code is known
- **THEN** the Workout tab opens with "No gym on MettleUp has {number} on its member list. To join your gym, scan the QR code at its front desk."

#### Scenario: another gym has the number
- **WHEN** one gym with another name has the number
- **THEN** its join form shows "Join {gym}" and "Skip for now", and "Skip for now" opens the app with no join

#### Scenario: the proof is too old
- **WHEN** the member waits more than 14 minutes and then taps "Join {gym}"
- **THEN** the form asks to verify again and shows the reason

#### Scenario: the setup cannot be saved
- **WHEN** the save fails at the end of "Welcome back"
- **THEN** the screen says "We could not save your setup. Nothing is lost. Try again.", no setup question shows, and a second tap works

#### Scenario: reset while the app is closed on Welcome back
- **WHEN** the owner resets the person and the app opens again on "Welcome back, {name}"
- **THEN** the new member screens open; with no internet "Welcome back" stays

#### Scenario: still works: Verify later keeps the saved profile
- **WHEN** a returning member taps "Verify later" or Android Back
- **THEN** the Workout tab opens with their saved profile and workouts
