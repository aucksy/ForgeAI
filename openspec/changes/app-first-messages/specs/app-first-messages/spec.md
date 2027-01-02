# app-first-messages

## ADDED Requirements

### Requirement: Personal messages of the gym go on WhatsApp (today)
The panel SHALL offer the seven ready personal messages (fees, plan ending, plan ended, birthday, welcome, haven't seen you, years with us) on WhatsApp, one member at a time, for the owner and the front desk.

#### Scenario: the server of before
- **WHEN** the new panel runs and the new database file is not live
- **THEN** each page shows the WhatsApp buttons of before and no app button, and the lines "opened WhatsApp" stay and are still saved

### Requirement: A list goes to the app first
On each list of members with a ready message, the panel SHALL offer the app as the main way and WhatsApp as the second way.

#### Scenario: twenty-four members with dues
- **WHEN** the desk opens "Has dues" with 24 members and taps "Message all 24", 18 get messages in the app, 2 should get today's automatic reminder and 4 do not get messages in the app
- **THEN** the rows say MettleUp app 18, WhatsApp 4 and No message needed 2, the main button says "Send to 18 in the app" and the second says "WhatsApp the other 4, one by one"

#### Scenario: see who
- **WHEN** the desk taps a row of "Who gets it"
- **THEN** the names of that row show, with the reason when the app does not reach them or when they need no message; above 8 names "Show all {n}" shows the rest

#### Scenario: after the send
- **WHEN** the desk taps "Send to 18 in the app"
- **THEN** the button says "Sending…", then the page says "Sent to 18 members in the app." and WhatsApp for the others is the main button

#### Scenario: WhatsApp starts with the others
- **WHEN** the desk taps "WhatsApp the other 4, one by one"
- **THEN** the list has only the 4 who do not get it in the app; nobody of the 18 and nobody of the 2 with the automatic reminder is in it

#### Scenario: the send leaves out today's automatic reminder
- **WHEN** the desk taps "Send to 18 in the app" and 2 members of the list should get today's automatic reminder
- **THEN** the panel asks the server for the 18 only, and the 2 get nothing from this send

#### Scenario: only automatic reminders are left
- **WHEN** each member of the list should get today's automatic reminder
- **THEN** the page says "Nobody on this list needs this message now.", the open row shows "Automatic reminder today, if it is on" with its quiet button "Send to these {n} on WhatsApp", and the only button in the bar is "Done"

#### Scenario: WhatsApp to members the app reaches
- **WHEN** the desk opens the row "MettleUp app" and taps "WhatsApp these 18 instead" before the send, or "Send to these 18 on WhatsApp" after it
- **THEN** the one-by-one page has these 18; and the row "No message needed" has the same button for its members without those who paid, renewed, are gone or have a payment that is not saved

#### Scenario: a second desk an hour later
- **WHEN** Meena sent the fee message to 18 members in the app and another desk opens the same list one hour later
- **THEN** the page says "18 members already got it in the app today.", the row "MettleUp app" says "Sent today" with the 18, and the WhatsApp button names only the members who were not told

#### Scenario: more than 1,000 members
- **WHEN** 1,200 members of a list get messages in the app
- **THEN** the button says "Send to the first 1,000 in the app", and after the send the page offers the other 200

#### Scenario: nobody needs it
- **WHEN** everybody on the list paid, renewed or was told today
- **THEN** the page says "Nobody on this list needs this message now.", shows the reasons, and has no send button

#### Scenario: the small demo on this device
- **WHEN** a visitor taps "Start demo" on the first page of the panel and opens the list "Has dues"
- **THEN** the button says "WhatsApp all {n}, one by one" as before, and no page says "We could not see who has the app."

#### Scenario: nobody has the app
- **WHEN** the app reaches nobody on the list
- **THEN** the page says so and WhatsApp is the main button

#### Scenario: a member with only personal training
- **WHEN** a member with no gym plan has a personal training pack that ends on 12 January
- **THEN** the message names 12 January

#### Scenario: the page stood open over midnight
- **WHEN** the plan ended yesterday and the desk taps "Send" on the "Plan ending" page of yesterday
- **THEN** that member gets nothing, and the page shows "This message does not fit today" at the name

#### Scenario: a birthday list of yesterday
- **WHEN** the birthday list stood open over midnight and the desk taps "Send"
- **THEN** nobody gets a birthday wish one day late, and the reason is "This message does not fit today"; the same for "years with us"

#### Scenario: birthdays and expired members
- **WHEN** the desk opens the birthday list or the list "Expired"
- **THEN** the same page opens with the birthday wish or "Plan ended"

### Requirement: "Gets it in the app" is true
The server SHALL count a member as reached only when a pop-up can arrive on that member's phone.

#### Scenario: no app, or left the gym in the app
- **WHEN** a list member has no app entry at this gym, or left the gym in the app
- **THEN** the page shows them in the row "WhatsApp" with "No MettleUp app"

#### Scenario: a number that was not verified
- **WHEN** an app member typed this member's number but did not verify it
- **THEN** nothing goes to that app, and the list member counts as "No MettleUp app"

#### Scenario: one number for two people
- **WHEN** two list members share a number and the app entry is not surely one of them
- **THEN** neither gets the message in the app

#### Scenario: a member with an unsure shared number
- **WHEN** a father and a son share a number and only the father's entry in the app is sure
- **THEN** only the father can get a message in the app, and the son counts as "No MettleUp app"

#### Scenario: an archived member with dues
- **WHEN** "Has dues" holds an archived member
- **THEN** they stand in the row "WhatsApp" with "Archived member", and WhatsApp is there for them

#### Scenario: pop-ups off, or an iPhone
- **WHEN** the member switched off "Messages from my gym", or uses an iPhone before iPhone pop-ups open
- **THEN** they stand in the row "WhatsApp" with "Notifications are off, or it is an iPhone"

#### Scenario: pop-ups switched off after the last opening of the app
- **WHEN** the member switched pop-ups off in the phone's settings and did not open the app after that
- **THEN** the message is in the inbox without a ring, they count as "in the app" for 7 days at most, and the result of the send says only "Sent to {n} members in the app.", never that a phone rang (a known limit: in these days the preview "{name} sees this on the locked phone" is not true for this member, because the panel learns it only when the app opens again)

#### Scenario: the app was not opened for 7 days
- **WHEN** the gym's server did not hear from the app for more than 7 days
- **THEN** they stand in the row "WhatsApp" with "App not opened for 7 days"

#### Scenario: a second phone
- **WHEN** the member has two phones in this gym with pop-ups on
- **THEN** both show the message, and the member counts once

#### Scenario: something changed between the look and the send
- **WHEN** a member pays, leaves or switches pop-ups off after the page opened and before the tap
- **THEN** they get nothing, the page says "{name} did not get it. See the reason below.", and the member stands in the row that fits now

### Requirement: Nobody is told twice
One member SHALL get at most one message of a kind on an India day, and no second one beside today's automatic reminder.

#### Scenario: the automatic reminder of this morning
- **WHEN** a member's plan ends in 3 days, the gym's reminder is set for 3 days, and the app was seen in the past 7 days
- **THEN** the member is left out of the app send for "Plan ending" and stands under "No message needed" with "Automatic reminder today, if it is on"

#### Scenario: an automatic fee reminder
- **WHEN** the pay-by day was 3 days ago, the gym's fee reminder is set for 3 days after, and the app was seen in the past 7 days
- **THEN** the member is left out in the same way

#### Scenario: two automatic reminders on one day
- **WHEN** a member has their birthday on the day of their fee reminder
- **THEN** the phone shows only the birthday wish, so a fee message of the desk goes to them, and a birthday wish of the desk does not

#### Scenario: the reminder settings were not read
- **WHEN** the panel can not read today's automatic reminders
- **THEN** no app button shows, the page says "We could not read today’s automatic reminders, so some members may get this two times.", and "Try again" and WhatsApp are there

#### Scenario: gym pop-ups off, reminders on
- **WHEN** a member switched "Messages from my gym" off and "Reminders from my gym" is on, and today's automatic reminder is of this kind
- **THEN** they stand in the row "WhatsApp", and the one-by-one page says "Their MettleUp app sends them this too, if its notifications are on." before the tap

#### Scenario: told an hour ago by somebody else
- **WHEN** another person at the desk sent the fee message to this member on this day
- **THEN** the member gets no second one, with the reason "Told in the app today", also when they use a new phone since

#### Scenario: a double tap
- **WHEN** the desk taps the send button two times
- **THEN** one message exists

#### Scenario: the answer is lost
- **WHEN** the internet drops after the tap and the desk taps "Try again"
- **THEN** the page shows the result of the first send, and nobody gets it twice

#### Scenario: two desks at the same moment
- **WHEN** two people send the same kind to the same list at the same moment
- **THEN** each member gets it once, and the second person reads that they were told already

#### Scenario: the page was closed during the send
- **WHEN** the browser closes before the answer
- **THEN** after the next opening the members have the line "Told in the app" if the send went out

### Requirement: A fee message keeps the amount off the locked phone
The pop-up of a fee message SHALL never hold an amount.

#### Scenario: the locked phone
- **WHEN** a fee message arrives
- **THEN** the phone shows the gym's name and "Your gym fee is due", also from the phone's own 15-minute look

#### Scenario: inside the app
- **WHEN** the member taps the pop-up
- **THEN** the inbox shows the amount, where to pay, and the gym's UPI ID when it has one

#### Scenario: the amount changed after the page opened
- **WHEN** the member pays a part at the other desk before the tap on "Send"
- **THEN** the message holds the amount that is due at the moment of the send

#### Scenario: money that is not due yet
- **WHEN** the member owes ₹1,500 now and has a booked plan of ₹3,000 that starts next month
- **THEN** the message says ₹1,500, the same number as the list in the panel

#### Scenario: paid online, no receipt yet
- **WHEN** the member paid all online and the receipt is not made yet
- **THEN** no fee message goes out, with the reason "No fee is due"

#### Scenario: the desk agreed a later day
- **WHEN** a member on "Has dues" may pay until 15 January and today is 10 January
- **THEN** the list send leaves them out with the reason "Pays by 15 Jan", and a single message to them says "please pay ₹1,500 of your fees by 15 Jan"

#### Scenario: the message of somebody who paid since
- **WHEN** the member paid after the fee message, or the gym cancelled the plan, and the member opens the inbox
- **THEN** it says "No fee is due now. Thank you." and no old amount

#### Scenario: a part was paid, or a new plan started
- **WHEN** the member paid ₹1,500 of January, and has ₹1,500 of a plan of February open, and opens the message of January
- **THEN** it says "This message is out of date. Ask at the front desk what is due now.", it is not new any more, and the old amount never comes back

#### Scenario: the gym changed its UPI ID
- **WHEN** the gym changed its UPI ID after the fee message and the amount is the same
- **THEN** the message says "This message is out of date. Ask at the front desk what is due now.", and the old UPI ID shows nowhere

#### Scenario: one plan is due now and one later
- **WHEN** ₹1,500 is due now and ₹2,000 is agreed for 20 January
- **THEN** the message asks for ₹1,500

#### Scenario: the desk set "remind later"
- **WHEN** the desk tapped "remind later" until 12 January for a member whose fee is due now
- **THEN** a list leaves them out with "You set a reminder for 12 Jan", a single message asks for the fee as due, and no message says that the member agreed to pay on 12 January

#### Scenario: "remind later" on one of two plans
- **WHEN** two plans of a member are due now and only one has "remind later" until 12 January
- **THEN** a list sends the message, with all that is due now

#### Scenario: a phone that was off
- **WHEN** the phone gets internet more than 24 hours after the send, or more than 6 hours after the send when the member paid in the meantime
- **THEN** no pop-up comes, and the message is in the inbox

#### Scenario: a phone that was off for less than 6 hours
- **WHEN** the phone gets internet less than 6 hours after the send, and the member paid in the meantime
- **THEN** the pop-up "Your gym fee is due" can still come, without an amount, and the message in the app says "No fee is due now. Thank you." (a known limit, its repair stands in row F693)

#### Scenario: the member paid
- **WHEN** the member has nothing open any more
- **THEN** no fee message goes out, with the reason "No fee is due"

#### Scenario: a payment waits on this device
- **WHEN** a payment of the member was taken with no internet on this device, and the server refused it later, so it is not saved (R-1183)
- **THEN** no message about fees or the plan goes out to them, with the reason "Payment not saved yet"

#### Scenario: old words go away
- **WHEN** 90 days passed since the send, the owner took it back, the person was deleted from the list, the member left the gym in the app, or a member under 18 deleted the shared data
- **THEN** the server keeps no amount, no own words and no link to the person, also for a gym on hold, the message is gone from the member's inbox, and "Seen by x of y" stays right

### Requirement: A gym is warned, not stopped
These messages SHALL have no daily limit that a normal gym can meet. The panel SHALL warn before the send when members already got 2 or more messages of this gym on that India day, and the warning SHALL never stop the send.

#### Scenario: a list of twenty-four
- **WHEN** the desk sends to 24 members
- **THEN** the owner's 10 messages of the day and the personal places of 0198 stay as they were

#### Scenario: the eleventh list of the day
- **WHEN** the gym sent 10 lists on this day and the desk sends one more
- **THEN** it goes out and rings

#### Scenario: the owner still has a place
- **WHEN** the front desk sent 11 lists on this day and the owner sends "Gym closed"
- **THEN** it goes out and rings

#### Scenario: the fifth message of the day
- **WHEN** a fee list goes out after 4 messages of the owner
- **THEN** it still rings

#### Scenario: a third single message to one member
- **WHEN** a member got 2 personal messages on this day and the desk sends them their fee message
- **THEN** it goes out and rings, the page warned before the tap, and the owner's 2 personal messages a day for this member stay as they were

#### Scenario: the warning
- **WHEN** 18 members of a list get it in the app, and 5 of them already got 2 or more messages of this gym on this day
- **THEN** a yellow card says "5 of these members already got 2 or more messages from your gym today." with "Members who get many messages start to ignore them.", and "Send to 18 in the app" is still the main button

#### Scenario: one message is no reason to warn
- **WHEN** each member of the list got 1 message of this gym on this day
- **THEN** no warning shows

#### Scenario: what the warning counts
- **WHEN** a member with two phones got "Gym closed" (to everyone) and a message to a group on this day, a third message was taken back, one is timed for the evening, and one is from yesterday
- **THEN** the member counts with 2

#### Scenario: the warning never stops a send
- **WHEN** the warning shows and the desk taps "Send to 18 in the app" one time
- **THEN** all 18 get the message, with no question between

#### Scenario: the warning on the page of one member
- **WHEN** the desk taps "Message" on a member who got 2 messages of this gym on this day
- **THEN** the yellow card says "{name} already got 2 or more messages from your gym today.", and "Send in the app" works

#### Scenario: the safety stop
- **WHEN** the gym sent 300 of these messages on this day, lists and single ones together, and the desk opens a list or the page of one member
- **THEN** the page says so, no app button shows, WhatsApp is the main button, also for the members the app would reach, and the server refuses a send from a page that was open before

#### Scenario: still works: the owner's own personal messages
- **WHEN** the desk sent 3 single fee messages to a member and the owner sends this member a personal message from Messages & offers
- **THEN** it goes out as before, with the rule of 2 a day for a member and 50 for a gym counted without the messages of this plan

### Requirement: One member gets the same order
On each page with a message button for one member, the panel SHALL open the way that reaches them.

#### Scenario: a member with the app
- **WHEN** the desk taps "Message" on a member the app reaches
- **THEN** the tabs "MettleUp app" and "WhatsApp" show, the first is open, and the button says "Send in the app"

#### Scenario: a member without the app
- **WHEN** the app does not reach them
- **THEN** the same page opens with the WhatsApp message, without the tabs, with one line that says why

#### Scenario: a changed text
- **WHEN** the desk changes the words for one member
- **THEN** the member reads the changed words in the app, and the title stays the fixed one

#### Scenario: a member who may not need it
- **WHEN** the member paid already, renewed, or should get today's automatic reminder
- **THEN** a yellow note says "{name} may not need this message." with the reason and "You can still send it on WhatsApp.", and the WhatsApp button works

#### Scenario: words that are too long for the app
- **WHEN** the desk types 412 letters in the app message
- **THEN** the button is off and the page says "This is too long for the app. Take out 12 letters, or send it on WhatsApp."

#### Scenario: the server is slow
- **WHEN** the server does not answer for 2 seconds after the page of one member opened
- **THEN** the WhatsApp message shows and can be sent, a line says "Looking for {name} in the app…", and a later answer takes the line away, adds the tabs and changes nothing else

#### Scenario: another kind of message
- **WHEN** the desk picks another kind on the page of one member and the server did not answer yet
- **THEN** the page never shows the words of the kind before, and the button is off until the answer

#### Scenario: no mobile number
- **WHEN** the member has no full mobile number and no app
- **THEN** the page says that the number is not complete and where to repair it, as before

#### Scenario: own words to a list
- **WHEN** a call gives own words for 2 or more people
- **THEN** the server refuses it and nothing goes out

### Requirement: The team sees who was told
The panel SHALL show on each member, for 3 days, that they were told in the app, with the message, the time and the sender.

#### Scenario: the other person at the desk
- **WHEN** Meena sent "Fees reminder" in the app and another desk opens the list
- **THEN** each member has the line "Meena told them in the app: “Fees reminder”" with the time, when the page opens or after 5 minutes at most when it was open

#### Scenario: Messages & offers goes on where it stopped
- **WHEN** the owner sends a personal message to 18 of 24 members with "Message all 24" and then opens "WhatsApp one by one"
- **THEN** the list starts at the first member who got nothing, and the 18 are done

#### Scenario: both ways
- **WHEN** a member was told in the app and later somebody opened WhatsApp for them
- **THEN** the newer line shows

#### Scenario: the owner's list
- **WHEN** the owner opens "Sent in the app"
- **THEN** the send is one line with the kind, the number of members, "Seen by x of y" and who sent it, and it can be taken back

### Requirement: Only the right people send
Only the owner and the front desk of the gym SHALL send these messages.

#### Scenario: a trainer
- **WHEN** a trainer's key calls the look or the send
- **THEN** the server refuses it, and the panel shows the WhatsApp page of before: no app button and no fault line

#### Scenario: a gym on hold
- **WHEN** MettleUp put the gym on hold
- **THEN** the send is refused with the words of other refused saves

#### Scenario: another gym
- **WHEN** the list holds a person of another gym
- **THEN** that person is "gone", and nothing goes to them

#### Scenario: no internet
- **WHEN** the panel is offline
- **THEN** the button says that it needs the internet, as the WhatsApp list does today

#### Scenario: the look failed
- **WHEN** the server does not answer the question who has the app
- **THEN** the page offers "Try again", which asks the server again, and the WhatsApp button

#### Scenario: WhatsApp after a failed look leaves out today's automatic reminder
- **WHEN** the server does not answer, 11 members are on the list and 2 of them should get today's automatic reminder
- **THEN** the button says "WhatsApp these 9, one by one", the page says "2 members are left out. Reason: Automatic reminder today, if it is on.", and the 2 are not in the one-by-one page

#### Scenario: the demo gym
- **WHEN** a visitor sends a list in the demo gym
- **THEN** the same page shows made-up numbers and the same result, and nothing leaves the browser

### Requirement: Nothing else changes
Other messages, pop-ups and lists SHALL stay as they were.

#### Scenario: still works: the calm rule of other messages
- **WHEN** a gym sent one fee list and two messages to everyone
- **THEN** the next message to everyone is quiet, and the page says so; with one message to everyone it still rings, and the page does not say that it is quiet

#### Scenario: still works: messages to everyone
- **WHEN** the owner sends "Gym closed"
- **THEN** the words, the count and the pop-up are as before

#### Scenario: still works: the member's inbox
- **WHEN** a member with any app version opens the inbox
- **THEN** old messages are as before, and the new ones show with the same shape

#### Scenario: still works: pop-ups
- **WHEN** an offer, a trainer's reply or a prize goes out
- **THEN** it arrives as before

#### Scenario: still works: WhatsApp one by one
- **WHEN** the desk works through a WhatsApp list
- **THEN** each member has one WhatsApp button, then "Next", "Back", "Skip" and "Open WhatsApp again", and the line "opened WhatsApp" is written as before

#### Scenario: the one-by-one page says what the panel knows
- **WHEN** the desk taps "Send on WhatsApp" on the one-by-one page
- **THEN** the page says "WhatsApp opened" and "1 opened so far", and the word "sent" stands nowhere on it

#### Scenario: still works: archive and restore a member
- **WHEN** the desk opens a member's page and taps "Archive member" at its end
- **THEN** the member is archived with the same words as before, and "Restore member" stands at the top and works

#### Scenario: still works: call a member
- **WHEN** the desk taps "Call" on a member's page
- **THEN** the phone opens the same number as the tap on the number did before, and the number still stands on the page

#### Scenario: still works: check-in, card, photo and app link on the member page
- **WHEN** the desk uses "Check in", "Member card", "Take photo" or "Share app link"
- **THEN** each does the same as before, also for a pass member and with no internet

#### Scenario: still works: personal messages one by one in Messages & offers
- **WHEN** the owner picks a personal message and taps "WhatsApp one by one (3)"
- **THEN** the list opens, and goes on where it stopped, as before

#### Scenario: still works: group messages on WhatsApp
- **WHEN** the owner sends a group message from Messages & offers or the AI Assistant
- **THEN** the steps and counts are as before

#### Scenario: still works: who opened WhatsApp
- **WHEN** somebody opened WhatsApp for a member
- **THEN** the line shows for 3 days as before

#### Scenario: still works: the app sends this too
- **WHEN** the desk opens WhatsApp for a member with a coming automatic reminder
- **THEN** the line about the app's own reminder shows as before

#### Scenario: still works: no fee message while a payment waits
- **WHEN** a payment waits on this device
- **THEN** the member stands under "No message needed" with "Payment not saved yet", and a one-by-one list that is open already, or a server of before, shows "Open their page" as before

#### Scenario: still works: the nightly clean-up
- **WHEN** the nightly job runs
- **THEN** each table has a rule and the other tables are cleaned as before

#### Scenario: still works: help names the real buttons
- **WHEN** an owner opens a help article about messages
- **THEN** each button it names stands on the page

States that do not apply: signed out (the panel needs a sign-in); request pending and paused plan (the lists decide who is in them, as today); app killed mid-step on the member's phone (the pop-up comes from Google, the inbox from the server).
