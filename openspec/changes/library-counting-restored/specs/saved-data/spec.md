# saved-data (delta of library-counting-restored)

In all scenarios the library counts Dumbbell Curl for two dumbbells. "As typed" = the member's choice "Weight as typed", or what a Hevy import sets.
"The list" = the item in the account copy that says how library exercises count and are logged.

## ADDED Requirements

### Requirement: Totals stay the same after a restore from the account
After a bring-back on a phone without sets of an exercise, that exercise SHALL count and be logged as on the phone that sent the copy.

#### Scenario: returning member on a new phone, as typed
- **WHEN** Dumbbell Curl counts as typed on the updated old phone, with 24 kg x 10, and the member signs in on a new phone and brings the workouts back
- **THEN** the set shows 240 kg, not 480 kg, in the workout, the history and the week total, and the records are the same as on the old phone

#### Scenario: a reinstall or "Start over" on the same phone
- **WHEN** the updated app was opened once with internet, and the member then reinstalls or starts over and restores
- **THEN** the totals are the same as before

#### Scenario: a real Hevy import
- **WHEN** the counting came from a Hevy import and the member changed nothing by hand
- **THEN** totals, records and the week total are the same on the new phone

#### Scenario: the next workout on the new phone
- **WHEN** the member then logs Dumbbell Curl 24 kg x 10 there
- **THEN** the new set shows 240 kg

#### Scenario: the counting was changed half-way
- **WHEN** the old phone has 20 kg x 10 from before the change (400 kg) and 24 kg x 10 from after it (240 kg)
- **THEN** the new phone shows 400 kg and 240 kg

#### Scenario: an added weight stays
- **WHEN** an import made a "reps only" library exercise into "body weight + weight" on the old phone
- **THEN** the added weight is shown on the new phone

### Requirement: The list reaches the account without the member doing anything
The first copy after the update SHALL send the list, and no workout again.

#### Scenario: nobody changes anything after the update
- **WHEN** the updated app is opened with internet, and no workout is running
- **THEN** the list is in the account after that copy, no workout was sent again, and the next copy sends nothing

#### Scenario: no internet at that moment
- **WHEN** the list cannot be sent
- **THEN** it waits like any other change and goes when the internet is back

### Requirement: Two phones never erase each other's settings
A phone SHALL join its own changes with the list in the account before it sends it. For one exercise the newest real change SHALL win.

#### Scenario: two phones, two lists
- **WHEN** phone 1 changed Dumbbell Curl and phone 2 changed Lateral Raise
- **THEN** the account holds both after both phones sent their copy

#### Scenario: the newest real change wins
- **WHEN** both phones changed the same exercise after the update, and the older change is sent last
- **THEN** the account keeps the newer one, and a phone that only received a setting never counts as having changed it

#### Scenario: an old setting never beats a newer one
- **WHEN** a phone holds a setting from before the update, and the account holds a newer real change of the same exercise
- **THEN** after the sign-in on that phone the account still holds the newer one

#### Scenario: the library itself is corrected in an app update
- **WHEN** a new app version counts a library exercise another way, and the member never changed it
- **THEN** the phone makes no row for it and sends nothing

#### Scenario: only the list cannot be read
- **WHEN** the account's list cannot be read, or it is damaged
- **THEN** the workouts are sent as always; the list waits and is tried again, and a damaged list counts as no list

#### Scenario: a phone without a list
- **WHEN** a phone never changed a library exercise
- **THEN** it sends no list and never deletes the list of another phone

#### Scenario: back to the library's way
- **WHEN** the member goes back from as typed to two dumbbells
- **THEN** a new phone counts new sets for two dumbbells, and the old sets keep their totals

### Requirement: Nothing changes by itself on a phone in use
A bring-back SHALL leave the counting of an exercise alone when a set of it was logged, edited or imported on this phone.

#### Scenario: a phone in use
- **WHEN** this phone has 20 kg x 10 for two dumbbells (400 kg), and the account's list says as typed
- **THEN** the set still shows 400 kg, new sets count two dumbbells, and no workout is sent because of it

#### Scenario: a workout starts while the copy is read
- **WHEN** a background bring-back is reading and the member starts a workout
- **THEN** nothing is written until the workout is over; the next copy then brings it back

### Requirement: A restore in steps ends with the same totals
The result SHALL be the same whether the copy comes back in one run or in several.

#### Scenario: two bring-backs in a row
- **WHEN** a sign-in on the welcome screen runs the bring-back twice
- **THEN** the set shows 240 kg after both

#### Scenario: the read is cut
- **WHEN** the internet goes away while the copy is read
- **THEN** nothing is written, and the next bring-back shows 240 kg

#### Scenario: the item comes later
- **WHEN** the first bring-back found no list in the account, the old phone sends it later, and the member taps "Bring back my workouts"
- **THEN** nothing on the new phone changes by itself (its totals stay as they are; card R-1332), and it sends nothing

### Requirement: Old app versions and old copies keep working
The list SHALL not disturb an app that does not know it.

#### Scenario: an old app reads the new copy
- **WHEN** a phone with an old app version brings the copy back
- **THEN** it leaves the list out without an error, rest times come back, and the list stays in the account

#### Scenario: a copy that an old app made
- **WHEN** a new phone restores a copy without the list
- **THEN** the workouts come back as today, and this phone sends no guess

#### Scenario: a value from a newer app
- **WHEN** a row holds a value or a place that this version does not know
- **THEN** the exercise is left alone for it, and the row stays complete in the account

### Requirement: The backup file keeps totals on both sides
A restore from a file SHALL keep the totals of the file's workouts, and with "Add to what's here" also those of this phone.

#### Scenario: replace, and the file counts the library's way
- **WHEN** this phone counts Dumbbell Curl as typed, and the file has 20 kg x 10 for two dumbbells
- **THEN** the set shows 400 kg, not 200 kg

#### Scenario: add, and this phone has old sets
- **WHEN** this phone has 20 kg x 10 for two dumbbells (400 kg), and the file has 24 kg x 10 as typed
- **THEN** they show 400 kg and 240 kg

#### Scenario: undo while signed in
- **WHEN** a file restore was copied to the account, and the member takes the restore back
- **THEN** the member's own workouts and every exercise count as before the restore, on this phone and on a new one, for both ways to take it back (the message after the restore, and Settings)

### Requirement: Neighbours stay the same
These journeys SHALL work as before.

#### Scenario: still works: a member without a counting of their own
- **WHEN** no library exercise was changed
- **THEN** no list is made and nothing is sent

#### Scenario: still works: an own exercise with the library's name
- **WHEN** the copy or the phone holds an own exercise with the name of a library one
- **THEN** its sets keep their total (all R-1260 tests stay green), also when the account has a list

#### Scenario: still works: Start fresh, erase, another account
- **WHEN** the member starts fresh, erases the phone, or another account signs in
- **THEN** the list goes to the 7-day bin with the rest, nothing of it stays on the erased phone, and it never goes to the other account

#### Scenario: still works: signed out, demo data, under 18
- **WHEN** nothing may be sent today
- **THEN** the list is not sent either
