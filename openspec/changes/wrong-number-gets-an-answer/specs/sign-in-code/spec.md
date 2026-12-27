## ADDED Requirements

### Requirement: A code from another number gets one true answer
The server SHALL answer in WhatsApp one time for each try when a waiting code comes from another number than the typed one. The answer SHALL say what to do next and SHALL NOT hold any digit.

#### Scenario: Two WhatsApps on one phone
- **WHEN** the waiting code comes three times from another number
- **THEN** that number gets one answer, and the try still waits

#### Scenario: The right number after it (still works)
- **WHEN** the same code then comes from the typed number
- **THEN** the number is verified, and the person gets the usual answer

#### Scenario: Five wrong messages (still works)
- **WHEN** five messages with the code come from other numbers
- **THEN** the try ends, and there was one answer only

#### Scenario: The newest message decides
- **WHEN** a changed message came first and then the code from another number
- **THEN** the page says "another number", without the hint about a missing code

#### Scenario: The newest message decides, the other way
- **WHEN** the code came from another number first and then a changed message comes from the typed number
- **THEN** the page says that the message had no code, and no longer "another number"

#### Scenario: A member with two numbers
- **WHEN** the answer goes to a person who verifies in the app
- **THEN** it asks for the number that the gym has, because another number opens no gym
