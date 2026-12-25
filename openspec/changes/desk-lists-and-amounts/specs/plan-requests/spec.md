# plan-requests

## ADDED Requirements

### Requirement: A pause with no plan is not approved
The panel SHALL add no days for a pause that starts on a day with no gym plan, and SHALL say why.

#### Scenario: the plan ends first (the reported case)
- **WHEN** the plan ends on 10 Jan 2027, the pause is 20 to 30 Jan 2027, and the owner taps Approve on 5 Jan
- **THEN** no day is added, the request stays open, and it says "No gym plan runs on 20 Jan 2027, when this pause starts. Decline it, or sell a plan first."

#### Scenario: the plan is over already
- **WHEN** the owner taps Approve on 15 Jan for the same request
- **THEN** the same line shows and no day is added

#### Scenario: a next plan is booked
- **WHEN** a next gym plan runs from 11 Jan to 10 Feb
- **THEN** Approve adds 11 days to that plan

#### Scenario: between two plans
- **WHEN** the plan ends on 10 Jan, the next one starts on 1 Feb, and the pause starts on 20 Jan
- **THEN** no day is added, and it says "No gym plan runs on 20 Jan 2027, when this pause starts. Give the days with “Freeze / extra days” on their page, or decline it."

#### Scenario: the front desk
- **WHEN** a front desk person opens the request
- **THEN** there is Decline and no Approve, as before

#### Scenario: the pause starts on the last day
- **WHEN** the pause starts on 10 Jan
- **THEN** Approve adds all its days

#### Scenario: a late answer
- **WHEN** the pause started while the plan ran, and the desk approves after the plan ended
- **THEN** Approve adds all its days

#### Scenario: still works, a second tap
- **WHEN** the days were added and the answer was lost
- **THEN** the next Approve closes the request and adds nothing

#### Scenario: still works, days given by hand
- **WHEN** the desk gave the days by hand after the request
- **THEN** the question of today comes first
