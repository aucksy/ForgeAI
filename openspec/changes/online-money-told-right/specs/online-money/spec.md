# Online money

## ADDED Requirements

### Requirement: Two taps make one payment
The server SHALL keep at most one open payment, with one company link, for one fee, renewal or join request at one amount.

#### Scenario: two taps in one moment
- WHEN the desk, a member or a person who joins taps two times at once
- THEN there is one payment and one link, and both taps show it

#### Scenario: the desk closes it while the link is made
- WHEN the desk takes cash or cancels in the moment that the company makes the link
- THEN the request stays closed and the new link is cancelled at the company

#### Scenario: the link could not be made
- WHEN the company refuses the first try
- THEN the next tap tries again at once

#### Scenario: still works: another amount
- WHEN the desk asks for another amount for the same due
- THEN the old payment is closed first and a new one is made

### Requirement: An open payment shows the UPI ID of now
The server SHALL put the owner's new UPI ID on every open payment of the gym.

#### Scenario: the owner changes it
- WHEN the owner saves another UPI ID
- THEN each open payment of this gym shows it, and paid ones and other gyms do not change

#### Scenario: the owner removes it
- WHEN the owner removes the UPI ID
- THEN no open payment shows a UPI ID

#### Scenario: a change in the same moment
- WHEN the UPI ID changes between the first look and the writing of a new request
- THEN the new request has the new ID

#### Scenario: staff
- WHEN a staff sign-in sends a UPI ID
- THEN nothing changes

### Requirement: A shop order says that it is paid online
The Shop page SHALL say "Paid online" on an order that is paid, and SHALL NOT ask for that money again.

#### Scenario: all of it is paid
- WHEN the member paid the whole order online
- THEN the card says "Paid online" and has no "Pay online" box

#### Scenario: a part is paid
- WHEN less than the total is paid online
- THEN the card says how much is paid and how much to take, and the member's app asks for the rest only

#### Scenario: this desk does not know the payment yet
- WHEN the member paid and the desk taps "Collected (paid)" or "Make a payment link"
- THEN nothing is saved or made, the page says what is paid, and the next tap goes on

#### Scenario: the payment comes in at the moment of the tap
- WHEN the panel's own check brings the payment while the server answers the tap
- THEN the page still says it first, and the order is not handed over and not cancelled by that tap

#### Scenario: the panel does not know yet if online payments are on
- WHEN the desk hands over or cancels an order before that answer came
- THEN the server is asked about the order too, and with no answer the desk goes on

#### Scenario: too much is paid
- WHEN more than the total is paid online, or a payment comes in after the hand-over
- THEN the card says how much is too much and that it must go back

#### Scenario: a gym with no online payments
- WHEN no payment company and no online payment exists
- THEN the card is as before

### Requirement: Money of a cancelled order goes back
The Shop page SHALL show each cancelled order whose online money the gym still holds, until the owner marks it as given back.

#### Scenario: the owner cancels a paid order
- WHEN the owner opens "Cancel order" on a paid order
- THEN the page says that the money does not go back by itself

#### Scenario: the member pays while the desk cancels
- WHEN the payment comes in before the first tap
- THEN nothing is cancelled, the page says it, and a second tap cancels

#### Scenario: the member cancels a paid order in the app
- WHEN the order is cancelled by the member after they paid
- THEN the line about money that must go back shows on Today and on Shop

#### Scenario: the member cancels an order that is not paid
- WHEN an order with an open link is cancelled in the app
- THEN the link is closed at the next look of the desk

#### Scenario: the link could not be closed
- WHEN the server gives no answer to "Cancel order"
- THEN the order is not cancelled and the page says why

#### Scenario: an old payment
- WHEN the payment is older than 45 days and its order is on the desk's list
- THEN the line is still there

#### Scenario: the money is given back
- WHEN the owner taps "Mark as given back"
- THEN the card says "is given back" and the line goes

#### Scenario: staff
- WHEN front desk staff open such an order
- THEN they read "Tell the owner" and have no button, and the server refuses to mark it for them

#### Scenario: no internet
- WHEN "Mark as given back" gets no answer
- THEN the card says that it was not saved, and the button stays

### Requirement: Receipts of fees do not wait for shop orders
The list that makes receipts SHALL NOT hold shop orders.

#### Scenario: many paid orders
- WHEN 60 paid shop orders and one paid fee exist
- THEN the fee is on the list

### Requirement: To cancel an online receipt says where the money is
The page "Cancel this receipt?" SHALL say that online money does not come back with the receipt.

#### Scenario: an online payment
- WHEN the receipt was made by an online payment
- THEN the page names the company where the refund is made

#### Scenario: still works: cash
- WHEN the receipt is for cash
- THEN the page is as before
