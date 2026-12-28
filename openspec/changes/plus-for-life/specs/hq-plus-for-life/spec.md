# hq-plus-for-life

## ADDED Requirements

### Requirement: HQ shows the places and has the switch
HQ SHALL show one card "Plus for life" on the System page with totals only, and a switch that starts or stops the offer.

#### Scenario: the card
- **WHEN** Aakash opens System with 37 places taken and the offer on
- **THEN** the card says "37 of 200 places given. 163 left." and "The offer is on."

#### Scenario: starting the offer
- **WHEN** he taps "Start the offer" and confirms
- **THEN** the card says "The offer is on." within 5 seconds and the HQ log has one line with his sign-in

#### Scenario: stopping the offer
- **WHEN** he taps "Stop the offer" and confirms
- **THEN** no new member gets the gift, and every member who has it keeps it

#### Scenario: the change fails
- **WHEN** the server does not answer
- **THEN** the card says "Not saved. Try again." and shows the state that is true on the server

#### Scenario: no names
- **WHEN** HQ reads the offer
- **THEN** the answer holds the places, the taken places, the switch and the time of the change, and nothing about a person

### Requirement: HQ rings at 180 and at 200
HQ SHALL ring Aakash's phone and send the email one time when 180 places are taken and one time when all places are taken.

#### Scenario: 180 places at day
- **WHEN** the 180th place is taken at 15:00 India time
- **THEN** within 10 minutes the alert says "Plus for life: 180 of 200 places are given"

#### Scenario: 180 places at night
- **WHEN** the 180th place is taken at 23:30 India time
- **THEN** the alert comes after 08:00

#### Scenario: 200 places
- **WHEN** the last place is taken
- **THEN** within 10 minutes, also at night, the alert says "Plus for life: all 200 places are given"

#### Scenario: from 150 to 200 between two checks
- **WHEN** both numbers are passed between two checks
- **THEN** only the alert for 200 comes

#### Scenario: still works: the other HQ alarms
- **WHEN** the check for this offer fails or is slow
- **THEN** the other alarms and the pop-ups go out as before

#### Scenario: still works: the storage card
- **WHEN** the new read of this offer fails
- **THEN** the System page still shows "Gym server storage" and the other cards

### Requirement: Nobody but the server can give or read a gift
The database SHALL refuse every direct read and write of the offer and the gifts from a phone or a website.

#### Scenario: a signed-in member tries to write a gift
- **WHEN** a signed-in or signed-out caller reads or writes the two tables, or calls the HQ functions
- **THEN** the database refuses

#### Scenario: a signed-out caller asks for the gift
- **WHEN** a caller with no sign-in calls the member function
- **THEN** the database refuses
