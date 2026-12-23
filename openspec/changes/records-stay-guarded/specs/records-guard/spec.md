## ADDED Requirements

### Requirement: The owner is told when MettleUp opens the gym's records

#### Scenario: HQ opens emergency access
- WHEN HQ opens a gym's records for 15, 30 or 60 minutes
- THEN each owner of that gym gets an urgent alert with the minutes, in the bell and as a pop-up, within about a minute

#### Scenario: the alert cannot be saved
- WHEN the alert row cannot be written
- THEN the records do not open, and HQ says that it failed

#### Scenario: the desk and trainers
- WHEN the alert is there
- THEN a desk person and a trainer do not see it

#### Scenario: opened two times
- WHEN HQ opens the records again on the same day
- THEN the owner gets a second alert

#### Scenario: the owner opens the access
- WHEN the owner lets support look
- THEN no alert comes, and the list shows it as before

#### Scenario: still works: open and close
- WHEN HQ gives a short reason, a wrong number of minutes or a gym that is gone
- THEN the same refusals come as before, and no alert is made

#### Scenario: still works: another alert
- WHEN a member joins, asks or pays
- THEN the bell and the pop-up work as before

### Requirement: The words about access are true

#### Scenario: the card
- WHEN an owner opens "MettleUp access"
- THEN the card says that MettleUp can open the records itself in an emergency, and that an alert comes at once

### Requirement: The backup holds no PIN, no sign-in code and no phone-proof key

#### Scenario: the nightly copy
- WHEN the copy is made
- THEN the text of the copy holds no row of gym_staff_pins, gym_signin_codes and phone_code_settings, and names them as left out

#### Scenario: still works: nightly copy
- WHEN the nightly job runs
- THEN every other table is in the copy, and HQ shows the backup as good

#### Scenario: restore
- WHEN the copy is restored into an empty database
- THEN every other table is the same as before, the three tables are empty, and the tool prints the two steps to do

#### Scenario: still works: old copy
- WHEN a copy from before this change is restored
- THEN it works as before, with the three tables

#### Scenario: still works: PIN
- WHEN an owner signs in with a PIN on the live server after the change
- THEN it works as before
