# gym-message-limits Specification

## Purpose

Which messages count in the daily limits of a gym, and which do not.

## Requirements

### Requirement: Praise and prizes take no place of the gym's messages to everyone
The server MUST NOT count the first 2 personal messages of a day to one member (the first 50 of a gym), or the message to a challenge winner, in the gym's 10 messages of an India day or in the rule "no pop-up from the 3rd". Both MUST show a pop-up.

#### Scenario: the gym is closed after ten times "Well done"
- WHEN an owner sent "Well done" to 10 members and then sends "The gym is closed today" to everyone
- THEN the message goes, and members get a pop-up

#### Scenario: praise after the gym's ten messages
- WHEN a gym sent its 10 messages to everyone and the owner taps "Send: Well done"
- THEN the message goes, and that member gets a pop-up

#### Scenario: the third and fourth challenge winner
- WHEN a gym sent 2 messages to everyone and the owner gives 4 winners their free days
- THEN each of the 4 winners gets one message with a pop-up, and the gym can still send 8 messages to everyone

### Requirement: Further personal messages are ordinary messages
When the free places are used up, the server MUST treat a personal message as an ordinary message of the gym's 10, with the same words as before, and MUST NOT refuse anything that it did not refuse before.

#### Scenario: a third personal message to one member
- WHEN the owner already sent this member 2 personal messages on this India day, also when one was taken back
- THEN the third goes and takes one of the 10 places; when the 10 are used up, the owner reads the words that he reads today

#### Scenario: the fifty-first personal message of a gym
- WHEN a gym sent 50 personal messages on this India day
- THEN the next one goes and takes one of the 10 places

#### Scenario: the next day
- WHEN the clock in India passes midnight
- THEN the free places are there again

#### Scenario: a member who left the gym
- WHEN the owner taps "Send: Well done" for a member who left, also after the gym's 10 messages
- THEN nothing is sent, and the owner reads that this member is not on the MettleUp app any more

### Requirement: The panel says what the server does
The panel MUST show the same rule as the server that answers it.

#### Scenario: the panel is new and the server is old
- WHEN the panel is live and the database step is not
- THEN the Messages page keeps the old check and the old line about the pop-up

#### Scenario: the list of sent messages
- WHEN the owner opens the list of sent messages
- THEN praise says "To one member", a prize says "Challenge prize", and a timed message stays in the list however many of them were sent

### Requirement: Nothing else about the limits changes
Every other gym message MUST keep the limits and the pop-up rule it had.

#### Scenario: still works: messages to all members
- WHEN a gym sends messages to everyone
- THEN the 3rd to the 10th come without a pop-up and the 11th is refused

#### Scenario: still works: offers, timed and group messages
- WHEN an owner sends an offer, a timed message, a message to a group, or a reminder to one member
- THEN it counts in the 10, and a second offer on that day is refused

#### Scenario: still works: giving challenge prizes
- WHEN the owner taps "Give" twice for one winner
- THEN the free days are added once and one message goes

#### Scenario: still works: the same send tried again
- WHEN the answer to "Send: Well done" is lost and the owner taps again
- THEN one message exists and it used one place

#### Scenario: still works: the member's inbox and notification switches
- WHEN a member on any app version opens the inbox, or switched off messages from the gym
- THEN the inbox has the same shape as before, and the switch works as before

States that do not apply: offline or a killed member app (the server sends, the inbox shows it later as before); second phone (the sender already reaches each phone); unverified member (gym messages never needed it).
