## ADDED Requirements

### Requirement: Test gym buttons (today)
On a test gym, the owner SHALL be able to use "Remove test member" and "Start as a new member". Staff and other gyms SHALL NOT see them.

#### Scenario: still works: remove a test person
- **WHEN** the owner removes a person who uses a listed test number
- **THEN** the person, payments, visits and app link of this gym go, and nobody else changes

#### Scenario: still works: second tap gets the same answer
- **WHEN** the owner's first tap finished but its answer was lost, and the owner taps again within 30 minutes
- **THEN** the same result shows and nothing more is deleted

### Requirement: The reset takes the desk request too (F476)
Both buttons SHALL delete the person's "Ask the desk to add me" request and its alert.

#### Scenario: reset from the "Only in the app" row (owner's case F476)
- **WHEN** a person asked the desk, is not on the list, and the owner taps "Start as a new member"
- **THEN** within 10 seconds the request leaves Today, Enquiries and the bell

#### Scenario: another person's request stays
- **WHEN** two people asked the desk and the owner resets one
- **THEN** the other request and its alert stay

#### Scenario: the request belongs to another list person
- **WHEN** the request was already joined to a different person on the list
- **THEN** it stays

### Requirement: The result is always seen (F476)
The panel SHALL show the result in a pop-up on Members, at any scroll place.

#### Scenario: reset far down the list
- **WHEN** the owner scrolled down, taps "Start as a new member" and confirms
- **THEN** a pop-up "You removed {name}" says what was deleted and how to clear the app on the phone, with "Done"

#### Scenario: the server refuses or there is no internet
- **WHEN** the call fails
- **THEN** the open pop-up shows the reason, and nothing is deleted

### Requirement: A real member is protected (new lock)
The server SHALL refuse "Start as a new member" for a person who has any number outside the owner's test list. For a person with no number it SHALL need the typed word REMOVE. "Remove test member" SHALL need the typed word REMOVE for both. A person whose numbers are all on the list SHALL need nothing extra.

#### Scenario: start as new on a possible real member
- **WHEN** the owner confirms "Start as a new member" for a person with a number outside the test list
- **THEN** the pop-up says that nothing was deleted, and the person, request and account all stay

#### Scenario: remove a possible real member
- **WHEN** the owner confirms "Remove test member" for a person with a number outside the test list, or with no number
- **THEN** nothing is deleted, the pop-up shows the warning, and "Remove member" works only after REMOVE is typed

#### Scenario: reset a test person with no number
- **WHEN** a person joined in the app, skipped the WhatsApp step, has no number, and the owner confirms "Start as a new member"
- **THEN** nothing is deleted yet and the pop-up asks for REMOVE; after REMOVE is typed and the button is tapped again, the reset works and the result pop-up shows

#### Scenario: a listed test number needs nothing extra
- **WHEN** all numbers of the person are on the owner's test list
- **THEN** both buttons work at the first confirm, with no text box

#### Scenario: a person with a test number and another number
- **WHEN** the person has one listed number and one other number
- **THEN** the person counts as a possible real member

#### Scenario: an old panel tab
- **WHEN** a panel page from before this change calls the server for a person with another number, or with no number
- **THEN** the server refuses and nothing is deleted

### Requirement: A Needs you line opens the request (F478)
A tap on a "Needs you" line SHALL open the one waiting person, or show the list with a ring when several wait. Opening SHALL save nothing.

#### Scenario: one person asked the desk (owner's case F478)
- **WHEN** one clean desk request waits and the desk taps its line
- **THEN** the Add member form opens with the name and number filled in, and nothing is saved

#### Scenario: the number or name is already on the list
- **WHEN** the one request has an old record or a same-name record
- **THEN** the row shows with a ring and no form opens

#### Scenario: several wait
- **WHEN** 3 requests of one kind wait
- **THEN** that list comes on screen with a ring, and no form opens

#### Scenario: one online join, plan request or check-in number
- **WHEN** one of these waits and the desk taps its line
- **THEN** a join opens the same form as "See request"; a plan request or a number shows its row with a ring

#### Scenario: another desk finished it
- **WHEN** the request was finished a moment ago on another device
- **THEN** no form opens, and a card says that the request was not found, with "Open Enquiries"

#### Scenario: no internet on a line
- **WHEN** the panel is offline
- **THEN** the row shows with a ring and no form opens

#### Scenario: bell on a clean desk request
- **WHEN** the desk taps "See request" on a clean desk request, also when several wait
- **THEN** that person's Add member form opens

#### Scenario: the desk is busy in a form
- **WHEN** a form is open or the desk touches the page after the tap
- **THEN** no second form opens

#### Scenario: still works: See request for a join
- **WHEN** the desk taps "See request" on a paid join
- **THEN** the approve form opens as now

#### Scenario: still works: desk buttons by hand
- **WHEN** the desk taps "Add as member", "Update number on this record" or "Close as not a member"
- **THEN** each works as now

#### Scenario: still works: other lines open their page
- **WHEN** the desk taps the line for shop orders, questions or messages
- **THEN** that page opens

### Requirement: The desk alert says who, why and what to do (F479)
The alert SHALL name the person, say that they asked to be added, and say what the desk can do. It SHALL NOT tell the reader to open "Today".

#### Scenario: a person who is not on the list asks (owner's case F479)
- **WHEN** Ravi taps "Ask the desk to add me" and the number is not on the list
- **THEN** the push and the bell say "Ravi asked your gym to add them as a member. Their phone number is not on your list. You can add them or close the request."

#### Scenario: the number is on an old record
- **WHEN** the number is on an old record
- **THEN** the alert ends with "Their phone number is on an old record. You can update the record or close the request."

#### Scenario: a finished request in History
- **WHEN** the request is finished
- **THEN** its History line shows without the last sentence

#### Scenario: still works: an old alert in History
- **WHEN** an alert sent before this change is finished
- **THEN** its History line shows without 'Open "Today" to see the request.'

#### Scenario: still works: ask the desk sends one alert
- **WHEN** the same person asks again within 24 hours
- **THEN** one request and one alert exist, as now
