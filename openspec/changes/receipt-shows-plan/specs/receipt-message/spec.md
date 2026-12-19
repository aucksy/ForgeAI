## ADDED Requirements

### Requirement: The WhatsApp receipt (today)
The desk's "Send receipt on WhatsApp" SHALL open WhatsApp with the receipt message: the amount, the day, the way it was
paid, the receipt number, who took it when known, and what is still due with the UPI ID and pay link when the gym has
one. Nothing is sent until the desk taps Send in WhatsApp.

#### Scenario: still works: a full payment
- WHEN the desk sends the receipt of a ₹999 UPI payment by Ramesh
- THEN the message says "we received your ₹999 on {day} (UPI). Receipt no. {no}. Received by Ramesh. Thank you!"

#### Scenario: still works: a part payment
- WHEN the member still owes ₹500 and the gym has a UPI ID
- THEN the message says "₹500 is still due." with the UPI ID and the pay link

### Requirement: The receipt names the plan (F455)
When the payment belongs to a plan, the receipt message SHALL add, under the first line: "Your plan: {plan}, {from} to
{to}." with the dates as sold, one line per free extension in the printed receipt's words, and "Plan total: {total}
({price} plan + {fee} joining fee)." or, with no joining fee, "Plan total: {price}.".

#### Scenario: a new member's first payment (owner's case F455)
- WHEN the desk sends the receipt of Sita's ₹1,700 for Monthly (₹1,200 plan, ₹500 joining fee) from 19 Dec 2026
- THEN the message adds "Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027." and "Plan total: ₹1,700 (₹1,200 plan + ₹500 joining fee)."

#### Scenario: no joining fee
- WHEN the plan has no joining fee
- THEN the message says "Plan total: ₹1,200." and no joining fee

#### Scenario: a part payment on the plan
- WHEN Sita pays ₹1,000 of ₹1,700
- THEN the message shows the plan line, "Plan total: ₹1,700 (₹1,200 plan + ₹500 joining fee).", and "₹700 is still due." with the pay link

#### Scenario: a free extension
- WHEN the gym gave Sita 7 free days after the sale and the desk sends the receipt again
- THEN the plan line keeps the dates as sold, and the next line names the extension in the printed receipt's words

#### Scenario: a payment with no plan
- WHEN the payment is for a PT pack or a standalone fee
- THEN the message has no plan line and no plan total

#### Scenario: a voided payment
- WHEN the payment is voided
- THEN "Send on WhatsApp" does not show, as today

#### Scenario: still works: the printed receipt
- WHEN the desk opens or prints the receipt
- THEN it shows the same particulars as today

#### Scenario: still works: the "Saved" note
- WHEN the desk adds a member with a plan and taps "Send receipt on WhatsApp" on the "Saved" note
- THEN the message is the same text as the Receipt screen's, with the plan line
