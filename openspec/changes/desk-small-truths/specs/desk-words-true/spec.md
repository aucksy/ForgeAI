# desk-words-true

States that apply: owner, front desk, new gym, gym with members in the app, gym kept in one browser, no credits, loading, no answer.

## ADDED Requirements

### Requirement: Gym timings name what is saved
The page SHALL say "Right now members see" only for saved times.

#### Scenario: changed and not saved
- WHEN the owner changes a time that is right
- THEN "Not saved yet. After you save, members see today (Saturday): ..." shows with the new times

#### Scenario: never saved
- WHEN a new gym picks "Morning and evening"
- THEN "Not saved yet. After you save, members see today (Saturday): ..." shows

#### Scenario: saved
- WHEN the save worked, or the owner changed the times back
- THEN "Right now members see: ..." shows with the saved times

#### Scenario: the save fails
- WHEN the save does not work
- THEN "Not saved yet. ..." stays, with the reason at the top

#### Scenario: a wrong time
- WHEN two times overlap
- THEN "Fix the times below to see what members will see." shows as today

### Requirement: Pages have their real names

#### Scenario: an empty Shop page
- WHEN the gym has no orders
- THEN the page says "Members order in the MettleUp app (Gym tab, then Shop) after joining with gym code ..."

#### Scenario: reminders and offers in a gym that is not online
- WHEN the owner opens Automatic reminders or the workout offer
- THEN the words name "Settings → Sign-in & data"

#### Scenario: staff of a new branch
- WHEN the owner adds a branch
- THEN the tip names "Settings → Sign-in & data" and "Staff & sign-in codes"

### Requirement: No circle between Help and the assistant

#### Scenario: the owner asks a question with no credits left
- WHEN the help pages answer because the gym has no credits
- THEN the answer says to write here how many credits he wants, and "Ask for credits" puts "Please add AI credits to our gym. How many we want: " into the box; nothing is sent by that tap; "Open AI Assistant" is still there under it

#### Scenario: the owner asked for credits
- WHEN his message is about AI credits, in English or in Hindi letters
- THEN "We have your message about AI credits." shows, without "Ask for credits" and without the sentence "To get more, write to us here how many credits you want."

#### Scenario: a question about selling on credit
- WHEN his message says "sell a plan on credit", "credit card", "PT credits", or the same in Hindi letters
- THEN "Ask for credits" shows, because that message did not ask for AI credits

#### Scenario: the front desk has no credits left
- WHEN a staff person asks with no credits left
- THEN "Ask your gym owner to get more AI credits." shows as today, with no button

### Requirement: The pages for members say how many have joined in the app
Branding, Gym timings, Challenges and Automatic reminders SHALL show one line with the number of members who joined the gym in the app.

#### Scenario: nobody has joined in the app
- WHEN the list was read and is empty
- THEN "Nobody has joined your gym in the MettleUp app yet, so nobody sees this now. To bring members in, open “Invite members” (on a phone, it is under More)." shows; on a reminder it says "nobody gets these now"

#### Scenario: some have joined
- WHEN 12 members have joined in the app
- THEN "12 members have joined your gym in the MettleUp app. They can see this." shows; on Automatic reminders the second sentence is "They get these if reminders are on in their app."

#### Scenario: several challenges
- WHEN a challenge runs and another one is planned
- THEN the line stands once, above the first of them

#### Scenario: the list is not known
- WHEN the list is loading, could not be read, or the gym is not online
- THEN no line shows

### Requirement: Neighbours keep working

#### Scenario: still works: the set-up step ticks after saving
- WHEN the owner saves the first timings
- THEN the step "Set your gym timings" is done, as today

#### Scenario: still works: staff and members read their own line
- WHEN a staff person or a member asks with no credits left
- THEN their words are the same as today

#### Scenario: still works: the front desk reads the saved timings
- WHEN the desk opens Gym timings
- THEN the page is the same as today
