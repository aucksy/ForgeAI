# desk-join-requests

## ADDED Requirements

### Requirement: How a request to join is handled (today)
Before this change a tap on a request's alert opened the person's row on the Today page, and for a clean request their form. The form started at the first of its steps. After the save the panel showed the "Saved" screen. This requirement is the baseline; the ones below change it.

#### Scenario: The baseline stays for what is not named below
- **WHEN** a request has an open online payment, a running free trial, an old record or a person with the same name on the list
- **THEN** the row shows with the ring and no form opens by itself

### Requirement: A tap on an alert always reaches its page
A tap on an alert on a phone or a computer SHALL bring the admin app to the front at the page of that alert. When the open page cannot do it, the admin app SHALL load new or open a new window at that page. The tap SHALL NOT end on another page without a reason that the desk can read.

#### Scenario: The admin app is closed
- **WHEN** the desk taps the alert of Asha's request and no window of the admin app is open
- **THEN** the admin app opens at Asha's request

#### Scenario: The open page answers
- **WHEN** the admin app is open on any page, and the desk taps the alert
- **THEN** that window comes to the front and opens the request, and the page does not load again

#### Scenario: An old page is open
- **WHEN** the open page is from before an update, or sleeps, and gives no answer in 700 milliseconds
- **THEN** the admin app loads new, comes to the front and opens the request

#### Scenario: Slow internet and an old page
- **WHEN** the new load takes longer than 1 second
- **THEN** the admin app comes to the front at once, and the request opens when the load ends

#### Scenario: The page cannot be moved
- **WHEN** the browser refuses to move the open page
- **THEN** a new window opens in front at the request
- **AND** when the browser refuses this too, the open window comes to the front; a page of this version opens the request then, and an old page stays where it was, with the alert in the bell

#### Scenario: Only a member page is open
- **WHEN** the only open window of our address is a gym's join page, a "Become a member" page or the demo gym
- **THEN** that window stays as it is, and the admin app opens in its own window

#### Scenario: The open page is busy
- **WHEN** the open page shows a browser question, for example "Can you see the money?", or the phone put it to sleep, and the desk taps an alert
- **THEN** the page comes to the front and is not loaded new, and the alert opens when the page is free, within 60 seconds

#### Scenario: A reply is half typed
- **WHEN** the desk typed a reply on the Questions page and taps an alert that opens another page
- **THEN** the panel asks the question of the next scenario, and "Cancel" keeps the reply and the alert

#### Scenario: A form is open on another page
- **WHEN** the desk types a new member on the Members page and taps an alert
- **THEN** the panel asks "A form is open on this page. Open the alert now? What you typed in the form will be lost." and "Cancel" keeps the form and the alert

#### Scenario: A form is open on Today
- **WHEN** a request's form is open on Today and the desk taps another alert
- **THEN** the form stays without a question, and the other person's row shows with the ring after it closes

#### Scenario: A form is open on Today and the alert has its own page
- **WHEN** a request's form is open on Today and the desk taps the alert of a shop order, a complaint or a person who joined
- **THEN** the panel asks the same question before it leaves Today, and "Cancel" keeps the form and the alert

#### Scenario: The question waits until the desk looks
- **WHEN** a form is open, the admin app is behind another app, and the desk taps an alert
- **THEN** the admin app comes to the front first, and the question shows then

#### Scenario: The sign-in has ended
- **WHEN** the desk taps the alert and the sign-in on this device has ended, before or during the opening
- **THEN** the sign-in page shows, and after the sign-in the request opens

#### Scenario: Signed in with a one-time code
- **WHEN** the person signs in with a one-time code after the tap, and the panel asks "Set your own PIN" or "Choose a new PIN?"
- **THEN** the request's form opens when that question closes, whichever button they tapped

#### Scenario: No internet
- **WHEN** the desk taps the alert with no internet
- **THEN** the panel shows the row it already knows, or "You have no internet, so we cannot open this request." with "Try again"

#### Scenario: The old service worker is still there
- **WHEN** an alert comes after an update and the admin app was not opened since
- **THEN** the tap acts as before the update, and from the next opening on it acts as in this requirement

