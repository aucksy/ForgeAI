# saved-data

## ADDED Requirements

### Requirement: Plus stays when the sign-in is not known
The app SHALL keep a Plus record that the server confirmed for an account, when it cannot tell who is signed in.

#### Scenario: app start before the data is ready
- **WHEN** a member paid on another phone, and the check starts before the phone's data is open
- **THEN** the check waits for the data, and Plus stays

#### Scenario: expired sign-in, offline
- **WHEN** the sign-in expired and the phone is offline, and this phone's store shows no purchase
- **THEN** Plus stays until its own end date (with no end date: 35 days after the last good check, 180 days for a lifetime plan), and the app asks again after 1 minute, open or at its return, at most 5 times in a row

#### Scenario: really signed out
- **WHEN** nobody is signed in on the phone
- **THEN** a Plus record of an account goes away at once

#### Scenario: another account signs in
- **WHEN** another person signs in on the phone
- **THEN** the first person's Plus goes at once

### Requirement: A long workout is saved or named
The app SHALL save a workout of up to 131,072 packed letters to the account, and SHALL say so when one is longer.

#### Scenario: a workout of 600 sets
- **WHEN** a member finishes or imports a workout of 600 sets
- **THEN** it is sent to the account

#### Scenario: the server still has the old limit
- **WHEN** the server refuses the long workout
- **THEN** all other changes are saved, Settings says that 1 change could not be saved, and the app tries again every 6 hours

#### Scenario: longer than the new limit
- **WHEN** a workout is longer than 131,072 packed letters
- **THEN** Settings shows "1 workout is too long to save to your account." with what to do, and never "Your workouts are saved" alone

#### Scenario: Start over with a too-long workout
- **WHEN** a member with a too-long workout taps "Start over"
- **THEN** the app warns that something is not saved in the account, before it erases

### Requirement: An old phone never makes the saved copy poorer
The app SHALL NOT send an item that nobody changed on this phone.

#### Scenario: a detail this phone does not know
- **WHEN** a bring-back holds a set detail that this app version cannot store
- **THEN** the next scan sends nothing, and the server keeps the detail

#### Scenario: after the app update
- **WHEN** a signed-in phone runs a version that knows more set details than its last one
- **THEN** it brings the copy back one time before it sends anything, and the detail shows on it

#### Scenario: the first copy after the update fails
- **WHEN** the member saved a new workout, and the first copy after the update finds no internet, no sign-in or no server
- **THEN** Settings says that 1 change is not saved yet (signed out: it asks to sign in again), and "Start over" warns before it erases

#### Scenario: the first copy after the update is slow
- **WHEN** the member taps "Start over" and that copy does not end within 15 seconds
- **THEN** the app warns that something may not be saved, before it erases

#### Scenario: deleted before or during a bring-back
- **WHEN** the member deleted a workout or a weight on this phone, and the delete has not reached the account when a bring-back runs
- **THEN** it stays deleted on the phone, and the delete goes to the account

#### Scenario: still works: a later edit on another phone
- **WHEN** a workout was deleted on this phone and edited on another phone after that
- **THEN** the later edit comes back at the next bring-back

#### Scenario: another phone chose "Start fresh"
- **WHEN** this phone makes its first copy after the update
- **THEN** its workouts, body weight and rest times stay on it

#### Scenario: the phone is erased while a copy is still reading
- **WHEN** a member erases the phone, or signs out, while the saved copy is still being read or sent
- **THEN** that copy stops: it writes nothing on the phone and sends nothing more, and after the next sign-in the phone copies as always

#### Scenario: a job with the gym is still running when the phone, the account or the gym changes
- **WHEN** a member erases the phone, signs in with another account, or leaves or changes the gym while a share, a membership, the opening hours or the gym's plans are on their way
- **THEN** that job stops before its next write or send, the next look asks again for what is there now, and a new gym gets its own read at once

