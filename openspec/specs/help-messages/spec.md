# help-messages Specification

## Purpose

Which messages to Help and feedback are saved and answered, also on a busy day.

## Requirements

### Requirement: A real message is saved

#### Scenario: a busy gym Wi-Fi
- WHEN 21 people on one Wi-Fi each send one message on the same day
- THEN every message is saved and gets an answer

#### Scenario: a busy day
- WHEN 800 messages came in on one day
- THEN a person at an address with fewer than 3 messages that day can still send, and an address with 3 or more is stopped

#### Scenario: the day is full
- WHEN 1,000 messages came in on one day
- THEN the next message is stopped, and the words say that we got too many, when to try again, and the email address

#### Scenario: one address sends too many
- WHEN one address sent 100 messages on one day
- THEN the next one is stopped with the words "too many came from here today", nothing is written, and another address can still send

#### Scenario: delete our gym
- WHEN an owner taps "Delete our gym from MettleUp" on a day when messages are stopped
- THEN the request is saved, HQ lists it, no AI reads it, and the owner sees that it was sent

### Requirement: Free AI answers have an end

#### Scenario: the sixth question of a stranger
- WHEN a person without a gym key got 5 AI answers on one day and asks again
- THEN the question is saved, the help pages answer, and no AI is called

#### Scenario: many made-up install ids
- WHEN one address got 60 AI answers with 60 install ids and no key, and asks again
- THEN the help pages answer, and no AI is called

#### Scenario: 300 AI answers in a day
- WHEN 300 AI answers were given on one day
- THEN the next stranger gets the help pages, and a member with a gym key still gets the AI

#### Scenario: a false gym key
- WHEN a caller sends a key that the gym server does not know
- THEN the caller counts as a stranger for AI answers

#### Scenario: the count cannot be read
- WHEN the counts of AI answers cannot be read
- THEN the message is saved and the help pages answer

### Requirement: The neighbours stay

#### Scenario: still works: the retry
- WHEN the same question comes again with the same once-only id, also when the address is at its limit now
- THEN it is saved one time and the first answer comes back

#### Scenario: still works: answers the gym pays
- WHEN a member or an owner with a gym key asks
- THEN the question is taken one time from the gym, as today, and it goes back when the AI fails

#### Scenario: still works: team replies
- WHEN the team replies in HQ
- THEN the same phone or browser shows the reply

#### Scenario: still works: crash reports
- WHEN many crash reports come in
- THEN they use up no message

#### Scenario: still works: HQ lists
- WHEN HQ opens the inbox and the delete requests
- THEN they show the same as today
