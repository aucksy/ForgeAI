# plan-requests: a request says what it is, the member hears at once, a pause stays visible

## ADDED Requirements

### Requirement: How a pause request works (today)
The member asks for a pause on the membership card. The desk approves or declines it on Today. Approve adds the days to the plan that ends last and then
tells the server, which writes one pop-up for the member. The answer shows on the card until "Got it".

#### Scenario: a pause is asked for and approved (today)
- **WHEN** a member asks for 3 Nov to 9 Nov and the desk taps Approve
- **THEN** the plan ends 7 days later, and one pop-up is written: "Approved: your plan is paused from 3 Nov to 9 Nov."

### Requirement: The panel names the kind and the member
Every place that shows a waiting request on Today SHALL name its kind and the member.

#### Scenario: one pause request waits
- **WHEN** one pause request of Ravi Kumar waits
- **THEN** "Needs you" says "Pause request from Ravi Kumar" and the first line of the row says the same

#### Scenario: one renewal request waits
- **WHEN** one renewal request of Asha Rao waits
- **THEN** "Needs you" and the row say "Renewal request from Asha Rao"

#### Scenario: several requests wait
- **WHEN** 2 pause requests and 1 renewal request wait
- **THEN** "Needs you" says "2 pause requests and 1 renewal request from the app to answer"

#### Scenario: a request is taken back while the desk answers
- **WHEN** the desk taps Approve or Decline and the member took the request back a moment before
- **THEN** nothing is saved, the row goes, and the card says "The pause request from Ravi Kumar is no longer there. They may have taken it back."

#### Scenario: a pause is taken back in the same second as Approve
- **WHEN** the days were added already and the server then says that the request is gone
- **THEN** the card adds "Their plan is changed already. Open their page and look at the last day."

#### Scenario: a renewal is taken back in the same second as Approve
- **WHEN** the plan was sold already and the server then says that the request is gone
- **THEN** the card adds "A new plan is already saved for them, and its fee is due. If they do not want it, open their page and cancel that plan."

#### Scenario: the answer got lost, and then the member took the request back
- **WHEN** the days or the new plan of this request were saved, the server's answer got lost, and the desk taps Approve or Decline again after the member took the request back
- **THEN** nothing more is saved, and the card says also what is saved already, with the sentence for the days or for the plan

#### Scenario: a front desk person, who may not cancel a plan, reads the notice
- **WHEN** a renewal was sold and is then gone, and the person at the desk has no right to cancel plans
- **THEN** the last sentence is "If they do not want it, ask the owner to cancel that plan."

#### Scenario: a request is taken back while the desk closes or declines it
- **WHEN** the desk taps "Yes, close the request" or Decline and the server says that the request is gone
- **THEN** the card says only "The pause request from Ravi Kumar is no longer there. They may have taken it back."

#### Scenario: the name is missing
- **WHEN** the gym's list has no name for the member
- **THEN** the line says "Pause request from a member"

### Requirement: The member hears at once
An answer of the desk SHALL ask the sender to run at once.

#### Scenario: approve, app closed
- **WHEN** the desk approves or declines, and the Android phone of the member allows alerts
- **THEN** the pop-up leaves the server within 10 seconds, and a tap opens the Gym tab

#### Scenario: two answers within 3 seconds
- **WHEN** a second answer comes less than 3 seconds after the first
- **THEN** the sender runs once more when the 3 seconds are over, and no more than that

#### Scenario: the sender is busy
- **WHEN** an answer comes while the sender still runs
- **THEN** the sender tries once more after 3 seconds; when it is still busy, the run of the next minute sends the pop-up

#### Scenario: the other answers of the desk
- **WHEN** the desk marks an order ready, asks for a report, replies to a message, or saves a diet plan or a measurement
- **THEN** the sender runs at once too; a new challenge still goes with the run of the next minute

#### Scenario: a refused answer
- **WHEN** the server refuses the answer of the desk
- **THEN** the sender is not called

#### Scenario: the Gym tab is open
- **WHEN** the pop-up arrives while the card is on screen
- **THEN** the card shows the answer and the new last day of the plan within 5 seconds, with no tap; the same pop-up heard twice counts once

#### Scenario: no pop-ups (iPhone today, alerts off)
- **WHEN** a request waits and the card is on screen
- **THEN** the card shows the answer and the new last day of the plan within 30 seconds, and the 30-second reads stop when nothing waits or after 10 minutes

#### Scenario: pull down or come back
- **WHEN** the member pulls the page down, or returns to the app
- **THEN** the requests are read again together with the plan

#### Scenario: an old read comes late
- **WHEN** a read began before the member took the request back, and ends after it
- **THEN** it changes nothing on the card

### Requirement: A paused plan stays visible
While an approved pause runs or is still to start, the card SHALL say so, "Pause my plan" SHALL stay hidden, and "Message your gym" SHALL stand in its place where the gym takes messages.

#### Scenario: Got it on an approved pause
- **WHEN** the member taps "Got it", leaves the tab, and comes back
- **THEN** the one-time message is gone, "Your plan is paused until 9 Nov." is there, and "Pause my plan" is not