#### Scenario: a join ends after an erase
- **WHEN** the gym answers a join after the phone was erased
- **THEN** the phone is in no gym and the gym is told; a backup sign-in that finishes during a join changes nothing

#### Scenario: a phone with someone's own data and no workouts
- **WHEN** a member signed out, the phone holds a routine, a second body weight, a measurement, an own exercise or a workout in progress with at least one exercise, but no saved workout, and another account signs in
- **THEN** the sign-in is refused as with workouts, with the same choices, and the refusal, the erase link and the erase sheet say "data", not "workouts"; the same account is never refused, nor is a phone that only holds what every new phone has

#### Scenario: only the set-up answers are on the phone
- **WHEN** a new member answered the set-up questions (a profile and at most one body weight), signed out, and signs in with another account
- **THEN** the sign-in goes through, and the other account keeps its own name, weights and workouts
- **AND** when that account has a profile online, the one set-up body weight leaves this phone once the account was read, and is never sent; when the read fails, or the account has no profile online, or the weight was changed after the sign-in, it stays
- **AND** the same account that signs in again keeps its set-up weight, and it is saved

#### Scenario: the refusal names what the member can do on that screen
- **WHEN** another account is refused on the welcome (Google, Apple or the phone number)
- **THEN** the line is "This phone has another person’s workouts. Sign in with that person’s account, or erase this phone below to use a different account." with the erase link under it; in Settings it is "This phone has another person’s workouts. To use a different account, first erase this phone in Settings → "Erase or start over"."; with no saved workout both say "data"

#### Scenario: two phones imported the same history
- **WHEN** the account holds each workout two times, once from each phone, and a bring-back runs
- **THEN** each workout is on the phone one time and in the account one time

#### Scenario: a full bring-back waits and there is no internet
- **WHEN** a backup was restored or a member signed in, the saved copy could not be read yet, and the member opens Settings
- **THEN** the line does not say that the workouts are saved; it says that there is no internet, and after the bring-back it says saved again

#### Scenario: an own exercise is gone here and another phone changes a rest time
- **WHEN** a member deleted or merged an own exercise on this phone, and the rest times of another phone come in
- **THEN** the exercise stays gone and the other rest times are used; a workout of the other phone that uses the exercise still brings it with its name

#### Scenario: an older edit waits here and another phone edited later
- **WHEN** a bring-back writes the later version on this phone
- **THEN** the older edit is not sent any more; an edit made here after the later version stays and is sent

#### Scenario: a workout that grew too long
- **WHEN** the account holds an earlier, shorter copy of a workout that is now too long, and a bring-back runs
- **THEN** the phone keeps its long version

#### Scenario: still works: rest times of two phones
- **WHEN** a phone with its own rest time brings back a list without it
- **THEN** the merged list goes to the account

#### Scenario: a real edit
- **WHEN** the member edits that workout on the old phone
- **THEN** the edit is sent, as now

### Requirement: Deletes and record repairs are all or nothing

#### Scenario: a delete stops half-way
- **WHEN** the second step of a workout delete fails
- **THEN** the workout and its records are both still there, and the app says that the delete failed

#### Scenario: records fail after a delete
- **WHEN** the workout is deleted and the record step fails
- **THEN** the app says that it is deleted, and the records are worked out again later by themselves

#### Scenario: the app closes during a record repair
- **WHEN** the app is closed between the clear and the rebuild of a lift's records
- **THEN** the old records are still there, and the next start repairs them

### Requirement: A failed read changes nothing

#### Scenario: the "done" mark cannot be read
- **WHEN** the mark of the imported-times repair cannot be read
- **THEN** no workout moves, a log line names it, and the next start tries again

#### Scenario: the first starts cannot be read
- **WHEN** a member imports a file again and the list of first starts cannot be read
- **THEN** nothing is imported, and the import screen shows its error

#### Scenario: the exercises of a workout cannot be read
- **WHEN** a member deletes a workout and its exercises cannot be read
- **THEN** nothing is deleted, and the app says that the delete failed

