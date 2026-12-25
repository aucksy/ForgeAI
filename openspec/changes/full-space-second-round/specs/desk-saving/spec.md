# desk-saving

## ADDED Requirements

### Requirement: What waits for space never stands in the way
While a gym's space on MettleUp is full, the panel SHALL let the desk take a waiting check-in back, SHALL save waiting money at once when there is space again and the desk goes on with that member, and SHALL ask for every waiting thing in turn.

#### Scenario: a waiting check-in is taken back
- **WHEN** a check-in waits for space and the desk taps Undo
- **THEN** it leaves the screen and is never sent

#### Scenario: space is added and the desk goes on
- **WHEN** a payment of a member waited, there is space again, and the desk takes new money for that member
- **THEN** the waiting payment is saved first and the new one after it, at once

#### Scenario: a plan with nothing paid now
- **WHEN** something of a member waits for space and the desk sells that member a plan with nothing paid now
- **THEN** nothing is sold, and the desk hears why

#### Scenario: the same sheet again after space is added
- **WHEN** a plan of a member waited for space, there is space again, and the desk sells that member a plan
- **THEN** the waiting plan is saved, the new one is not, and the desk is told to look first

#### Scenario: Undo while the list stands still
- **WHEN** a check-in waits for any reason and the desk taps Undo
- **THEN** it is never sent

#### Scenario: a long list
- **WHEN** more than three members' things wait and the space stays full
- **THEN** the next time the panel asks for the others first

#### Scenario: a refused receipt
- **WHEN** "Save as cancelled receipt" finds no space
- **THEN** the desk hears that, and the first reason stays beside the receipt

#### Scenario: still works: another member
- **WHEN** one member's thing waits and the desk sells a plan to another member
- **THEN** the plan is sold
