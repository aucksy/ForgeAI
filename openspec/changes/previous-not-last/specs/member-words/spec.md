## ADDED Requirements

### Requirement: Member lines never say "Last" for a workout, an exercise or a set

User states: any member (new with no workouts, with workouts, metric or imperial units), Android and iPhone.

#### Scenario: an exercise row with a done date
- **WHEN** a member opens Statistics "Main exercises" or Profile > Exercises and an exercise was done on 12 Oct
- **THEN** the row says "Previous: 12 Oct" (with the year only when not this year)

#### Scenario: the body weight row with no weigh-ins in the range
- **WHEN** the range has no weigh-ins and the newest one is 77.6 kg on 2 Aug
- **THEN** the row says "Previous: 77.6 kg · 2 Aug"

#### Scenario: an exercise new in this routine, done in another
- **WHEN** the Target comes from routine "Pull A"
- **THEN** a free weight says "New in this routine. Done before in Pull A: ..." and a machine says "New in this routine. Done before in Pull A. Machines differ, so pick the weight."

#### Scenario: a rested muscle
- **WHEN** a member opens Muscles ready and taps a muscle trained 3 days ago
- **THEN** the line says "Chest is ready. Trained 3 days ago."

#### Scenario: still works: kept words
- **WHEN** a line shows a time window, "Last name", "Last saved", "Last sent", "Last step", "Last night", the watch support report or an old What's new note
- **THEN** it keeps its words

#### Scenario: still works: the coach card
- **WHEN** the coach card shows an exercise done before
- **THEN** it says "Previous: 60 kg × 8" (or "Previous: 8 reps" for a bodyweight move)

#### Scenario: still works: rows and targets
- **WHEN** a member opens the same rows and targets
- **THEN** the numbers, dates, order and taps are the same as before; only the words changed
