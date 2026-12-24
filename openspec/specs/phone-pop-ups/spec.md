# phone-pop-ups Specification

## Purpose

TBD - created by archiving change pop-ups-do-not-wait-forever. Update Purpose after archive.

## Requirements

### Requirement: No outside call of the pop-up job waits without a limit
HQ SHALL stop each call to a push company after 5 seconds.

#### Scenario: One address never answers
- **WHEN** one of several pop-ups gets no answer
- **THEN** the others are sent, that one counts as failed, and its address stays

#### Scenario: Six addresses hang
- **WHEN** 6 phones of a gym never answer and 4 do
- **THEN** the 4 get their pop-up

#### Scenario: Two desk browsers hang
- **WHEN** 2 browsers never answer and a third one does
- **THEN** the 2 wait together, and the third one gets its alert

#### Scenario: Slow phones
- **WHEN** a run has worked for 20 seconds
- **THEN** it asks for no new pop-ups, and the next minute sends the rest

#### Scenario: still works: member notes, offers, fee requests
- **WHEN** every company answers
- **THEN** all pop-ups are sent as before, and dead addresses are dropped

#### Scenario: still works: desk pop-ups in the browser
- **WHEN** a browser's push company answers that an address is gone
- **THEN** that address is dropped as before

#### Scenario: still works: outage and WhatsApp alarms
- **WHEN** the minute of an alarm check comes
- **THEN** the check runs as before, with its own limit
