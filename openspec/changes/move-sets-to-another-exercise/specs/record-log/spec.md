# record-log

## ADDED Requirements

### Requirement: The record log is repaired only at its top (today)
After an edit, a delete, an import, a restore or a cloud copy the app SHALL check only the workouts with the heaviest set and the best estimated strength again. This is how it works before this change, and it is the fault that the next requirement repairs.

#### Scenario: A record in the middle is missing (today)
- **WHEN** the workouts are 80, a wrong 140, 90 and 100 kg, and the 140 is corrected to 70
- **THEN** the log holds 80 and 100, and 90 is missing

### Requirement: The record log is right after every change
After an edit, a delete, an import, a restore, a cloud copy or the removal of demo data, the stored record log of each changed exercise SHALL hold a row for each workout that beat everything before it, in the order of the workouts.

#### Scenario: The record log is right after an edit
- **WHEN** the workouts are 80, 140, 90 and 100 kg and the 140 is corrected to 70 or its workout is deleted
- **THEN** the log holds 80, 90 and 100

#### Scenario: A later record that is not true any more goes
- **WHEN** the workouts are 80, 85, 90 and 95 kg and the 85 is corrected to 100
- **THEN** the log holds 80 and 100

#### Scenario: A second phone gets the whole log
- **WHEN** a member signs in on a second phone and 80, 90 and 100 kg come from the cloud copy
- **THEN** the log holds all three, and the strength trend shows the earlier months

#### Scenario: Easy week and "Start records fresh"
- **WHEN** one of the workouts is in an easy week, or the records of the exercise count from a day
- **THEN** the easy week has no record row, and nothing before that day has one

#### Scenario: A lighter set after an easy first week
- **WHEN** the first workout of an exercise is 100 kg x 5 in an easy week, the next one is 95 kg x 12, and the log is repaired
- **THEN** the 95 kg has no strength record, because a lighter set is never one, also when Finish stored it before

#### Scenario: A phone that has the gap already
- **WHEN** the app is updated on a phone whose log misses a record or has one that is not true
- **THEN** every exercise is repaired once in the background after the start, and a workout can be finished meanwhile

#### Scenario: The app closes during the repair
- **WHEN** the app is closed after the save and before the log is ready
- **THEN** the log is repaired by itself at a later start, as today

### Requirement: An edited workout keeps both cards of one exercise
When a finished workout has the same exercise twice, the editor SHALL show two exercises, each with its own sets, note, superset and Previous, and Save SHALL keep them apart.

#### Scenario: Open and save without a change
- **WHEN** a workout has Bench 100 kg x 5 and a back-off Bench 80 kg x 10, and the member opens the edit and saves
- **THEN** the saved sets are the same as before, and the next back-off Bench shows Previous 80 kg x 10

#### Scenario: Another note on each card
- **WHEN** the two cards have different notes
- **THEN** the edit opens, which is refused today

#### Scenario: Two notes on one card of an old workout
- **WHEN** an older workout has no card numbers and two notes for one exercise
- **THEN** the edit is refused with the same words as today

#### Scenario: Previous in the editor after the counting was changed
- **WHEN** 50 kg was logged as "Weight as typed" and the exercise is now "Two dumbbells"
- **THEN** Previous in the editor shows 25 kg, as in a running workout

#### Scenario: Previous in the editor after an easy week
- **WHEN** the workout before the edited one was in an easy week
- **THEN** Previous in the editor is the workout before the easy week, as in a running workout
