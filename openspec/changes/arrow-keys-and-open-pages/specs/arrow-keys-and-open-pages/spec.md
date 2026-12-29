## ADDED Requirements

### Requirement: The keyboard never opens a branch by accident
The branch list SHALL open a branch chosen with the arrow keys only after Enter.

#### Scenario: S1 a look through the list
- **WHEN** the owner moves in the list with an arrow key
- **THEN** the page stays, the list names the branch, and a line says that Enter opens it

#### Scenario: S2 Escape or Enter
- **WHEN** the owner presses Escape
- **THEN** the open branch is named again; with Enter the named branch opens

#### Scenario: S3 mouse or finger
- **WHEN** the owner picks a branch with a mouse or a finger
- **THEN** it opens at once, as before

### Requirement: A row of choices moves with the arrow keys
A row of buttons that acts as one choice SHALL move with the arrow keys.

#### Scenario: S4 Dark and Light
- **WHEN** the person presses the right arrow on "Dark"
- **THEN** "Light" is picked and has the focus

### Requirement: One failed prize never stops the others
"Give all" SHALL go on after a failure and SHALL name the people who did not get the days.

#### Scenario: S5 one of seven fails
- **WHEN** the second of seven winners fails
- **THEN** the six others are done, and the line says "Done for 6 of 7 winners. Each line says what happened. Not done:" with the name

### Requirement: HQ says that it was updated
A page of HQ that stays open SHALL say when another version is live, and SHALL keep what is typed.

#### Scenario: S6 a new version
- **WHEN** a new version of HQ goes live while a message is typed
- **THEN** within about 15 minutes the line shows, the text stays, and "Reload" asks before the text is lost

#### Scenario: S7 no new version
- **WHEN** nothing changed, or our site does not answer
- **THEN** no line shows
