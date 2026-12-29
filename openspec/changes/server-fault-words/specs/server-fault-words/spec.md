## ADDED Requirements

### Requirement: A fault of our server is not called an internet problem
The member app SHALL name the internet only when no answer came, and SHALL say that MettleUp has a problem or tries again by itself when our server answered with an error.

#### Scenario: saving while our server has a fault
- **WHEN** a signed-in member's changes are refused with a server error that the app does not know
- **THEN** Settings says that the changes are not saved to the account yet, are safe on this phone, and that MettleUp tries again by itself

#### Scenario: bring back while our server has a fault
- **WHEN** a member taps "Bring back my workouts" and our server answers with an error
- **THEN** they read "MettleUp has a problem right now, so your workouts are not back yet. Try again in a few minutes."

#### Scenario: still works: no internet, and the internet is back
- **WHEN** the phone has no internet, and later gets it back
- **THEN** the line names the internet as before, and all changes that waited, also those that failed on a server fault, are sent at once

### Requirement: The report question names all that is sent
The member app SHALL, before a member sends a workout report to the gym, name each kind of data in the file, who can see it and for how long.

#### Scenario: the gym asks for a report
- **WHEN** a gym asks and the member opens the question
- **THEN** it names the workouts' names, dates and times, exercises, cardio, notes, and each set with its type, weight, reps, time and effort, and says that the gym's owner and staff can open and download it for 30 days

### Requirement: The switches that stop sharing are always there
The member app SHALL show "What my gym can see" to each member of a gym, and on it the name switch and, for a member who shares with trainers, the trainer switch, also when the gym has not answered.

#### Scenario: no answer from the gym
- **WHEN** a member of a gym opens Settings with no internet, and the gym's leaderboard has not answered since the app started
- **THEN** the row "What my gym can see" is there, the page shows the name switch, the machine switch, the trainer switch when they share, and "We could not load your gym's settings. The app keeps what you change here and sends it when it reaches your gym."; a switch that they turn off stays on the page

#### Scenario: the answers come one after another
- **WHEN** the gym answers the questions of the page at different moments
- **THEN** the page has the name switch, and gym mates under it when the member shares with them; all other switches and lines come in one step after the slowest answer or its time limit, below those that were there

#### Scenario: still works: a change with no signal, and a page with an answer
- **WHEN** a member switches sharing off with no signal, or opens the page after the gym answered
- **THEN** the change is kept and sent when the gym can be reached, and with an answer the page has the same switches as before, with the line about Busy machines under them
