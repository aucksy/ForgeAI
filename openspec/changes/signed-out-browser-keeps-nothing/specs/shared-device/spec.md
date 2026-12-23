## ADDED Requirements

### Requirement: Sign-out leaves no old member list
A gym's browser copy that is safe online SHALL be deleted as soon as the gym is online, and an only copy SHALL stay.

#### Scenario: Put a gym online, then sign out
- **WHEN** a gym that began in this browser went online
- **THEN** at once the browser holds no copy of the members and payments, also after "Sign out", and the records are online

#### Scenario: A save during the copy
- **WHEN** another tab saved a payment after the last part of the copy went up
- **THEN** the browser keeps its records as an only copy

#### Scenario: A dead key
- **WHEN** the key stops working (removed person, "Sign out everywhere")
- **THEN** the old copy is deleted as at "Sign out"

#### Scenario: Sign in to a gym over a gym that was never sent
- **WHEN** a browser holds a gym that never went online, and a person signs in to another gym and signs out
- **THEN** the never-sent gym stays in this browser as an only copy, also when it holds only enquiries, expenses or workout plans

#### Scenario: A browser signed out before this fix
- **WHEN** the panel opens with nobody signed in
- **THEN** the `-before-online-` copies from before 23 Dec 2026, 09:00 IST are deleted, and a later one stays

#### Scenario: Unsent payment at sign-out
- **WHEN** a payment waits to be sent and the person is signed out
- **THEN** the payment stays and is sent at the next sign-in to that gym

#### Scenario: Demo gym
- **WHEN** the demo is open
- **THEN** nothing in the browser's real store is deleted

### Requirement: The join page forgets the joiner after the join
The page SHALL hold no name, number, gender, photo or number proof after the gym got the join, or after the answer that the person is a member already.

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
- **WHEN** the server refuses the join or the answer is lost
- **THEN** every typed box stays

#### Scenario: Join from the app
- **WHEN** a person came from the app and the join is sent
- **THEN** "Back to MettleUp" still shows
