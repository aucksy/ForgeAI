# gym-messages-on-whatsapp Specification

## Purpose

How a message that a gym plans or sends in the app also reaches the members without the app, on WhatsApp.

## Requirements

### Requirement: A planned or recent message can go to members without the app
In the list "Sent in the app", the panel MUST offer to send a message on WhatsApp to the members without the app, while it waits and for 7 days after it went out.

#### Scenario: the page was reloaded
- WHEN an owner planned "Gym closed" for tomorrow in the AI Assistant, 1 member has no app, and he reloads the page
- THEN "Messages & offers" shows "1 without the app: send on WhatsApp" under that message, and the list opens with that member and the words typed in

#### Scenario: planned on the Messages page
- WHEN an owner planned a message on "Messages & offers" without the assistant and reloads the page
- THEN the same button is there

#### Scenario: the next day
- WHEN the planned message went out this morning
- THEN the button is still there

#### Scenario: an old message
- WHEN a message went out more than 7 days ago
- THEN it has no button

#### Scenario: no member without the app
- WHEN every member has the app
- THEN there is no button

#### Scenario: all members without the app
- WHEN no member has the app
- THEN the button counts every member with a full mobile number, and a number that two members share counts once

#### Scenario: a member joined or left since
- WHEN a message to everyone waits, one member joined the gym and one left
- THEN the button counts the new member and not the one who left

#### Scenario: a member got the app since
- WHEN a member got the app after a message to everyone was planned
- THEN the button does not count him, because the app shows him the message

#### Scenario: message cancelled
- WHEN the owner cancels or takes back the message
- THEN the button goes away at once

#### Scenario: already sent on WhatsApp
- WHEN the owner sent it on WhatsApp to 1 of 1 members, from the card or from this list, and reloads the page
- THEN the line says "1 of 1 done on WhatsApp. This counts only what was sent from this phone or computer."

#### Scenario: another phone does not know who is done
- WHEN the owner sent it on WhatsApp from his phone and opens the page on a computer
- THEN the line there says "0 of 1 done on WhatsApp. This counts only what was sent from this phone or computer."

#### Scenario: the same words again next week
- WHEN the owner sends a message with the words of last week's message
- THEN the new message starts at 0 done, and the old one keeps its count

#### Scenario: many personal messages in between
- WHEN the owner sends birthday wishes and plan reminders on 25 days while a message waits
- THEN the message still knows who is done

#### Scenario: cancelled, and the assistant's card is still there
- WHEN the owner cancels the message on "Messages & offers" and goes back to the AI Assistant
- THEN the card has no WhatsApp button and says that the message was cancelled or taken back

#### Scenario: members without a full mobile number
- WHEN the only members without the app have no full mobile number
- THEN there is no button, and the card promises none

#### Scenario: offline
- WHEN the internet drops while the page is open
- THEN the button works until the panel sees that the internet is gone (its next refresh, about 15 seconds); then the page says "Messages & offers needs the internet", as before

#### Scenario: the desk and the trainer
- WHEN the front desk or a trainer opens the panel
- THEN they see no list "Sent in the app" and no button

### Requirement: A message to a group goes to that group only
The panel MUST NOT offer to send a group's message to members outside the group.

#### Scenario: a group on the same browser
- WHEN the owner planned a message to a group and reloads the page
- THEN the button counts the members of that group who had no app, without those who left the gym

#### Scenario: a group member got the app since
- WHEN a member of the group got the app after the group's message was planned
- THEN the button still counts him, in the list and on the assistant's card, because the app does not show him that message

#### Scenario: a group with one app member
- WHEN only 1 member of the group has the app
- THEN the button is there for the others, as in any group

#### Scenario: the answer to the send was lost
- WHEN the group's message was saved but the internet dropped before the answer came
- THEN the message in the list has the button for that group

#### Scenario: the send was refused
- WHEN the server refuses the group's message
- THEN nothing is sent and this browser keeps no note of the group

#### Scenario: a group on another phone
- WHEN the owner opens the list on a phone or browser that did not send the group's message
- THEN there is no button, and a line says to write the message again above and pick the group

### Requirement: Nothing else on these pages changes
The other uses of these parts MUST stay as they were.

#### Scenario: still works: write and send on the Messages page
- WHEN an owner picks a ready message and sends it in the app and on WhatsApp
- THEN the steps, the words and the counts are as before

#### Scenario: still works: take back a message
- WHEN the owner taps "Take back" or "Cancel" and says yes
- THEN the message leaves every inbox, as before

#### Scenario: still works: WhatsApp list of personal messages
- WHEN the owner sends "Plan ending" one by one and closes the list halfway
- THEN it goes on where he stopped, as before

#### Scenario: still works: message language
- WHEN the owner picked Hindi and reloads the page
- THEN Hindi is still picked

#### Scenario: still works: message sent now
- WHEN the owner sends a message now from the assistant
- THEN the card says "Sent to 1 in the app. 1 member without the app is ready on WhatsApp.", as before

#### Scenario: still works: other tasks of the assistant
- WHEN the owner saves a payment, a member or a workout plan from the assistant
- THEN it saves once and takes the same credits, as before

#### Scenario: still works: WhatsApp button on the assistant's card
- WHEN some members have no app
- THEN the card has the button before and after sending, and the same count as the list, and the WhatsApp text has the bold title and the gym's name, as on the Messages page

#### Scenario: still works: praise from Training progress
- WHEN the owner sent "Well done" to one member
- THEN its line has no WhatsApp button and no line about a group

#### Scenario: still works: demo gym
- WHEN a visitor opens "Messages & offers" in the demo gym
- THEN the list loads, and messages of the past 7 days have the button

States that do not apply: signed out, unverified, paused or expired member (every member on the gym's list is counted as before); slow network (the button comes with the list).
