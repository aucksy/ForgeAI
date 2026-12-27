# join-pay Specification

## Purpose

What a new member sees about paying while online payment at joining is switched off: they pay at the gym desk.

## Requirements

### Requirement: Online payment at join is off (desk only)
While JOIN_PAY is not "live", the join page and the gym web page SHALL offer no online payment, and online renewal
SHALL be held.

#### Scenario: a visitor joins
- WHEN a person sends a join request at any gym
- THEN the page says they pay at the desk, and no UPI app, UPI ID or payment link is offered

#### Scenario: the panel reads the switches
- WHEN the admin app asks GET /api/switches
- THEN joinPay is false, and Today's "Joined online" says "Make them members when they come in and pay."

#### Scenario: still works: join request reaches the desk
- WHEN a person sends a join request
- THEN the desk gets the "asked to join your gym online" alert and the row on Today, as before

#### Scenario: still works: online renewal is held
- WHEN a member opens renew in the app
- THEN no online payment is offered (renew-info answers nothing online), as R-555 tests prove
