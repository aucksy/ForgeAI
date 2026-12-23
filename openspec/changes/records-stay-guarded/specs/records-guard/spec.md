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
- THEN the bell and the pop-up work as before, with their own title

#### Scenario: a group of gyms
- WHEN HQ opens the records of one branch
- THEN the owner sees the alert, with that gym's name, in each branch of the group

#### Scenario: not opened for a week
- WHEN the owner does not open the panel for 8 days
- THEN the alert is still in the bell, not in History

#### Scenario: together with other news
- WHEN this alert comes together with news from members
- THEN the notice has the title "MettleUp: your records were opened" and this line first

#### Scenario: still works: PIN alert
- WHEN a staff PIN is changed
- THEN its alert comes as before

### Requirement: The words about access are true

#### Scenario: the card, Settings, the home page and the agreement
- WHEN an owner reads about access in any of these places, in any language of that place
- THEN it says that MettleUp can open the records itself in an emergency, for up to one hour, and the card and the agreement say that an alert comes at once

### Requirement: The backup holds no PIN, no sign-in and no key that proves a number

#### Scenario: the nightly copy
- WHEN the copy is made
- THEN it holds no row of gym_staff_pins, gym_signin_codes, gym_sessions and phone_sign_key, also not in base64, and names them as left out

#### Scenario: a new table with a secret
- WHEN a later change adds a column with a name like secret, token, hash, pin, key or code
- THEN the test is red until somebody writes why it may be in the copy, or leaves it out

#### Scenario: still works: nightly copy
- WHEN the nightly job runs
- THEN every other table is in the copy, HQ shows the backup as good, and the call keeps its limit of 8 seconds

#### Scenario: restore
- WHEN the copy is restored into an empty database
- THEN every other table is the same as before, the left-out tables are empty, and the tool prints the steps to do

#### Scenario: restore into a database that has rows there
- WHEN a left-out table is not empty in the target
- THEN the tool stops before it writes, and says which table

#### Scenario: still works: same account after a restore
- WHEN a phone member signs in after a restore and a new signing key
- THEN they get the same account with their workouts

#### Scenario: still works: old copy
- WHEN a copy from before this change is restored
- THEN it works as before, with its tables

### Requirement: The key that proves a number can change

#### Scenario: before the new key
- WHEN phone_sign_key has no row
- THEN proofs, the caller address and the question credits work as today

#### Scenario: during the change
- WHEN the new key is in the database and the Worker still signs with the old one, inside `old_ok_until`
- THEN a proof works

#### Scenario: after the change
- WHEN `old_ok_until` is past
- THEN a message signed with the old key is refused, and one signed with the new key works

#### Scenario: still works: PIN
- WHEN an owner signs in with a PIN on the live server after the change
- THEN it works as before
