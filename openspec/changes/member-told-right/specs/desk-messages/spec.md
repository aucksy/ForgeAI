# desk-messages

## ADDED Requirements

### Requirement: Everybody at the desk sees that a member was messaged
The panel SHALL write down who opened WhatsApp for which member, with which ready message and when, and SHALL show the newest one beside the member for 3 days on every device of the gym.

#### Scenario: the next desk person (the reported case)
- **WHEN** Meena opens the "Plan ending" message for Asha at 10:40, and another desk person opens Today two minutes later
- **THEN** the row says "Meena opened WhatsApp with “Plan ending” (today, 10:40 am)"

#### Scenario: the message box
- **WHEN** a desk person opens WhatsApp for Asha from her page, from a list one by one, or from the Messages page
- **THEN** the same line stands above the message, read fresh when the box opens

#### Scenario: a plain chat
- **WHEN** someone taps "Message" on a row of Today or of Visits, which opens an empty chat
- **THEN** the line says "Meena opened WhatsApp (today, 10:40 am)"

#### Scenario: another day
- **WHEN** the line is from yesterday or the day before
- **THEN** it says "yesterday" or the date in place of the time; after 3 days it is gone

#### Scenario: a second message
- **WHEN** the desk still wants to send
- **THEN** nothing stops it, and the newest line replaces the old one

#### Scenario: two desks at once
- **WHEN** two desks open WhatsApp for the same member in the same minute
- **THEN** both are written down, and both devices show the newest when they next read: at opening a page or a message box, at Refresh, and every 5 minutes on a page that stays open

#### Scenario: no answer from the server
- **WHEN** WhatsApp opened but writing it down got no answer
- **THEN** this device shows the line, tries again at each reading, and never writes it twice; WhatsApp is never held up

#### Scenario: the server refuses the line
- **WHEN** the server does not know the member yet, or the gym reached 3,000 lines in 24 hours
- **THEN** the line shows on this device until the page is loaded again, it is not sent again, and no error shows

#### Scenario: a sign-in with no person
- **WHEN** the old owner key opened WhatsApp
- **THEN** the line starts with "WhatsApp opened" and has no name

#### Scenario: before the database step, and the demo gym
- **WHEN** the server does not know this yet, or the panel shows the demo gym
- **THEN** no line shows, no error shows, and WhatsApp opens as before

#### Scenario: another branch
- **WHEN** a desk of another branch looks at its own members
- **THEN** it sees only the lines of its own branch

#### Scenario: a deleted member
- **WHEN** the member is deleted from the gym's list
- **THEN** the lines about them are deleted; every line is deleted after 7 days

#### Scenario: still works: the list one by one
- **WHEN** the desk works through a list, closes it and opens it again
- **THEN** it goes on where it stopped on this device, as before

### Requirement: The desk is asked to message only those whose app does not do it
The panel SHALL leave out members whose app gives the automatic "plan ends soon" reminder or birthday wish, on Today's "Messages to send", on the Messages page behind it and on the WhatsApp button of the Members lists, and SHALL say how many are left out. For the plan reminder a member counts as reminded by the app only when the app was opened in the last 2 days.

#### Scenario: some get it by themselves (the reported case)
- **WHEN** 5 plans end in the next 7 days, the switch "Plan ends soon" is on, and 3 of these members opened the app in the last 2 days
- **THEN** the row says "5 plans end in the next 7 days. The app reminds 3 of them." with "Remind the others"; the page behind it lists 2 members and says "The app does this for 3 members, so they are not in this list." with "Add them"

#### Scenario: a member who does not open the app
- **WHEN** Ravi's plan ends in 5 days, and he last opened the app 3 days ago or removed it
- **THEN** he is counted on Today and is in the list; his birthday wish still counts as sent by the app

#### Scenario: a booked pack
- **WHEN** a member opened the app today, and has a pack, running or booked, that ends after the gym plan's last day
- **THEN** the member is in the list, because the app sends no reminder

#### Scenario: no reminder is still to come
- **WHEN** only "7 days before" is on, "Plan ends today" is off, and the member has 2 days left
- **THEN** the member is in the list

#### Scenario: the WhatsApp button on Members
- **WHEN** the desk opens the list behind "Ending in 4-7 days" with 5 members, and the app reminds 3 of them
- **THEN** the page shows all 5, the button says "WhatsApp 2 of them, one by one", and under it stands "The app does this for 3 members, so the button leaves them out." with "Add them"

#### Scenario: the button on Members when the app reminds all
- **WHEN** the app reminds all 5
- **THEN** there is no WhatsApp button, and the page says "The app does this for all of them, so there is nobody to message." with "Add them"

#### Scenario: still works: other lists on Members
- **WHEN** the desk opens "Has dues" or "Expired"
- **THEN** the button says "WhatsApp all" with the full number, as before

#### Scenario: all get it by themselves
- **WHEN** the app reminds all 5
- **THEN** the row is not there

#### Scenario: the owner wants all
- **WHEN** the owner taps "Add them"
- **THEN** all 5 are in the list and the button says "Leave them out"

#### Scenario: a birthday
- **WHEN** 3 members have a birthday and the app wishes 2 of them
- **THEN** the tile says 3 with "The app wishes 2 of them", the row says that 1 member gets no automatic wish, and the page lists 1 member

#### Scenario: the number of plans that end in 4 to 7 days
- **WHEN** the app reminds all of them, some of them, or none
- **THEN** the words under the number are "The app reminds them", "The app reminds 3 of them", or "Remind them this week"

#### Scenario: the switch is off
- **WHEN** the owner switched the automatic reminder off
- **THEN** every member is counted, as before

#### Scenario: not known
- **WHEN** the panel is offline, is the demo gym, or the server gives no answer
- **THEN** every member is counted, as before

#### Scenario: waiting for the first answer
- **WHEN** the panel is online and has no answer yet
- **THEN** the two rows of "Messages to send" are not there for that moment, and the page's WhatsApp button is grey, so that nobody sends to the wrong list

#### Scenario: a member with no app
- **WHEN** the member has no app, or the number on the list is shared and not matched
- **THEN** the member is in the list

#### Scenario: still works: other messages
- **WHEN** the desk opens "Plan ended", "Haven't seen you" or a message for all
- **THEN** the lists are as before

#### Scenario: still works: the numbers on Today
- **WHEN** Today shows "Ending in 4-7 days" and "Birthdays today"
- **THEN** the numbers and the lists behind them have every member, as before

#### Scenario: still works: the assistant's birthday idea
- **WHEN** the owner reads the birthday idea of the assistant
- **THEN** it counts as before, and gives the same number as the row on Today
