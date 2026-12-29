## ADDED Requirements

### Requirement: The app reads spreadsheets with a repaired library

The member app and the gym panel SHALL read spreadsheet files with one and the same version of the library, 0.20.2 or newer.

#### Scenario: A member imports a spreadsheet
- **WHEN** a member chooses a .xlsx file of Hevy on the import page
- **THEN** the page shows the same workouts, sets and dates as before this change

#### Scenario: Somebody adds an old version again
- **WHEN** a change puts another or an older version of the library into the repository
- **THEN** a test is red before it reaches the main code

#### Scenario: still works: import of a .csv
- **WHEN** a member chooses a .csv of Hevy or Strong
- **THEN** the page shows the same workouts as before this change

#### Scenario: still works: a file that cannot be read
- **WHEN** a member chooses a file that is not a list of workouts
- **THEN** the page says why and asks for the right file, and nothing is saved

#### Scenario: still works: the gym panel's import and export
- **WHEN** a gym imports or exports a member list
- **THEN** the panel works as before, with the same version of the library
