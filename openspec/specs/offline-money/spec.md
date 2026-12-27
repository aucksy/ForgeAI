# offline-money Specification

## Purpose

What the gym panel says when money that was taken at the desk is not saved yet, so that nobody takes it two times.

## Requirements

### Requirement: Refused money is said where the desk asks for money
#### Scenario: a payment taken with no internet is refused (the found case)
- **WHEN** ₹2,000 taken offline for Asha is refused by the server
- **THEN** for staff her page, her row in Dues and "Collect payment" say "₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved. Do not take it or type it in again. Ask the owner."; for the owner the last sentence is "The bar at the top of the page shows why."

#### Scenario: lists and the bell
- **WHEN** she stands in Today's fee rows, in "Came in today with an ended plan or fees due", in the member list with a fee message, or in the bell's fee card
- **THEN** the short line shows "A payment or plan of this member is not saved. Open their page first.", with no amount

#### Scenario: plans ending or ended
- **WHEN** she stands in "Talk to these members", in the numbers page of plans ending or ended, or in the WhatsApp messages about them one by one
- **THEN** the short line shows for her

#### Scenario: the assistant takes a payment or renews
- **WHEN** the owner asks the assistant to record a payment or to renew for her
- **THEN** the card shows the full line above its button, before anything is saved

#### Scenario: a renewal request from the app
- **WHEN** her first plan waits refused on this device and her request to renew stands on Today
- **THEN** the row shows the full line beside Approve; the row of another member does not

#### Scenario: the same person is added again
- **WHEN** the desk types the mobile number of a refused new member with ₹2,000 on this device
- **THEN** the form says "Ravi Kumar with this mobile number is already on this device, but not saved. ₹2,000 was taken. Look at the bar at the top before you add them again.", without the second sentence when nothing was taken, and the save is still possible

#### Scenario: a refused renewal
- **WHEN** a plan sold offline is refused and the desk taps "Renew"
- **THEN** the sheet says at its top that the money (or the plan, when nothing was paid) is not saved and must not be taken or sold again

#### Scenario: nothing is due
- **WHEN** a payment was refused and nothing is due any more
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

#### Scenario: every screen that asks for money
- **WHEN** a source file shows a member's due, sells, collects or starts a fee message, and has neither the line nor a written reason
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

#### Scenario: money behind a refused new member
- **WHEN** a new member is refused and their plan and ₹2,000 wait behind them
- **THEN** the money is in no total, Today and the bar do not say "waiting to send" or "Sending" for it, and "Sign out" and the branch switch work

#### Scenario: "Clear offline copy" with refused money
- **WHEN** the owner taps it and ₹2,000 was refused here
- **THEN** the question says "₹2,000 in 1 payment was never saved. It will be gone too.", and never calls it "waiting to send"

#### Scenario: "Clear offline copy" with a refused plan and nothing paid
- **WHEN** a plan sold with nothing paid was refused here and the owner taps it
- **THEN** the question says "1 plan with nothing paid was never saved. It will be gone too."

#### Scenario: "All sent" is said only when it was sent
- **WHEN** the last thing leaves the list because it was removed or cleared, in this window of the panel or in another one on this device
- **THEN** the bar does not say "All sent"; after a real send it does

#### Scenario: a payment is refused while the panel is open
- **WHEN** the server refuses it
- **THEN** the totals on the screen leave it out within 2 seconds, with no reload

#### Scenario: a refused new member with no money and no plan, after 30 days
- **WHEN** 31 days pass
- **THEN** their details are gone, as today

#### Scenario: the member is gone from the device already
- **WHEN** a waiting sale names a member who is neither on the server (read again once) nor waiting here
- **THEN** it is not sent, the bar names the person, the money and the day with the words of the design, and there is no "Save as cancelled receipt" for it

#### Scenario: a person removed with "Remove test member"
- **WHEN** a payment waits for them
- **THEN** it leaves the list, as today

#### Scenario: the owner removes a refused new member
- **WHEN** a plan and ₹2,000 wait with them and the owner taps "Remove from this device"
- **THEN** the question names the plan, the amount and the day; "Yes, remove it" removes all of it; "Keep it" removes nothing

#### Scenario: still works: what waits is sent once and in order, check-ins and member edits too
- **WHEN** the internet comes back
- **THEN** each waiting thing is sent once, oldest first, as today

#### Scenario: still works: sign out and the branch switch wait for what is still to send
- **WHEN** something waits that was not refused
- **THEN** both wait for it, as today

#### Scenario: still works: the bar and "Save as cancelled receipt"
- **WHEN** the owner uses the bar on a refused payment
- **THEN** its buttons and words are the same as today

#### Scenario: still works: the help pages and What's new
- **WHEN** the owner opens them
- **THEN** they show the new lines and the old ones
