# receipt-message

## ADDED Requirements

### Requirement: Other dues on a receipt are only money that is due
The WhatsApp receipt, with the private link or without it, SHALL count in "Other dues" and in the UPI amount only what the member owes now on other plans. Money for another plan that has not started SHALL NOT be asked for. What is left on the plan of this receipt SHALL always be said, also when that plan has not started.

#### Scenario: another plan is booked
- **WHEN** the desk sends the receipt of a fully paid plan, and the member has ₹1,500 unpaid on a plan that has not started
- **THEN** the message has no "Other dues" line and no UPI line

#### Scenario: another plan is due and a third is booked
- **WHEN** ₹700 is left on this plan, ₹800 is due on a started plan and ₹1,500 is booked
- **THEN** the message says "₹700 is still due on this plan." and "Other dues: ₹800.", and the UPI lines of the message without a link ask for ₹1,500, not ₹3,000

#### Scenario: part payment of a booked plan
- **WHEN** the member pays ₹500 of ₹1,500 for a plan that starts next month
- **THEN** its receipt says "₹1,000 is still due on this plan."

#### Scenario: still works: the WhatsApp receipt, the Saved screen and the joined note say this plan and other due plans
- **WHEN** no plan of the member is booked
- **THEN** the message, the Saved screen and the joined note are letter for letter as before