#### Scenario: the member wants to change the pause
- **WHEN** a paused member taps "Message your gym" in the card
- **THEN** the page "Message your gym" opens on "Question" with the ready text "My plan is paused until 9 Nov. I want to start again earlier. Is that possible?", she can change it, and nothing is sent before "Send"

#### Scenario: the pause starts later, and she wants other days
- **WHEN** the pause is still to start and the member taps "Message your gym" in the card
- **THEN** the ready text is "My plan will be paused from 3 Nov to 9 Nov. I want to change this pause. Is that possible?"

#### Scenario: the gym takes no messages in the app
- **WHEN** the plan is paused and the Gym tab offers no "Message your gym"
- **THEN** the card shows no button that cannot work, and still says "To change this pause, ask the front desk."

#### Scenario: an old ready text
- **WHEN** the member opens "Message your gym" later from the Gym tab
- **THEN** the text box is empty

#### Scenario: the pause starts later
- **WHEN** the pause is approved and its first day is after the gym's date
- **THEN** the card says "Your plan will be paused from 3 Nov to 9 Nov."

#### Scenario: the pause is over
- **WHEN** the gym's date is after the last day of the pause
- **THEN** the pause line is gone and "Pause my plan" is back

#### Scenario: the paused plan is cancelled
- **WHEN** the desk cancels that plan
- **THEN** the pause line is gone at the next read

#### Scenario: second phone or new install
- **WHEN** the member opens the app on another phone with the same membership
- **THEN** the same pause line shows, also when "Got it" was tapped on the first phone

#### Scenario: no internet
- **WHEN** the card shows the kept plan with "No internet", and that plan runs and is no pass
- **THEN** the kept pause line shows too, until its last day; no request buttons show, as today

#### Scenario: the card opens
- **WHEN** a paused member opens the Gym tab
- **THEN** the pause line shows together with the plan, before the server answers, and the first good read replaces it

#### Scenario: old app, new server
- **WHEN** an app without this change reads the new answer
- **THEN** it works as before

#### Scenario: new app, old server
- **WHEN** the server sends no `pause`
- **THEN** the card shows no pause line and nothing fails

### Requirement: Take back my request
"Take back my request" SHALL be a button that asks first, shows that it works, and says the result from a fresh read.

#### Scenario: the member says yes
- **WHEN** the member taps the button and then "Yes, take it back"
- **THEN** the button says "Taking it back..." at once and cannot be tapped twice, then the card says "Your request is taken back." until the member comes to the tab again

#### Scenario: the member says no
- **WHEN** the member taps "Keep my request", taps outside, or goes back
- **THEN** nothing is sent and the request stays

#### Scenario: the desk answered first
- **WHEN** the fresh list says that the request was answered, or it is gone and the server said "not taken back"
- **THEN** the card says "The desk already answered this request.", with the answer when the list has it
- **AND** "Got it" takes both the answer and this line away

#### Scenario: no internet while taking back
- **WHEN** the call and the read fail
- **THEN** the request stays on the card with "We could not take it back. Check your internet and try again."

#### Scenario: the server refuses the take back
- **WHEN** the call fails for another reason than the internet, and the request is still there
- **THEN** the card says "We could not take it back. Please ask the front desk."

#### Scenario: the answer was lost
- **WHEN** the call fails on time but the fresh list has no such request
- **THEN** the card says "Your request is taken back."

#### Scenario: the renewal is paid already
- **WHEN** the member paid online, or said so, and taps the button
- **THEN** the question says "You already paid for this request. The desk still sees your payment. Ask the front desk about your money."

#### Scenario: app killed in the middle
- **WHEN** the app is closed after "Yes, take it back"
- **THEN** the next opening shows what the server says

### Requirement: Neighbours stay the same

#### Scenario: still works: renewing in the app
- **WHEN** a paused member opens the card
- **THEN** "Renew my plan" is there with the same plans and prices, and the app versions in the shops read the same list

#### Scenario: still works: paying online for a renewal
- **WHEN** a member sends a renewal and pays
- **THEN** the waiting line and the pay buttons are as before

#### Scenario: still works: messages, offers and answers go at once
- **WHEN** the gym sends a message, an offer or an answer
- **THEN** the sender is called as before, and every call of both apps goes through it with the same answer

#### Scenario: still works: the sender is never called too often
- **WHEN** many calls come within 3 seconds
- **THEN** there is one run at the first and one at the end, and gym messages, offers and help replies all go out

#### Scenario: still works: a tap on the line opens the request
- **WHEN** the desk taps "Pause request from Ravi Kumar"
- **THEN** that row is on screen with its ring, and the red number on Today counts as before

#### Scenario: still works: the question before a second sale or pause
- **WHEN** the desk did the request by hand and taps Approve
- **THEN** the question of R-1182 shows as before, and the money of a renewal stands under its row

#### Scenario: still works: the other cards of the Gym tab
- **WHEN** the member has a pass, no plan, or an ended plan
- **THEN** the card is as before, with the front desk button, reports and fees

#### Scenario: still works: gym messages during a workout
- **WHEN** a gym message comes while a workout is open
- **THEN** it pops up with no sound, as before, and rest alerts are unchanged

States that do not apply: signed out, no gym, not verified (the card explains the step and shows no request part).
