## ADDED Requirements

### Requirement: The join page never asks for money for a plan that costs nothing
When the picked plan's price and joining fee are 0 together, the join page SHALL say that there is nothing to pay, SHALL offer no payment, and SHALL say what to do at the first visit.

#### Scenario: Free plan, the gym takes online payments
- **WHEN** a person picks a free plan at a gym that takes online payments
- **THEN** step 3 shows no "How you pay", says "This plan is free. You do not pay anything for it.", and sends no wish for an online payment

#### Scenario: Free plan, sent
- **WHEN** the person sent the details
- **THEN** the last page says that the plan is free and that they tell the desk their name at the first visit, in English and in Hindi, with no ₹0

#### Scenario: Price 0 with a joining fee
- **WHEN** the plan's price is 0 and its joining fee is above 0
- **THEN** the page asks for the joining fee as for each other plan
