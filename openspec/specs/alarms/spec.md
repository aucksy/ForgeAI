# alarms Specification

## Purpose

TBD - created by archiving change payment-answer-is-told. Update Purpose after archive.

## Requirements

### Requirement: The owner is told what MettleUp answered to a payment
When MettleUp confirms a payment for the gym plan, or says that it could not, each owner of that gym SHALL get one line in the bell, and a pop-up at once where alerts are on. Nobody else SHALL get it.

#### Scenario: confirmed
- WHEN HQ confirms a payment of ₹1,499
- THEN the owner's bell says "MettleUp confirmed your payment of ₹1,499 for Pro. Your plan is paid until <date>." as news, and the pop-up has the title "Your MettleUp plan payment"

#### Scenario: could not be confirmed
- WHEN HQ says that it could not confirm the payment
- THEN the owner's bell shows it under "Do now" with "See why", which opens Pay MettleUp with the reason, and it counts until the owner sends a payment again or takes it away, for 30 days at most (the bell keeps 30 days)

#### Scenario: corrected already
- WHEN HQ refuses a wrong reference and the owner sent a later payment that waits or is confirmed
- THEN no line comes for the wrong one

#### Scenario: the page is open
- WHEN MettleUp answers while Pay MettleUp is on the screen, and the owner comes back to it or taps "See why"
- THEN the page shows the answer without a reload

#### Scenario: sent again
- WHEN the owner sends the payment details again
- THEN the refused line is in History as done

#### Scenario: the desk and the trainer
- WHEN HQ answers
- THEN the desk and the trainer see no line and get no pop-up

#### Scenario: the alert cannot be made
- WHEN the alert fails
- THEN the answer of HQ is saved, and the failure is written down for HQ

#### Scenario: still works: the answer of HQ is saved
- WHEN HQ confirms or refuses a payment
- THEN the plan, the date and the status are as before

#### Scenario: still works: other alerts
- WHEN another alert comes
- THEN its title, its place in the bell and its people are as before

#### Scenario: still works: Pay MettleUp page
- WHEN the owner opens Pay MettleUp
- THEN the page shows the same steps, prices and payments as before

### Requirement: The AI Assistant says when a message goes out
When an owner confirms a message with a time, the AI Assistant SHALL say when it goes out, and SHALL NOT say that it was sent.

#### Scenario: a message for later
- WHEN the owner confirms a message for tomorrow at 8:00 am
- THEN the card says "Goes out <day>, 8:00 am to <n> in the app."

#### Scenario: members without the app
- WHEN some members of the group do not have the app
- THEN the card says that the owner sends them the WhatsApp message himself that day, and the button for it is there

#### Scenario: still works: message sent now
- WHEN the owner confirms a message without a time
- THEN the card says "Sent to <n> in the app." as before

### Requirement: A lost connection does not take an AI credit for nothing
The AI Assistant MUST finish a task that is paid already without a new credit, when the owner tries the same card again.

#### Scenario: the internet drops while it saves
- WHEN the credit is taken, the save fails, and the credit cannot be given back
- THEN the card says that the next try will not use another credit
- AND the next try saves the work and takes no credit

#### Scenario: the answer of the payment was lost
- WHEN the server took the credit but its answer did not arrive, and the owner tries again
- THEN the work is saved, and the card does not say "This was done already."

#### Scenario: still works: AI task saved once
- WHEN the owner confirms a task with good internet, or taps two times
- THEN one credit is taken and the work is saved one time, as before
