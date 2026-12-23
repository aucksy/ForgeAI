## ADDED Requirements

### Requirement: A request alert opens that person's request
A tap on the alert of a join request, a desk request, a check-in number or a plan request SHALL open Today at that
person's row, marked with the ring. For a join request it SHALL also open the form that the row's own button opens. The
tap SHALL NOT save, approve, decline or close anything.

#### Scenario: Become a member opens the filled form
- **WHEN** the desk taps "See request" on Neha's "asked to join your gym online" alert, and she pays at the desk
- **THEN** Today shows Neha's row and the form "Membership request" opens with her name, and her request is still open

#### Scenario: A paid join opens Approve
- **WHEN** the person has paid online
- **THEN** the form opens with the plan and the payment locked, and nothing is approved until "Approve and make member"

#### Scenario: An online payment is still open
- **WHEN** the person started an online payment and did not finish, or the payments could not be read
- **THEN** the page shows their row with the ring, no form opens, and the payment is not closed

#### Scenario: The payment state is not known
- **WHEN** the panel cannot say yet if online payments are on
- **THEN** the page shows the row with the ring and no form opens

#### Scenario: A free trial runs
- **WHEN** the request is a free trial that has not ended
- **THEN** the page shows the row with the ring and "Let them in until", and no form opens

#### Scenario: Another desk finished it a moment ago
- **WHEN** this browser still holds the request as waiting and the desk taps its alert
- **THEN** the panel reads the records first and says "This request is already finished.", and no form opens

#### Scenario: The desk touches the screen first
- **WHEN** the desk taps, types or scrolls before the form opened by itself
- **THEN** no form opens by itself

#### Scenario: The person sent the request twice
- **WHEN** a person sent the same request again and the desk taps the older alert
- **THEN** that person's request opens, and never another person's

#### Scenario: Not sure which one
- **WHEN** the alert still waits and no single request fits it
- **THEN** the page goes to that section with no ring and no form

#### Scenario: Ask the desk opens that person's row, or the form for a clean request (join-answer-fixes)
- **WHEN** the desk taps "See request" on Mohan's desk request and three desk requests wait
- **THEN** Mohan's row is on screen with the ring and the other rows have none; his Add member form opens too when his
  request is clean (no old record, nobody on the list with the same name, and internet), else no form opens

#### Scenario: Several join requests wait
- **WHEN** two join requests wait and the desk taps the older one
- **THEN** the form of the older one opens

#### Scenario: Confirm number and Review open their row
- **WHEN** the desk taps "Confirm number" or "Review"
- **THEN** that number's or that plan request's row is on screen with the ring, and nothing is answered

#### Scenario: The panel is already open on Today
- **WHEN** the panel shows Today and the desk taps the card, closes the form, and taps the card again
- **THEN** the request opens both times

#### Scenario: No internet
- **WHEN** the panel is offline and the request is on this device
- **THEN** its row is on screen, no form opens, and the row's buttons are off as today

### Requirement: The alert with the panel closed opens the same request
The alert on the phone or computer SHALL open the same request as the bell, from a closed panel and from an open one.

#### Scenario: Push alert, panel closed
- **WHEN** the panel is closed and the desk taps the alert that names one request
- **THEN** the panel starts, reads its data, and opens that request; Refresh and Back do not open it again

#### Scenario: Push alert, panel open
- **WHEN** a panel tab is open
- **THEN** that tab opens the request

#### Scenario: A summary alert
- **WHEN** the alert says "3 new updates from your members"
- **THEN** it opens Today, as before

### Requirement: A request that cannot be opened says so
Today SHALL say in plain words when the request is finished, cannot be found, or cannot be read, with a next step.

#### Scenario: Another staff member finished it
- **WHEN** the desk taps an alert whose request was made a member or declined meanwhile
- **THEN** a card says "This request is already finished.", what happened, and offers the page that holds the person: "Open Members" at them when they were made a member, else "Open Enquiries" at them

#### Scenario: The person took it back
- **WHEN** the request was taken back or deleted
- **THEN** the same card says so, and no form opens

#### Scenario: Not found
- **WHEN** no alert with that id is on this gym's list after a fresh read
- **THEN** a card says "We could not find this request." with "Try again" and "Open Enquiries"

#### Scenario: The read failed
- **WHEN** the panel is online and the lists could not be read
- **THEN** a card says "We could not load your requests." with "Try again", and never "not found"

#### Scenario: Offline and unknown
- **WHEN** the panel is offline and the request is not on this device
- **THEN** a card says the panel is offline, with "Try again", and Try again reads fresh data

### Requirement: Needs you counts online join requests
"Needs you" SHALL show one line with the number of people who asked to join online, and its tap SHALL go to "Joined online".

#### Scenario: One and several
- **WHEN** one person, or three people, wait in "Joined online"
- **THEN** the line says "1 online join request to review" or "3 online join requests to review"

#### Scenario: A running trial or a later day
- **WHEN** the only people in "Joined online" have a running free trial or a follow-up day after today
- **THEN** there is no such line

#### Scenario: Nobody waits
- **WHEN** nobody waits
- **THEN** there is no such line

### Requirement: The neighbours stay as they are
The journeys that share these parts SHALL work as before.

#### Scenario: still works: history lines, payment cards and reply cards
- **WHEN** the desk taps a History line, a payment card or a "Reply" card
- **THEN** each opens the same page and person as before

#### Scenario: still works: approve a paid join, trial join and make member by hand
- **WHEN** the desk uses the buttons in "Joined online"
- **THEN** the member, plan and receipt are made as before

#### Scenario: still works: add, update number and close a desk request
- **WHEN** the desk uses the buttons in "Members not on your list"
- **THEN** each works as before

#### Scenario: still works: poster check-in numbers
- **WHEN** the desk answers a number
- **THEN** it is linked or refused as before

#### Scenario: still works: renewal payments on plan requests
- **WHEN** a renewal paid online is approved
- **THEN** its receipt is made as before

#### Scenario: still works: latest from members and the tab count
- **WHEN** alerts wait
- **THEN** Today lists them and the tab shows the same number as the bell

#### Scenario: still works: test alert, summary push and offline start
- **WHEN** a test alert or a summary comes, or the panel starts offline
- **THEN** each behaves as before

#### Scenario: still works: the demo gym
- **WHEN** a visitor opens the demo gym
- **THEN** Today draws with no request card
