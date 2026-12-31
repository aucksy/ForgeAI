## ADDED Requirements

### Requirement: HQ does not get the total of a gym's money
The HQ server SHALL NOT send the total that a gym took from its members to the browser.

#### Scenario: the list of gyms
- WHEN HQ asks for all gyms
- THEN no gym in the answer has a sum of this month or last month, and the members and check-ins are there

#### Scenario: one gym
- WHEN HQ opens one gym
- THEN the answer has no sum, and the page has no box "Gym takings this month"

#### Scenario: after a change
- WHEN HQ changes the status, the free trial or the plan of a gym
- THEN the answer has no sum of the gym's money

#### Scenario: still works: open support window
- WHEN a gym opened its records for our support
- THEN HQ shows single receipts with their amount, as section 4 of the agreement says

#### Scenario: still works: cancelled receipts
- WHEN HQ opens one gym
- THEN "Receipts cancelled this month" shows its count

#### Scenario: still works: money paid to MettleUp
- WHEN a gym paid MettleUp for its plan
- THEN HQ still shows that payment with its amount

#### Scenario: still works: the list on a phone and a computer
- WHEN HQ opens All gyms at 360 and at 1280 wide
- THEN each head stands over its own column, and a tap opens the gym

### Requirement: The data agreement says what HQ sees
Section 2 of the data agreement SHALL name only totals that HQ gets.

#### Scenario: the words
- WHEN an owner reads section 2
- THEN it names members and check-ins, and not money, and no new tick is asked
