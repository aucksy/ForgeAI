# help-replies-panel (delta: replies-reach-the-person)

States that do not apply: member states (paused, plan expired, unverified), because only the gym panel changes.

## ADDED Requirements

### Requirement: Questions follow the person
The gym panel SHALL show a signed-in person their own questions to MettleUp and our replies, for this gym, on every device where they sign in.

#### Scenario: second device
- WHEN an owner asked on the desk computer and signs in on a phone
- THEN "Your questions" on the phone shows the question, the quick answer and our reply

#### Scenario: sign out and in again
- WHEN a person asks, signs out and signs in again on the same computer
- THEN the list is empty for the next person in between, and complete again for the person who asked

#### Scenario: questions from before the update
- WHEN a browser holds questions that were asked before this change
- THEN after the first opening of the panel they belong to the person who is signed in there, and they show on the second device too

#### Scenario: another person of the gym
- WHEN a staff member and the owner of one gym both ask
- THEN each sees only their own questions, also when they use the same computer one after the other

#### Scenario: another gym or branch
- WHEN one owner has two branches and asks in one
- THEN the question shows in that branch only

#### Scenario: a stranger asks for the list
- WHEN a request has no sign-in key, an ended key, or somebody else's old number without the question's secret
- THEN no question comes back and no question changes its owner

#### Scenario: a question on its way
- WHEN the list is read while a question still waits for its answer
- THEN the question stays on the screen one time and gets its answer

#### Scenario: the server does not answer
- WHEN the gym server or our web server does not answer
- THEN the list that this browser has stays on the screen, and the next look tries again

#### Scenario: person signs out while the list is read
- WHEN the answer comes after "Sign out"
- THEN nothing is written into the browser

#### Scenario: a list costs nothing
- WHEN the list is read on any device
- THEN no AI is asked and no AI credit is used

#### Scenario: a question sent while the list is read
- WHEN a person sends a question in the moment when the list is read for the first time after the update
- THEN the question stays on the screen, belongs to the person after the next look, and its reply arrives

#### Scenario: the answer was lost and the person taps "Send" again
- WHEN the internet stops after a question was saved, and the person sends the same words again
- THEN HQ has the question one time, and the AI was asked one time

#### Scenario: a staff member's number goes to another person
- WHEN the phone number of a staff record changes
- THEN the new number's sign-in does not show the old questions

#### Scenario: two replies to one question
- WHEN HQ sends a second reply to the same question
- THEN the Help page shows both replies, oldest first

### Requirement: The person is told of our reply
The bell in the gym panel SHALL tell the person who asked that the MettleUp team replied.

#### Scenario: reply while the panel is open
- WHEN HQ sends a reply and the panel of the person stays open
- THEN at most 15 minutes later the bell shows a dot, and the bell has the line "The MettleUp team replied to your question" with the button "Read the reply"

#### Scenario: reply while gym alerts wait
- WHEN the bell shows a number of open gym jobs and a reply comes
- THEN the number stays the same and the dot shows beside it

#### Scenario: read before, signed out, signed in again
- WHEN a person read a reply at the desk, signed out and signed in again there
- THEN the reply is not "New" and the bell is quiet

#### Scenario: read the reply
- WHEN the person taps "Read the reply"
- THEN "Help and feedback" opens at that reply, without a scroll by hand; the reply has the tag "New", and the dot and the bell line are gone after it

#### Scenario: the reply is not on the screen
- WHEN a reply comes while "Help and feedback" is open and its place on the page is not on the screen
- THEN the bell keeps its dot and its line until the first line of that reply was on the screen

#### Scenario: more questions than the list holds
- WHEN one person asked more than 30 questions on two devices
- THEN each device shows the newest 30, and a question with an unread reply always stays

#### Scenario: only the bell was opened
- WHEN the person opens the bell and does not open the reply
- THEN the line stays until the reply is read

#### Scenario: old replies on a new device
- WHEN a person signs in on a new device and has a reply that is older than 14 days
- THEN the reply shows on the Help page, and the bell stays quiet

#### Scenario: gym without sign-in, or the demo gym
- WHEN there is no sign-in
- THEN the list works as today and the bell has no line of this kind

### Requirement: HQ sees which gym asks
A question from the gym panel SHALL carry the gym's code.

#### Scenario: question from a signed-in gym
- WHEN an owner asks from the gym panel
- THEN HQ shows the gym's code on the question

## Still works

#### Scenario: still works: a member's phone gets its replies
- WHEN a member asks in the app and HQ replies
- THEN the phone shows the reply and can rate the answer, as before

#### Scenario: still works: the bell's number is the gym's number
- WHEN gym alerts wait and a reply came
- THEN the number counts only the gym's alerts

#### Scenario: still works: "Delete our gym" arrives in HQ
- WHEN an owner sends the delete request
- THEN HQ gets it, and only this owner sees it under "Your questions"

#### Scenario: still works: the next person at a shared computer sees nothing
- WHEN a person signs out
- THEN the browser holds no question, no secret and no number of that person

#### Scenario: still works: AI matching of an import
- WHEN an owner, a staff member or a demo gym starts an import
- THEN each is known as before
