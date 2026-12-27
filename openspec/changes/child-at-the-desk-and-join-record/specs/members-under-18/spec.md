# Members under 18 and the join record

## ADDED Requirements

### Requirement: A child is added only with a guardian's yes
The desk MUST type the name of the parent or guardian who agreed before a new member under 18 is saved.

#### Scenario: a child is added without a name
- WHEN the birth date is under 18 and the box "Parent or guardian who agreed" is empty
- THEN nothing is saved, and the box is marked with what to do, together with every other wrong box

#### Scenario: a child is added with a name
- WHEN the name is typed
- THEN the member is saved with the name, the day and the staff name

#### Scenario: an old yes stays
- WHEN a member with a yes is edited after their 18th birthday and the birth date is not changed
- THEN the yes stays in the record

#### Scenario: a second desk has the form open
- WHEN another desk saves the same member from a form that was opened before the yes, and changed only the number
- THEN the yes stays

#### Scenario: a wrong birth date is corrected to an adult one
- WHEN the desk changes the birth date to an adult one
- THEN the box goes and no yes is kept

#### Scenario: the same person is on the list
- WHEN the desk picks "Same person"
- THEN no box is shown; a typed birth date under 18 is not saved on that person when the record has no yes, and the form says that the birth date and the parent or guardian are not saved and where to add them

#### Scenario: the page of a child
- WHEN the desk opens the page of a member under 18
- THEN it says who agreed and when, or "Not asked yet"

#### Scenario: the 18th birthday
- WHEN the person turns 18 today
- THEN no box is shown

#### Scenario: an edit makes a member under 18
- WHEN the desk types a date under 18 for a member who had none
- THEN the name must be typed before the save

#### Scenario: children in an Excel list
- WHEN a file has members under 18
- THEN all rows come in, and the preview says how many people need a parent or guardian, each person once

### Requirement: A join record has an end
The server MUST delete a join record after 12 months and MUST keep one free trial for each number at a gym.

#### Scenario: a record of 366 days
- WHEN the nightly clean-up runs
- THEN the record is gone, and the gym's enquiry stays

#### Scenario: a free trial of 366 days
- WHEN the nightly clean-up runs
- THEN only a coded form of the number, the gym and the day are left, and a second free trial is still refused

### Requirement: The notice says what is true
The privacy notice MUST name the join record's time, the health tick and the gym's own list of members under 18, in English and Hindi. The data agreement MUST name the gym's duty for members under 18.

#### Scenario: a parent reads the notice
- WHEN they open "Under 18"
- THEN they read who asks for the yes and whom to ask for deletion

#### Scenario: still works: an adult is added with no birth date
- WHEN the desk adds a member and leaves the date empty
- THEN nothing new is shown

#### Scenario: still works: an old member under 18 is edited
- WHEN the desk changes their number and leaves the box empty
- THEN it is saved, and only a calm line is shown

#### Scenario: still works: a list is imported
- WHEN a list with no birth dates is imported
- THEN the preview and the rows are as before

#### Scenario: still works: an offline desk adds a member
- WHEN the desk has no internet
- THEN the member and the yes are kept and sent as before

#### Scenario: still works: a person asks for a second free trial
- WHEN the same number asks again at the same gym, also after 12 months
- THEN it is refused as before

#### Scenario: still works: the nightly clean-up
- WHEN one gym's part fails
- THEN the other gyms and rules still run

#### Scenario: still works: members see no new tick
- WHEN a member opens the app after the text change
- THEN the app does not ask again

#### Scenario: owners are asked one time, for the version of 24 Dec 2026
- WHEN an owner who accepted an older version signs in
- THEN the panel asks them one time to accept version 2026-12-24 and says why; after that it does not ask again
