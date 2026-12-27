# desk-saving

## ADDED Requirements

### Requirement: The desk says that the gym's space is full
When the server answers that a gym's space is full, the panel SHALL say so with who to write to, keep what was done with no internet, and never take money a second time.

#### Scenario: a save online
- **WHEN** a new plan is saved and the space is full
- **THEN** it is not saved, and the form says the reason and contact@mettleup.fit

#### Scenario: work done with no internet
- **WHEN** a payment and a new member were done with no internet, and the space is full when the internet is back
- **THEN** one line on the bar says that 2 things are not sent yet, and nothing is lost

#### Scenario: other members' items
- **WHEN** one member's item waits for space and another member's item fits
- **THEN** the other member's item is saved

#### Scenario: the same member pays online
- **WHEN** a payment of a member waits for space and the desk takes new money for that member online
- **THEN** nothing is saved, and the desk is told not to take it again

#### Scenario: only one of two waiting payments is sent
- **WHEN** online payments of two members got no answer and wait, and only the one of the member at the desk is sent just before new money is saved
- **THEN** the new money is not saved, and the desk is told to look first

#### Scenario: the internet drops while waiting payments are sent
- **WHEN** a waiting payment of the member at the desk is saved, and the internet drops before the new money is saved
- **THEN** the new money is not kept to send later, and the desk is told to look first

#### Scenario: space is added
- **WHEN** there is space again and the desk taps Refresh
- **THEN** all that waited is saved, in order, each thing once

#### Scenario: an import finds no space for plans and payments
- **WHEN** an import stops because the space is full, and the members are saved but not all their plans and payments
- **THEN** the page says the reason and to undo and import again after space is added, and does not blame the internet

#### Scenario: an import finds no space for the members
- **WHEN** an import stops because the space is full, before all members are saved
- **THEN** the page says the reason, keeps the waiting rows with "Try again", and does not blame the internet

#### Scenario: a "Start demo" gym
- **WHEN** the space of a demo gym is full
- **THEN** the words send the person to "This is the demo gym" in Settings

#### Scenario: still works: a plan refusal
- **WHEN** the server refuses because of the gym's plan
- **THEN** the words and the waiting list are as before
