## ADDED Requirements

### Requirement: A shared routine says the rep ranges that the member sees
The member app SHALL write in the text of a shared routine the same rep range that the member's own routine page shows for each exercise.

#### Scenario: the member chose a rep range in Settings
- **WHEN** a member with "Rep range" on "Strength" shares a routine as text
- **THEN** each line has the range of that choice, the same as on the routine's page

#### Scenario: still works: "Match my goal", a timed hold, and the routine file
- **WHEN** a member with "Match my goal" shares a routine as text, a routine has a timed hold, or a member shares a routine as a file
- **THEN** the text has the routine's own ranges, the hold has its sets only, and the file keeps the routine's own ranges, so the other phone uses its own setting

### Requirement: Words and taps lead to the same place
The member app SHALL open, from a button or a widget, the page that its words name.

#### Scenario: the note after a member went straight into the gym
- **WHEN** the member taps "Open Profile" under "You can change both in Profile."
- **THEN** the page "Your profile" opens, where the goal and the experience are, and Back returns to the Workout tab

#### Scenario: a member whose saved profile came back
- **WHEN** a member signs in with their number, their saved profile comes back, and they go straight into the gym
- **THEN** no note says "We set you up as New to lifting and Build muscle"; a new member gets that note as before

#### Scenario: the widget "Gym right now" has no fresh reading
- **WHEN** the widget has no reading, or one older than 30 minutes
- **THEN** it says "Not known yet" or "Not known now", and for an old reading that the Gym tab in MettleUp shows how busy the gym is now; with no reading it says "It shows here as soon as we know"; the button still says "Check in" and a tap on the button opens the scanner (a tap on the rest of the widget: phone-small-truths, F4)

### Requirement: Results are read aloud
The member app SHALL give a screen reader the result that a sighted member sees appear.

#### Scenario: a result appears on the page
- **WHEN** the phone sign-in opens a gym, found several or found none, a file of the history or the measurements could not be saved, an old Google Drive backup came back or did not, or the start-up error page saved the data file or could not
- **THEN** the screen reader says that line one time when it appears; after an error it says the error only

#### Scenario: the calendar of the monthly report
- **WHEN** a screen reader goes over the days of the month
- **THEN** a day with a workout is read as the day and "trained", today also as "today", and another day only as the day

### Requirement: "No joining fee" only when it is known
The member app SHALL say "No joining fee." in the list of plans that a member can pay online only when a gym plan of 7 days or more runs for them.

#### Scenario: a member who renews while the plan runs
- **WHEN** a member with a running gym plan of 7 days or more opens "Renew my plan" at a gym that takes money online
- **THEN** the list says "No joining fee."

#### Scenario: a person whose fee the app does not know
- **WHEN** a member with only a day pass, with a PT pack (also beside a gym plan), or with an ended plan opens the same list
- **THEN** no line says anything about a joining fee, and the plans, prices and ways to pay are as before

#### Scenario: a first plan paid online
- **WHEN** a person with no plan yet opens "Choose a plan" at a gym that takes money online
- **THEN** the list says "The desk may add a joining fee." and never "No joining fee."
