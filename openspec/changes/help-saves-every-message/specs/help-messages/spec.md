## ADDED Requirements

### Requirement: A real message is saved

#### Scenario: a busy gym Wi-Fi
- WHEN 21 people on one Wi-Fi each send one message on the same day
- THEN every message is saved and gets an answer

#### Scenario: a script fills the day
- WHEN 2,000 messages without a gym key came in on one day
- THEN the next caller without a gym key is stopped with the email address, and a member or an owner with a gym key can still send

#### Scenario: delete our gym
- WHEN an owner taps "Delete our gym from MettleUp" on a day when strangers are stopped
- THEN the request is saved, HQ lists it, no AI reads it, and the owner sees that it was sent

#### Scenario: a false gym key
- WHEN a caller sends a key that the gym server does not know
- THEN the caller counts as a stranger, for saving and for AI answers

#### Scenario: the gym server does not answer
- WHEN the gym server is down and nobody is over a limit
- THEN the message is saved as always; the AI answer counts as a free one

#### Scenario: the words at a stop
- WHEN a caller is stopped
- THEN the words say that the message was not sent, when to try again, and the email address

#### Scenario: the counter cannot be read
- WHEN the count of all messages cannot be read or written
- THEN the message is still saved

### Requirement: Free AI answers have an end

#### Scenario: the sixth question of a stranger
- WHEN a person without a gym key asks a sixth question on one day
- THEN the question is saved, the help pages answer, and no AI is called

#### Scenario: many made-up install ids
- WHEN one address asks 61 questions with 61 install ids and no key
- THEN the 61st gets the help pages, not the AI

#### Scenario: 300 free answers in a day
- WHEN 300 free AI answers were given on one day
- THEN the next stranger gets the help pages, and a member with a gym key still gets the AI

### Requirement: The neighbours stay

#### Scenario: still works: the retry
- WHEN the same question comes again with the same once-only id
- THEN it is saved one time, it counts one time, and the first answer comes back

#### Scenario: still works: answers the gym pays
- WHEN a member or an owner with a gym key asks
- THEN the question is taken one time from the gym, as today, and it goes back when the AI fails or the message is refused

#### Scenario: still works: team replies
- WHEN the team replies in HQ
- THEN the same phone or browser shows the reply

#### Scenario: still works: spoken message limits
- WHEN a phone sends its 21st clip of the day
- THEN it reads the words of today, and typed messages do not use up clips

#### Scenario: still works: import limit
- WHEN a day has many Help messages
- THEN an owner can still import a member list with the AI

#### Scenario: still works: crash reports
- WHEN many crash reports come in
- THEN they use up no message

#### Scenario: still works: HQ lists
- WHEN HQ opens the inbox, the delete requests and the AI use of a gym
- THEN they show the same as today
