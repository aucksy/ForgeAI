## ADDED Requirements

### Requirement: How a join request is paid (today)
A join request SHALL be sent first and paid after; only the desk's Approve or Make member makes a member (R-528).
While JOIN_PAY is off (slice 0, his "Yes, desk only", 21 Dec 2026) every join page says pay at the desk.

#### Scenario: still works: pay at the desk
- WHEN a person sends a join request with JOIN_PAY off
- THEN the page says "You pay when you come to the gym. Nothing is paid on this page.", the desk gets the "asked to join your gym online" alert at once, and Today shows the row with "Make member"

#### Scenario: still works: free trial
- WHEN a person starts a free trial on the join page
- THEN nothing is paid online and the desk alert names the trial, as today (F210)

### Requirement: See request lands on the request (F432)
"See request" on an online join alert SHALL open Today at "Joined online" with that person's row lit, or Enquiries
with their name when the request is already handled.

#### Scenario: owner's case F432 (pay-at-the-desk join)
- WHEN Sita sent a pay-at-the-desk request at Crispy Curves and the desk taps "See request" on her alert while Today is already open
- THEN Today scrolls to "Joined online" within 3 seconds, Sita's row gets the highlight ring, and the card's payments are read fresh

#### Scenario: Today not open
- WHEN the desk is on Members and taps "See request"
- THEN Today opens at "Joined online" with the row lit

#### Scenario: handled a moment ago
- WHEN the desk made Sita a member on another computer and then taps "See request" on this one before the bell refreshes
- THEN after at most 3 seconds Enquiries opens with "Sita" in the search box

#### Scenario: two people with the same first name
- WHEN "Sita Rao" and "Sita Patel" both wait and the alert names "Sita"
- THEN the card is on screen and the first Sita row is lit

#### Scenario: a longer name that starts the same (negative)
- WHEN "Ramesh" waits and the alert names "Ram"
- THEN no row is lit for Ram; after 3 seconds Enquiries opens with "Ram" in the search box

#### Scenario: no name in the alert
- WHEN the alert line starts "A visitor"
- THEN Today opens at "Joined online" with no row lit

#### Scenario: still works: desk ask See request
- WHEN the desk taps "See request" on a "says they are a member" alert (1b)
- THEN Today opens at "Members not on your list", as before

#### Scenario: still works: handled request opens Enquiries
- WHEN the desk opens a finished online join from the bell's History
- THEN Enquiries opens with the name in the search box, as before

### Requirement: Online payment at join only with proof (slice 2, question 2 A)
The join page SHALL offer online payment only through the gym's payment company, and the desk SHALL see "paid" and
"Approve" only for money the company confirmed.

#### Scenario: UPI-only gym (negative)
- WHEN JOIN_PAY and PAY_LIVE are on and the gym has a UPI ID and no payment company
- THEN the page offers no "Pay by UPI app", no UPI ID and no "I have paid"; it says pay at the desk

#### Scenario: pay-said refused for joins (negative)
- WHEN anyone posts /api/self-join/pay-said for a join payment
- THEN the answer is 404 and no "said" mark is stored

#### Scenario: paid
- WHEN the member pays and the company confirms
- THEN the page shows "Paid {total}. {gym} will add you as a member soon." and the desk row shows "Paid online {total}" with Approve

#### Scenario: failed
- WHEN the company says the payment failed
- THEN the page shows "The payment did not go through. No money was taken." with "Try again" and "Pay at the desk instead", and the desk gets no alert

#### Scenario: no answer yet
- WHEN 2 minutes pass with no result from the company
- THEN the page shows "We are waiting for {company} to confirm your payment. If money left your account, it is safe: {company} confirms it or returns it." with "Check again" and "Pay at the desk instead"

#### Scenario: Check again reads fresh
- WHEN the member taps "Check again"
- THEN the button shows it is working, the Worker asks the company again (not a kept answer), and the page shows the new state

