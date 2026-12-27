## ADDED Requirements

### Requirement: A busy phone company is asked two times
The server SHALL send a pop-up or a browser alert one more time when the first answer is 429 or 5xx, inside the call limit of the run.

#### Scenario: Busy for a moment
- **WHEN** the first answer is 503 and the second is good
- **THEN** the pop-up is counted as sent, and the other phones got theirs one time

#### Scenario: A dead address or a bad message (still works)
- **WHEN** the answer is 404, 410 or 400
- **THEN** there is no second try

#### Scenario: A silent phone company (still works)
- **WHEN** a call hangs until its time limit
- **THEN** there is no second try, and nobody else waits

#### Scenario: HQ hangs while an owner turns on alerts
- **WHEN** HQ gives no key within 5 seconds
- **THEN** the page gets the answer "UNREACHABLE"
