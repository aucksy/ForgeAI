# Desk lists

## ADDED Requirements

### Requirement: A line that was done another way can be closed
A waiting line SHALL say when the work looks done, ask one question, and close with one tap. It SHALL never close in silence and never block the desk.

#### Scenario: a join request of a person on the list with a plan
- WHEN the desk taps "Close the request" and says OK
- THEN the request closes with the member's id, and no member, plan or receipt is added
- AND "Close the request" is the strong button, and "Make member" is the quiet one

#### Scenario: a family number
- WHEN more people on the list have the number and none has the same first name
- THEN the row is as before

#### Scenario: a request that is paid online
- WHEN money came in for the request
- THEN the row has no "Close the request"

#### Scenario: the reward was given by hand
- WHEN the desk taps "Give 3 days" after days by hand, and answers "Yes, it is done"
- THEN the reward is marked as given and the plan does not change

#### Scenario: the days had another reason
- WHEN the desk answers "No, give 3 more days"
- THEN the reward is given as before

#### Scenario: the owner took the reward back
- WHEN the desk marks it
- THEN the server refuses; only the owner may

#### Scenario: a challenge prize given by hand
- WHEN the owner taps "Mark as given"
- THEN the count "to give by hand" goes down, and "Undo" brings it back

#### Scenario: a pause whose dates are over
- WHEN the last day of the pause was before today
- THEN the row says "These dates are over", and "Approve" stays

#### Scenario: a request closed by mistake
- WHEN the desk taps "Undo"
- THEN the request waits again

#### Scenario: the owner takes a mark back
- WHEN the owner takes a mark back
- THEN the plan stays, and only the owner can give the reward

#### Scenario: an offer that gives by itself
- WHEN somebody gave the member days by hand since they joined the offer
- THEN the server gives nothing by itself, and the row waits for a tap

### Requirement: The bell points only at things that still wait
An alert SHALL close when its page no longer shows the thing.

#### Scenario: a question of more than 14 days
- WHEN "Member questions" opens
- THEN the alert of that question closes, and a newer one stays

#### Scenario: a called person asks again
- WHEN a new join request moves the day of an enquiry
- THEN the old called alert stays closed, and the new request has its own alert

#### Scenario: still works: the desk moves the day
- WHEN a person at the gym picks a day that is today
- THEN the called alert opens again
