## ADDED Requirements

### Requirement: Visits by location before this change (today)
The app SHALL offer the QR scan after a workout when it could not tell where the phone was. When the phone says "far", it offers the scan at most 3 times ever, and never to a member who was found once. A visit that could not be sent waits for 48 hours and then goes without a word.

#### Scenario: baseline of visits by location (today)
- **WHEN** a regular member of 0.89.0 saves a workout and both looks said "far"
- **THEN** the page after the workout has no word about the visit

### Requirement: The scan is offered when the phone did not find the member
After the save, the app SHALL say that the phone did not find the member at the gym, with the button "Scan QR", at most once a day.

#### Scenario: a regular member
- **WHEN** a member whose phone was found at the gym before saves a workout, and each look said "far"
- **THEN** the page has the card "Your phone did not find you at the gym during this workout. At the gym? Scan the QR to check in." with "Scan QR"

#### Scenario: the scan from the card
- **WHEN** the member taps "Scan QR", scans the poster and taps "Check in"
- **THEN** the visit is saved, the way back leads to the page of the workout, and the card is gone

#### Scenario: a member in a workout offer
- **WHEN** a member who is in a running offer is not found
- **THEN** the card says "For your gym's workout offer, check in by hand: scan the QR at your gym.", on each such day, also after 3 cards without use

#### Scenario: a visit challenge runs
- **WHEN** the gym's challenge counts visits and the member is not found
- **THEN** the card says "To take part in your gym's challenge, check in by hand: scan the QR at your gym."

#### Scenario: trains at home
- **WHEN** a member without an offer and without a visit challenge trains at home on 5 days in a row
- **THEN** the card comes on the first 3 days and not on the other 2

#### Scenario: back at the gym
- **WHEN** after that the phone is found at the gym one time, or a QR scan works
- **THEN** the card can come again, up to 3 times in a row

#### Scenario: the day has its visit
- **WHEN** the member checked in by QR or by location that day
- **THEN** there is no card

#### Scenario: second workout of the day
- **WHEN** the card was on the screen after the first workout of the day
- **THEN** it does not come after the second one

#### Scenario: not for this person
- **WHEN** the member is under 18, comes with a pass, is not verified, or is in a gym without check-in by location
- **THEN** there is no card, and the Gym tab keeps "Check in"

### Requirement: A visit waits for 7 days
The phone SHALL keep a visit that was not sent for 7 days, send it as soon as there is internet, and say how long there is time.

#### Scenario: 5 days without internet
- **WHEN** a member trains at the gym without internet on Monday and opens the app on Saturday, and the server takes 7 days
- **THEN** the gym has the visit on Monday with the time of the look, and a workout offer counts Monday

#### Scenario: the words with the new server
- **WHEN** the server said `visitDays` 7 and the visit cannot be sent after the save
- **THEN** the page says "Your visit at {gym} is not sent yet. Open MettleUp with internet in the next 7 days, so that your gym gets it."

#### Scenario: the words with the server of today
- **WHEN** the server has not said `visitDays`
- **THEN** the same sentence says "in the next 2 days"

#### Scenario: a visit on each of 7 days
- **WHEN** the phone has no internet for 7 days with a workout at the gym each day
- **THEN** all 7 visits are sent, the oldest first

#### Scenario: a late visit and a newer offer
- **WHEN** a visit arrives 5 days late, the window of its offer has ended, and the gym already runs a newer offer
- **THEN** the visit is saved on its real day, it does not count for the older offer, and no sentence says that it does

#### Scenario: the app was closed after the save
- **WHEN** the phone closes the app before the visit was made, and the member opens it 3 days later
- **THEN** the visit is made and sent for its real day

### Requirement: A visit that waits or is lost is told
"My membership" SHALL say when a visit waits, and when it could not be saved, with the next step.

#### Scenario: a visit waits
- **WHEN** a visit waits and My gym is opened without internet
- **THEN** the card says "Your visit on 28 Dec is not sent yet. MettleUp sends it when there is internet."

#### Scenario: with internet
- **WHEN** My gym is opened with internet
- **THEN** the visit goes out, and no line about waiting flashes

#### Scenario: lost with the server of today
- **WHEN** a visit is 3 days old and the server answers TOO_OLD
- **THEN** the card says "Your visit on 28 Dec was not saved. Ask the front desk to add it." with "Got it"

#### Scenario: the member taps "Got it"
- **WHEN** the member taps "Got it"
- **THEN** the line goes and does not come back after a restart

#### Scenario: the owner switched the spot off
- **WHEN** a visit of yesterday is refused because check-in by location is off
- **THEN** the card says that the visit was not saved; for a visit of the same day the QR card comes, as before

#### Scenario: 14 days later
- **WHEN** the date of the lost visit is 15 days ago
- **THEN** the line is gone by itself

### Requirement: The visits keep their neighbours
Everything in the impact map of the visits SHALL work as before.

#### Scenario: still works: a visit by location
- **WHEN** a member with internet saves a workout at the gym
- **THEN** the page says "Saving your gym visit…" and then "You're checked in at {gym}.", and only the key, the gym's code and whole minutes leave the phone

#### Scenario: still works: the other reasons to scan
- **WHEN** location is off, refused, rough, not asked, or gave no answer
- **THEN** the card says the same words with the same buttons as before

#### Scenario: still works: the desk-only offer
- **WHEN** a member is in an offer that counts only check-ins at the desk
- **THEN** the page says "For your workout offer, check in at the desk." and offers no scan

#### Scenario: still works: the QR check-in
- **WHEN** a member scans the poster with the phone's camera, online and offline
- **THEN** the check-in page answers with the same words and as fast as before

#### Scenario: still works: the Gym tab row
- **WHEN** a gym has no check-in by location
- **THEN** the Gym tab has "Check in", and in a gym that has it the row is not there

#### Scenario: still works: the membership card
- **WHEN** no visit waits and none is lost
- **THEN** the card in My gym and in Settings, Your gym has its lines and buttons of before

#### Scenario: still works: the page after a workout
- **WHEN** a workout is saved in a gym without check-in by location
- **THEN** the page is as before
