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
- **WHEN** a member came in through the entry machine and then saves a workout
- **THEN** there is one visit, the machine's, and the door opens as before

### Requirement: The owner sets the gym's spot
The panel SHALL let the owner of a gym with one branch save one spot, on the phone in the gym or by paste, and SHALL let only the owner see and change it.

#### Scenario: use this spot
- **WHEN** the owner stands in the gym, taps "Use this spot" and the device is exact to 50 m or better
- **THEN** the card asks "Is this <gym>?" with a map link, and after "Yes, save" it says "Members check in by location at <gym>. Saved on <day>. Visits by location in 7 days: 0."

#### Scenario: a computer that knows only the area
- **WHEN** the device's error is over 50 m
- **THEN** nothing is saved, and the card asks to open the page on a phone inside the gym or to paste the spot

#### Scenario: the browser blocks location
- **WHEN** the owner said no to the browser, or the browser has no way to give a location
- **THEN** the card says how to allow it, and paste still works

#### Scenario: the device does not find its location
- **WHEN** the owner allowed location, but the device finds no location or takes over 20 seconds
- **THEN** nothing is saved, and the card asks to open the page on a phone inside the gym or to paste the spot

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
- **WHEN** the card cannot load on a device that had a good answer before, or cannot save
- **THEN** it says so; after a failed load "Try again" reads fresh from the server

#### Scenario: the first read ever fails
- **WHEN** the card cannot load on a device that never had a good answer from the server
- **THEN** no card is shown, and the next opening of Settings reads again

#### Scenario: the answer to a change is lost
- **WHEN** the server saved the spot, or turned it on or off, and its answer did not reach the owner's browser
- **THEN** the card reads the spot again and shows the change as done, with no error

#### Scenario: a change did not reach the server
- **WHEN** a save, "Turn on" or "Turn off" fails, and the server does not have what the owner asked
- **THEN** the card shows what the server has and says "Could not save. Check your internet, then tap again."

#### Scenario: front desk
- **WHEN** front desk staff open the panel, or call the owner's functions with their key
- **THEN** they see no card and the server answers OWNER_ONLY

#### Scenario: still works: the desk camera and the microphone
- **WHEN** the desk takes a member photo, or the owner speaks to the assistant
- **THEN** both work as before

### Requirement: The desk sees how a visit came in
The Visits page SHALL show the tag "Location" for a visit by location, and a desk check-in SHALL take it over.

#### Scenario: a visit by location
- **WHEN** a member saves a workout done at the gym
- **THEN** the visit is on the Visits page within 60 seconds after the save with the tag "Location" and the time of the look, with no alert

#### Scenario: undo
- **WHEN** the desk undoes a visit by location
- **THEN** it is gone from the list, another workout on that day does not bring it back, and a QR scan or the desk can still check the member in

#### Scenario: a member who came to the desk first
- **WHEN** the desk checked the member in at 6:30 pm, and the member saves a workout at 7:40 pm
- **THEN** there is one visit, the desk's, unchanged

#### Scenario: the desk checks in a member who came in by location
- **WHEN** the desk finds a member whose only visit of that day came by location
- **THEN** it reads "In by location" and "Check in" still works; after the tap there is one visit, now the desk's, with the first time

#### Scenario: the desk has no internet
- **WHEN** the desk checks a member in with no internet, and the server gets a visit by location for that day before or after
- **THEN** when the desk is online again there is one visit, the desk's, on the server and on every screen

#### Scenario: a QR scan after a visit by location
- **WHEN** a member with a visit by location scans the poster on the same day
- **THEN** the app says that they were already checked in, and there is one visit, still with the tag "Location"

### Requirement: A visit by location is a real visit
A visit by location SHALL count wherever a QR visit counts, and the panel SHALL show how many days are by location only before free days are given.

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

#### Scenario: free days with days by location
- **WHEN** a member earned an offer with 12 days, 5 of them by location only
- **THEN** the owner and the desk read "5 of 12 days are by location only." beside "Give"; with no such day there is no line

#### Scenario: an offer that gives the days by itself
- **WHEN** the owner chose "Give the days by themselves" and one or more of the earned days are by location only
- **THEN** the days are not given by themselves; the member stands under "Ready for reward" with the number and "Please look, then tap Give."; after the tap the days are given as today

#### Scenario: the offer page of a gym that does not use check-in by location
- **WHEN** the gym's spot is not on, no visit came by location and no member of an offer has a day by location only
- **THEN** the offer page reads as before: "Desk and QR poster", "Desk and QR poster check-ins count." and "The days are given by themselves when a member qualifies."

#### Scenario: the offer page of a gym that uses check-in by location
- **WHEN** the owner's spot is on, or a visit came by location, or a member of an offer has a day by location only
- **THEN** the offer page says "Desk, QR poster and location" and that days by location only wait for a tap

#### Scenario: a visit by location that the desk undid
- **WHEN** a day was counted for an offer and the desk then undid that visit by location
- **THEN** the day still counts, as with a QR visit today, and it is in the number "by location only"

#### Scenario: still works: free days
- **WHEN** all days of a member come from the desk, the QR or a machine
- **THEN** counting, giving by hand, giving by itself, taking back, and an offer that counts only the desk are as before

#### Scenario: still works: giving free days by itself
- **WHEN** the owner chose "Give the days by themselves" and none of the earned days is by location only
- **THEN** the days are given by themselves, once, as before

#### Scenario: still works: taking back free days
- **WHEN** the owner takes given free days back
- **THEN** the plan gets its old end date, the desk cannot give them again and the owner can, as before

#### Scenario: still works: challenges
- **WHEN** a gym has a challenge (workouts or weight; a challenge that counts visits is not live today)
- **THEN** everything is as before

#### Scenario: still works: the workout code
- **WHEN** the desk types a workout code
- **THEN** a day by location matches like a QR day, the desk reads how many are by location only, and all other days match as before

#### Scenario: still works: the pass company list
- **WHEN** the owner downloads the monthly list of a pass company
- **THEN** its rows are as before; a pass member never gets a visit by location
