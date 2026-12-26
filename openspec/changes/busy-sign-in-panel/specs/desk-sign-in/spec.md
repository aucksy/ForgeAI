# desk-sign-in

## ADDED Requirements

### Requirement: A busy answer to a sign-in gets one second try
The panel SHALL ask a sign-in call that the gym server answered with 429 one time more, at the gym server's own address, and SHALL do this for no other call and no other answer.

#### Scenario: the second try works
- **WHEN** a sign-in, or the refresh of an open sign-in, gets 429 by our address and the direct address answers
- **THEN** the panel uses the second answer and the desk stays signed in

#### Scenario: busy there too
- **WHEN** the direct address also answers 429
- **THEN** that answer is used, there is no third try, and the next request goes by our address

#### Scenario: no answer there
- **WHEN** the direct address does not answer in 8 seconds, or the network shuts it
- **THEN** the first answer is used, as before

#### Scenario: a wrong sign-in
- **WHEN** a sign-in is refused for another reason (400, 401, 422 or 500)
- **THEN** it is never sent again

#### Scenario: never a save
- **WHEN** a save, a file, a server function or a sign-out gets 429 from the gym server
- **THEN** it is never sent again