### Requirement: The form starts at the step that needs the desk
The form of a request with a verified number SHALL start at the first step that is not known yet. The steps before it SHALL show their answers with "Change". The first step SHALL say who asked. A payment made online SHALL be seen by the desk before it can be approved. The form SHALL save nothing by itself.

#### Scenario: Pay at the desk
- **WHEN** the desk opens a "Become a member" request that is not paid, and its plan is still sold
- **THEN** the form starts at "How much did they pay now?", and above it stands "Asha asked to become a member. They have not paid yet."

#### Scenario: Paid online
- **WHEN** the desk opens a request that was paid online, or whose person says that they paid by UPI
- **THEN** the form starts at the plan, locked, with the plan, the price, "Received now" and "Still due" or "Paid in full"; after one "Next" the desk can approve, and nothing is approved before that

#### Scenario: Paid in test mode
- **WHEN** the payment was made in the test mode of the payment company
- **THEN** the form starts at the plan, "Received now" shows ₹0 and "Still due" shows the full price

#### Scenario: Ask the desk
- **WHEN** the desk opens a clean "Ask the desk to add me" request
- **THEN** the form starts at "Which plan do they want?", and "Cancel" closes it

#### Scenario: The first step says who asked
- **WHEN** the form of an "Ask the desk to add me" request opens
- **THEN** above the first step stands "Asha asked your gym to add them as a member. Their number is verified with WhatsApp.", or "This person asked..." when the app sent no name

#### Scenario: No name
- **WHEN** the app sent no name
- **THEN** the form starts at "What is their name?", the name box is empty, and "Next" asks for the name

#### Scenario: The plan is not sold any more
- **WHEN** the plan of the request is no longer sold, or the request was a free trial that has ended
- **THEN** the form starts at "Which plan do they want?"

#### Scenario: The number is on the list
- **WHEN** somebody on the member list has the number of the request
- **THEN** the form starts at the number, and the panel asks if it is the same person

#### Scenario: The person's photo from the join page
- **WHEN** the person added a photo on the join page and the form starts after the name step
- **THEN** the photo is saved with the member as before

#### Scenario: The plan fails once, the photo stays (F593)
- **WHEN** the desk saves a new person with a photo and a plan, the person is saved and the plan is not, and the desk presses the button again
- **THEN** the plan and the photo are both saved, there is one member, and a photo that could not be saved is told on the form

#### Scenario: Somebody who was on the list keeps their own photo
- **WHEN** the desk chose "Same person", so the form made no new member
- **THEN** the photo of that member does not change

### Requirement: A slow phone still opens the form
For a request to join or to be added, the panel SHALL wait up to 8 seconds for fresh records before it shows only the row. For every other request it SHALL wait 3 seconds, as before. (Slice 1b)

#### Scenario: A slow phone
- **WHEN** the records come 5 seconds after the tap and the desk did not touch the screen
- **THEN** the panel shows "Opening the request…" and then the person's form

#### Scenario: No fresh records
- **WHEN** no fresh records come in 8 seconds
- **THEN** the person's row shows with the ring and no form opens, and when the row is not known, "We could not load your requests." shows with "Try again" after 10 seconds, as before

#### Scenario: A check-in number on a slow phone
- **WHEN** the desk taps the alert of a check-in number or of a pause or renew request, and no fresh records come in 3 seconds
- **THEN** the row shows with the ring after 3 seconds, as before

### Requirement: The next waiting person is one tap away
After a member is saved, and while another request to join from this day waits, the panel SHALL offer a button that opens the newest of them. It SHALL count only the requests of this day. (Slice 1b)

#### Scenario: Several asked today
- **WHEN** the desk saves a member, Asha and two others asked today and still wait, and Asha asked last
- **THEN** the "Saved" screen shows "Next request: Asha (3 asked today)", and a tap opens Asha's request

#### Scenario: Only older requests wait
- **WHEN** no request to join from this day waits, also when older ones wait
- **THEN** the button does not show, and the older ones stay on Today

#### Scenario: The next one was finished by another desk
- **WHEN** another desk finished Asha's request a moment before the tap
- **THEN** the panel says "Ravi's request is already finished." (with no name: "This request is already finished.") and offers the next page

