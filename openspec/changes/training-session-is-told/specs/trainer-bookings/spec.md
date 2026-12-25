## ADDED Requirements

### Requirement: The member can be told of a personal-training session
After the desk books or cancels a session that has not started, the panel SHALL offer a ready WhatsApp message to the member, and SHALL send nothing by itself.

#### Scenario: a session is booked
- **WHEN** the desk books a session for a member with a full mobile number
- **THEN** "Session booked" shows the booking and a message with the trainer, the day, and the time from and to
- **AND** "Send on WhatsApp" opens a chat with this member with the words typed

#### Scenario: a session is cancelled before it starts
- **WHEN** the desk cancels it
- **THEN** "Session cancelled" shows a message that says it is cancelled and how to pick another time

#### Scenario: the gym writes in Hindi, or in both languages
- **WHEN** the language of messages is Hindi, or Both
- **THEN** the message is in Hindi, or in English and then Hindi, signed once

#### Scenario: a booking that was made before
- **WHEN** the desk opens a booking that has not started and taps "Message on WhatsApp"
- **THEN** the same message is shown, and the booking stays

#### Scenario: no full mobile number, or the session is over
- **WHEN** the member has no full mobile number, or the owner cancels a session that has started
- **THEN** only the short note is shown, as before

#### Scenario: still works: a refused booking
- **WHEN** the trainer or the member is busy, or no classes are left
- **THEN** the same words as before are shown, and no message is offered
