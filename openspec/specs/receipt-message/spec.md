# receipt-message Specification

## Purpose

What the WhatsApp receipt message says about the plan, its dates and its price (F455).

## Requirements

### Requirement: The WhatsApp receipt (today)
The desk's "Send receipt on WhatsApp" SHALL open WhatsApp with the receipt message: the amount, the day, the way it was
paid, the receipt number, and who took it when known. With a gym UPI ID and money still due, it adds the due amount,
the UPI ID and a pay link. Nothing is sent until the desk taps Send in WhatsApp.

#### Scenario: still works: a full payment
- WHEN the desk sends the receipt of a ₹999 UPI payment by Ramesh
- THEN the message says "we received your ₹999 on {day} (UPI). Receipt no. {no}. Received by Ramesh." and "Thank you!"

#### Scenario: still works: a pay-link receipt
- WHEN the desk opens the receipt of a payment made on a pay link and taps "Send on WhatsApp"
- THEN the message has the same lines as a desk payment's receipt

### Requirement: The receipt names the plan (F455)
When the payment belongs to a plan, the receipt message SHALL name the plan and its dates as sold, the free
extensions, the discount and the plan total in the printed receipt's terms, and SHALL say what is still due on this
plan apart from any other dues, as design D2-D9 say.

#### Scenario: a new member's first payment (owner's case F455)
- WHEN the desk sends the receipt of Sita's ₹1,700 for Monthly (₹1,200 plan, ₹500 joining fee) from 19 Dec 2026
- THEN the message adds "Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027." and "Plan total: ₹1,700 (₹1,200 for the plan + ₹500 joining fee)." and "You have paid for this plan in full."

#### Scenario: no joining fee
- WHEN the plan has no joining fee
- THEN the message says "Plan total: ₹1,200." and no joining fee

#### Scenario: a part payment on the plan
- WHEN Sita pays ₹1,000 of ₹1,700 and owes nothing else
- THEN the message says "₹700 is still due on this plan." and no "Other dues" line

#### Scenario: the last of several payments
- WHEN Sita pays the last ₹200 of a ₹1,200 plan
- THEN the message says "You have paid for this plan in full."

#### Scenario: two desks took too much
- WHEN ₹1,700 was paid on a ₹1,200 plan
- THEN the message says "₹500 was paid above the plan total. Please ask the front desk about it.", never that it is paid in full

#### Scenario: a plan or receipt cancelled while the note is still on the page
- WHEN the desk sells a plan, opens the member's page and cancels the plan there, then taps "Send receipt on WhatsApp" in the note
- THEN the message says "This plan was cancelled." and asks for no money
- AND when the receipt itself was cancelled, the note has no "Open receipt" and no "Send receipt on WhatsApp"

#### Scenario: a part payment with older dues
- WHEN Sita owes ₹800 from an older plan and pays ₹1,000 of a new ₹1,700 plan, at a gym with a UPI ID
- THEN the message says "₹700 is still due on this plan.", "Other dues: ₹800." and the UPI pay lines for ₹1,500

#### Scenario: a part payment at a gym with no UPI ID
- WHEN Sita pays ₹1,000 of ₹1,700 and the gym has no UPI ID
- THEN the message says "₹700 is still due on this plan." and has no pay link

#### Scenario: a resent receipt of a paid plan
- WHEN the desk resends the receipt of a fully paid older plan, and Sita owes ₹800 on a newer one
- THEN the message says "You have paid for this plan in full." and "Other dues: ₹800."

#### Scenario: a discount
- WHEN the plan's list price is ₹1,500 and Sita paid the agreed ₹1,200
- THEN the message says "Plan price ₹1,500, discount ₹300." before the plan total

#### Scenario: a free extension
- WHEN the gym gave Sita 7 free days after the sale and the desk sends the receipt again
- THEN the plan line keeps the dates as sold, and the next line names the extension in the printed receipt's words, ending with a full stop

#### Scenario: a PT pack
- WHEN the payment belongs to a PT pack
- THEN the message says "Your PT pack: {name}, {from} to {to}." and never "Your plan"

#### Scenario: a cancelled plan
- WHEN the payment's plan was cancelled
- THEN the message says "This plan was cancelled." and has no plan total and no plan due line

#### Scenario: an imported plan
- WHEN the plan's name is "Imported plan"
- THEN the plan line says "Your plan: {from} to {to}." with no name

#### Scenario: a debt with no plan
- WHEN the payment has no plan and ₹500 is still due at a gym with no UPI ID
- THEN the message says "₹500 is still due." and has no plan lines

#### Scenario: a voided payment
- WHEN the payment is voided
- THEN "Send on WhatsApp" does not show, as today

#### Scenario: still works: the printed receipt
- WHEN the desk opens or prints the receipt
- THEN it shows the same particulars, balance and pay-by line as today

#### Scenario: still works: the "Saved" step
- WHEN the desk adds a member with a plan and taps "Send receipt on WhatsApp" on the "Saved" step
- THEN the message is the same text as the Receipt screen's, with the plan lines

#### Scenario: still works: Approve on an online payment
- WHEN the desk approves a request paid online and taps "Send receipt on WhatsApp"
- THEN the message has the plan lines and the payment's own receipt number

#### Scenario: still works: the help pages
- WHEN an owner opens the help article "See payments, dues and receipts (Money)"
- THEN it opens as today and says that the receipt, printed or on WhatsApp, shows the plan name, its dates, the plan total and what is still due on the plan
