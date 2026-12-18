## ADDED Requirements

### Requirement: Not on the list (today)
After a WhatsApp proof, a member whose number is not on the gym's list SHALL see "Your number is not on the list" with
"Become a member" when the gym takes members online, and "Skip for now". Her proven number waits 30 days as pending.

#### Scenario: still works: Become a member
- WHEN an adult member taps "Become a member"
- THEN the gym's join page opens with her number handed over, and after sending it the app shows "Request sent to {gym}" (R-950)

#### Scenario: still works: under 18 contacts the desk
- WHEN a member under 18 reaches the card
- THEN the card shows "Contact the front desk" (or "Call the front desk") as today, and nothing is sent or kept

### Requirement: The member asks the desk from the app
When an adult member taps "Ask the desk to add me", her name and verified number SHALL go to the gym's panel as one request. No
WhatsApp opens. A repeat tap never makes a second request or a second alert within 24 hours.

#### Scenario: request sent (owner's case F425)
- WHEN Sita (adult, verified 9876543210) taps "Ask the desk to add me" at Crispy Curves
- THEN the card shows "Request sent to Crispy Curves", "We sent your name and number to the {gym} desk." and "You will see it here as soon as they reply.", and the panel's Today shows her row in "Members not on your list"

#### Scenario: the list already has her number
- WHEN the desk added her number a minute before she taps
- THEN she is let in at once (the found path) and no request is made

#### Scenario: old proof
- WHEN her pending number is older than 30 days
- THEN the card says "Your number verification has expired. Verify your number again to send your request." with "Verify your number again"

#### Scenario: offline
- WHEN she taps with no internet
- THEN the card says "You are offline. Tap “Try again” when you are back online." and nothing is sent

#### Scenario: a family member with the same number
- WHEN Sita's brother verifies the same number on his own app and asks too
- THEN Today shows two rows, one per person, and Sita's waiting card stays

#### Scenario: already sent the join page
- WHEN Sita sent the gym's join page earlier and that request is still open
- THEN tapping "Ask the desk to add me" makes no new row and the card shows "Request sent to Crispy Curves" for the join request

#### Scenario: gym cannot take requests
- WHEN the gym is paused or on the basic plan
- THEN the card says "Crispy Curves cannot take requests in the app right now. Please talk to the front desk."

#### Scenario: tapped twice
- WHEN she taps again on another day within the 30 days
- THEN the same request is kept (one row), and the desk gets at most one alert per 24 hours

### Requirement: The desk sees the request and adds or fixes in one place
Owner and desk SHALL see "Members not on your list" on Today and an alert in the bell: "{first} says they are a member, but their
number is not on your list. Open "Today" to see the request." Each row has "Add as member" and "Close as not a member", and "Same
person?" lines when the list has the same name with another number.

#### Scenario: add as member
- WHEN the desk taps "Add as member" on Sita's row
- THEN the Add member form opens with "Sita Sharma" and 9876543210 filled in; after saving, Sell membership opens; after the sale the row leaves Today

#### Scenario: same person with an old number
- WHEN the list has "Sita Sharma" with 9123456780 and an active plan, and the desk taps "Update number on this record" then "Change number"
- THEN that record's number becomes 9876543210, its notes keep "Number changed from 9123456780 on {date} after a request from the member app.", and the row leaves Today

#### Scenario: no same-name record
- WHEN no list member has the same first and last name
- THEN no "You already have" line shows

#### Scenario: not our member
- WHEN the desk taps "Close as not a member" then "Close request"
- THEN the row leaves Today and the member is told (see the member requirement)

#### Scenario: trainer
- WHEN a trainer opens the bell
- THEN the alert shows the first name only, and Today shows no "Members not on your list" card and no number to them

#### Scenario: the number is on an old record
- WHEN the number is on a record whose last plan ended over 12 months ago
- THEN the alert says "Their number is on an old record", the row shows "Open record" and "Sell a plan to let them in.", and no "Add as member"

#### Scenario: the record is used on another phone
- WHEN the same-name record is linked to another member's app
- THEN the line says "This record is used in the app on another phone." and there is no "Update number on this record"

