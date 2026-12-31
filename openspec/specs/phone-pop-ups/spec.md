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

### Requirement: A quick second tap never reaches the page behind a closing pop-up

While a list, a question or a notice of the member app is on its way out (300 ms after it closes), the page behind it
SHALL take no tap, on Android and iPhone, once the member is past the welcome pages. The tap SHALL work again after that time.

#### Scenario: two quick taps on "My routines"
- **WHEN** a member on Profile picks "Save as routine" for a workout and taps "My routines" two times within 0.3 seconds
- **THEN** one routine is saved, "Saved as a routine" shows, and after "Done" the member is still on Profile

#### Scenario: a pop-up closes and the member taps the page later
- **WHEN** a pop-up closed more than 300 ms ago and the member taps a button of the page
- **THEN** the button works

#### Scenario: a switch under the second tap
- **WHEN** the second tap lands on an on/off switch of a settings row behind the closing pop-up
- **THEN** the setting stays as it was

#### Scenario: still works: a page with no pop-up
- **WHEN** no pop-up closed since the app started, or the clock of the phone was moved back
- **THEN** each tap works as before

#### Scenario: still works: a second pop-up after the first
- **WHEN** one pop-up closes and the next one opens
- **THEN** each tap in it works as soon as it stands still

#### Scenario: still works: the question after a pop-up
- **WHEN** a member picks "Delete workout" in the menu of a workout
- **THEN** "Delete this workout?" shows and its buttons work
