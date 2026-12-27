# trainer-bookings Specification

## Purpose

How the desk books or cancels a personal-training session, and how the member is told.

## Requirements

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

#### Scenario: the answer of the first try was lost
- **WHEN** the desk changes the time or the member and taps "Book" again, and the server already has the first try
- **THEN** the panel says "Your first try was saved", and the message tells that session

#### Scenario: another desk cancelled it meanwhile
- **WHEN** the desk taps "Message on WhatsApp" or "Cancel booking" on a session that is cancelled already
- **THEN** the message says that it is cancelled

#### Scenario: the member left the gym
- **WHEN** the session of an archived member is cancelled
- **THEN** the message does not ask them to pick another time

#### Scenario: no full mobile number, or the session is over
- **WHEN** the member has no full mobile number, or the owner cancels a session that has started
- **THEN** only the short note is shown, as before

#### Scenario: still works: a refused booking
- **WHEN** the trainer or the member is busy, or no classes are left
- **THEN** the same words as before are shown, and no message is offered

#### Scenario: the first try was saved and cancelled before the second tap
- **GIVEN** the answer of the first "Book" was lost, and another desk cancelled that booking
- **WHEN** the desk taps "Book" again
- **THEN** no message is offered; the sheet says that the first try was saved and then cancelled, and that this class is not booked now
- **AND** one more tap on "Book" books the session