#### Scenario: desk role
- WHEN a desk person (not the owner) opens the row with a same-name match
- THEN the line shows without "Update number on this record"

#### Scenario: two desks at once
- WHEN another desk closed the request a moment before
- THEN the row shows "Someone else already handled this request." and leaves

#### Scenario: bell opens the request
- WHEN the owner taps "See request" on the bell item
- THEN Today opens scrolled to "Members not on your list"

#### Scenario: save fails
- WHEN a button's save fails
- THEN the row shows "We could not save your change. Please try again." and stays

### Requirement: The member is let in and told
When the desk sells her first plan, or changes a list record's number to hers, the server SHALL link her app and send one note. The app shows her membership at the next read (app to front, Gym tab, Try again) with no second WhatsApp step.

#### Scenario: desk sold a plan (owner's case F400)
- WHEN the desk adds Sita and sells "Monthly" from today
- THEN Sita's phone gets "Welcome! You are a member now. Your Monthly plan starts on {day}." and, at her next app open or "Try again", the Gym tab shows her plan (where the app lands: requirement "A finished verify opens the Workout tab (F445)")

#### Scenario: desk fixed the number
- WHEN the desk uses "Update number on this record" for Sita
- THEN Sita's phone gets "Crispy Curves added your number to their member list. Your membership is verified." and the Gym tab shows her plan

