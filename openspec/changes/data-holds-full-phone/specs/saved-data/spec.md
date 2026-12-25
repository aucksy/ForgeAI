# saved-data

States that do not apply to this change: unverified, verified, paused, request pending, plan expired and no gym. Saved workouts, records and imports work the same in each of them.

## ADDED Requirements

### Requirement: Deletes, records and one-time repairs (today)
The app SHALL delete a workout, tell Health Connect and the home screen widgets, and work out the records of its exercises again. One-time repairs SHALL run at the app start and after a restore, and SHALL never stop the app from opening.

#### Scenario: still works: delete a workout
- **WHEN** a member deletes a workout from History or from its page
- **THEN** it leaves History, Health Connect and the widgets, its photos go, and the records of its exercises are right

#### Scenario: still works: app start
- **WHEN** a one-time repair fails at the app start
- **THEN** the app opens as always

### Requirement: A workout delete is all or nothing
The app SHALL delete a workout and put the records of its exercises right in one step.

#### Scenario: the app closes in the middle of a delete
- **WHEN** the app is closed after the workout is deleted and before its records are worked out
- **THEN** at the next start the workout, its sets and its records are all still there

#### Scenario: the delete itself fails
- **WHEN** the phone refuses to delete the workout, for example because its storage is full
- **THEN** the workout and its records are both still there, and the app says that the delete failed

#### Scenario: only the records step fails
- **WHEN** the records cannot be worked out while a workout is deleted
- **THEN** the workout is deleted, the app says so, and the records are worked out again later by themselves

#### Scenario: the exercises of the workout cannot be read
- **WHEN** a member deletes a workout and its exercises cannot be read
- **THEN** nothing is deleted, and the app says that the delete failed

#### Scenario: offline
- **WHEN** a member with no internet deletes a workout
- **THEN** it is deleted on the phone at once, and it leaves the account at the next copy

### Requirement: Records are rebuilt all or nothing
The app SHALL keep the old records of an exercise until the new ones are written, and SHALL end later what a close or an error stopped.

#### Scenario: the app closes right after a restore
- **WHEN** a member restores a backup, or signs in and the workouts come back, and the app is closed before the records are worked out
- **THEN** the records of all exercises are worked out by themselves after the next start

#### Scenario: the app closes right after an edit
- **WHEN** a member saves changes to a past workout and the app is closed before the records are worked out
- **THEN** the changes are saved, and the records are worked out by themselves after the next start

#### Scenario: the records step of an import fails
- **WHEN** an import ends and the records of an exercise that counts from a chosen day cannot be worked out
- **THEN** the imported workouts stay, the log names the step, and the records are worked out again later by themselves

#### Scenario: the app closes during a record repair
- **WHEN** the app is closed between the clear and the rebuild of the records of an exercise
- **THEN** the old records are still there, and the repair runs again at the next start

#### Scenario: a returning member with an old backup
- **WHEN** a member restores an old backup and the app is closed while the records are repaired
- **THEN** no exercise is without records, and the next start ends the repair

#### Scenario: a past workout is saved and its records fail
- **WHEN** a member saves a past workout and the records step fails
- **THEN** the workout is saved, and the records are worked out again later by themselves

#### Scenario: no save waits for ever
- **WHEN** records are rebuilt after a copy from the account came in
- **THEN** the next save of the member ends as always

### Requirement: Small steps of routines and imports are all or nothing
The app SHALL NOT leave half a routine or half an exercise behind.

#### Scenario: a routine copy stops half way
- **WHEN** the app is closed while a routine is duplicated, or saved from a workout
- **THEN** there is no new routine, and the member can do it again

#### Scenario: a new exercise from a link stops half way
- **WHEN** the app is closed while a link brings in an exercise that the member does not have
- **THEN** the exercise is there with its right type, or it is not there

#### Scenario: the exercise list is filled half way
- **WHEN** the app is closed while it fills an empty exercise list
- **THEN** the list is still empty, and the next start fills it with all exercises

