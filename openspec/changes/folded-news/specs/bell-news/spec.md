## ADDED Requirements

### Requirement: The news is one closed line in the notifications
The notifications SHALL show "What's new" as one closed line each time that they open.

#### Scenario: nothing is new
- WHEN a person opens the notifications and has seen the newest update
- THEN "What's new" is one closed line with no dot, and no text of an update shows

#### Scenario: something is new
- WHEN a person opens the notifications and there is an update that they did not see
- THEN the closed line has the small dot, and a screen reader says "New"

#### Scenario: closed again
- WHEN a person opens the line, closes the notifications and opens them again
- THEN the line is closed

### Requirement: Opening the line marks the news as seen
The panel SHALL keep the dot until the person opens the line or the "What's new" page.

#### Scenario: the bell alone does not clear it
- WHEN a person opens and closes the notifications, and does not open the line
- THEN the bell and the line keep their dot, also after a reload

#### Scenario: a tap on the line
- WHEN a person opens the line
- THEN they see the day, two lines of the newest update and "See what's new", the dot at the line and at the bell goes, and it stays away after a reload

#### Scenario: the page clears it too
- WHEN a person opens "What's new" from More or from the side menu
- THEN the dot goes at both places

### Requirement: News never adds to the bell's number
The bell SHALL count only the gym's alerts and messages, and never an update of the panel.

#### Scenario: only an update is new
- WHEN nothing waits in the gym and an update is new
- THEN the bell shows a dot and no number, and its name is "Notifications, news from MettleUp"

#### Scenario: a job waits too
- WHEN two jobs wait and an update is new
- THEN the bell shows 2, and the line has the dot

#### Scenario: still works: a message from MettleUp
- WHEN a new message from MettleUp comes
- THEN it counts, and it shows open under "From MettleUp"

#### Scenario: still works: each role
- WHEN the front desk or a trainer opens the notifications
- THEN they see the same closed line and can open it

#### Scenario: still works: Hinglish
- WHEN the panel is in Hinglish
- THEN the line reads "Naya kya hai"