### Requirement: A running workout is never lost

#### Scenario: the first read fails
- **WHEN** the app was closed in the middle of a workout and the first read at the next start fails
- **THEN** the app reads again, and the workout opens

#### Scenario: all reads fail, then a new workout
- **WHEN** all 3 reads fail and the member starts and finishes a new workout
- **THEN** the new workout is saved, and the older one opens at the next start

#### Scenario: all reads fail, the member sees that the workout is kept
- **WHEN** all 3 reads fail at the start
- **THEN** the Workout tab says "Your earlier workout is saved" and that it is still on this phone, and "Try again" opens it when the read works

#### Scenario: try again fails too
- **WHEN** the member taps "Try again" and the reads fail again
- **THEN** the card says to close MettleUp fully and open it again, and the workout stays on the phone

#### Scenario: a new workout is open, an earlier one is kept
- **WHEN** the member starts a new workout while the earlier one could not be read
- **THEN** the card says that the earlier one can be opened after this workout, and after "Finish" or "Discard" the button "Open earlier workout" opens it with all sets

#### Scenario: two parts of the app open the kept workout at the same time
- **WHEN** a workout was set aside and the app starts, and both callers of the restore run together
- **THEN** the workout opens one time with all sets, and nothing says that there is no workout

#### Scenario: Apple takes the sign-in back, or the under-18 delete
- **WHEN** the app signs the member out by itself
- **THEN** Plus of that account is not open on this phone at once

#### Scenario: still works: close the app in the middle of a workout
- **WHEN** a member closes the app in the middle of a workout and opens it
- **THEN** the workout is there with all sets, and "Finish" saves it one time

### Requirement: The member's own pause stays
A set that was done before a running pause began SHALL NOT end that pause, also when the pause was made by hand.

#### Scenario: a watch set from before the pause arrives late
- **WHEN** a set is done on the watch at 10:05, the member taps Pause on the phone at 10:10, and the set reaches the phone at 10:20
- **THEN** the set is saved with its own time, the workout stays paused since 10:10, and the break is not counted as workout time

#### Scenario: still works: a set done after the pause began
- **WHEN** the workout is paused by hand at 10:10 and a set is done at 10:15
- **THEN** the pause ends at 10:15, as before

### Requirement: Files and texts hold own workouts only

#### Scenario: sample data and one own workout
- **WHEN** the sample data is loaded and the member logged one workout
- **THEN** "Save my history", the gym's report and "Ask your own AI" hold that one workout only

#### Scenario: sample data only
- **WHEN** only the sample data is there
- **THEN** "Save my history" says that there is nothing to save yet

#### Scenario: the sample data is removed
- **WHEN** the member removes the sample data
- **THEN** the home screen widget is redrawn at once

### Requirement: The neighbours stay the same

#### Scenario: still works: a really signed-out phone loses the record
- **WHEN** a member signs out
- **THEN** Plus of that account is not open on this phone

#### Scenario: still works: a backup file reads and restores
- **WHEN** a member downloads the data and restores it
- **THEN** all workouts come back

#### Scenario: still works: sign in on a second phone brings all back
- **WHEN** a member signs in on a second phone
- **THEN** all workouts, routines and weights come back, with no doubles

#### Scenario: still works: the backup line names the true reason
- **WHEN** changes wait for the internet, the server or a sign-in
- **THEN** the line names that reason, as now

#### Scenario: still works: delete a workout
- **WHEN** a member deletes a workout
- **THEN** it leaves History, Health Connect and the widgets, and its photos go

#### Scenario: still works: records after an edit
- **WHEN** a member edits a past workout
- **THEN** its records are right at once

#### Scenario: still works: import the same file again
- **WHEN** a member imports the same Hevy or Strong file again
- **THEN** no workout comes twice

#### Scenario: still works: the spreadsheet with no sample data is the same, letter for letter
- **WHEN** a member with no sample data saves the history
- **THEN** the file is the same as before this change
