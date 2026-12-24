# gym-spot

## ADDED Requirements

### Requirement: Check-in works at the desk, by QR and by machine (today)
The gym SHALL get at most one visit for each member and India day, from the desk, the QR poster, an entry machine or the phone's location.

#### Scenario: still works: the QR check-in
- **WHEN** a member scans the poster, taps "Check in" in the Gym tab, uses an old app version, or has a number that two people share
- **THEN** every answer and word is as before, also for another branch, a wrong gym, a typed number and too many tries

#### Scenario: still works: the desk check-in
- **WHEN** the desk taps "Check in" for a member with no visit that day, with or without internet
- **THEN** the visit is saved as before, and a second tap is not possible

#### Scenario: still works: the Visits page tags App, Imported and Machine
- **WHEN** the desk opens the Visits page
- **THEN** visits by QR, from an old register and by machine have the same tags as before, and desk visits have none

#### Scenario: still works: the entry machine
- **WHEN** a member came in through the entry machine and then starts a workout
- **THEN** there is one visit, the machine's, and the door opens as before

### Requirement: The owner sets the gym's spot
The panel SHALL let the owner of a gym with one branch save one spot, on the phone in the gym or by paste, and SHALL let only the owner see and change it.

#### Scenario: use this spot
- **WHEN** the owner stands in the gym, taps "Use this spot" and the device is exact to 50 m or better
- **THEN** the card asks "Is this <gym>?" with a map link, and after "Yes, save" it says "Members check in by location at <gym>. Saved on <day>. Visits by location in 7 days: 0."

#### Scenario: a computer that knows only the area
- **WHEN** the device's error is over 50 m
- **THEN** nothing is saved, and the card asks to open the page on a phone inside the gym

#### Scenario: the browser blocks location
- **WHEN** the owner said no to the browser, or the browser cannot give a location
- **THEN** the card says how to allow it, and paste still works

#### Scenario: paste two numbers
- **WHEN** the owner pastes two numbers from Google Maps
- **THEN** the card asks "Is this <gym>?" before it saves; a link, other text or a spot outside India saves nothing, and the card says what to do

#### Scenario: a gym with more than one branch
- **WHEN** the owner has two or more branches, or opens a second one after the spot was set
- **THEN** the card says that this is for gyms with one branch for now, the server refuses a spot, and members see and send nothing

#### Scenario: turn off and on
- **WHEN** the owner taps "Turn off" and confirms
- **THEN** the server refuses location visits at once, the card says that the spot is saved, and "Turn on" brings it back

#### Scenario: the owner has no internet
- **WHEN** the card cannot load or save
- **THEN** it says so and "Try again" reads fresh from the server

#### Scenario: front desk
- **WHEN** front desk staff open the panel, or call the owner's functions with their key
- **THEN** they see no card and the server answers OWNER_ONLY

#### Scenario: still works: the desk camera and the microphone
- **WHEN** the desk takes a member photo, or the owner speaks to the assistant
- **THEN** both work as before

### Requirement: The desk sees how a visit came in
The Visits page SHALL show the tag "Location" for a visit by location, and a stronger check-in SHALL take it over.

#### Scenario: a visit by location
- **WHEN** a member starts a workout at the gym
- **THEN** the visit is on the Visits page within 60 seconds with the tag "Location" and the time of the look, with no alert

#### Scenario: undo
- **WHEN** the desk undoes a visit by location
- **THEN** it is gone from the list, another workout on that day does not bring it back, and a QR scan or the desk can still check the member in

#### Scenario: a member who came to the desk first
- **WHEN** the desk checked the member in at 6:30 pm and the workout starts at 6:42 pm
- **THEN** there is one visit, the desk's, unchanged

#### Scenario: the desk checks in a member who came in by location
- **WHEN** the desk finds a member whose only visit of that day came by location
- **THEN** it reads "In by location" and "Check in" still works; after the tap there is one visit, now the desk's, with the first time

#### Scenario: the desk has no internet
- **WHEN** the desk checks a member in with no internet, and the server gets a visit by location for that day before or after
- **THEN** when the desk is online again there is one visit, the desk's, on the server and on every screen

#### Scenario: a QR scan after a visit by location
- **WHEN** a member with a visit by location scans the poster on the same day
- **THEN** the app says that they were already checked in, there is one visit, and it now counts as a QR visit

### Requirement: A visit by location counts for attendance only
A visit by location SHALL count for Visits, "Losing the habit", busy hours and the member's own number of days, and SHALL NOT count for anything that can give free days or money.

#### Scenario: still works: Losing the habit
- **WHEN** a member's newest visit came in by location
- **THEN** "Losing the habit" counts from that day, as for a QR visit

#### Scenario: still works: busy hours
- **WHEN** visits come in by location
- **THEN** busy hours count them at their own time, as for a QR visit

#### Scenario: still works: the member's own number of days
- **WHEN** the member opens "My membership"
- **THEN** the number of days at the gym this month holds visits by location too, each day once

#### Scenario: still works: the Excel file of the gym
- **WHEN** the owner downloads the gym's Excel file
- **THEN** every column is as before, and a visit by location says "location" in the column "How"

#### Scenario: still works: the workout offer
- **WHEN** a member in the offer trains on a day with only a visit by location
- **THEN** that day does not count; days with a desk, QR or machine visit count as before, by the owner's setting

#### Scenario: still works: challenges count desk, QR and machine visits
- **WHEN** a challenge counts visits and a member has a day with only a visit by location
- **THEN** that day does not count; every other day counts once, as before

#### Scenario: still works: the workout code
- **WHEN** the desk types a workout code that holds a day with only a visit by location
- **THEN** the day does not match, the desk reads how many such days there are, and all other days match as before

#### Scenario: still works: the pass company list
- **WHEN** the owner downloads the monthly list of a pass company
- **THEN** its rows are as before; a pass member never gets a visit by location