#### Scenario: desk added her without a plan
- WHEN the desk adds Sita and closes Sell membership without a sale
- THEN no note is sent; at her next app open she is linked and the Gym tab shows that she has no plan yet (today's no-plan card)

#### Scenario: notifications off, or iPhone
- WHEN "Messages from my gym" is off, or Sita uses an iPhone (no push on iPhone today)
- THEN no note arrives, and the app shows her plan at the next open or "Try again"

#### Scenario: request no longer there
- WHEN her request was closed or passed 30 days and she taps "Try again"
- THEN the card offers "Ask the desk to add me" again

#### Scenario: declined
- WHEN the desk closes the request
- THEN Sita's phone gets "Crispy Curves could not find your membership. Open the app to see what to do next." and the app shows "Crispy Curves could not find your membership" with "If you are already a member, talk to the front desk. If you are new to {gym}, tap "Become a member". (When the gym takes no members online: only the first sentence.)" and its buttons

### Requirement: Try again asks the server fresh
"Try again" shows "Trying again…" and SHALL read the server again each time (link, then membership). In -> the app moves on.
Not yet -> "The desk has not replied yet. You will see it here as soon as they do."

#### Scenario: Try again after the desk sold the plan (owner's case F400)
- WHEN the desk sold the plan (her pending number is already used) and she taps "Try again"
- THEN the button shows "Trying again…" and the app moves her in

#### Scenario: Try again before the desk acted
- WHEN she taps "Try again" and the desk has done nothing
- THEN after "Trying again…" the line "The desk has not replied yet. You will see it here as soon as they do." shows

#### Scenario: Try again offline
- WHEN she taps "Try again" with no internet
- THEN the offline line shows, and the next tap reads again

### Requirement: Back goes to the step before, and the Gym tab shows one waiting card
Android Back or iPhone swipe-back on "Your number is not on the list" or "Request sent" SHALL go to the number step with
the tried number in the box, never straight into the app. While a request waits, the Gym tab shows one card "Your
request is with {gym}" with "Try again" and "Use a different number".

#### Scenario: Back from Try again screen (owner's case F426)
- WHEN she presses Back on "Request sent to Crispy Curves"
- THEN the number step shows with 9876543210 in the box; the request stays with the desk

#### Scenario: Gym tab while waiting (owner's case F426)
- WHEN she skips and opens the Gym tab while the request waits
- THEN only "Your request is with the Crispy Curves desk" shows, with "Try again" and "Use a different number"

#### Scenario: app killed while waiting
- WHEN the app is killed and opened the next day while the request waits
- THEN the Gym tab shows "Your request is with the Crispy Curves desk"

#### Scenario: still works: Back on the WhatsApp waiting card
- WHEN she presses Back while waiting for the WhatsApp message
- THEN the step starts again, as today

#### Scenario: still works: Joined online card
- WHEN a visitor sends the gym's join page
- THEN Today's "Joined online" row and its "Make member" work as today

#### Scenario: still works: editing a number with no app request
- WHEN the desk edits a member's number and no app member waits for that number
- THEN nothing else happens (no link, no note)

### Requirement: Alerts reach the phones (F434, F436)
The desk's alert SHALL reach every admin device that has alerts on, the phone included, and the desk's note reaches the
member's Android phone. The admin app saves its alert address again by itself and says when this device's alerts are
off. Proof of what the live server does is a dated live read after the deploy.

#### Scenario: the admin phone gets the desk's alert (owner's case F434)
- WHEN a member taps "Ask the desk to add me", and the owner's Android admin app has alerts on
- THEN the server sends the alert within 70 seconds of the tap, and the phone shows it within 2 minutes

#### Scenario: the admin phone lost its address
- WHEN this sign-in turned alerts on on this device, and at a later start the address is gone, changed, or made with an old key
- THEN the app makes and saves the address again, with no prompt and no message

#### Scenario: alerts turned off stay off
- WHEN a person turned alerts off on this device, signed out, or another person or branch signed in on it
- THEN the app saves nothing and moves no address

#### Scenario: the admin phone's alerts were on and are now blocked or lost
- WHEN this sign-in turned alerts on here, and the browser now blocks them or the save failed at 2 starts in a row
- THEN "Needs you" shows the alerts line for this device ("Alerts are blocked in this browser…", or "Alerts are off for this device." with "Turn on alerts on this device"), even when nothing else waits

#### Scenario: still works: alerts on the computer and "Send a test alert"
- WHEN the owner uses the admin app on a computer, or taps "Send a test alert"
- THEN alerts arrive as before, and the test alert records when the device showed it

#### Scenario: the member's Android phone gets the desk's note (owner's case F436)
- WHEN the desk fixes her number, sells her a plan, or closes her request, and her Android phone allows notifications with "Messages from my gym" on
- THEN the note shows in the notification shade within 2 minutes

#### Scenario: the member's address is saved after the terms tick
- WHEN she ticks the new terms and her Android phone allows notifications with "Messages from my gym" on
- THEN the app saves her push address in the same session

#### Scenario: the declined note reaches a member who is not on the list
- WHEN the desk closes her request as not a member
- THEN a note is made for her and sent to her Android phone

#### Scenario: still works: a member who left gets nothing
- WHEN a member has left the gym
- THEN no note is made for them

### Requirement: A finished verify opens the Workout tab (F445)
When a member's gym membership becomes verified, the app SHALL open the Workout tab with a one-time card "Your {gym} membership is verified." and the links "See your membership" (the Gym tab) and "Got it", on both phones. A verify started from a Gym tab card SHALL return to the Gym tab. Exits that are not a verify keep today's place.

#### Scenario: verified on the welcome (owner's case F445)
- WHEN Sita verifies her number on the welcome and the Crispy Curves list has it
- THEN the app opens on the Workout tab, and the top card says "Your Crispy Curves membership is verified." with "See your membership" and "Got it"

#### Scenario: See your membership
- WHEN Sita taps "See your membership" on that card
- THEN the Gym tab opens on "My gym" with her plan, and the card is gone

#### Scenario: Got it
- WHEN Sita taps "Got it"
- THEN the card is gone, the next Workout tab notice (if any) shows, and no other card is held back a day

#### Scenario: several gyms
- WHEN the welcome-back verify finds her number at 2 gyms
- THEN "Pick your gym" shows on top of the Gym tab, as today, and after she picks one the app opens on the Workout tab with the card

#### Scenario: verified through Find my gym
- WHEN Sita finds her gym with "Find my gym" and joins it
- THEN the app opens on the Workout tab, as today, and now shows the card

#### Scenario: backups were off
- WHEN her backup sign-in failed during the welcome and she then verifies
- THEN the Workout tab shows the card, and the note that her backups are off still shows once

#### Scenario: verified after a join on the gym's link
- WHEN Sita joins Crispy Curves on its link inside the app and then verifies
- THEN the app opens the Workout tab with the card

#### Scenario: verify started on the Gym tab
- WHEN Sita taps "Verify your membership" on the Gym tab (or the remembered-gym card) and verifies
- THEN the Gym tab shows her plan, and no card shows on the Workout tab

#### Scenario: the desk added her, she taps the note
- WHEN the desk updates her record's number and Sita taps "Crispy Curves added your number to their member list. Your membership is verified." on her Android phone
- THEN the app opens on the Workout tab with the card

#### Scenario: she taps the note while the app is closed
- WHEN the app is not running and Sita taps that note
- THEN the app starts, waits for her gym to load (at most 2 seconds), and opens on the Workout tab with the card, shown once

#### Scenario: the desk added her, next open
- WHEN the desk sold her plan while the app was closed (or she uses an iPhone, which gets no note) and Sita opens the app
- THEN the app opens on the Workout tab and, after the first read of her membership (whichever part of the app reads first), the card shows

#### Scenario: next open with no internet
- WHEN Sita opens the app offline while her request waits
- THEN no card shows and nothing breaks; the next time the app comes to the front it reads again

#### Scenario: Try again on the welcome's Request sent card
- WHEN the desk added her and Sita taps "Try again" on the welcome
- THEN the app opens on the Workout tab with the card

#### Scenario: Try again on the Gym tab card
- WHEN the desk added her and Sita taps "Try again" on the Gym tab's "Your request is with the Crispy Curves desk" card
- THEN she stays on the Gym tab and sees her plan; no card shows on the Workout tab

#### Scenario: still works: Skip for now opens the Gym tab
- WHEN her number is not on the list and Sita taps "Skip for now" on the welcome
- THEN the app opens the Gym tab with her request card, as today (R-1059 B1)

#### Scenario: still works: a gym reminder tap opens the Gym tab
- WHEN Sita taps a "Your plan ends soon" reminder from her gym
- THEN the Gym tab opens on "My gym", as today

#### Scenario: still works: a check-in poster join goes to the check-in
- WHEN Sita joins on the check-in poster and verifies
- THEN the check-in opens, as today

#### Scenario: still works: no gym after the welcome
- WHEN a new member finishes the welcome with no gym
- THEN the Gym tab door opens, as today (R-1060)

### Requirement: No watch welcome screen, one watch offer look (F446)
The app SHALL show the welcome at first open with no "We found your watch" screen and no wait for the watch. The watch offers SHALL stay: the active workout card at the first start and the Workout tab card after the first finished workout. After the owner's yes on the board, both cards SHALL show the small watch picture on the right.

#### Scenario: first open with a watch (owner's case F446)
- WHEN a new member opens the app on an Android phone with a Wear OS watch connected
- THEN the welcome shows at once, with no watch screen

#### Scenario: first workout start with a watch that lacks the app
- WHEN that member starts the first workout
- THEN the active workout screen shows "Install MettleUp on your watch" with "Install on watch" and "Not now", and the first set row is on screen without a scroll at 360 dp and font size 1.3

#### Scenario: after the first finished workout
- WHEN the member finishes the first workout and the watch still lacks the app
- THEN the Workout tab shows "MettleUp works on your watch too" once

#### Scenario: the new card look (after the owner's yes)
- WHEN either watch card shows
- THEN the words sit on the left, the small watch with its orange ring and "1:24" sits on the right, and the card is no taller than before at 360 dp and font size 1.3

#### Scenario: still works: a watch that has the app
- WHEN the watch already has MettleUp
- THEN no watch card shows

#### Scenario: still works: iPhone
- WHEN a member uses an iPhone
- THEN nothing changes: there is no watch app, no watch card and no watch screen

#### Scenario: still works: erase all data
- WHEN the member erases all data
- THEN the welcome shows at once with the erased bar
