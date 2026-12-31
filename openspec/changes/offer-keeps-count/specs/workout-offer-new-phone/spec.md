# A workout offer on a new phone

## ADDED Requirements

### Requirement: The count of an offer survives a new phone
A member who is in a workout offer and joins the gym again on a new phone SHALL be able to go on with the same days and the same last day, with one tap on "Join the offer".

#### Scenario: signed in on the new phone
- WHEN a member with 6 of 10 days signs in with the same account on a new phone and joins the gym
- THEN the answer is "can join" with the 6 days, and after the tap the member is in the offer with 6 days and the first last day

#### Scenario: number verified on the new phone
- WHEN the new phone has a new entry, and verifying the number joins it with the old one
- THEN the 6 days are still there, and "Join the offer" goes on with them

#### Scenario: after the last day to join
- WHEN "Members can join until" has passed, or the gym has stopped the offer
- THEN this member can still go on; a member who was never in the offer can not join

#### Scenario: no plan runs today
- WHEN the membership ended two days ago and the member comes back into the offer on a new phone
- THEN the days are kept, and the reward waits for a plan as before

#### Scenario: the window ended
- WHEN the member's own last day has passed before the first look on the new phone
- THEN the answer is the same as before the change: how the offer ended, or the next offer of the gym when one is open

#### Scenario: the goal was reached on the old phone
- WHEN the reward was reached, given, or taken back, and the member gets a new phone, in both ways
- THEN the answer is the same as before the change, and the reward is given one time at most

#### Scenario: two offers
- WHEN an older offer still counts for this member and the gym has opened a next one
- THEN the older one is shown first, as before, with the button when the phone is new

#### Scenario: already in on the new phone
- WHEN the desk had approved the new phone, the member joined the offer on it, and later verifying the number makes the two entries one
- THEN no second tap is asked for

#### Scenario: a join link tapped again on the same phone (proved in the database only)
- WHEN the server takes a join of the same member as a new install
- THEN the card shows "Join the offer", and one tap goes on with the same days

#### Scenario: a paused gym
- WHEN the gym is paused and the member taps "Join the offer" on the new phone
- THEN the member is in the offer, and the dates are taken when the gym is on again

### Requirement: Two taps change nothing twice
A tap on "Join the offer" by a member who is in the offer SHALL answer with the offer, also when joining is closed.

#### Scenario: the first answer was lost
- WHEN the offer is stopped, the first tap was saved but its answer got lost, and the member taps again
- THEN the answer is "in the offer" with the 6 days, not "closed"

#### Scenario: the old phone
- WHEN the old phone sends its dates after the new phone joined the gym
- THEN it is refused, as before

### Requirement: Leaving deletes the dates
"Leave the offer" and "Leave the gym" SHALL delete the dates of the offer at once, also with a new phone.

#### Scenario: leaves the gym before the tap
- WHEN a member with a new phone leaves the gym before the tap on "Join the offer"
- THEN the dates of the offer are deleted

#### Scenario: left by a tap
- WHEN a member taps "Leave the offer", the gym hears it, and later the member gets a new phone
- THEN no old days come back
