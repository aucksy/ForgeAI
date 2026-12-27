# saved-data

## ADDED Requirements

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

#### Scenario: still works: delete a workout
- **WHEN** a member deletes a workout
- **THEN** it leaves History, Health Connect and the widgets, and its photos go

#### Scenario: still works: the spreadsheet with no sample data is the same, letter for letter
- **WHEN** a member with no sample data saves the history
- **THEN** the file is the same as before this change
