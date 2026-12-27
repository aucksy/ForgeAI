# Visit challenges

## ADDED Requirements

### Requirement: A challenge can count days with a visit
The server SHALL count, for a challenge of the kind "visits", the different days inside its dates on which the gym's register shows the member. The way of the visit SHALL NOT matter.

#### Scenario: four ways on one day
- WHEN a member's visit of one day is in the register by location, by QR code, from the desk and from the door
- THEN the challenge counts one visit

#### Scenario: a visit before the challenge
- WHEN the register shows a visit before the first day of the challenge
- THEN it does not count

#### Scenario: the desk takes a visit back
- WHEN the desk removes the only visit of a day while the challenge runs
- THEN that day does not count

#### Scenario: a visit is taken back after the end
- WHEN the challenge ended and its winners are kept, and the desk then removes a visit
- THEN the winner stays on the list and the owner can use Skip

#### Scenario: a visit arrives after the winners are kept
- WHEN a visit of a day inside the challenge reaches the register after the winners were kept
- THEN it does not count, and the owner can give free days by hand

#### Scenario: one person with an old and a new phone
- WHEN two app members have the same number, the same first name and the same person in the Members list
- THEN only the newest phone counts, and there is one winner line

#### Scenario: a member whose number is not in the Members list
- WHEN the number of the app member is not the number of any member in the Members list
- THEN the visits do not count, and the owner's page says that the same number is needed

#### Scenario: nobody took part yet
- WHEN a visits challenge runs and no visit counts
- THEN the page says "No visits counted yet." and who can take part

#### Scenario: a cancelled challenge
- WHEN the owner cancels a visits challenge
- THEN no visits are counted for it

#### Scenario: a family on one number, each known for sure
- WHEN the child checks in
- THEN the child's number goes up and the parent's does not

#### Scenario: a family on one number, not known for sure
- WHEN the server cannot tell the two apart
- THEN the visit counts for neither of them

#### Scenario: a goal of more days than the challenge has
- WHEN the owner saves a goal of 13 visits for 12 days
- THEN the server refuses it

#### Scenario: a server without the step
- WHEN the panel opens Challenges on a server without 0223
- THEN only the workout cards show

#### Scenario: still works: a workout challenge
- WHEN a workout or kg challenge runs
- THEN each number is the same as before
