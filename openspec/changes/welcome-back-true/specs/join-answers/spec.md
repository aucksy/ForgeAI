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
- **THEN** "Welcome back" shows after 3 seconds at most from the question, and nothing is erased

#### Scenario: internet comes back on Welcome back
- **WHEN** "Welcome back" opened with no answer from the server, no sign-in is running, and the internet returns or the app comes back to the front
- **THEN** the app asks one time more and follows the answer, and no button works while the phone is emptied

#### Scenario: the account is gone, but not by a reset
- **WHEN** the server says that the account is gone
- **THEN** nothing is erased, the app opens with everything that was on the phone, the one-time sign-in screen with "Not now" shows, and a new sign-in works

#### Scenario: a workout after the reset
- **WHEN** the account was reset and the phone holds a workout that started after the reset, or a workout in progress
- **THEN** nothing is erased, and the app opens as for an account that is gone

#### Scenario: the new set-up opens the app
- **WHEN** a reset phone was erased and the person finishes the new member screens
- **THEN** the app opens, with no empty page and no "Welcome back"

#### Scenario: the erase fails
- **WHEN** the erase of a reset phone cannot start
- **THEN** "Welcome back" shows and the app does not stop

#### Scenario: one step of the erase stays open
- **WHEN** the phone is empty but one step outside the database failed
- **THEN** the new member screens open, "Welcome back" does not come over the app later, and the next start finishes that step

#### Scenario: still works: delete my account keeps workouts
- **WHEN** a member uses "Delete my account"
- **THEN** their workouts stay on the phone, as now

#### Scenario: old app updated after a reset (possible cause a)
- **WHEN** 0.84 was signed in, the account was reset, the new version is installed over it, and the server refuses the old sign-in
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
- **THEN** the Workout tab opens with "No gym on MettleUp has {number} on its member list. Your gym may have another number for you, or it may not use MettleUp yet. If there is a MettleUp QR code at its front desk, scan it to join."

#### Scenario: another gym has the number
- **WHEN** one gym with another name has the number
- **THEN** its join form shows "Join {gym}" and "Skip for now", and "Skip for now" opens the app with no join

#### Scenario: the proof is too old
- **WHEN** the member waits more than 14 minutes and then taps "Join {gym}"
- **THEN** the form asks to verify again and says "Too much time has passed. Verify your number with WhatsApp again."

#### Scenario: the setup cannot be saved
- **WHEN** the save fails at the end of "Welcome back": after a verified join, "Verify later", "Continue without a gym" or no gym found
- **THEN** the page says "We could not save your setup" and "Nothing is lost. Try again.", no setup question shows, and "Try again" opens the app with the saved profile

#### Scenario: reset while the app is closed on Welcome back
- **WHEN** the owner resets the person and the app opens again on "Welcome back, {name}"
- **THEN** the new member screens open with no old name, count or answer, and the gym of a scanned QR stays; with no internet "Welcome back" stays

#### Scenario: still works: Verify later keeps the saved profile
- **WHEN** a returning member taps "Verify later" or Android Back
- **THEN** the Workout tab opens with their saved profile and workouts

### Requirement: The parts that share this code stay as they are
Each other way that uses the changed code SHALL end as before.

#### Scenario: still works: the start of the app
- **WHEN** it is a normal start, a start after a lost sign-in on this phone, or a start with no internet
- **THEN** the normal start sends no question to the server, the lost sign-in on this phone shows its card, and the start with no internet shows "Welcome back" when the data came back from a backup

#### Scenario: still works: the ways to erase
- **WHEN** a person uses Erase and start fresh, erase in Settings, or delete my account
- **THEN** each one erases or keeps the same things as before

#### Scenario: still works: join after the gym started her again
- **WHEN** a person whose account the gym removed joins with a verified number
- **THEN** the phone forgets the old account and the new sign-in works, as before

#### Scenario: still works: the join form in its other places
- **WHEN** a person does a join from a gym link or a join from the Gym tab
- **THEN** the link says "Not your gym? Other ways to start", as before

#### Scenario: still works: one gym found with the saved name
- **WHEN** the search finds one gym found with the saved name
- **THEN** the join goes on with no form, as before

#### Scenario: still works: the end of the setup for a new member
- **WHEN** the save fails after Verify later for a new member, or after the join of a new member
- **THEN** the 2 setup questions show, as before
