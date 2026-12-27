# Alarms

## MODIFIED Requirements

### Requirement: The AI Assistant says when a message goes out
When an owner confirms a message with a time, the AI Assistant SHALL say when it goes out, and SHALL NOT say that it was sent.

#### Scenario: a message for later
- WHEN the owner confirms a message for tomorrow at 8:00 am
- THEN the card says "Goes out <day>, 8:00 am to <n> in the app."

#### Scenario: members without the app
- WHEN some members of the group do not have the app
- THEN the card has the WhatsApp button, and says that on the day it is in Messages & offers, under “Sent in the app”; for a group, on this phone or computer only

#### Scenario: still works: message sent now
- WHEN the owner confirms a message without a time
- THEN the card says "Sent to <n> in the app." as before
