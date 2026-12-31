# plan-requests Specification

## Purpose

What happens to a member's request for a plan or a pause when the desk does it by hand, and what Approve asks first.

## Requirements

### Requirement: A plan sold by hand answers the open renewal request
The server SHALL close a member's pending renewal request as approved when a newer gym plan is saved for that member, on every way to sell, and that plan is the one that was asked for or runs 15 days or more.

#### Scenario: the desk renews on the member's page (the reported case)
- **WHEN** Asha asked in the app to renew, and the desk then sells her Gold 3 months on her page
- **THEN** her request is approved with that plan, the member gets "Approved: your plan is renewed till <day>." one time, the bell and "Needs you" no longer show it, and no second plan and no new due exist

#### Scenario: another plan than the one asked for
- **WHEN** she asked for Gold and the desk sells Silver for 1 month (15 days or more)
- **THEN** the request is approved with Silver and its days, and the member's app and the panel both say Silver

#### Scenario: a day pass while a request for 3 months waits
- **WHEN** she asked for 3 months and the desk sells her a one-day pass, or any other plan of 14 days or less
- **THEN** her request stays pending and she is told nothing; Approve then asks "Did this answer the request?"; the 3 month plan sold later closes it

#### Scenario: a short plan that was asked for
- **WHEN** she asked for a 7 day plan and the desk sells that plan on her page
- **THEN** her request is approved with it

#### Scenario: exactly 15 days
- **WHEN** the desk sells another plan of 15 days, first and last day counted
- **THEN** her request is approved with it

#### Scenario: no internet at the desk
- **WHEN** the desk sells by hand offline, before or after the request, and is online later
- **THEN** the request closes when that sale is saved on the server

#### Scenario: a sale that does not answer it
- **WHEN** the new row is a training pack, a cancelled plan, an imported plan, a plan that started more than 7 days before the request, a plan that ended before today, or a plan that ends on the same day as or before another plan of hers
- **THEN** the request stays pending and nobody is told anything

#### Scenario: another member or another gym
- **WHEN** a plan is sold to a different member, or to a member with the same id in another gym
- **THEN** her request stays pending

#### Scenario: a big import
- **WHEN** 1,000 plans are imported in one save
- **THEN** the save works as today and no request closes

#### Scenario: a wrong hand sale is cancelled and sold again
- **WHEN** the desk cancels the plan that closed her request and sells another one before she opened the app
- **THEN** her app names the new plan and its days, and she gets no second note

#### Scenario: the hand-sold plan is cancelled later
- **WHEN** the desk cancels that plan
- **THEN** the request stays approved and she can ask again

#### Scenario: requests that are already done on the day of the change
- **WHEN** 0182 runs and a pending renewal has a newer gym plan sold after it
- **THEN** it is approved with that plan when it is the plan asked for or runs 15 days or more; a pending request with no such plan stays pending; a request older than 7 days closes with no note and no line in her app; a suspended gym is left as it is and does not stop the change

#### Scenario: an old request with money paid online, on the day of the change
- **WHEN** 0182 closes a request of 90 days ago with a plan sold 80 days ago, and money that was paid online for it has no receipt yet
- **THEN** the request is in the desk's list as approved with that plan for 14 days, the money becomes the receipt of that plan or is listed under "Paid online, receipt not made", and the desk is never told to give it back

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

#### Scenario: Decline after a hand sale
- **WHEN** the desk taps Decline and the member already has a newer plan
- **THEN** nothing is sent and the same question comes with "Yes, close the request" and "No, decline it"

#### Scenario: another desk answered it already
- **WHEN** the list on this desk is old and the desk taps Approve
- **THEN** the panel reads the requests again, sells nothing, and says "Someone already answered this request. The list is up to date now."

#### Scenario: a plan from before the request
- **WHEN** she joined on Monday, asks to renew on Thursday, and the desk taps Approve or Decline
- **THEN** no question comes, and on the server her old plan can never close the request

#### Scenario: a desk with a wrong clock
- **WHEN** the clock of the desk that sold by hand is 10 minutes slow
- **THEN** the question comes at the other desk all the same

#### Scenario: a sale made offline meets another plan
- **WHEN** a hand sale of an offline desk is sent after another desk approved the request
- **THEN** both plans are saved, and the offline desk reads that the member has two plans for the same days

#### Scenario: two desks at the same second
- **WHEN** one desk sells on the member's page while another taps Approve
- **THEN** one plan is sold and the second desk sees the question

#### Scenario: the server does not take the plan as the answer
- **WHEN** the server answers NOT_DONE to "Yes, close the request", because the database change is not live or because it saved the plan before the request
- **THEN** the row says "The request is still open. If the newer plan is the answer, do not press "Approve": it sells one more plan.", the request stays open, and the row shows Approve and Decline again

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

#### Scenario: two desks approve one pause at the same second
- **WHEN** two desks tap Approve on the same pause of 7 days before either answer is saved
- **THEN** the plan gets 7 days, not 14, and both desks see the request as approved

#### Scenario: a hand pause, then a renewal
- **WHEN** the owner gave 7 days by hand on the old plan and the desk then renewed her
- **THEN** Approve of the pause still asks

#### Scenario: Decline after a hand pause
- **WHEN** the owner taps Decline on that pause
- **THEN** the same question comes first

#### Scenario: extra days from before the request
- **WHEN** the last extra days were given before the request, also when the pay-by day or a reminder was changed after it
- **THEN** no question comes for a plan with the new stamp

#### Scenario: front desk staff
- **WHEN** a staff member without the right to give free days looks at a pending pause
- **THEN** there is no Approve button and the row says "Only the owner can approve a pause."; Decline works. When the owner gave days by hand there is no button and the row says "The owner gave extra days for this. Only the owner can close it." When the days of this request are there already, Approve works

### Requirement: The line of an answered renewal names the real money
#### Scenario: a part is paid at the desk
- **WHEN** a renewal was closed by a plan of ₹3,000 with ₹2,000 paid
- **THEN** the line says "₹1,000 is still due: collect it at the desk."

#### Scenario: paid online, then sold by hand
- **WHEN** ₹4,500 was paid online for the request and the desk sells the plan by hand with nothing collected
- **THEN** the online payment becomes the receipt of that plan, one time; when the desk also took cash, it is listed under "Paid online, receipt not made"

#### Scenario: the plan of Approve was cancelled, then sold by hand
- **WHEN** money was paid online for the request, the desk cancelled the plan that Approve sold and sold another one that the request now names
- **THEN** the money goes to the plan that is on, never to the cancelled one

#### Scenario: all or nothing is paid
- **WHEN** the plan is fully paid, or nothing is paid
- **THEN** the line is "This plan is fully paid, so there is nothing to collect." or "Collect the fee at the desk.", as today

#### Scenario: still works: online and UPI money of a renewal
- **WHEN** a renewal was paid online or said paid by UPI
- **THEN** Save payment, Done and their lines are the same as today, also on a hand-sold plan

### Requirement: A person who joined online and was sold a plan by hand is not sold a second one silently
#### Scenario: the question at Approve and make member
- **WHEN** the desk added the person and sold a plan by hand after they joined online, and then approves, or saves "Make member" with a plan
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
