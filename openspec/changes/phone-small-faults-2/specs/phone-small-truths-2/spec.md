## ADDED Requirements

### Requirement: The report's question names all that is sent
The question before a workout report goes to the gym SHALL name every kind of detail that the file holds.
#### Scenario: G1 the gym asks for a report
- **WHEN** the gym asked for a copy and the member opens the question
- **THEN** it names the workout's name, start and end time, exercises, sets, weights, reps, distances, times, how hard each set was, and notes, and who can see it
#### Scenario: still works: the member says no
- **WHEN** the member taps "No"
- **THEN** nothing is sent, and the page says so

### Requirement: Reminders that a backup brought back do not stay silent without a word
After a restore with workout reminders on, the app SHALL ask for the phone's permission when pop-ups are blocked, and SHALL say so when they stay blocked.
#### Scenario: G2 the member allows
- **WHEN** a backup with reminders on is restored, pop-ups are blocked, and the member allows them in the phone's question
- **THEN** the reminders are set, and the result has no extra sentence
#### Scenario: G2b the member refuses, or the phone does not ask any more
- **WHEN** pop-ups are still blocked after that
- **THEN** the result says that reminders were on, that the phone blocks them, and where to allow them
#### Scenario: still works: reminders off, or pop-ups allowed
- **WHEN** reminders were off in the backup, or pop-ups are allowed
- **THEN** the phone asks nothing, and the result is the same as before

### Requirement: Small lines and pop-ups are true
Labels and pop-ups SHALL say what the tap does and SHALL leave when their message was read.
#### Scenario: G3 the second "Not now"
- **WHEN** the same suggestion shows after one "Not now"
- **THEN** the button reads "Don't show again"
#### Scenario: G4 a team reply that was read
- **WHEN** the member reads every reply of the MettleUp team in the app
- **THEN** the pop-ups of those replies leave the phone's list
#### Scenario: still works: another reply is unread
- **WHEN** one reply is still unread
- **THEN** the pop-ups stay
#### Scenario: G5 rest alerts on time
- **WHEN** rest alerts are on time
- **THEN** the row says that the phone buzzes, and that a MettleUp watch buzzes too
#### Scenario: G6 a notice with one button
- **WHEN** the demo could not be removed, or an open order stops the member from leaving the gym
- **THEN** the button reads "Close"
