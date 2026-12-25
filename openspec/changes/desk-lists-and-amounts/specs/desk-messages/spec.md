# desk-messages

## ADDED Requirements

### Requirement: The saving names the member's own plan
The "Plan ending" and "Plan ended" messages SHALL compare a longer plan with the plan that the member has.

#### Scenario: a 3-month plan (the reported case)
- **WHEN** the member has a 3-month plan of ₹4,000 and the gym sells 12 months for ₹14,000
- **THEN** the message says "Or take the 12-month plan for ₹14,000 and save ₹2,000 over renewing your 3-month plan each time."

#### Scenario: Hindi and both
- **WHEN** the message is in Hindi, or in both
- **THEN** the Hindi line names the 3-month plan too

#### Scenario: lengths that do not fit
- **WHEN** the member has a 4-month plan and the only longer plan is 6 months
- **THEN** the message says "Or take the 6-month plan for {its price}." with no saving; no offer goes away

#### Scenario: still works, a 1-month plan
- **WHEN** the member has a 1-month plan
- **THEN** the message says "over paying month by month", with the same amounts as before
