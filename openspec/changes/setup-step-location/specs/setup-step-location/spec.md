# Spec: setup-step-location

## ADDED Requirements

### Requirement: The first steps hold check-in by location
"Set up your gym" SHALL have the step "Let members check in by location" for an online gym with one branch.

#### Scenario: S1 a new gym
- **WHEN** the owner of an online gym with one branch and no spot opens "Set up your gym"
- **THEN** the step stands before "Print the check-in poster", not ticked, with the hint "When a member works out at your gym and saves the workout in the MettleUp app, MettleUp marks their attendance. They allow location once."

#### Scenario: S2 the owner saves the spot from the step
- **WHEN** the owner opens the step, taps "Use this spot" and "Yes, save"
- **THEN** the card says "Members check in by location at ...", the step is ticked at once with no reload, and the page says "This step is done. You can come back here at any time." with a way back to the list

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

#### Scenario: S6b a finished owner after the update
- **WHEN** this browser learns for the first time that the step exists, on another page than "Set up your gym"
- **THEN** no row of the menu moves in this visit; the ring is there when he opens "Set up your gym", or at the next opening

#### Scenario: S6c a branch was added later
- **WHEN** the gym has a saved spot and then gets a second branch
- **THEN** the step goes with the next answer

#### Scenario: S6d the other device
- **WHEN** the owner saves the spot on the phone and comes back to the panel on the computer
- **THEN** the step is ticked there with no reload

#### Scenario: S7 no jump at the second visit
- **WHEN** the owner opens the panel again and the answer about the spot is late
- **THEN** the step stands in the list from the first moment

### Requirement: The step waits for the app
The step SHALL not show to an owner without a saved spot until the panel's server says that the new member app is out.

#### Scenario: S15 the app is not out
- **WHEN** the server says `newApp: false`, or gives no answer, and the gym has no spot
- **THEN** "Set up your gym" has 9 steps, the ring in the menu counts 9, and no news line and no help article names check-in by location

#### Scenario: S16 the app comes out while the panel is live
- **WHEN** the owner of MettleUp taps "Start the offer" in HQ, and the gym's owner opens the panel and "Set up your gym" 10 minutes later or more
- **THEN** the step stands in the list with no deploy; a panel that was open all the time has it within 85 minutes

#### Scenario: S16b the signal comes on another page
- **WHEN** the owner looked at the list, went to another page, and the signal comes there
- **THEN** the menu does not move; the step is there when the list is opened again

#### Scenario: S16c a new gift limit is no signal
- **WHEN** the owner of MettleUp saves a new gift limit in HQ while the offer never ran
- **THEN** HQ still says that the new app is not out

#### Scenario: S17 the spot was saved before the app is out
- **WHEN** the gym has a spot and the server says `newApp: false`
- **THEN** the step stands in the list, ticked, the card in Settings works as before, and the saved spot does not change

#### Scenario: S18 one bad answer later
- **WHEN** this browser showed the open step, and a later answer says `newApp: false` because HQ was down
- **THEN** the step stays

#### Scenario: S19 the answer of the gym comes before the answer about the app
- **WHEN** the owner stands on "Set up your gym", the gym's server says "no spot" first, and `newApp: true` comes later
- **THEN** the step shows with no reload

### Requirement: The owner can skip the step
A gym that does not want check-in by location SHALL be able to finish the list.

#### Scenario: S8 skip
- **WHEN** the owner taps "Skip this step" on its page
- **THEN** the step is ticked here and on the owner's other phone, and the page and the list say that the owner skipped it and can turn it on at any time

#### Scenario: S9 later yes
- **WHEN** the owner saves the spot after skipping
- **THEN** the words "You skipped this step" are gone and the step stays ticked

#### Scenario: S10 a server without 0235
- **WHEN** the gym's server does not keep the tick `location`
- **THEN** "Skip this step" is not shown, and the rest of the page works

#### Scenario: S11 the desk
- **WHEN** a front desk key sends the tick `location` to the server
- **THEN** the server refuses with OWNER_ONLY

### Requirement: Buttons first
The card SHALL show the reason, one short line and the 2 buttons first, and the long lines closed.

#### Scenario: S12 before the tap
- **WHEN** no spot is saved
- **THEN** the owner reads "When this is on, the newest member app has no check-in button. Members can still scan your QR poster or check in at the desk." above the buttons, and "How it works" is closed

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
