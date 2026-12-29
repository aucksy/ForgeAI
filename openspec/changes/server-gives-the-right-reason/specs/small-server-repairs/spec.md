## ADDED Requirements

### Requirement: A short fault of our server says "try again"
When our small database does not answer, the server SHALL say that something went wrong on our side and that a new try helps. Only a part that was never set up SHALL be "not switched on yet".

#### Scenario: the owner asks the AI Assistant
- WHEN the count of the questions cannot be read or written
- THEN the owner reads "Something went wrong on our side. Please try again in a minute."
- AND the question is back in the box, the assistant stays on the screen, and no AI is asked

#### Scenario: a person speaks
- WHEN the same fault comes with a spoken clip of an owner or a member
- THEN the words also say to type the message, and no voice service is asked

#### Scenario: still works: the assistant is really off
- WHEN no AI key is set, or the table was never made
- THEN the answer is "off" and the panel hides the assistant, as before

#### Scenario: the desk closes a payment link while our small database is away
- WHEN a member paid at the desk, and the server cannot read its payment tables for a moment
- THEN the server answers 503 TRY_AGAIN, and the panel keeps the note and closes the link later

#### Scenario: still works: online payments were never set up
- WHEN the payment tables do not exist
- THEN the answer is NOT_READY, and the panel forgets the note, as before

### Requirement: A limit of everybody together does not blame one person
The server SHALL say "you" only when this person or gym is at the own limit.

#### Scenario: the speaking time of all gyms, or the clips of all members, are used up
- WHEN this gym or member still has own time or clips left
- THEN the words are "Speaking is resting for today." with the way to type

#### Scenario: many people speak on one Wi-Fi
- WHEN 60 clips came from one internet address in a day, and this member spoke for the first time
- THEN the words name the internet connection, not the member

#### Scenario: HQ set the speaking time of a gym to 0
- WHEN the owner speaks
- THEN the words are "Speaking is off for your gym. Type your request.", and the assistant stays on the screen

#### Scenario: the demo form is full
- WHEN 300 requests came in 24 hours, and this address sent fewer than 5
- THEN the website says "This form is full for today. Please write to contact@mettleup.fit, or try again tomorrow.", in Hindi on the Hindi page
- AND the number stays in the box

#### Scenario: still works: the own limit
- WHEN this address sent 5 requests, or this gym spoke for 10 minutes
- THEN the words are as before

### Requirement: The limits of sign-in codes, orders and friends have a test at their edge
A database test SHALL fill each limit and try one more.

#### Scenario: a sign-in code
- WHEN a team member's code is used a second time, is 30 minutes old, or a newer one was made
- THEN the server answers WRONG_CODE and makes no sign-in

#### Scenario: one more than the limit
- WHEN a gym asks for the 21st code in an hour, a member places the 16th order in an hour, or a gym gets the 31st friend in a day
- THEN the server answers TOO_MANY and keeps nothing of it
