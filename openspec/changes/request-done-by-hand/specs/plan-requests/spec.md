# plan-requests

## ADDED Requirements

### Requirement: A plan sold by hand answers the open renewal request
The server SHALL close a member's pending renewal request as approved when a newer gym plan is saved for that member, on every way to sell.

#### Scenario: the desk renews on the member's page (the reported case)
- **WHEN** Asha asked in the app to renew, and the desk then sells her Gold 3 months on her page
- **THEN** her request is approved with that plan, the member gets "Approved: your plan is renewed till <day>." one time, the bell and "Needs you" no longer show it, and no second plan and no new due exist

#### Scenario: another plan than the one asked for
- **WHEN** she asked for Gold and the desk sells Silver
- **THEN** the request is approved with Silver and its days

#### Scenario: no internet at the desk
- **WHEN** the desk sells by hand offline, before or after the request, and is online later
- **THEN** the request closes when that sale is saved on the server

#### Scenario: a sale that does not answer it
- **WHEN** the new row is a training pack, a cancelled plan, a plan that ended before today, or a plan that ends on the same day as or before another plan of hers
- **THEN** the request stays pending and nobody is told anything

#### Scenario: another member or another gym
- **WHEN** a plan is sold to a different member, or to a member with the same id in another gym
- **THEN** her request stays pending

#### Scenario: the hand-sold plan is cancelled later
- **WHEN** the desk cancels that plan
- **THEN** the request stays approved and she can ask again

#### Scenario: requests that are already done on the day of the change
- **WHEN** 0182 runs and a pending renewal has a newer gym plan sold after it
- **THEN** it is approved with that plan; a pending request with no such plan stays pending

#### Scenario: still works: a sale, an import, an offline sale and a backup restore are saved also when the close fails
- **WHEN** the close raises any error
- **THEN** the sale is saved and only a warning is written

#### Scenario: still works: one note to the member and the bell cleared, never two
- **WHEN** the desk taps Approve on a request that nobody did by hand
- **THEN** the sale closes it, the later answer gives the same row, and there is one note

#### Scenario: still works: Approve and Decline from an old panel
- **WHEN** a panel of before this change approves or declines
- **THEN** the answers are the same as today, `NOT_DONE` included for a plan that does not belong to the request

### Requirement: Approve never sells a second plan without a question
The panel SHALL ask before it sells when the member has a newer gym plan than the request.

#### Scenario: the question
- **WHEN** the desk taps Approve and the member already has a newer plan
- **THEN** nothing is sold and the row says "<name> already has a newer plan: <plan>, until <day>. Did this answer the request?" with "Yes, close the request" and "No, sell one more plan"

#### Scenario: yes
- **WHEN** the desk taps "Yes, close the request"
- **THEN** the request is approved with that plan, the member hears "Approved", never "said no", and no plan or due is added

#### Scenario: no
- **WHEN** the desk taps "No, sell one more plan"
- **THEN** one plan is sold as today, starting after the newer plan

#### Scenario: two desks at the same second
- **WHEN** one desk sells on the member's page while another taps Approve
- **THEN** one plan is sold and the second desk sees the question

#### Scenario: the database change is not live
- **WHEN** the server answers NOT_DONE to "Yes, close the request"
- **THEN** the row says "<name> already has a newer plan, so do not approve this request. You can leave it open."

#### Scenario: still works: the sell sheet, the member form and the assistant sell as today
- **WHEN** the desk sells on the member's page, in the member form, through the assistant, or a second plan on purpose
- **THEN** no question comes and the sale is the same as today

### Requirement: Approve never adds the days of a pause twice without a question
The panel SHALL ask before it adds days when the plan got extra days by hand after the request.

#### Scenario: the question for a pause
- **WHEN** the owner gave 7 extra days by hand after the request and taps Approve
- **THEN** no day is added and the row says "<name>'s plan already got 7 extra days after this request. Was that this pause?" with "Yes, close the request" and "No, add 7 more days"

#### Scenario: yes, for a pause
- **WHEN** the owner taps "Yes, close the request"
- **THEN** the last day of the plan does not change, the request is approved, and the member hears that the plan is paused, never "said no"

#### Scenario: extra days from before the request
- **WHEN** the last extra days were given before the request, and nothing changed on the plan after it
- **THEN** no question comes

#### Scenario: front desk staff
- **WHEN** a staff member without the right to give free days looks at a pending pause
- **THEN** there is no Approve button and the row says "Only the owner can approve a pause."; Decline works

### Requirement: The line of an answered renewal names the real money
#### Scenario: a part is paid at the desk
- **WHEN** a renewal was closed by a plan of ₹3,000 with ₹2,000 paid
- **THEN** the line says "₹1,000 is still due: collect it at the desk."

#### Scenario: all or nothing is paid
- **WHEN** the plan is fully paid, or nothing is paid
- **THEN** the line is "This plan is fully paid, so there is nothing to collect." or "Collect the fee at the desk.", as today

#### Scenario: still works: online and UPI money of a renewal
- **WHEN** a renewal was paid online or said paid by UPI
- **THEN** Save payment, Done and their lines are the same as today, also on a hand-sold plan

### Requirement: A person who joined online and was sold a plan by hand is not sold a second one silently
#### Scenario: the question at Approve and make member
- **WHEN** the desk added the person and sold a plan by hand after they joined online, and then approves
- **THEN** the desk is asked first, and Cancel saves nothing

#### Scenario: still works: Approve and make member with no hand sale asks nothing new
- **WHEN** no plan was sold by hand after the join
- **THEN** no new question comes and the member, plan and receipt are saved as today

### Requirement: The neighbours stay as they are
#### Scenario: still works: the badge, the bell and "See request" of a plan request
- **WHEN** a plan request waits and the desk taps "See request" in the bell
- **THEN** the badge counts it, its row is shown, and a request that a hand sale closed shows as answered

#### Scenario: still works: the sample gym's requests can be approved and declined
- **WHEN** a visitor uses the sample gym
- **THEN** Approve and Decline work, and a renewal by hand closes the sample request

#### Scenario: still works: the help pages and What's new
- **WHEN** the owner opens them
- **THEN** they show the new lines and the old ones
