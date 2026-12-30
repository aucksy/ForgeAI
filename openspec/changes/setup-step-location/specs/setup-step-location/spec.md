# Spec: setup-step-location

## ADDED Requirements

### Requirement: The first steps hold check-in by location
"Set up your gym" SHALL have the step "Let members check in by location" for an online gym with one branch.

#### Scenario: S1 a new gym
- **WHEN** the owner of an online gym with one branch and no spot opens "Set up your gym"
- **THEN** the step stands before "Print the check-in poster", not ticked, with the hint "When a member allows location and logs a workout at your gym, MettleUp marks their attendance. They do not tap anything."

#### Scenario: S2 the owner saves the spot from the step
- **WHEN** the owner opens the step, taps "Use this spot" and "Yes, save"
- **THEN** the card says "Members check in by location at ...", the step is ticked at once with no reload, and the bar offers the next step

#### Scenario: S3 the spot was saved before, or is turned off
- **WHEN** the gym has a spot, on or off
- **THEN** the step is ticked

#### Scenario: S4 the owner had finished the list
- **WHEN** the 9 older steps are done and the gym has no spot
- **THEN** the ring comes back in the menu and says 9 of 10

#### Scenario: S5 a gym with more than one branch
- **WHEN** the server says that the gym has branches
- **THEN** there is no such step

#### Scenario: S6 the server does not have the calls, or gives no answer
- **WHEN** the gym's server has no check-in by location, or the first read fails
- **THEN** there is no such step and no empty line; a failed read later keeps the step as it was

#### Scenario: S7 no jump at the second visit
- **WHEN** the owner opens the panel again and the answer about the spot is late
- **THEN** the step stands in the list from the first moment

### Requirement: The owner can say "Not now"
A gym that does not want check-in by location SHALL be able to finish the list.

#### Scenario: S8 Not now
- **WHEN** the owner taps "Not now" on the page of the step
- **THEN** the step is ticked here and on the owner's other phone, and the page and the list say "You chose “Not now”. You can turn it on at any time."

#### Scenario: S9 later yes
- **WHEN** the owner saves the spot after "Not now"
- **THEN** the words "You chose “Not now”" are gone and the step stays ticked

#### Scenario: S10 a server without 0235
- **WHEN** the gym's server does not keep the tick `location`
- **THEN** "Not now" is not shown, and the rest of the page works

#### Scenario: S11 the desk
- **WHEN** a front desk key sends the tick `location` to the server
- **THEN** the server refuses with OWNER_ONLY

### Requirement: Buttons first
The card SHALL show the reason, one short line and the 2 buttons first, and the long lines closed.

#### Scenario: S12 before the tap
- **WHEN** no spot is saved
- **THEN** the owner reads "When this is on, the newest member app has no check-in button." above the buttons, and "How it works" is closed

#### Scenario: S13 how it works
- **WHEN** the owner opens "How it works"
- **THEN** the two long texts stand there, word for word as before

#### Scenario: S14 the page cannot load
- **WHEN** the read of the spot fails on the page of the step
- **THEN** it says "We could not load this. Check your internet." with "Try again", and "Try again" works

### Requirement: The neighbours work as before
Each part that also uses the changed code SHALL work as before.

#### Scenario: still works: the other steps tick and move as before
- **WHEN** the owner adds a plan, marks a step as done, and moves the list down and up
- **THEN** each step ticks as before

#### Scenario: still works: the ring in the menu shows the count
- **WHEN** steps are left
- **THEN** the menu has the ring with the count

#### Scenario: still works: ticks of the other steps are kept with the gym
- **WHEN** the owner ticks the poster on the laptop
- **THEN** the phone shows it ticked

#### Scenario: still works: the owner sets, moves, turns off and turns on the spot in Settings
- **WHEN** the owner does this in Settings
- **THEN** the card and the server agree each time

#### Scenario: still works: the workout offer names location only when the gym uses it
- **WHEN** the gym has no spot
- **THEN** the form says "Desk and QR poster"

#### Scenario: still works: the phone number step saves the number
- **WHEN** the owner saves the number on its step
- **THEN** the step is ticked and Settings shows the number
