# desk-forms

## ADDED Requirements

### Requirement: A member who buys a plan is on the Members list
The panel SHALL bring an archived member back when the desk sells or approves a plan for them.

#### Scenario: an archived member renews (the reported case)
- **WHEN** the desk opens an archived member and taps Renew
- **THEN** a line says that saving brings them back; after the save the page says "is back in your Members list." and he is in Members and in the counts

#### Scenario: approve a renewal from the app
- **WHEN** the desk approves the renew request of an archived member
- **THEN** the plan is saved and he is back in Members

#### Scenario: close a request that the desk did by hand
- **WHEN** he was archived, then the plan was sold by hand and he could not be restored, and the desk taps "Yes, close the request"
- **THEN** he is back in Members and no second plan is sold

#### Scenario: no internet
- **WHEN** the plan is saved on the device without internet
- **THEN** the form gives no promise that he comes back; after the save the page gives the receipt words of today, and a line on his page says "Asha Verma is archived but has a plan. When the internet is on, tap “Restore member”."

#### Scenario: no answer from the server
- **WHEN** the sale gets no answer and is kept on the device
- **THEN** the form gives today's words, he stays archived, and the same line stands on his page, also after the plan went online

#### Scenario: archived on purpose with a running plan
- **WHEN** the desk archived a member whose plan still runs, for example a duplicate, and sold him nothing after that
- **THEN** no line about "Restore member" shows, and closing an old request for that plan leaves him archived

#### Scenario: the line goes
- **WHEN** the desk taps "Restore member"
- **THEN** the line is gone at once on this device and after the next refresh on others

#### Scenario: a request is approved but he cannot be restored
- **WHEN** the plan is saved from the request and the change of the list fails
- **THEN** a line on the card on Today says that he is still archived and what to tap

#### Scenario: the sale fails
- **WHEN** the server refuses the sale
- **THEN** he stays archived and the form shows the error

#### Scenario: still works: a normal renewal
- **WHEN** the member is not archived
- **THEN** no new line shows and only the sale is saved

#### Scenario: still works: an archived member who owes
- **WHEN** the desk only collects money from an archived member
- **THEN** he stays archived; the lasting line shows only when he bought a plan after he was archived

### Requirement: After a call the page asks for the next day
The panel SHALL open the "call again" box after a tap on Call or WhatsApp for an enquiry that is due.

#### Scenario: call a due enquiry (the reported case)
- **WHEN** the desk taps Call on Kiran, who is on "Follow up today"
- **THEN** the phone call opens and the box "Call Kiran again" waits; one tap on "In 3 days" saves, and Kiran moves to "Later" at once

#### Scenario: the other desks and the bell
- **WHEN** the new day is saved
- **THEN** "Enquiries to call" is one lower on this device at once, and on other devices and in the bell after their next reading, as with "Follow-up date" today

#### Scenario: the person said yes or no
- **WHEN** the desk taps Cancel in the box
- **THEN** nothing changes and "Add as member" and "Not interested" are on the row

#### Scenario: the save gets no answer and the desk taps the same day again
- **WHEN** the desk taps "In 3 days", the server gives no answer, and the desk taps "In 3 days" again when the internet is back
- **THEN** the day is saved once, the box closes with no error, and Kiran is under "Later"

#### Scenario: the save gets no answer and the desk taps another day
- **WHEN** the desk then taps "Tomorrow" in place of "In 3 days"
- **THEN** the box says that the last change was saved just now and to look at the screen; one more tap on "Tomorrow" saves that day

#### Scenario: a date of its own
- **WHEN** the box opens after the call and the desk taps "Save date" with no date picked
- **THEN** the box says "Pick a date.", because today's date is not filled in

#### Scenario: not due, or no internet
- **WHEN** the enquiry is due on a later day, or the device has no internet
- **THEN** Call and WhatsApp work as before and no box opens

#### Scenario: still works: a request from the app or the web page
- **WHEN** the desk taps Call on a membership request, or on a person who asked in the app to be added
- **THEN** no box opens and the row's buttons are as before

### Requirement: The sign-out question says how to come back
The panel SHALL say which sign-in the person has.

#### Scenario: with a PIN (the reported case)
- **WHEN** a person with a PIN taps "Sign out"
- **THEN** the words say mobile number and PIN, and nothing about a code

#### Scenario: with no PIN
- **WHEN** a person with no PIN taps "Sign out"
- **THEN** the words tell them to set a PIN first, and how to come back without one: with "Forgot your PIN?" and WhatsApp when that way is on, else with a code from an owner

#### Scenario: an owner with no PIN, and WhatsApp is off
- **WHEN** an owner with no PIN taps "Sign out" and "Forgot your PIN?" does not work with WhatsApp here
- **THEN** the words tell him to set a PIN first, name another owner or another device where he is signed in for a code, and give contact@mettleup.fit; they never send the only owner to "an owner"

#### Scenario: the PIN state is not read, or the PIN is locked
- **WHEN** the panel could not read it, or the PIN is locked now
- **THEN** the words name the PIN and the other way that works here

#### Scenario: still works: unsent or refused payments
- **WHEN** payments wait on the device
- **THEN** today's words stand and "Sign out" stays blocked for unsent ones

### Requirement: One rule finds a person by number
The panel SHALL find a person by a number with spaces, 0, +91 or 0091 in front, in Members, Visits, Workout plans, Collections (under Money), All branches and Enquiries.

#### Scenario: a pasted number (the reported case)
- **WHEN** the desk pastes "098765 43210", "+91 98765 43210" or "0091 98765 43210"
- **THEN** the member with +91 98765 43210 shows on each of these pages

#### Scenario: nobody has it
- **WHEN** no person has the number
- **THEN** the page says so as today

#### Scenario: the last digits start with 0
- **WHEN** the desk types "0123"
- **THEN** only numbers and receipts with "0123" show, never a number that has only "123"

#### Scenario: still works: name, email and the last digits
- **WHEN** the desk types "riya" or "3210"
- **THEN** the same people show as before, and fewer than 3 digits never match a number

Not a case here: the member app's own states (paused, no gym, second phone). Trainers meet only the sign-out words.
