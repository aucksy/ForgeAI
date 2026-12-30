## ADDED Requirements

### Requirement: A row of the menu never moves because an answer came late
The page More and the side menu SHALL draw each row in its place from the first moment, and a late answer that says the same SHALL move no row.

#### Scenario: S1 the owner on a new device
- **WHEN** the owner opens More and no late answer has come
- **THEN** AI Assistant, Member messages, Training progress and Member questions are there, and a tap on "Shop" opens Shop

#### Scenario: S2 the answers come while the finger is on its way
- **WHEN** the answers come after the page was drawn
- **THEN** the numbers show, every row stands where it stood, and a tap at the old place of "Shop" opens Shop

#### Scenario: S3 a part that this gym does not have
- **WHEN** the last answer on this device was that the gym has no trainer pages
- **THEN** their rows are not drawn on the next visit, and they come when the server says yes

#### Scenario: S4 the front desk
- **WHEN** a person at the desk without the Trainer tick opens More
- **THEN** Member messages is there and no trainer row shows; with the tick the rows are there from the second visit

#### Scenario: S5 a computer
- **WHEN** the late answers come while the side menu is open
- **THEN** no row of the side menu moves, also when the list of branches comes over it

#### Scenario: S6 no internet, or an answer that nobody can read
- **WHEN** an answer does not come
- **THEN** the rows are as this device kept them; a real no takes a row away

### Requirement: A page behind an early row waits for its answer
A page that opens before its answer SHALL say that it loads, and SHALL have a way on when the answer does not come.

#### Scenario: S7 All branches before the list
- **WHEN** the owner opens "All branches" before the list of branches is there
- **THEN** the page says "Loading…", never "One branch", and then shows the branches

#### Scenario: S8 the list does not come
- **WHEN** the list of branches cannot be read
- **THEN** the page says "Your branches did not load", and "Try again" asks once more

#### Scenario: S9 the AI credits cannot be read
- **WHEN** the owner opens AI Assistant and the credits cannot be read
- **THEN** the row stays, the page says "The AI Assistant did not load", and "Try again" asks once more

#### Scenario: S10 the round Invite button
- **WHEN** the assistant's button comes on a phone
- **THEN** the Invite button stands where it stood

### Requirement: The neighbours work as before
Each part that also uses the changed code SHALL work as before.

#### Scenario: still works: a gym without Member messages has no such row
- **WHEN** a gym has no Member messages, and its owner opens More after the first answer
- **THEN** the menu has no row Member messages

#### Scenario: still works: the number on Member messages goes down after a reply
- **WHEN** the owner answers a message
- **THEN** the number beside Member messages is one less

#### Scenario: still works: a gym without the assistant goes back to Today
- **WHEN** the server says that this gym has no assistant, and somebody opens its page
- **THEN** the page Today opens

#### Scenario: still works: two branches are added up on All branches
- **WHEN** an owner with 2 branches opens All branches
- **THEN** the page shows the total of both

#### Scenario: still works: the front desk has the button in the place of the assistant's
- **WHEN** the front desk opens Today on a phone
- **THEN** the round Invite button stands where the owner has the assistant's button

#### Scenario: still works: the row shows when gym web pages are open
- **WHEN** gym web pages are open and the owner opens the menu
- **THEN** the row Your web page is there

#### Scenario: still works: an answer takes the number down
- **WHEN** the trainer answers a question
- **THEN** the number beside Member questions is one less
