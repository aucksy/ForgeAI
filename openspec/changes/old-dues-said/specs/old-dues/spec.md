# old-dues

States that do not apply: signed out and no gym (no such cards); member app states (nothing changes there).

## ADDED Requirements

### Requirement: A renewal request says what is owed on other plans
A renewal request that waits or is approved SHALL say what the member owes now on other plans, and SHALL NOT say "nothing to collect" while there is such money.

#### Scenario: one old plan, waiting
- **WHEN** Meena owes ₹1,000 on Starter and her renewal request waits
- **THEN** the request says "They still owe ₹1,000 on Starter."

#### Scenario: one old plan, approved and paid online (the reported case)
- **WHEN** the desk approves it and she paid ₹1,500 online for the new plan
- **THEN** it says "Paid online. This plan is paid in full." and "They still owe ₹1,000 on Starter."

#### Scenario: one old plan, approved and not paid online
- **WHEN** nothing was paid for the new plan
- **THEN** it says "Collect the fee at the desk." as today, and the line about Starter

#### Scenario: said paid by UPI
- **WHEN** the UPI payment is saved, or the plan was already paid
- **THEN** it says "This payment is saved. This plan is paid in full." or "This plan is already paid in full. If this UPI payment is extra, do not give it back yet: look at what they still owe below.", and the line stands below

#### Scenario: a UPI payment of more than the plan costs
- **WHEN** she says she paid ₹2,000 by UPI for a plan of ₹1,500, and owes ₹1,000 on Starter
- **THEN** it says to save ₹1,500 and "Do not give the ₹500 back yet: look at what they still owe below."; with no old money it says "give the extra back", as today

#### Scenario: more money online than the plan costs, in "Paid online, receipt not made"
- **WHEN** another plan of hers has money due too
- **THEN** it says "... ₹500 is extra. They also owe money on another plan, so do not give it back yet."; with no other plan due it says "give it back to them", as today

#### Scenario: the desk sold the plan by hand for this request
- **WHEN** the request still waits, and the plan was sold after it (or up to 1 hour before)
- **THEN** that plan is not called an old one; a plan sold 2 days before the request is

#### Scenario: the new plan is not on this device yet
- **WHEN** she paid online, owes old money, and this device has not read the new plan
- **THEN** it says "Paid online." and nothing about the price

#### Scenario: two old plans
- **WHEN** she owes ₹1,000 on Starter and ₹800 on another old plan
- **THEN** the line says "They still owe ₹1,800 on 2 other plans."

#### Scenario: the old plan has the name of the new plan
- **WHEN** she owes ₹1,000 on Monthly and renews Monthly
- **THEN** the line names its first day: "They still owe ₹1,000 on Monthly (from 1 Dec 2026)."

#### Scenario: declined, or a pause
- **WHEN** the request was declined, or asks for a pause
- **THEN** there is no such line

#### Scenario: cancelled, booked, or paid in full
- **WHEN** the other plan is cancelled, has not started and its pay-by day has not come, or is paid in full
- **THEN** there is no such line, and all sentences are as before

#### Scenario: the new plan itself
- **WHEN** Approve has saved the new plan and it is not paid
- **THEN** the new plan never counts as an old one, also before the server has answered

#### Scenario: offline
- **WHEN** the internet goes while the card is open
- **THEN** the line reads the records of this device, as all money on Today

#### Scenario: front desk and trainers
- **WHEN** a front desk person or a trainer opens Today
- **THEN** they see the same line; it speaks of one member, never of gym totals

### Requirement: The assistant's renew card says what is owed on other plans

#### Scenario: old money
- **WHEN** the owner asks the assistant to renew a member who owes ₹2,000 on a plan now
- **THEN** the card has a last row "Still due on their other plans ₹2,000 (not part of this payment)"

#### Scenario: no old money
- **WHEN** nothing is due now
- **THEN** the card has its five rows as before

#### Scenario: while it saves
- **WHEN** the card is saving the new plan
- **THEN** the new plan is not counted in that row

### Requirement: The renew form names the one old plan

#### Scenario: one old plan in the form
- **WHEN** Dev owes ₹1,000 on Quarterly only
- **THEN** the Payment step and "Check and save" say "Still due on Quarterly ₹1,000"

#### Scenario: two old plans in the form
- **WHEN** he owes on two or more
- **THEN** they say "Still due on their other plans" with the sum, as before

#### Scenario: still works: a new person
- **WHEN** the person has no plan, or only a booked one
- **THEN** there is no "Still due on" row for another plan

### Requirement: The neighbours stay as they are

#### Scenario: still works: no old money, the same words
- **WHEN** the member owes nothing on another plan
- **THEN** the request card says "nothing to collect" in the same cases and the same words as before

#### Scenario: still works: Members, Dues and receipts
- **WHEN** a member owes on an old plan
- **THEN** the amounts on Members, Dues and receipts are the same as before this change

#### Scenario: still works: the other assistant cards keep their rows
- **WHEN** the assistant shows a card for a payment, a new member, extra days, an enquiry or an expense
- **THEN** its rows are as before

#### Scenario: still works: The whole panel has a Hinglish line for each new line
- **WHEN** the panel is in Hinglish
- **THEN** the new line and the renew form row read in Hinglish; the four sentences of the request card stay English, as the rest of that card
