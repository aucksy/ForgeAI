# ai-assistant

## ADDED Requirements

### Requirement: A button under an answer whose member is known opens its card in the panel
"Renew" and "Record a payment" SHALL open their card without a question to the AI.

#### Scenario: one payment button
- **WHEN** the owner taps "Record a payment for Silver" under an answer
- **THEN** the payment card opens at once for that member, plan and amount, and nothing is sent to the AI

#### Scenario: two members with one name
- **WHEN** the answer is about one of them and the owner taps a button
- **THEN** the card is for that one

#### Scenario: the member was archived after the answer
- **WHEN** the owner taps a button of an answer about a member who is archived by now
- **THEN** no card opens and the line says "This member is not on your list.", also when another member has the same name

#### Scenario: a double tap
- **WHEN** the owner taps the same button again while its card stands at the end of the talk and is not saved
- **THEN** there is still one card, and the page shows it

#### Scenario: paid in the meantime
- **WHEN** the plan was paid before the tap
- **THEN** the card says that nothing is owed for this plan, and the money never goes to another plan, a booked one too; when the member owes nothing at all, the card says that. Save is closed in both cases

#### Scenario: no question left for the day
- **WHEN** the questions of the day are used up
- **THEN** the button still opens its card

#### Scenario: still works: typed words
- **WHEN** the owner types the request
- **THEN** the AI is asked as before
