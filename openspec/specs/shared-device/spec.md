# shared-device Specification

## Purpose

TBD - created by archiving change signed-out-browser-keeps-nothing. Update Purpose after archive.

## Requirements

### Requirement: A gym that is safe online leaves no copy in the browser
A gym's browser copy that is safe online SHALL be deleted as soon as the gym is online, and every other copy SHALL stay.

#### Scenario: Put a gym online, then sign out
- **WHEN** a gym that began in this browser went online
- **THEN** at once the browser holds no copy of the members and payments, also after "Sign out", and the records are online

#### Scenario: A save during the copy
- **WHEN** another tab saved a payment after the last part of the copy went up
- **THEN** the browser keeps its records as an only copy

#### Scenario: A save at the end of the copy
- **WHEN** another tab saves a payment while the old owner key is retired
- **THEN** the payment goes online too and no copy stays; when that last send fails, the gym is not online yet, every record is still in this browser, and the card says to tap the button again

#### Scenario: Sign in to a gym over a gym that was never sent
- **WHEN** a browser holds a gym that never went online, and a person signs in to another gym and signs out
- **THEN** the never-sent gym stays in this browser as an only copy, also when it holds only enquiries, expenses or workout plans

#### Scenario: A copy that was set aside earlier
- **WHEN** a person signs out, the key stops working, or the panel opens with nobody signed in
- **THEN** every `-before-online-` and `-only-copy-` copy in this browser stays

#### Scenario: Unsent payment at sign-out
- **WHEN** a payment waits to be sent and the person is signed out
- **THEN** the payment stays and is sent at the next sign-in to that gym

#### Scenario: Demo gym
- **WHEN** the demo is open
- **THEN** nothing in the browser's real store is deleted

### Requirement: The join page forgets the joiner after the join
The page SHALL hold no name, number, gender, photo or number proof after the gym got the join, or after an answer that ends the page (a member already, a closed gym, no gym).

#### Scenario: Join sent
- **WHEN** the gym got the join
- **THEN** the tab's store and the hidden boxes hold no detail of the person, and the "done" page shows

#### Scenario: Join online with a payment
- **WHEN** the person reloads the "done" page while a payment is open
- **THEN** the plan, the amount and "Pay now" show as before

#### Scenario: A tab from before this fix
- **WHEN** a tab with a finished join is opened again
- **THEN** the details of the person are emptied, and the "done" page shows

#### Scenario: Join as a member already
- **WHEN** the server answers that this number is a member already
- **THEN** the page says so, and holds no detail of the person

#### Scenario: Join sent twice
- **WHEN** the person taps "Send" two times
- **THEN** one join request is made, as today

#### Scenario: Join refused
- **WHEN** the server refuses the join for any other reason, or the answer is lost
- **THEN** every typed box stays

#### Scenario: Join at a closed gym
- **WHEN** the server answers that the gym takes no joins now, or that the gym link does not work
- **THEN** the page says so, and holds no detail of the person

#### Scenario: Join from the app
- **WHEN** a person came from the app and the join is sent
- **THEN** "Back to MettleUp" still shows
