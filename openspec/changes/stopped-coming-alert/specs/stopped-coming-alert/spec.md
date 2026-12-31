# Spec: stopped-coming-alert

## ADDED Requirements

### Requirement: The gym's alerts (today)
The gym's alerts are lines in the bell. An urgent one goes to each device with alerts on within about a minute. The others go together at the time that the owner picked. No alert today tells that a member stopped coming.

#### Scenario: today nobody is told
- **WHEN** a member stops coming and nobody opens the admin app
- **THEN** nobody of the gym is told

### Requirement: One alert, only for new names
The gym SHALL get at most one alert on a day about members who stopped coming, and only when a member is new on the list.

#### Scenario: two new members
- **WHEN** it is a morning from 10:00 in India and 2 members are new on the list, and the gym had such an alert before
- **THEN** each device of the gym with alerts on gets one alert: "2 more members are on your “Stopped coming” list. Open it to see who, and send them a message."
- **AND** a tap opens Visits, "Stopped coming"

#### Scenario: no new name
- **WHEN** the same 12 members as yesterday are on the list
- **THEN** no alert comes

#### Scenario: the first alert of a gym
- **WHEN** the gym never had this alert and 12 members are on the list
- **THEN** one alert comes and says "12 members are on your “Stopped coming” list."

#### Scenario: a member comes back and stops again
- **WHEN** a member of an earlier alert came in after it, also in the evening of the same day, and is on the list again 7 days or more after that alert
- **THEN** the member counts as new one more time

#### Scenario: a new member who goes on and off the list
- **WHEN** a new member with few visits comes on the list again 3 days after the alert
- **THEN** no alert comes for this member before 7 days are over, and then one, if the member is still on the list

#### Scenario: a renewal without a visit
- **WHEN** a member of an earlier alert left the list because the plan ended, and is on it again after a renewal, with no visit
- **THEN** the member does not count again

#### Scenario: one line in the bell
- **WHEN** a new alert comes and the older one was not opened
- **THEN** the bell has only the new line

#### Scenario: no name on a locked phone
- **WHEN** the alert shows on a locked phone
- **THEN** it holds a number and no name, no phone number and nothing about money

#### Scenario: the job runs two times
- **WHEN** the job runs again 5 minutes later, or two runs overlap
- **THEN** the gym gets no second alert

### Requirement: The same rule as the list
The alert SHALL count exactly the members that the list "Stopped coming" shows for that day.

#### Scenario: the same answer
- **WHEN** the 240 test gyms are judged by the page and by the server
- **THEN** both name the same members in each gym

#### Scenario: a freeze or a closed gym
- **WHEN** a member has a freeze, or nobody came for 3 days or more because the gym was closed
- **THEN** these days do not count, and no alert comes for them

#### Scenario: a plan that is over or ends within 7 days
- **WHEN** the plan of a member who stays away is over, or ends in 7 days or less with no next plan
- **THEN** the member is not counted; the renewal lists show this person

### Requirement: No wrong alarm
The alert SHALL wait when the gym's records cannot tell.

#### Scenario: a gym that does not check members in
- **WHEN** a gym has fewer than 5 days with a check-in in 56 days
- **THEN** no alert comes

#### Scenario: only some members check in
- **WHEN** 10 of 100 members scan the poster, and the desk writes nobody down
- **THEN** the 90 others are never counted, also not after 14 or 30 days

#### Scenario: a week with too few records
- **WHEN** the desk is offline for a week and only 2 members scan each day
- **THEN** no alert comes until a week has half of its usual check-ins again

#### Scenario: the first two weeks of a gym
- **WHEN** the first check-in of the gym is less than 14 days old
- **THEN** no alert comes, because members who joined before it look as if they came too little

#### Scenario: a time limit stops one gym
- **WHEN** the database stops the work on one very big gym
- **THEN** the alerts of the gyms before it stay, and the next run goes on with the other gyms

#### Scenario: the alert could not be saved
- **WHEN** the line of the alert cannot be written
- **THEN** no member counts as told, and the next run tries this gym again

#### Scenario: a record with an odd date
- **WHEN** one plan of the gym has the date 2026-02-30
- **THEN** only this plan is left out, and the gym gets its alert

#### Scenario: nobody was written down for two days
- **WHEN** no check-in was saved yesterday and the day before
- **THEN** no alert comes on this day, and the new names count on the next day with records

