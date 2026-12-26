# help-replies

## ADDED Requirements

### Requirement: Our reply shows also when the person's list cannot be read
When the list of the signed-in person cannot be read, the panel SHALL ask for the replies to the questions of this browser.

#### Scenario: the gym server is down
- **WHEN** the list of the person answers 503 and this browser sent a question that has a reply
- **THEN** the reply shows

#### Scenario: the sign-in is over
- **WHEN** the list of the person answers 401
- **THEN** nothing more is asked and the list stays

### Requirement: A rating is not lost just after the first sign-in
The server SHALL take a rating of a question that still stands under the old number of the browser that sent it.

#### Scenario: rated before the question moved
- **WHEN** the person taps "Yes" and the question stands under this browser's old number
- **THEN** the rating is saved once

#### Scenario: a stranger
- **WHEN** another browser sends a rating with its own numbers, or with a person's number as the old one
- **THEN** the answer is 404 and nothing changes

### Requirement: HQ shows the result of a gym delete
After a gym is deleted, HQ SHALL take the delete button away, so the result stays on the screen.

#### Scenario: a gym is deleted
- **WHEN** the delete is done
- **THEN** "Deleted" stands in place of the button and the result words stay

#### Scenario: still works: a refused delete
- **WHEN** the delete is refused
- **THEN** the button stays and the reason shows
