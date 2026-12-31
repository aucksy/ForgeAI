## ADDED Requirements

### Requirement: The report's question names all that is sent
The question before a workout report goes to the gym SHALL name every kind of detail that the file holds.
#### Scenario: G1 the gym asks for a report
- **WHEN** the gym asked for a copy and the member opens the question
- **THEN** it names every column of the file by the table of design.md, part 3, who can open it and for how long
#### Scenario: G1b the member said yes before and the sending failed
- **WHEN** the button reads "Try again"
- **THEN** the same full question stands above it, and "No" is still there
#### Scenario: still works: the member says no
- **WHEN** the member taps "No"
- **THEN** nothing is sent, and the page says so

### Requirement: Reminders that a backup brought back do not stay silent without a word
On Android, after a restore whose file has workout reminders on, the app SHALL say so when the phone blocks them, one time, once the app is open on the restored data.
#### Scenario: G2 the member allows
- **WHEN** the phone blocks pop-ups, its question comes, and the member allows them
- **THEN** the reminders are set, and nothing more is said
#### Scenario: G2b pop-ups stay blocked
- **WHEN** the member refuses, or the phone does not ask any more
- **THEN** one notice says that the reminders are silent and why, with "Open settings" and "Not now"
#### Scenario: G2c only "Workout reminders" is off
- **WHEN** pop-ups are allowed and that one kind is off in the phone's settings
- **THEN** the notice names it, and the phone asks nothing
#### Scenario: G2d a Google Drive backup, or the first pages
- **WHEN** the same backup comes back from Google Drive, or on the first pages of a new phone
- **THEN** the same question or notice comes after the app is open
#### Scenario: still works: nothing to say
- **WHEN** reminders were off in the file, or nothing blocks them, or "Add to what's here" was used, or no profile is there yet
- **THEN** the phone asks nothing, and the result is the same as before

### Requirement: Small labels say what the tap does
Labels SHALL say what the tap does.
#### Scenario: G3 the second "Not now"
- **WHEN** the same suggestion shows after one "Not now"
- **THEN** the button reads "Don't show again"
#### Scenario: G4 a notice with one button
- **WHEN** the demo could not be removed, or an open order stops the member from leaving the gym
- **THEN** the button reads "Close"
