# fee-asks

## ADDED Requirements

### Requirement: A request to pay goes away when the money is in or the plan is cancelled
The panel SHALL close the open request of a plan when the desk took money for that plan or cancelled it. When it gets no answer, it SHALL remember this on the device and try again until the server answers. A later try SHALL close the requests that existed when the desk took the money and each request for more than is left on the plan, and no other. A later try SHALL use only records that the server gave at that moment, and SHALL NOT count a payment that still waits on the device.

#### Scenario: cash without internet (the reported case)
- **WHEN** the desk asked Asha in her app to pay ₹1,500, then saved the cash without internet
- **THEN** within 60 seconds after the panel is online again the request is closed, and "Pay your gym" is gone when Asha next opens the Gym page

#### Scenario: the panel was opened without internet
- **WHEN** the panel was opened without internet, so it does not know whether online payments are on, and the desk saved cash for Asha
- **THEN** when the browser is online again the panel reads the payment state again, at most once a minute and only while a request waits to be closed, and closes the request

#### Scenario: online payments are off
- **WHEN** the panel knows that online payments are off for the gym, and the desk saves cash
- **THEN** nothing is remembered and nothing is tried later, because the member has no request

#### Scenario: the server gave no answer
- **WHEN** closing the request got no answer and the payment was saved
- **THEN** the panel tries again every 60 seconds while it is open

#### Scenario: the panel was closed
- **WHEN** the browser was closed before the second try
- **THEN** the panel tries again at the next opening on that device

#### Scenario: the panel shows an old copy
- **WHEN** the panel was opened from the copy on the device, and that copy does not have Asha's plan or shows a payment that another desk voided meanwhile
- **THEN** the panel first reads the records of the server; the request stays, because nothing was paid

#### Scenario: the payment still waits on this device
- **WHEN** the cash for Asha was saved without internet and is not sent yet, or the server refuses it
- **THEN** the request stays; it is closed when the payment is saved on the server

#### Scenario: the owner changes the branch
- **WHEN** the owner opens another branch while the panel still reads the payment state of the first
- **THEN** the late answer is not used for the second branch

#### Scenario: the payment was not saved
- **WHEN** closing got no answer and the payment was refused too
- **THEN** the request stays in the member's app

#### Scenario: the plan is cancelled
- **WHEN** the desk cancels a plan that has an open request
- **THEN** the request is closed

#### Scenario: a cancelled plan while online payments are off
- **WHEN** the panel knows that online payments are off, and the desk cancels a plan
- **THEN** nothing is remembered and nothing is asked

#### Scenario: closing got no answer after the cancel
- **WHEN** the plan is cancelled and closing the request gets no answer
- **THEN** the panel tries again as for cash

#### Scenario: a new request after the cash
- **WHEN** the desk took ₹500 without internet and on the same device asks in the app for the other ₹1,000 before the second try
- **THEN** the new request stays

#### Scenario: another desk asks for the rest
- **WHEN** desk A took ₹500 without internet, desk B then asks in the app for the other ₹1,000, and after that desk A's panel tries again
- **THEN** desk B's request stays in Asha's app, and only the older request is closed

#### Scenario: another desk asks for too much
- **WHEN** desk A took ₹500 of ₹1,500 without internet, desk B still sees ₹1,500 and asks for it in the app, and after that desk A's panel tries again
- **THEN** desk B's request is closed, because only ₹1,000 is left, so Asha cannot pay ₹2,000 for ₹1,500

#### Scenario: Save pressed two times
- **WHEN** the first press saved the cash but showed "No internet", and the desk presses Save again
- **THEN** there is one payment, and the request is closed at the next try

#### Scenario: cash through the AI assistant
- **WHEN** the owner tells the assistant "Asha paid 1,500 cash" and confirms it
- **THEN** the open request is closed before the payment is saved; without an answer it is tried again as for cash

#### Scenario: the assistant and a payment made online a moment ago
- **WHEN** Asha paid online just before the owner confirms the cash in the assistant
- **THEN** nothing is saved, the assistant says "Asha Verma has just paid ₹1,500 online, so this payment was not saved. The receipt for their online payment is made by itself in a few minutes.", and the credits come back

#### Scenario: another gym on the same device
- **WHEN** the owner opens another branch
- **THEN** only the requests of the open branch are tried; the others wait for their branch

#### Scenario: a full or blocked browser store
- **WHEN** the browser cannot keep the list
- **THEN** the panel tries again while it stays open, and saving money never stops

#### Scenario: still works: cash with internet
- **WHEN** the desk takes cash with internet
- **THEN** the request is closed before the payment is saved, as before

#### Scenario: still works: paid online a moment ago
- **WHEN** the member paid online just before the desk takes cash
- **THEN** the desk reads that and nothing is saved, as before

#### Scenario: still works: a new request
- **WHEN** the desk sends a request to the member's app
- **THEN** the member sees it under "Pay your gym" and gets the pop-up, as before

#### Scenario: still works: shop orders
- **WHEN** the desk takes cash for a shop order
- **THEN** its request is closed as before

Not a case here: a gym with no UPI ID and no payment company cannot make a request; a member with no app never had one.
