# phone-saves

How the app saves on the phone when two saves meet.

## ADDED Requirements

### Requirement: A big save waits for its turn
The app SHALL take the write place of the database before a big save reads or changes anything, SHALL try for about 3 seconds while another save has it, and SHALL run the job of the big save one time only.

#### Scenario: A new member is set up while the app saves something else
- **WHEN** a new member is verified and a small save of the app lands at the same moment
- **THEN** the app is set up, the Workout tab opens, and "Kilograms or pounds?" does not show

#### Scenario: Another save holds the database for a moment
- **WHEN** another save has the write place for less than 3 seconds
- **THEN** the big save waits for it, and both are saved

#### Scenario: The database stays busy
- **WHEN** the write place does not come free in about 3 seconds
- **THEN** the member gets the answer of today, nothing is half saved, and the next try works

#### Scenario: Another fault is not tried again
- **WHEN** a big save fails for another reason, for example a full phone
- **THEN** it stops at once, and nothing of it stays

### Requirement: A small save never waits for a big one
The app SHALL refuse a small save at once while a big save has the write place, so it can never land after an erase.

#### Scenario: A small save comes during the setup
- **WHEN** a small mark of the app is saved while the setup runs
- **THEN** the setup is saved, the mark is refused at once, and the same mark can be saved after it

#### Scenario: A small save comes during an erase
- **WHEN** a small mark of the person before is saved while "Erase all data" runs
- **THEN** the mark is not on the phone after the erase

### Requirement: The app starts while another save is busy
The app SHALL try the start-up step again for about 3 seconds while another save has the database.

#### Scenario: Another save at the start
- **WHEN** another save has the database for a moment while the app starts
- **THEN** the app starts

### Requirement: Each big save goes this way
Every big save with its own link SHALL use this one way.

#### Scenario: Somebody writes a new big save outside it
- **WHEN** a file of the app starts such a save by itself
- **THEN** a test is red and names the file

### Requirement: The neighbours stay as they are
The app SHALL keep its behaviour in each journey that uses a big save.

#### Scenario: still works: join, sign in with a phone number, welcome back and the questions
- **WHEN** a member comes in by one of these ways
- **THEN** there is one profile and the whole exercise list

#### Scenario: still works: restore from a file, restore from Drive, undo of a restore and sign in on a new phone
- **WHEN** a member brings her data back
- **THEN** the same workouts, photos and records are there as before this change

#### Scenario: still works: Erase all data, Load demo data, Remove demo data and Hevy import
- **WHEN** a member does one of these
- **THEN** it ends as before this change

#### Scenario: still works: first start and update of the app
- **WHEN** the app starts for the first time or after an update
- **THEN** it opens as before