#### Scenario: the desk was without internet
- **WHEN** the visits of yesterday reach the server only at 10:30
- **THEN** members who came yesterday are not on the list any more, and an alert of the morning opens the list as it is now

### Requirement: The owner sets it
The owner SHALL pick "Every day", "Once a week, on Monday" or "Never" in Settings, Alerts. It starts as "Every day".

#### Scenario: once a week
- **WHEN** the owner picks "Once a week, on Monday"
- **THEN** the first one comes on the next Monday, never earlier, with all new names since the last one; when Monday has no records of two days, it comes on the next day that has them

#### Scenario: never
- **WHEN** the owner picks "Never"
- **THEN** no alert and no line in the bell comes, and the list on Today and Visits stays

#### Scenario: from never back to every day
- **WHEN** the owner picks "Every day" again after 3 weeks
- **THEN** the next alert counts all names that were not told before, and those who came in after they were told and stopped again

#### Scenario: saved at once
- **WHEN** the owner taps a choice
- **THEN** it looks pressed at once, and "Saved." comes

#### Scenario: no internet while saving
- **WHEN** the choice cannot be saved
- **THEN** the old choice is shown again with "Not saved. Check the internet and try again."

#### Scenario: the desk
- **WHEN** a person of the desk or a trainer opens Settings
- **THEN** they read the choice as text and "Only the owner can change when they come."
- **AND** the server refuses a change from their login

#### Scenario: an old server
- **WHEN** the panel is live and the database step is not
- **THEN** the setting is not there, and the rest of the "Alerts" card works

### Requirement: Who is new on the list
The list SHALL show the members of the last alert first, with the words "Just added", for 7 days.

#### Scenario: the tap on the alert
- **WHEN** the owner taps an alert about 2 members
- **THEN** these 2 stand first on the list with "Just added"; members of the alerts of the last 7 days have it too
- **AND** "Message" opens WhatsApp with a ready message about their training, nothing about money

#### Scenario: a member of the alert came in
- **WHEN** one of the 2 members checked in after the alert
- **THEN** this member is not on the list any more, and the other one is

#### Scenario: all of them came in
- **WHEN** nobody is on the list when the owner opens it
- **THEN** the list says so in its present words, with its present next step

#### Scenario: no internet on the list
- **WHEN** the panel is offline
- **THEN** the list shows without "Just added"

### Requirement: Each login and device
#### Scenario: signed out
- **WHEN** a device is signed out, or its person was removed from the gym
- **THEN** this device gets no alert

#### Scenario: more branches
- **WHEN** an owner has 3 branches
- **THEN** each branch has its own alert and setting, and a device gets the alert of the branch it belongs to

### Requirement: What stays the same
#### Scenario: still works: all other alerts
- **WHEN** a member sends a question, an order or a request
- **THEN** its alert comes as before

#### Scenario: still works: the number in the bell
- **WHEN** the alert was seen
- **THEN** it leaves the number of the bell, and jobs that wait stay in it

#### Scenario: still works: the summary of the other alerts
- **WHEN** the owner has picked "Once a day" at 11:00
- **THEN** the summary comes at 11:00 as before, without this alert in it

#### Scenario: still works: turn alerts on for a device
- **WHEN** the owner turns alerts on or off on a device
- **THEN** it works as before

#### Scenario: still works: the list "Stopped coming"
- **WHEN** no alert was sent
- **THEN** the list has the same members in the same order as before

#### Scenario: still works: one rule for who stopped coming
- **WHEN** somebody changes the rule of the page and not the one of the server
- **THEN** a cloud test is red

#### Scenario: still works: the fees alert at 9:30
- **WHEN** a fee is due today
- **THEN** its alert comes at 9:30 as before

#### Scenario: still works: the member's own reminder
- **WHEN** the member app shows "We miss you"
- **THEN** its day and words are as before

#### Scenario: still works: a deleted gym leaves nothing
- **WHEN** a gym is deleted
- **THEN** no row of the two new tables stays

#### Scenario: still works: each table says how long it lives
- **WHEN** the check of the keep rules runs
- **THEN** both new tables have their rule

## States that do not apply
Member app states (no gym, verified, paused in the app, second phone): the member sees nothing of this change.
