## ADDED Requirements

### Requirement: The WhatsApp message says what the code is for
The typed message SHALL start with "MettleUp code" and the 6 digits, name what the code does, and say to send it only if the person asked for it. The answer SHALL say what to do if they did not ask.

#### Scenario: a new PIN
- **WHEN** a person asks for a new PIN
- **THEN** the message says "for a new PIN for your gym panel. Send this only if you asked for it."

#### Scenario: a message without the code
- **WHEN** the code is missing or changed in the message
- **THEN** the answer says to go back to MettleUp and to tap "Open WhatsApp again", for the page and the app alike
