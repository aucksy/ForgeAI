# join-alert-once

## ADDED Requirements

### Requirement: The "joined" alert (today)
Before this change every person who joins the gym in the app gives an alert after 40 to 110 seconds (0175). A person who then sends a request gives a second alert. The requirements below replace this for a person whose number is not on the member list.

#### Scenario: The baseline stays for a number on the list
- **WHEN** Vikram joins in the app and his number is on the member list
- **THEN** the desk gets "Vikram joined your gym in the MettleUp app. Their phone number is on your member list." 40 to 110 seconds after the join

### Requirement: One alert for one new person
The desk SHALL get one alert for a new person who joins and sends a request in the same visit. The phone, the open panel, the bell and Today SHALL follow the same rule. Only in a busy hour (more than 10 joins) the phone waits for the round of 10 minutes; the open panel and the bell show each person at once.

#### Scenario: The person asks the desk
- **WHEN** Asha joins, and 3 minutes later taps "Ask the desk to add me"
- **THEN** the desk gets one alert, for the request, within 70 seconds of the tap, and the bell has one row for Asha

#### Scenario: The person sends the "Become a member" form
- **WHEN** Asha joins, opens the form 3 minutes later, and sends it 7 minutes after the join, paid online, not paid, or for a free trial
- **THEN** the desk gets one alert, for the request, and the bell has one row for Asha

#### Scenario: The person types a number at the check-in poster
- **WHEN** Asha joins, and then types her number at the check-in poster
- **THEN** the desk gets one alert, to confirm the number

#### Scenario: The form was sent before the app was installed
- **WHEN** Asha sent the web form, the request still waits, and she joins in the app within 24 hours with the same number and first name
- **THEN** no "joined" alert comes, and the request stands on Today and in the bell as before

#### Scenario: The person asks after the "joined" alert
- **WHEN** Asha asks the desk 20 minutes after the join
- **THEN** a second alert comes for the request, because it is a job, and the "joined" row leaves the bell

#### Scenario: The time in the bell
- **WHEN** the "joined" row appears after the wait
- **THEN** it shows when the person joined, for example "5 min ago"

#### Scenario: An open panel
- **WHEN** the panel is open during the wait
- **THEN** it shows no row and makes no sound for the join, until the alert is due

### Requirement: The desk always hears of a new person
A person who joins and sends no request SHALL give the "joined" alert when the wait ends. The wait SHALL end by time alone, with nothing needed from the app, and never later than 30 minutes after the join plus the next run. In a busy hour the rule of 10 minutes for many joins comes on top.

#### Scenario: The person skips
- **WHEN** Ravi's number is not on the list and he taps "Skip for now"
- **THEN** the desk gets "Ravi joined your gym in the MettleUp app. Their phone number is not on your member list. Tap to add them." 5 to 6 minutes after the join

#### Scenario: The app is closed in the middle
- **WHEN** Ravi closes or deletes the app, or his phone goes off, one minute after the join
- **THEN** the desk gets the same alert at the same time

#### Scenario: The member app that is public today
- **WHEN** the person uses the member app of today, which sends nothing when they skip
- **THEN** all scenarios of this file hold

#### Scenario: No number yet
- **WHEN** the person did not verify a number, or is under 18 and not on the list
- **THEN** the alert comes 5 to 6 minutes after the join with "See them in Members using the app."

#### Scenario: The form is open
- **WHEN** Ravi opened the "Become a member" form 4 minutes after the join and does not send it
- **THEN** the alert comes 15 to 16 minutes after he opened the form, and in every case within 31 minutes and 10 seconds of the join

#### Scenario: The number comes onto the list in the wait
- **WHEN** the desk adds Ravi's number by hand during the wait
- **THEN** the alert comes at the next run. When the app has joined him to that record, it says that his number is on the member list; before that it says "See them in Members using the app."

#### Scenario: The person installs again in the wait
- **WHEN** Ravi installs the app again in the wait and the two entries are joined
- **THEN** one alert comes, counted from the first join

#### Scenario: Two people share one number
- **WHEN** a mother and her child join with one number, and the mother asks the desk
- **THEN** the child's "joined" alert still comes

#### Scenario: The alert part fails
- **WHEN** the step that takes away the "joined" row fails
- **THEN** the member's request is saved and its alert goes, and the member sees no error

#### Scenario: The person leaves before the alert
- **WHEN** Ravi leaves the gym during the wait
- **THEN** no alert comes

#### Scenario: A tap on the alert
- **WHEN** the desk taps the "joined" alert of Ravi
- **THEN** "Members using the app" opens with Ravi marked, and a tap on him opens the add form

### Requirement: The gym's texts say the same
The help article SHALL say how fast the alert comes in both cases, from the moment that the rule is live. The alert settings and What's new SHALL say nothing that is false about it; they give no minutes.

#### Scenario: Help and settings
- **WHEN** the owner reads the help article "Alerts when someone joins" after the change
- **THEN** they read about 2 minutes for a number on the list and about 5 minutes for a number that is not; the alert settings say that a joined person never waits for the summary

### Requirement: The neighbours of the rule stay the same

#### Scenario: still works: other alerts go at once
- **WHEN** a complaint, a shop order, a friend, a check-in number or a test alert is made
- **THEN** it goes in the next run as before

#### Scenario: still works: the bell's list, number and History
- **WHEN** a person reads, opens or removes an alert
- **THEN** the number and History change as before

#### Scenario: still works: other alerts touch no join row
- **WHEN** a plan request, an order, a payment or a question comes
- **THEN** no "joined" row goes away

#### Scenario: still works: a reinstall joins the two entries
- **WHEN** a member who was announced before installs the app again
- **THEN** their entries become one and no second alert comes

#### Scenario: still works: a busy hour comes together
- **WHEN** more than 10 people join in one hour
- **THEN** the alerts come together, one round each 10 minutes

#### Scenario: still works: the bell opens the person who joined
- **WHEN** the desk taps a "joined" row, old or new words
- **THEN** that person is marked in "Members using the app"

#### Scenario: still works: a reset takes the join alert
- **WHEN** the owner of the test gym resets a test person
- **THEN** the "joined" row of that person goes too

## States that do not apply
Paused, plan expired and request pending from an older visit: these people do not join again. A second phone of the same account is joined with the first entry (0151).
