# panel-words

Do not apply: app killed, watch (this is the gym panel).

## ADDED Requirements

### Requirement: The panel says when the app sends the same message
Before the desk writes a ready message on WhatsApp, the panel SHALL say when the member's app sends the same thing.

#### Scenario: a plan that ends in 5 days, member in the app
- WHEN the automatic reminder "Plan ends soon" is on and the desk opens WhatsApp with "Plan ending"
- THEN the line "Their MettleUp app sends them this too, if its notifications are on." stands above the message

#### Scenario: the reminder is off, the member is not in the app, or nobody knows
- WHEN one of these is true
- THEN no such line shows

#### Scenario: Today counts them
- WHEN 5 plans end in the next 7 days and the app reminds 3 of these people
- THEN Today says "3 of them also get a reminder from the MettleUp app, if its notifications are on."

#### Scenario: the next plan is booked
- WHEN a later plan of this member is booked
- THEN no such line shows, because the app sends no reminder

### Requirement: What members see is said truly
#### Scenario: nobody is in the app
- WHEN the owner saves the workout of the day and nobody has joined in the app
- THEN the panel says "Saved." and not that members see it

#### Scenario: a member with a confirmed number in the app
- WHEN the desk opens the page of this member
- THEN "Using the app" stands there

### Requirement: An error is on the screen
#### Scenario: a refused save on a phone
- WHEN the form was scrolled down and the save fails
- THEN the red message is in view

#### Scenario: a wrong amount in Collect payment
- WHEN the desk types more than what is due
- THEN the words stand at the amount box, and the box is marked wrong

#### Scenario: a pass with no company
- WHEN "Comes with a pass" is ticked, no company is picked, and the desk saves
- THEN the words "Pick or type the pass company." are in view

### Requirement: There is always a way to MettleUp
#### Scenario: the question of the AI Assistant
- WHEN the owner taps "Open Help and feedback" on the card of a how-to question
- THEN the question is in the box, and nothing is sent by itself

#### Scenario: sending fails
- WHEN the message cannot be sent
- THEN the e-mail address of MettleUp stands on the page

### Requirement: The panel opens on a weak line
#### Scenario: no answer in 6 seconds, and a kept page
- WHEN the device has a kept page and the line gives no answer in 6 seconds
- THEN the kept page opens

#### Scenario: still works: a good line
- WHEN the line answers
- THEN the newest panel opens, as before

#### Scenario: still works: no internet at all
- WHEN there is no internet
- THEN the kept page opens at once, and "Approve" says "Needs internet"

### Requirement: The neighbours stay the same
#### Scenario: still works: approve of a pause or renewal on Today
- WHEN there is internet and the desk taps "Approve"
- THEN the request is approved, as before

#### Scenario: still works: the bell's "Read the reply"
- WHEN MettleUp answered a question and the owner taps "Read the reply"
- THEN Help and feedback opens at that reply

### Requirement: HQ rings only when it can ring in time
HQ SHALL play its alert sound only where alerts are on, and only at the moment of the new thing.

#### Scenario: Nobody has tapped the page yet
- **WHEN** alerts are on, something new comes, and nobody has tapped HQ since it opened
- **THEN** the pop-up comes, and the first tap later does not play the sound of before; the next new thing rings
