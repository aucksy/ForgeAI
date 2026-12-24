## ADDED Requirements

### Requirement: The box with the cursor shows above the iPhone keyboard
On the iPhone every scrolling page that holds a text box SHALL keep the box with the cursor above the open keyboard.
It is the same for every state of a member (new, no gym, in a gym, paused, plan expired, offline), as no data is used.

#### Scenario: the code box opens with a remembered gym
- **WHEN** a member with a remembered gym opens "Join a different gym" and "Type a gym code" on an iPhone
- **THEN** the empty code box shows above the keyboard before any scroll, and the first code she types stands in it

#### Scenario: a card comes in above the box
- **WHEN** the keyboard is open and a card appears above the box on a shared page
- **THEN** the page moves until the box shows above the keyboard again

#### Scenario: a message grows
- **WHEN** she types a message or a routine note of many lines
- **THEN** the line she types stays above the keyboard

#### Scenario: the end of a long form
- **WHEN** the keyboard is open on "Help and feedback" and she scrolls down
- **THEN** the Send button can be brought above the keyboard

#### Scenario: the keyboard closes
- **WHEN** she closes the keyboard
- **THEN** the page has its normal length again, with no empty room at its end

#### Scenario: a box in a sheet
- **WHEN** she types in a sheet over a page
- **THEN** the page behind it does not move

### Requirement: The neighbours stay as they are
Android and the pages with their own keyboard room SHALL work as before.

#### Scenario: still works: the Workout tab behind the live workout
- **WHEN** she types a weight in the live workout, taps Done and minimises the workout
- **THEN** the Workout tab stands where it stood before

#### Scenario: still works: the body part card reveal and the page end above the bottom bar
- **WHEN** she opens a body part card, or scrolls a page to its end with no keyboard
- **THEN** the whole card shows, and the last row is clear of the phone's bottom bar

#### Scenario: still works: the joined Gym tab and Message your gym on Android
- **WHEN** a member types on these pages on Android
- **THEN** the page makes room once, as before

#### Scenario: still works: new exercise and edit routine
- **WHEN** she makes an exercise or edits a routine
- **THEN** each box takes her text, and Save works as before
