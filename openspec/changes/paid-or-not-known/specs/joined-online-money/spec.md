# joined-online-money

Do not apply: verified, unverified, paused, plan ended, app killed (states of a member; this is a screen of the gym).

## ADDED Requirements

### Requirement: Join requests and their money (today)
The panel SHALL list people who sent the "Become a member" form, with how they pay, on Today and in Enquiries.

#### Scenario: still works: online payment at joining is held (all gyms today)
- WHEN the switch for payments at joining is off, also when the payments cannot be read
- THEN the line says "to pay at the desk · Not paid yet" and "Make member" opens the form at once

### Requirement: The panel never says "not paid" when it does not know
The line of a join request SHALL say that we could not check when the online payments could not be read.

#### Scenario: the reported case
- WHEN people can pay online when they join, and the payments cannot be read
- THEN the row on Today and in Enquiries says "₹1,500 · We could not check if they paid online", and nowhere "Not paid yet" or "Pays at the desk"

#### Scenario: the first reading still runs
- WHEN the desk opens Today and the answer is slow
- THEN the row says "Checking if they paid online…", then the true line

#### Scenario: a later reading works
- WHEN the payments could not be read and the next reading works
- THEN the row shows the true line without a reload

### Requirement: The panel reads the payments before it makes a member
"Make member" and "Add as member" for a join request SHALL read the online payments first.

#### Scenario: the person paid one minute ago
- WHEN the last reading is old, the person has paid since then, and the desk taps "Make member"
- THEN no form opens, the row shows "Approve", and a line says that they paid online

#### Scenario: the person paid, seen from Enquiries
- WHEN the desk taps "Add as member" for a person who paid online
- THEN a sheet says that they paid, with "Open Today" (it goes to this person) and "Make member"

#### Scenario: they paid, but "Approve" is refused
- WHEN the plan is no longer sold, or the money was given back
- THEN "Make member" in Enquiries still makes the member

#### Scenario: "Decline" in Enquiries for a person who paid
- WHEN the desk taps "Decline"
- THEN the payments are read first, and the box asks to give the money back; when they cannot be read, no box opens and a line under the row says so

#### Scenario: the person says that they paid by UPI
- WHEN the open payment is a plain UPI payment that the person says they made
- THEN in Enquiries a sheet says to look in the bank first, and "Make member" goes on; on Today the row has "Approve", which asks about the bank

#### Scenario: nobody can check now
- WHEN the payments cannot be read at the tap
- THEN a sheet asks "Did Neha pay online?" with "Check again" and "Make member"

#### Scenario: the answer is slow at the tap
- WHEN no answer comes in 6 seconds
- THEN the same sheet opens; a late answer that says "paid" still counts (Today: the row shows "Approve"; Enquiries: the sheet says that they paid), and every other late answer changes nothing

#### Scenario: the payment company does not answer
- WHEN our server works and the payment company does not
- THEN the line says that we could not check, and the tap opens the same sheet

#### Scenario: check again works
- WHEN the desk taps "Check again" and the answer comes
- THEN the sheet closes, and the form opens when nothing was paid, or the row shows "Approve" when it was

#### Scenario: the desk goes on without a check
- WHEN the desk taps "Make member" in the sheet
- THEN the form opens and does not say "They have not paid yet"; money that came through the payment company shows later on Today as money with no receipt

#### Scenario: the link stays open after the desk took the money
- WHEN the desk made the member from the sheet and an online payment of this person is still open
- THEN the panel closes that payment after the save

#### Scenario: an online payment is half way
- WHEN an online payment is still open and the desk taps "Make member" or "Add as member"
- THEN the payment is closed first; when it cannot be closed, the sheet opens

#### Scenario: two fast taps
- WHEN the desk taps two times
- THEN one check runs and one form opens

#### Scenario: no internet
- WHEN the device has no internet
- THEN the buttons are off, as now

#### Scenario: still works: a free trial, a desk request and a typed enquiry
- WHEN the row is a free trial, a "I am at the desk" request, or an enquiry that the desk typed
- THEN the form opens at once, with no word about online money

#### Scenario: still works: "Call later", "Decline" and the bell
- WHEN the desk uses them
- THEN they do what they did before

### Requirement: Small money truths around online payments
The panel SHALL say what it does with money that is more than the plan, and that it does not see money given back at the payment company.

#### Scenario: they paid more than the plan costs
- WHEN a person paid ₹1,530 online for a plan of ₹1,500 and the desk taps "Approve"
- THEN the question says that ₹1,500 is saved as paid and that the other ₹30 is not on the receipt

#### Scenario: still works: they paid less than the plan costs
- WHEN a person paid ₹1,000 online for a plan of ₹1,500
- THEN the question says that the rest stays due, as before

#### Scenario: money given back at the payment company
- WHEN the owner opens Settings, Payments, and a company is connected
- THEN a line says to cancel the receipt here too
