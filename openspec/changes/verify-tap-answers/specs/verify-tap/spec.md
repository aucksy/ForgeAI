# verify-tap

## ADDED Requirements

### Requirement: The tapped button answers in its place
Every page that starts the WhatsApp step SHALL show a spinner and "Opening WhatsApp…" in the tapped button at once, and
SHALL keep the page and its scroll place until the app has left or 4 seconds passed after the app asked for WhatsApp.

#### Scenario: Slow answer on the welcome join page with the terms
- **WHEN** a new member taps "Join and verify with WhatsApp" at the end of the page and the server needs 8 seconds
- **THEN** the button stays in view in its place and says "Opening WhatsApp…" until WhatsApp opens
- **AND** no other page or card shows before WhatsApp

#### Scenario: Every other door
- **WHEN** a member taps the button on the welcome-back page, the join page in the app, Switch, Verify your gym membership, Find my gym, the phone number sign-in or the phone backup in Settings
- **THEN** the same happens there

#### Scenario: The reader says it
- **WHEN** a member with a screen reader taps the button
- **THEN** the phone says "Opening WhatsApp…" one time

#### Scenario: Second tap
- **WHEN** she taps the button again during the wait
- **THEN** nothing more happens, and WhatsApp opens one time

#### Scenario: Back during the wait
- **WHEN** she goes back while the button says "Opening WhatsApp…" and the server has not answered
- **THEN** the page does what its Back does today, and WhatsApp does not open

#### Scenario: Back in the moment between the answer and WhatsApp
- **WHEN** the server has answered, the button still says "Opening WhatsApp…", and she goes back
- **THEN** Back does what it does today on the waiting card ("Start again" on the welcome; the gym is remembered in the app)

### Requirement: A failed start says why at the button

#### Scenario: No answer, first and second try
- **WHEN** the phone gets no answer, on the first try and on the next one
- **THEN** the error words show right above the button each time, the page does not move, and the button works again

#### Scenario: A join that is refused after the check
- **WHEN** her number is verified and the gym's join is refused or gets no answer, and the join page opens again
- **THEN** the reason stands under the number box, in view at the top part of the page, as today

#### Scenario: A missing name
- **WHEN** she taps the button and a name is missing
- **THEN** the name boxes open, the first empty box gets the focus and is in view, and the words stand under the boxes

### Requirement: Still works

#### Scenario: The return from WhatsApp
- **WHEN** she comes back from WhatsApp
- **THEN** "Verifying your number…" and "Start again" show at once, and never the join page first

#### Scenario: WhatsApp did not open
- **WHEN** the app is still in front 4 seconds after it asked for WhatsApp
- **THEN** the card with "Open WhatsApp" shows and stays

#### Scenario: A kept proof
- **WHEN** her number was verified a moment ago and she taps "Join {gym}"
- **THEN** the button keeps "Join {gym}" with a spinner, and WhatsApp does not open

#### Scenario: The verify page opens at its title
- **WHEN** the verify page takes the place of the join page
- **THEN** its title is in view, also on a small phone, and also on welcome back with no gym code

#### Scenario: The iPhone question
- **WHEN** iPhone puts a question over the app and she comes back without going to WhatsApp
- **THEN** every page says "Verifying your number…", and never the number form or an endless "Opening WhatsApp…"

#### Scenario: App closed while in WhatsApp
- **WHEN** the phone closes the app while WhatsApp is open and she opens it again
- **THEN** the waiting card comes back, as today

#### Scenario: Terms not ticked
- **WHEN** she taps the button without the 18+ tick
- **THEN** the words about the tick show above the button and nothing is sent
