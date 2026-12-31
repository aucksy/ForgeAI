# MettleUp access

## ADDED Requirements

### Requirement: The owner's list names every change that MettleUp made
"MettleUp access" SHALL show each change that HQ made to the gym, in words, for 2 years.

#### Scenario: a payment was not confirmed
- WHEN HQ does not confirm a payment and writes why
- THEN the owner reads the change and the reason

#### Scenario: a note that HQ wrote for itself
- WHEN HQ changes AI credits or works on a delete request
- THEN the owner reads the change, and the note stays in HQ

#### Scenario: a change that was not saved
- WHEN HQ wrote the line and the save failed
- THEN the owner does not read it as a change

#### Scenario: the same change tried twice
- WHEN the first try was saved and the second one failed
- THEN the owner reads the first one

#### Scenario: a delete request for one member
- WHEN HQ writes down that one member's details must go
- THEN the owner reads "the details of one member", never that the gym may be deleted

#### Scenario: still works: the desk
- WHEN a person of the front desk asks for the list
- THEN the server refuses
