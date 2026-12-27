# bring-back

Proof of this area: unit tests on the real database (the app's own SQL, in memory). The phones of the cloud test have no account of their own and no slow line.

States that do not apply: plan and join states. The backup belongs to the account, not to the gym.

## ADDED Requirements

### Requirement: The saved workouts come back after a sign-in (today)
The app SHALL read the whole saved copy after a sign-in and SHALL put it together with what is on the phone, with no workout two times.

#### Scenario: a new phone with good internet (today)
- **WHEN** a returning member signs in on a new phone
- **THEN** all her saved workouts are there

### Requirement: True words after a sign-in
The app SHALL never say that a sign-in failed when the account is open on this phone.

#### Scenario: the account opened and saving on the phone failed
- **WHEN** a returning member with no gym signs in, the app opens, and the phone then cannot write her saved workouts
- **THEN** "Backup and restore" says "You are signed in. We could not check for saved workouts yet. Tap “Bring back my workouts” to try again."

#### Scenario: the same with her phone number
- **WHEN** she signed in with her number and saving on the phone failed
- **THEN** the number page says "You are signed in. If you have saved workouts, they come in by themselves." and never that the backup is not on

#### Scenario: the same after she verified her gym membership
- **WHEN** her gym membership is verified with WhatsApp, the sign-in with this number worked, and saving on the phone failed
- **THEN** she is in the gym, and one time she reads "You are signed in. If you have saved workouts, they come in by themselves."

#### Scenario: a write fails just after the account was stored
- **WHEN** the account of this sign-in is stored on the phone and the next write fails
- **THEN** the app knows that she is signed in, and the words say so

#### Scenario: an older account is stored
- **WHEN** an account from before is stored on the phone and a new sign-in fails
- **THEN** the page says that the sign-in failed

#### Scenario: the workouts came in by themselves
- **WHEN** the line stands in "Backup and restore" and the next copy brings her saved workouts in
- **THEN** the line is gone with no tap

#### Scenario: the sign-in itself failed
- **WHEN** Google or the server gives no sign-in
- **THEN** the page says "Could not sign in with Google. Check your internet and try again.", and nobody is signed in

### Requirement: A slow part of the saved copy costs only itself
The app SHALL go on from the same place with smaller parts after a part that did not come, and SHALL keep the parts that came before it in this try.

#### Scenario: one part does not come in time
- **WHEN** a new phone reads 1,200 saved items and the second part gets no answer one time
- **THEN** the app asks for the same place with 50 items and brings back all 1,200 in this try, each one time

#### Scenario: two parts are lost with good parts between them
- **WHEN** one part is lost, good parts come, and a later part is lost
- **THEN** the read goes on, and all items come in this try

#### Scenario: the line is good again
- **WHEN** three small parts came one after the other
- **THEN** the app asks for 500 items again

#### Scenario: the same part is lost two times in a row
- **WHEN** a part is lost and the small one from the same place is lost too
- **THEN** the try ends, and nothing on the phone changes

#### Scenario: no internet at all
- **WHEN** no part comes, also not the small one
- **THEN** the try ends with the same words as before, and nothing on the phone changes

#### Scenario: signed out while it reads
- **WHEN** she signs out while the parts come
- **THEN** nothing is written on this phone

### Requirement: A read never writes during a workout
The app SHALL write nothing of the saved copy while a workout is open, and SHALL bring it in after the workout.

#### Scenario: a workout is open when the read ends
- **WHEN** a long read began before the workout and ends while the workout is open
- **THEN** nothing is written, the bring-back stays owed, and the copy after the workout brings all workouts in

#### Scenario: "Bring back my workouts" and then a workout
- **WHEN** she taps "Bring back my workouts" and opens a workout before the read ends
- **THEN** the line says "Finish your workout first, then try again.", and the workout does not change

### Requirement: A long read never holds the delete of the account
The app SHALL stop a read between two parts when "Delete my account" asks for it.

#### Scenario: "Delete my account" does not wait for a long read
- **WHEN** a read of many parts runs and she confirms "Delete my account"
- **THEN** no further part is asked for, nothing is written, and the delete goes on

### Requirement: The neighbours of the bring-back stay as they are
The app SHALL keep the other sign-in and backup ways (today).

#### Scenario: still works: welcome sign-in page, phone number sign-in and refused account
- **WHEN** she signs in on the welcome page or with her number, or another person's workouts are on the phone
- **THEN** each page goes on as before

#### Scenario: still works: verify a gym membership
- **WHEN** she verifies her gym membership with WhatsApp and the sign-in with this number itself fails
- **THEN** she is in the gym, and reads one time that the backup is not on yet, as before

#### Scenario: still works: delete for a member under 18
- **WHEN** a member under 18 signs in one time to delete her saved data
- **THEN** the words of the delete show, as before, and nothing comes in or goes up

#### Scenario: still works: sign-in on a new phone and Bring back my workouts
- **WHEN** the internet is good
- **THEN** all workouts come back with the same number of calls as before

#### Scenario: still works: restore question and first copy after an update
- **WHEN** she answers the restore question or updates the app
- **THEN** each one works as before, and nothing goes up before the saved copy is in

#### Scenario: still works: copy after a workout, Welcome back to a gym and workout that is open
- **WHEN** she finishes a workout, comes back to her gym on "Welcome back", or trains
- **THEN** each one works as before

#### Scenario: still works: Delete my account and account that is gone on the server
- **WHEN** no read runs
- **THEN** both work as before