#### Scenario: Health Connect is not told
- **WHEN** the app is closed after a workout is deleted and before Health Connect has removed it
- **THEN** the app removes it from Health Connect later by itself

#### Scenario: the undo of a restore stops half way
- **WHEN** the app is closed while the undo takes the restored photos away
- **THEN** all these photos are still listed, and the member can tap "Undo" again

### Requirement: A failed read changes nothing
The app SHALL NOT treat a mark that it cannot read as a mark that is not there.

#### Scenario: the done mark of the imported times cannot be read
- **WHEN** the mark of the imported-times repair cannot be read at the app start
- **THEN** no workout moves, the log names the repair, and the next start tries again

#### Scenario: the first starts cannot be read
- **WHEN** a member imports a file again and the list of first starts cannot be read
- **THEN** nothing is imported, and the import screen shows the error that it shows today for a failed import

#### Scenario: a link with new exercises
- **WHEN** a member saves routines from a link and the list of guessed exercise types cannot be read
- **THEN** no exercise and no routine is made, and the screen says that nothing was changed

#### Scenario: the marks of a folder cannot be read
- **WHEN** a gym folder or a linked folder is updated and the notes about the member's own edits cannot be read
- **THEN** the folder stays as it is, and the member's own edits are not written over

#### Scenario: each repair leaves a trace
- **WHEN** any one-time repair fails at the app start or after a restore
- **THEN** the log has one line with the name of that repair

#### Scenario: a new member
- **WHEN** a new member opens the app for the first time
- **THEN** each repair finds nothing to do, writes its mark, and no workout changes later

### Requirement: Settings tells the truth on a full phone
The app SHALL NOT say that the workouts are saved to the account when it could not look at what changed.

#### Scenario: the phone is full
- **WHEN** a signed-in member has a full phone and the copy to the account cannot start
- **THEN** Settings shows "Your phone's storage is full, so your newest changes are not saved to your account yet. Free some space on this phone, and MettleUp tries again by itself."

#### Scenario: the copy cannot start for another reason
- **WHEN** the copy cannot start and the phone is not full
- **THEN** Settings shows "Your workouts will be saved on MettleUp in a moment." and the time of the save before

#### Scenario: the phone hides the reason
- **WHEN** the copy cannot start, the error does not name the storage, and less than 30 MB is free
- **THEN** Settings shows the line about the full storage

#### Scenario: space again
- **WHEN** Settings stays open, the member frees some space, comes back to the app and the copy works
- **THEN** the line changes by itself and says that the workouts are saved, with the new time

#### Scenario: signed out on a full phone
- **WHEN** nobody is signed in and the phone is full
- **THEN** Settings shows the sign-in card as now, and no line about the account

### Requirement: The neighbours stay the same

#### Scenario: still works: records after an edit
- **WHEN** a member edits a past workout
- **THEN** its records are right at once

#### Scenario: still works: import the same file again
- **WHEN** a member imports the same Hevy or Strong file again
- **THEN** no workout comes twice

#### Scenario: still works: restore a backup and undo it
- **WHEN** a member restores a backup and then taps "Undo"
- **THEN** the phone holds what it held before, with its own photos

#### Scenario: still works: sign in on a second phone
- **WHEN** a member signs in on a second phone
- **THEN** all workouts, routines and weights come back, with no doubles

#### Scenario: still works: sign in with another account
- **WHEN** another person signs in after the choice to erase the phone
- **THEN** nothing of the first person goes to the second account

#### Scenario: still works: duplicate a routine
- **WHEN** a member duplicates a routine or saves a workout as a routine
- **THEN** the new routine has all exercises, and the limit of 4 routines on Basic counts as now

#### Scenario: still works: start records fresh
- **WHEN** a member starts the records of an exercise fresh and deletes a later workout
- **THEN** the records still count from the chosen day

#### Scenario: still works: the waiting list
- **WHEN** work of another kind waits in the app, for example an answer to the gym
- **THEN** it is sent as now, one time

#### Scenario: still works: exercise clips
- **WHEN** a member opens exercises with clips
- **THEN** the clips are kept as now; the clip switch stays off
