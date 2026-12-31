## ADDED Requirements

### Requirement: One rule for "ended recently"
The panel SHALL count a plan as ended recently for 45 days on Today, in Messages, on All branches and in the assistant.

#### Scenario: 40 days ago
- WHEN a plan ended 40 days ago and no plan runs
- THEN the member is in all four lists

#### Scenario: 46 days ago
- WHEN a plan ended 46 days ago
- THEN the member is in none of them

#### Scenario: still works: a number of days in the question
- WHEN the owner asks the assistant for plans that ended in the last 10 days
- THEN the answer uses 10 days

### Requirement: A short plan that has not started can end soon
#### Scenario: a one-week plan from tomorrow
- WHEN a member has only a plan that starts tomorrow and ends in 7 days
- THEN the member counts in "ends in 7 days" on Today, in Messages, on All branches and in the assistant

#### Scenario: a trial week with a yearly plan after it
- WHEN no plan runs, and a one-week plan and a yearly plan are booked
- THEN the member does not count

#### Scenario: the message to that member
- WHEN the desk opens "Plan ending" for a plan that starts tomorrow
- THEN the message names the last day of that plan, never "today"

#### Scenario: still works: a booked renewal
- WHEN a running plan ends in 3 days and a later plan is booked
- THEN the member does not count

### Requirement: Money that is written off is said
#### Scenario: the owner cancels a plan with ₹2,000 owed
- WHEN the plan was owed yesterday and the owner cancels it today
- THEN "Fees due" falls by ₹2,000, says "₹2,000 written off (plan cancelled)", the line of yesterday stays, and the page "Fees due" names the member, the plan and the day

#### Scenario: a sale corrected on the same day
- WHEN the plan was sold and cancelled on one day
- THEN no written-off line shows

#### Scenario: a full refund
- WHEN the plan was paid in full, and the owner cancels the receipt and the plan
- THEN no written-off line shows, and the line of the days before does not change

#### Scenario: a receipt was corrected long ago
- WHEN a receipt of the plan was cancelled and written again, and later the plan is cancelled with ₹2,000 still owed
- THEN "₹2,000 written off (plan cancelled)" shows, and the days before keep their sum

#### Scenario: the member comes back weeks later
- WHEN a plan was cancelled with money owed, and the member buys a new plan more than one day later
- THEN the written-off words and the line of the days before stay

#### Scenario: a wrong plan is replaced
- WHEN the plan of yesterday is cancelled and the right plan is sold for the same days
- THEN no written-off line shows

#### Scenario: the cancel is undone
- WHEN the owner undoes the cancel
- THEN the written-off line goes and the money is due again

#### Scenario: a plan cancelled before this panel
- WHEN the plan has no day of the cancel
- THEN the page looks as before

#### Scenario: the front desk
- WHEN a staff member opens Today
- THEN they see no money total and no written-off line

### Requirement: The owner can put a collected order back
#### Scenario: the owner, inside 7 days
- WHEN the owner taps "Mark as not collected" on the card and again in the question
- THEN the order is Ready, its money is not in the takings, and the stock is the same

#### Scenario: the front desk
- WHEN a staff member looks at a collected order
- THEN there is no such button, and the server refuses the step

#### Scenario: after 7 days
- WHEN the order was collected 8 days ago
- THEN there is no button, and the server refuses

#### Scenario: online money must go back
- WHEN the order was collected and an online payment came after that
- THEN there is no "Mark as not collected" button until the money is given back

#### Scenario: the desk does not know the online payment yet
- WHEN the owner says yes in the question and the payment server knows money that came in after the hand-over
- THEN the order stays collected, and the sheet says how much must go back to the member first

#### Scenario: the member's phone
- WHEN the owner puts an order back
- THEN the member's app says "Ready", and no new pop-up is made

#### Scenario: a cancelled order
- WHEN the order is cancelled
- THEN it stays final for everybody

### Requirement: An offer day needs its check-in
#### Scenario: the desk takes a check-in back
- WHEN the last check-in of a counted day is taken back
- THEN that day no longer counts, for the desk and for the member, before the phone sends anything

#### Scenario: still works: an earned reward
- WHEN the reward is earned already
- THEN it stays earned

#### Scenario: still works: two check-ins on the day
- WHEN one of two check-ins of the day is taken back
- THEN the day still counts

### Requirement: The assistant says what it knows
#### Scenario: a member with two check-ins
- WHEN the owner asks who came today
- THEN the member has one row, and the number of rows is the number shown

#### Scenario: days that have not come
- WHEN the owner asks for the money of next month
- THEN the card says "These days have not come yet." and shows no 0

### Requirement: Words are true for the person who reads them
#### Scenario: an owner who signed in the old way
- WHEN the gym has 3 branches and this sign-in cannot open the others
- THEN All branches asks for a sign-in with the mobile number

#### Scenario: a gym with one branch
- WHEN the gym has one branch
- THEN the page says so, as before

#### Scenario: a paused gym
- WHEN a staff member's save is refused, or the plan of the gym has run out
- THEN the words say that the owner can download the data

#### Scenario: an amount that is not the price
- WHEN the owner types ₹999 and the price is ₹1,499
- THEN the page shows the price under the amount, and the owner can still send it

#### Scenario: online payment on the join page is off
- WHEN the switch is off
- THEN the join texts say "They pay at the desk", as before

### Requirement: HQ counts people who are on the list
#### Scenario: archived members
- WHEN a gym has 10 members and 3 of them are archived
- THEN HQ shows 7 in the gym list, in its branch group and in the total

#### Scenario: a paying gym whose plan ended
- WHEN its paid plan ended
- THEN it is in the list "Trial or plan ended, not paid"
