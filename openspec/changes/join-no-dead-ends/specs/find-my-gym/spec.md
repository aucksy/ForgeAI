# find-my-gym

## ADDED Requirements

### Requirement: One WhatsApp is enough
The app SHALL use a good proof again when only the search failed, and SHALL never write a proof to the phone.

#### Scenario: the search fails after her message
- **WHEN** her WhatsApp arrived but the search got no answer
- **THEN** her next tap with the same number searches again and opens no WhatsApp

#### Scenario: another number
- **WHEN** she types another number after a failed search
- **THEN** WhatsApp is needed again

#### Scenario: the server refused the proof
- **WHEN** the proof is old or was used five times
- **THEN** it is dropped, and the words name the button "Verify with WhatsApp"

### Requirement: The wait comes back
The app SHALL go on with a running check after the phone closed the app, for the same account.

#### Scenario: the phone closes the app during WhatsApp
- **WHEN** she opens "Find my gym" again before the check ends
- **THEN** the waiting page shows, the same check goes on for her number, and "Start again" shows the form with her number in it

#### Scenario: another person on the phone
- **WHEN** she signed out, erased the phone or another account signed in
- **THEN** the number of the first person never shows

### Requirement: An ended code has one way on
The app SHALL show only "Start again" when a check ended.

#### Scenario: the code is too old
- **WHEN** the check ended because it was too old or had too many messages
- **THEN** no code and no "Open WhatsApp" show; "Start again" does

#### Scenario: a wrong number
- **WHEN** the message came from another number
- **THEN** the code and "Open WhatsApp" stay, because the server still takes the code

### Requirement: The other doors of Find my gym stay as they are
The app SHALL keep each door to "Find my gym" and each way that forgets a person.

#### Scenario: still works: Connect your gym, verify pop-up, sign-out, erase, Leave gym
- **WHEN** she opens "Find my gym" from one of its doors, or signs out, erases or leaves her gym
- **THEN** her gym is found as before, and nothing of the first person stays

#### Scenario: still works: phone backup list
- **WHEN** the phone's backup is made
- **THEN** the kept wait is not in it
