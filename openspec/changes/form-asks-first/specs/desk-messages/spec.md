# desk-messages

## ADDED Requirements

### Requirement: A message names a price only for a plan that is sold
The "Plan ending" and "Plan ended" messages SHALL give a price, a pay link and a longer plan only when the gym still sells the member's plan.

#### Scenario: the plan is switched off (the reported case)
- **WHEN** the gym switched off the member's plan and the desk opens the message, in English, Hindi or both
- **THEN** the message asks the member to renew and has no price and no pay link

#### Scenario: still works: a plan on sale
- **WHEN** the plan is on sale, or it is not in the list any more
- **THEN** the message is as before
