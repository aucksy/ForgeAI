# Fee requests

## ADDED Requirements

### Requirement: A test link rings no phone
A fee request that can be paid only on a TEST page SHALL send no pop-up to the member.

#### Scenario: test link, no UPI ID
- WHEN the desk makes a fee request in test mode and the gym has no UPI ID
- THEN no pop-up goes out

#### Scenario: test link and the gym's UPI ID
- WHEN the gym has a UPI ID
- THEN the pop-up goes out, because the request can really be paid

#### Scenario: the UPI ID comes later
- WHEN the gym saves its UPI ID and the desk asks again for the same dues
- THEN the same request shows that UPI ID, and its pop-up goes out once

#### Scenario: still works: a live link, or no online way to pay
- WHEN the link is live, or the request has no link
- THEN the pop-up goes out, as before
