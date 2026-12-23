# offline-money

## ADDED Requirements

### Requirement: Refused money is said where the desk asks for money
#### Scenario: a payment taken with no internet is refused (the found case)
- **WHEN** ₹2,000 taken offline for Asha is refused by the server
- **THEN** her page, her row in Dues, Today's fee list and "Collect payment" say "₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved. See the bar at the top."

#### Scenario: the due is already paid by another desk
- **WHEN** the payment was refused because nothing is due any more
- **THEN** her page still shows the line

#### Scenario: several refused payments
- **WHEN** two payments of her were refused
- **THEN** one line names the sum and "in 2 payments"

#### Scenario: sent later or removed
- **WHEN** "Try sending again" works, or the owner saves it as cancelled or removes it
- **THEN** the line goes within 2 seconds

#### Scenario: other members
- **WHEN** a member has no refused money
- **THEN** there is no line

#### Scenario: every screen that shows a due
- **WHEN** a source file shows a member's due and has neither the line nor a written reason
- **THEN** the source test fails and names the file

#### Scenario: still works: dues totals and exports leave refused money out
- **WHEN** a payment is refused
- **THEN** the due, every total, list and export are the same as today

#### Scenario: still works: the "Waiting to send" marks
- **WHEN** something waits and is not refused
- **THEN** its mark is the same as today and there is no new line

### Requirement: Money is never dropped and never sent for nobody
#### Scenario: a refused new member with money, after 30 days
- **WHEN** 31 days pass
- **THEN** the member, the plan and the payment are still on the device, and nothing of them is sent

#### Scenario: a refused new member with no money and no plan, after 30 days
- **WHEN** 31 days pass
- **THEN** their details are gone, as today

#### Scenario: the member is gone from the device already
- **WHEN** a waiting plan or payment names a member who is neither on the server nor waiting here
- **THEN** it is not sent and the bar says "Not sent: this member is not on your list any more. The money is kept on this device. Add the member again, or remove it here."

#### Scenario: the owner removes a refused new member
- **WHEN** a plan and ₹2,000 wait with them and the owner taps "Remove from this device"
- **THEN** the question names the plan, the amount and the day; "Yes, remove it" removes all of it; "Keep it" removes nothing

#### Scenario: still works: what waits is sent once and in order, check-ins and member edits too
- **WHEN** the internet comes back
- **THEN** each waiting thing is sent once, oldest first, as today

#### Scenario: still works: the bar and "Save as cancelled receipt"
- **WHEN** the owner uses the bar on a refused payment
- **THEN** its buttons and words are the same as today

#### Scenario: still works: the help pages and What's new
- **WHEN** the owner opens them
- **THEN** they show the new lines and the old ones
