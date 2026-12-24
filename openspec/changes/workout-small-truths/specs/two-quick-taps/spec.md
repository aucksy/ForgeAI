# two-quick-taps

The same for a new, returning, signed-out, unverified, verified and paused member. The renewal needs a gym and a waiting request. An app killed in the middle starts with no guard held.

## ADDED Requirements

### Requirement: Start and save buttons take one tap (today)
Start, Finish, New routine, Repeat and Edit ignore a second tap while the first one runs.

#### Scenario: still works: Repeat, Edit and the Start buttons
- **WHEN** a member taps one of them one time
- **THEN** it works as before

### Requirement: The buttons work again when the member comes back
A button that opened the workout SHALL work again when its page is still there. "Come back" is with Back, Minimise, Finish, Save or Discard.

#### Scenario: Repeat from Profile, come back, Save as routine works
- **WHEN** a member taps "Repeat workout" in the menu of a workout on Profile, comes back to Profile, and taps "Save as routine" and a folder in such a menu
- **THEN** "Saved as a routine" shows, with no restart of the app

#### Scenario: Edit from Profile, come back, Repeat works
- **WHEN** a member taps "Edit workout" there, comes back to Profile, and taps "Repeat workout"
- **THEN** the workout opens, or the question about the open workout shows

#### Scenario: Create on Pick exercises, then Resume workout
- **WHEN** a workout is open, the member taps "Create" on Pick exercises, picks "Resume workout", and comes back to Pick exercises
- **THEN** "Start workout" and "Create" work

#### Scenario: still works: Create on Pick exercises starts a workout
- **WHEN** no workout is open and the member taps "Create" on Pick exercises
- **THEN** the workout starts with the picks and the form for a new exercise opens, as before

### Requirement: Two quick taps open one share list
Every button that opens the phone's share list SHALL open it one time for two taps within 1 second.

#### Scenario: Recommend MettleUp to my gym, two quick taps
- **WHEN** a member with no gym taps it two times on the Gym tab
- **THEN** one share list opens, and closing it one time shows the Gym tab

#### Scenario: Save to phone gallery, two quick taps
- **WHEN** a member taps it two times
- **THEN** one share list opens and no error message shows

#### Scenario: the member shares again
- **WHEN** the member closed the list and taps the button more than 1 second after the first tap
- **THEN** the list opens again

#### Scenario: the share list never answers
- **WHEN** the phone gives no answer for 10 seconds
- **THEN** the button works again

#### Scenario: still works: share as text from the finish screen and the month report
- **WHEN** a member taps "Share as text" one time there
- **THEN** the share list opens with the text

#### Scenario: Share picture, two quick taps
- **WHEN** a member taps "Share picture" two times
- **THEN** one share list opens, and "Could not make the picture" does not show

### Requirement: Two quick taps make one routine
The app SHALL make one routine for two quick taps on "Duplicate routine" or on a folder in "Where should the routine go?".

#### Scenario: Duplicate routine, two quick taps
- **WHEN** "My routines" has 1 routine and the member taps "Duplicate routine" two times
- **THEN** the folder has 2 routines, not 3

#### Scenario: Save as routine, two quick taps on the folder
- **WHEN** the member taps a folder two times
- **THEN** one routine is saved and "Saved as a routine" shows one time

#### Scenario: the save fails
- **WHEN** the save fails
- **THEN** the message of today shows, and a tap more than 1 second after the first tap tries again

#### Scenario: still works: a typed note and name are in the copy
- **WHEN** a member types a note or a new name on the routine page and then taps "Duplicate routine" and a folder
- **THEN** the copy has the typed note and name, as before

#### Scenario: still works: save as routine from the workout page menu and the Profile feed menu
- **WHEN** a member picks a folder one time from one of these menus
- **THEN** the routine is saved there and "Open routine" opens it

#### Scenario: still works: the limit of 4 routines answers a duplicate
- **WHEN** a Basic member with 4 routines taps "Duplicate routine"
- **THEN** the same pop-up about the limit shows, and no copy is made

### Requirement: Two quick taps open one file list

#### Scenario: Import a routine file, two quick taps
- **WHEN** a member taps it two times
- **THEN** one file list opens and "Could not open that file" does not show

#### Scenario: still works: share a routine and import a routine file
- **WHEN** a member sends a routine as text or as a file, or picks a routine file
- **THEN** it works as before

### Requirement: Two quick taps start one renewal payment

#### Scenario: Pay for a renewal, two quick taps
- **WHEN** a member with a waiting renewal taps the pay button two times
- **THEN** the app asks the server one time and opens the payment one time

#### Scenario: a slow network
- **WHEN** the server has not answered yet
- **THEN** the button says "Opening…", it and "Take back my request" are greyed, and a tap on them does nothing

#### Scenario: offline
- **WHEN** the server cannot be reached
- **THEN** the message of today shows under the request, "Opening…" goes away, and a tap more than 1 second after the first tap asks the server fresh

#### Scenario: Pay, then Take back my request
- **WHEN** a member taps the pay button and then "Take back my request" before the server has answered, or the other way round
- **THEN** only the first one runs, and no payment page opens for a request that was taken back

#### Scenario: still works: send and pay, and take back the request
- **WHEN** a member taps "Send and pay" or "Take back my request" one time
- **THEN** the request is sent and then the payment opens, or the request is taken back, as before
