## ADDED Requirements

### Requirement: A silent server holds nobody up
The gym panel server SHALL stop each short question to the gym server (gym pages, join, friend page) after 14 seconds and a message to WhatsApp after 8 seconds. Payments and the gym photo keep their own way.

#### Scenario: The gym server never answers
- **WHEN** a gym page or a join asks the gym server and no answer comes
- **THEN** the person gets an answer after 14 seconds that lets them try again

#### Scenario: A join or a friend's form gets no answer
- **WHEN** the gym server stays silent after the person tapped Send
- **THEN** the page says "We could not confirm this was sent. Try again.", and not that the internet is the fault

#### Scenario: An answer that stops half-way
- **WHEN** the gym server says 200 and then sends nothing
- **THEN** it counts as a fault, and not as "no such page"

### Requirement: Our own fault is never put on the gym
A gym page that does not open because our server is down SHALL say that the problem is on our side.

#### Scenario: Our server is down
- **WHEN** a visitor opens a gym page and our server is down
- **THEN** the page says that the problem is ours and offers "try again", and the browser keeps no copy

#### Scenario: A wrong link (still works)
- **WHEN** a visitor opens a gym page that does not exist
- **THEN** the page says "This gym page is not here"