### Requirement: The desk sees the result of an answer
After "Change number" and after "Close request" the panel SHALL say what happened, also when no other request is left. (Slice 1b)

#### Scenario: The number was updated
- **WHEN** the owner taps "Change number" on Asha's request and it is saved
- **THEN** the card says "Asha can now use the app as your member. We changed the number on the record."

#### Scenario: The request was closed
- **WHEN** the desk taps "Close request" on Asha's request and it is saved
- **THEN** the card says "You closed Asha's request. They see it in their MettleUp app.", and the member's app shows the answer at its next opening

#### Scenario: The save failed
- **WHEN** the save fails
- **THEN** the request stays, and the card says "We could not save your change. Please try again."

#### Scenario: The save failed and the desk taps again
- **WHEN** closing Asha's request failed, the request is the only one, and the desk taps "Close request" again
- **THEN** the answer that waited is saved one time, and the card says "You closed Asha's request. They see it in their MettleUp app."; when the change that waited was for another request, the desk is told to look at the screen first, as before

### Requirement: One pop-up for one alert on a computer
On a computer, the pop-up of an open panel and the pop-up that comes from the server SHALL be one pop-up for one alert. On a phone nothing changes. (Slice 1b)

#### Scenario: One pop-up on a computer
- **WHEN** the panel is open on a computer with alerts on, and one request comes
- **THEN** one pop-up stands on the screen, also after the second message came, and a tap on it opens the request

#### Scenario: A phone keeps its one pop-up
- **WHEN** the panel is open on a phone or a tablet and an alert comes
- **THEN** only the pop-up of the server shows, as before

### Requirement: The quiet computer (only after his yes)
An open panel SHALL make a sound and a pop-up only for the alerts that also come at once on a phone. The bell SHALL show all news as before.

#### Scenario: The quiet computer
- **WHEN** the gym chose "Once a day" and a member asks a question while the panel is open
- **THEN** the bell's number goes up, and no sound and no pop-up comes

### Requirement: The neighbours stay the same

#### Scenario: still works: every other alert opens its own page
- **WHEN** the desk taps the alert of a check-in number, a pause or renew request, a shop order, a complaint or an online payment
- **THEN** the same page opens as before

#### Scenario: still works: the test alert
- **WHEN** the owner taps "Send a test alert"
- **THEN** it shows on that device and the card says when it showed

#### Scenario: still works: the PIN question
- **WHEN** a person signs in with a one-time code with no alert tapped
- **THEN** "Set your own PIN" or "Choose a new PIN?" shows one time, as before

#### Scenario: still works: a summary opens Today
- **WHEN** the desk taps a summary with several updates
- **THEN** Today opens

#### Scenario: still works: the panel opens with no internet
- **WHEN** the panel is opened with no internet
- **THEN** it shows the gym's copy on this device

#### Scenario: still works: an open panel rings one time for a new alert
- **WHEN** a new alert comes while the panel is open
- **THEN** it rings one time

#### Scenario: still works: a new member by hand starts at the number
- **WHEN** the desk taps "New member", "Add another member" or an enquiry with no verified number
- **THEN** the form starts at "What is their mobile number?"

#### Scenario: still works: approve, decline and trial
- **WHEN** the desk approves a paid join or one paid in test mode, declines a request or opens a trial's row
- **THEN** it works as before, and money is saved one time

#### Scenario: still works: the Saved screen's own buttons
- **WHEN** a plan was sold or renewed
- **THEN** "Send receipt on WhatsApp", "Open {name}'s page", "Open receipt" and "Add another member" work as before

#### Scenario: still works: See request from the bell and from Needs you
- **WHEN** the desk taps "See request", "Confirm number", "Review" or a line under "Needs you"
- **THEN** it opens as before

#### Scenario: still works: a request that another desk handled
- **WHEN** another desk handled the request before the save
- **THEN** nothing is saved and the panel says "Someone else already handled this request."

#### Scenario: still works: the demo gym
- **WHEN** a visitor opens the demo gym
- **THEN** it opens as before, and no alert ever moves it

## States that do not apply
Paused and plan expired: the person is a member already, so no request to join waits. Second phone of a member: each phone has its own entry; see join-alert-once.
