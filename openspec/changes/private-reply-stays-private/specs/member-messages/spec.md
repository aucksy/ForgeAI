# member-messages

## ADDED Requirements

### Requirement: The pop-up of a reply to a complaint says one fixed sentence
A pop-up for the gym's reply to a complaint, or to feedback without a name, SHALL say "Your gym replied to your message. Tap to read it."

#### Scenario: a complaint gets a reply
- **WHEN** the owner, or the front desk for a complaint sent to "Gym admin", replies to a member's complaint
- **THEN** the pop-up says "Your gym replied to your message. Tap to read it.", and a tap opens the page "Message your gym"

#### Scenario: feedback without a name gets a reply
- **WHEN** the gym replies to feedback that was sent without a name
- **THEN** the pop-up says "Your gym replied to your message. Tap to read it."

#### Scenario: the member reads the reply in the app
- **WHEN** the member opens the message after such a pop-up
- **THEN** the whole reply is there, marked as new until it is read

#### Scenario: the panel saves the reply two times
- **WHEN** the panel sends the same reply again after a bad connection
- **THEN** there is one reply and one pop-up, without the words

#### Scenario: still works: a question gets a reply
- **WHEN** the gym replies to a question, or to feedback with a name
- **THEN** the pop-up says "Reply to your message: " and the start of the reply, 120 characters in all, as before

#### Scenario: old notes get the sentence
- **WHEN** the database step runs
- **THEN** each pop-up note of a reply to a complaint, or to feedback without a name, holds the sentence
