# desk-request

User states that apply: adult not on the list (fresh proof, old proof), under 18, request sent, desk added (plan sold,
number fixed, added without a plan), declined, offline, app killed while waiting, notifications off ("Messages from my
gym" off), signed out (no gym link: not reachable). Roles: member, owner, desk, trainer.

## ADDED Requirements

### Requirement: Not on the list (today)
After a WhatsApp proof, a member whose number is not on the gym's list sees "Your number is not on the list" with
"Become a member" when the gym takes members online, and "Skip for now". Her proven number waits 30 days as pending.

#### Scenario: still works: Become a member
- WHEN an adult member taps "Become a member"
- THEN the gym's join page opens with her number handed over, and after sending it the app shows "Request sent to {gym}" (R-950)

#### Scenario: still works: under 18 contacts the desk
- WHEN a member under 18 reaches the card
- THEN the card shows "Contact the front desk" (or "Call the front desk") as today, and nothing is sent or kept

### Requirement: The member asks the desk from the app
An adult member taps "Ask the desk to add me". Her name and verified number go to the gym's panel as one request. No
WhatsApp opens. A repeat tap never makes a second request or a second alert within 24 hours.

#### Scenario: request sent (owner's case F425)
- WHEN Sita (adult, verified 9876543210) taps "Ask the desk to add me" at Crispy Curves
- THEN the card shows "Request sent to Crispy Curves", "The desk will add you to their list soon." and "We will tell you when it is done.", and the panel's Today shows her row in "Not on your list"

#### Scenario: the list already has her number
- WHEN the desk added her number a minute before she taps
- THEN she is let in at once (the found path) and no request is made

#### Scenario: old proof
- WHEN her pending number is older than 30 days
- THEN the card says "Your verification has run out. Verify your number again to send the request." with "Verify your number again"

#### Scenario: offline
- WHEN she taps with no internet
- THEN the card says "You are offline. Tap “Try again” when you are back online." and nothing is sent

#### Scenario: tapped twice
- WHEN she taps again on another day within the 30 days
- THEN the same request is kept (one row), and the desk gets at most one alert per 24 hours

### Requirement: The desk sees the request and adds or fixes in one place
Owner and desk see "Not on your list" on Today and an alert in the bell: "{first} says they are a member, but their
number is not on your list. See the request on Today." Each row has "Add as member" and "Not our member", and "Same
person?" lines when the list has the same name with another number.

#### Scenario: add as member
- WHEN the desk taps "Add as member" on Sita's row
- THEN the Add member form opens with "Sita Sharma" and 9876543210 filled in; after saving, Sell membership opens; after the sale the row leaves Today

#### Scenario: same person with an old number
- WHEN the list has "Sita Sharma" with 9123456780 and an active plan, and the desk taps "Use this record" then "Change number"
- THEN that record's number becomes 9876543210, its notes keep "Number changed from 9123456780 on {date} (app request)", and the row leaves Today

#### Scenario: no same-name record
- WHEN no list member has the same first and last name
- THEN no "Same person?" line shows

#### Scenario: not our member
- WHEN the desk taps "Not our member" then "Close request"
- THEN the row leaves Today and the member is told (see the member requirement)

#### Scenario: trainer
- WHEN a trainer opens the bell
- THEN the alert shows and opens Today, and the row shows no buttons for them

#### Scenario: bell opens the request
- WHEN the owner taps "See request" on the bell item
- THEN Today opens scrolled to "Not on your list"

#### Scenario: save fails
- WHEN a button's save fails
- THEN the row shows "That did not save. Please try again." and stays

### Requirement: The member is let in and told
When the desk sells her first plan, or changes a list record's number to hers, the server links her app and sends one
note. The app shows her membership at the next read (app to front, Gym tab, Try again) with no second WhatsApp step.

#### Scenario: desk sold a plan (owner's case F400)
- WHEN the desk adds Sita and sells "Monthly" from today
- THEN Sita's phone gets "Welcome! You are a member now. Your Monthly plan starts on {day}." and, at her next app open or "Try again", the Gym tab shows her plan

#### Scenario: desk fixed the number
- WHEN the desk uses "Use this record" for Sita
- THEN Sita's phone gets "Crispy Curves added you. Your membership is verified." and the Gym tab shows her plan

#### Scenario: desk added her without a plan
- WHEN the desk adds Sita and closes Sell membership without a sale
- THEN no note is sent; at her next app open she is linked and the Gym tab shows that she has no plan yet (today's no-plan card)

#### Scenario: notifications off
- WHEN "Messages from my gym" is off
- THEN no note arrives, and the app shows her plan at the next open

#### Scenario: declined
- WHEN the desk closes the request
- THEN Sita's phone gets "Crispy Curves could not find your membership. Open the app to see what you can do." and the app shows "Crispy Curves could not find your membership" with "Ask at the front desk. New here? Become a member." and its buttons

### Requirement: Try again asks the server fresh
"Try again" shows "Verifying…" and reads the server again each time (link, then membership). In -> the app moves on.
Not yet -> "The desk has not added you yet. We will tell you when they do."

#### Scenario: Try again after the desk sold the plan (owner's case F400)
- WHEN the desk sold the plan (her pending number is already used) and she taps "Try again"
- THEN the button shows "Verifying…" and the app moves her in

#### Scenario: Try again before the desk acted
- WHEN she taps "Try again" and the desk has done nothing
- THEN after "Verifying…" the line "The desk has not added you yet. We will tell you when they do." shows

#### Scenario: Try again offline
- WHEN she taps "Try again" with no internet
- THEN the offline line shows, and the next tap reads again

### Requirement: Back goes to the step before, and the Gym tab shows one waiting card
Android Back or iPhone swipe-back on "Your number is not on the list" or "Request sent" goes to the number step with
the tried number in the box, never straight into the app. While a request waits, the Gym tab shows one card "Your
request is with {gym}" with "Try again" and "Use another number".

#### Scenario: Back from Try again screen (owner's case F426)
- WHEN she presses Back on "Request sent to Crispy Curves"
- THEN the number step shows with 9876543210 in the box; the request stays with the desk

#### Scenario: Gym tab while waiting (owner's case F426)
- WHEN she skips and opens the Gym tab while the request waits
- THEN only "Your request is with Crispy Curves" shows, with "Try again" and "Use another number"

#### Scenario: app killed while waiting
- WHEN the app is killed and opened the next day while the request waits
- THEN the Gym tab shows "Your request is with Crispy Curves"

#### Scenario: still works: Back on the WhatsApp waiting card
- WHEN she presses Back while waiting for the WhatsApp message
- THEN the step starts again, as today

#### Scenario: still works: Joined online card
- WHEN a visitor sends the gym's join page
- THEN Today's "Joined online" row and its "Make member" work as today

#### Scenario: still works: editing a number with no app request
- WHEN the desk edits a member's number and no app member waits for that number
- THEN nothing else happens (no link, no note)
