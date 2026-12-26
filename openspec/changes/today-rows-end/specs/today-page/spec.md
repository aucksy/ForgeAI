# today-page

## ADDED Requirements

### Requirement: A join request can be moved to a later day or declined on Today
A row of "Joined online" that waits for the desk SHALL offer "Make member", "Call later" and "Decline".

#### Scenario: Call later takes the row away until that day
- **WHEN** the desk taps "Call later" on a join request and picks a later day
- **THEN** the row leaves Today, a bar says when it is back and offers "Undo", and the person stands in Enquiries under "Later"

#### Scenario: Undo brings the row back
- **WHEN** the desk taps "Undo" in that bar
- **THEN** the row is on Today again

#### Scenario: The day comes
- **WHEN** the picked day is today
- **THEN** the row is on Today and "Needs you" counts the request

#### Scenario: Decline from the row
- **WHEN** the desk taps "Decline" on the row
- **THEN** the same question as in Enquiries opens, with the reason, the money and the kind WhatsApp message

#### Scenario: Money came in for a request with a later day
- **WHEN** an online payment for that request is paid, or the person says that it is paid
- **THEN** the row is on Today with "Approve", whatever day was picked

#### Scenario: The online payments cannot be read
- **WHEN** the panel cannot read the online payments of the join page
- **THEN** requests with a later day show too, and "Call later" and "Decline" say that the payment could not be checked and open nothing

#### Scenario: Another desk answered it meanwhile
- **WHEN** the desk saves a later day for a request that another desk just answered
- **THEN** nothing is saved and the box says that another desk already approved or declined it

#### Scenario: A free trial that still runs
- **WHEN** the person is on a free trial that has not ended
- **THEN** the row stays on Today and has no "Call later" and no "Decline"

#### Scenario: No internet
- **WHEN** the device has no internet
- **THEN** "Call later" and "Decline" are off, as "Make member" is

### Requirement: Needs you names the people to call today
"Needs you" SHALL show one line with the number of open enquiries whose call-back day is today or past.

#### Scenario: Two people to call
- **WHEN** one enquiry is due today and one is late
- **THEN** the line says "2 people to call today", and a tap opens Enquiries on "Follow up today"

#### Scenario: Requests that have their own line
- **WHEN** a join request or a request to be added is due today
- **THEN** it is not counted in this line

#### Scenario: A person with no number
- **WHEN** a visitor of the web page chat left no number
- **THEN** the person is not counted in this line

#### Scenario: Nobody to call
- **WHEN** no enquiry is due
- **THEN** there is no such line

### Requirement: Messages to send counts only the people who are left
"Messages to send" SHALL leave out members for whom somebody opened WhatsApp about the same thing in the last 3 days.

#### Scenario: Some are left
- **WHEN** 3 plans end in the next 7 days and WhatsApp was opened for 1 of them with the plan ending message
- **THEN** the line says "2 more members to remind before their plan ends"

#### Scenario: Nobody is left
- **WHEN** WhatsApp was opened for all of them
- **THEN** the line is away, and it is back after 3 days for a plan that still ends

#### Scenario: Only members without a number are left
- **WHEN** WhatsApp was opened for all who have a full mobile number
- **THEN** the line is away

#### Scenario: A message about another thing
- **WHEN** the newest note of a member is about fees, an empty chat, or a notice to the whole gym
- **THEN** the member is still counted

### Requirement: People already written to go to the end of the list
"Talk to these members" and "Losing the habit" SHALL show people with a WhatsApp note of the last 3 days after all the others.

#### Scenario: Yesterday's person stands last
- **WHEN** the desk opens Today and somebody opened WhatsApp for the first member yesterday
- **THEN** that member stands after the others, with the note under the name

#### Scenario: No row moves under the finger
- **WHEN** the desk taps "Message" on a row
- **THEN** the note shows and all rows stay in their place; the order changes only when Today is opened again, or when nobody touched the page for 1 minute

#### Scenario: Notes that come late
- **WHEN** the notes are read after the desk touched the page
- **THEN** no row moves

### Requirement: The neighbours stay the same

#### Scenario: still works: an alert opens its request
- **WHEN** the desk taps "See request" for a join request that has a later day
- **THEN** the row is drawn and its form opens; after "Call later" on it the row goes away

#### Scenario: still works: the number on the bell and the sound
- **WHEN** an enquiry becomes due
- **THEN** the number on the bell, the badge on Today and the tab title do not change, and nothing rings

#### Scenario: still works: the follow-up day in Enquiries
- **WHEN** the desk taps "Follow-up date" in Enquiries
- **THEN** the box has the same words and saves the same way as today

#### Scenario: still works: the automatic birthday wish
- **WHEN** the automatic wish is on
- **THEN** members who get it are not counted

#### Scenario: still works: the demo gym
- **WHEN** a person looks at the demo gym
- **THEN** "Messages to send" and the lists are as today