#### Scenario: old said row (negative)
- WHEN a request from before slice 0 has "I have paid" and no company proof
- THEN the desk row reads "Says they paid {total} by UPI. Not proven: check your bank, then use Make member." with no Approve

### Requirement: The desk is told when the member finishes (F429, slice 2)
The alert SHALL come once, when the member paid (company proof) or chose the desk, and never for a half-paid request.

#### Scenario: owner's case F429
- WHEN Sita picks "Pay now" and the payment page opens
- THEN no alert is sent yet; when the company confirms and her page asks, one alert "Sita paid online and asked to join (Monthly, from {day}). Approve them on Today." (no amount) reaches the bell and the admin phones within 20 seconds; with her page closed, within 10 minutes (the cron)

#### Scenario: Pay at the desk instead
- WHEN Sita leaves the payment and taps "Pay at the desk instead"
- THEN her open company payment is closed, and one alert "Sita asked to join your gym online ..." is sent

#### Scenario: gave up half way
- WHEN Sita closes the page after the payment page opened and never pays
- THEN no instant alert is sent; Today shows her row as not paid with Make member; after 30 to 40 minutes one quiet "Do today" line "Sita asked to join your gym online and has not paid yet (Monthly). See them on Today." appears with no push (his yes, question 3 A, 21 Dec 2026)

#### Scenario: offline after sending
- WHEN Sita's phone loses the network after the request was sent, before she picks how to pay
- THEN the page says "No internet. Your request is sent. Check again when you are back online." with "Check again", and the desk is told by the 30-minute line if she never comes back

#### Scenario: slow network on Check again
- WHEN the answer takes more than a few seconds
- THEN the button shows "Checking…" and stays disabled until the answer; a second tap sends nothing

#### Scenario: paid on a second phone
- WHEN Sita pays the same link from her partner's phone and comes back to her own tab
- THEN her page shows paid on return (it asks the company), and the desk gets one paid alert

#### Scenario: paid after Pay at the desk instead
- WHEN a UPI payment that was already going through finishes after Sita tapped "Pay at the desk instead"
- THEN the desk gets a second alert for that payment; if the desk already closed or approved the request, it says "Sita paid online after their join request was closed. Open Money to add the payment or refund it."

#### Scenario: same number, new request next week (negative)
- WHEN Sita sends a new request next week and pays
- THEN the desk gets the paid alert for the new payment (the old told mark does not block it)

#### Scenario: nobody can silence an alert (negative)
- WHEN self_join_send is called with the public key and no valid Worker signature for quiet
- THEN the alert is raised at once, as today

#### Scenario: told only once (negative)
- WHEN the webhook and the 10-minute check both see the payment paid
- THEN the desk gets one alert, not two

#### Scenario: link not made
- WHEN the company link cannot be made after a quiet send (even when the gym also has a UPI ID)
- THEN the payment row is cancelled, the Worker tells the desk at once ("asked to join") and the page says pay at the desk

#### Scenario: not quiet, no double alert (negative)
- WHEN a pay-at-the-desk request was sent the normal way and no payment was made
- THEN the desk has exactly one alert (the one at send)

#### Scenario: old gym server
- WHEN the gym server has no self_join_send_paying yet
- THEN the request is sent the old way, the desk is alerted at once, and nothing fails for the member

### Requirement: Online renewal has its own switch (slice 2)
Online renewal SHALL follow RENEW_PAY, so JOIN_PAY coming back never reopens it.

#### Scenario: still works: renewal held
- WHEN JOIN_PAY is "live" and RENEW_PAY is "off"
- THEN renew-info offers nothing online

#### Scenario: still works: fee and shop payments
- WHEN a member pays a fee or shop order in the app
- THEN it is paid and recorded as today

#### Scenario: still works: no receipt twice
- WHEN Approve is tapped twice on a paid join
- THEN one receipt is made (C7-1)
