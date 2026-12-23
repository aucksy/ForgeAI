# sign-in-code Specification

## Purpose
The 6-digit code that proves a mobile number for the gym panel: how many tries it gives, and which way to get one is open.

## Requirements
### Requirement: A code gives 5 tries, also in the same moment
The server SHALL take a try in one database step before it compares a typed code. A code SHALL give at most 5 compares in its life.

#### Scenario: many guesses in the same moment
- **WHEN** 40 wrong codes and then the right code arrive before the first answer is written
- **THEN** 5 of them are compared, the right one is refused, and the code is dead

#### Scenario: the fifth try is right
- **WHEN** a person types 4 wrong codes and then the right one
- **THEN** the right one is accepted, one time

#### Scenario: a dead code stays dead
- **WHEN** a code dies while a guess is on its way
- **THEN** the guess is refused and the code stays dead

### Requirement: Only one way to prove a number is open
While "Verify with WhatsApp" is set up, the server SHALL answer NOT_AVAILABLE to the old "we send you a code" way, the same for every number.

#### Scenario: a call to the old way
- **WHEN** somebody asks for a code, or types one, on the old way
- **THEN** the answer is NOT_AVAILABLE, no message goes out, and nothing is counted

#### Scenario: still works: verify with WhatsApp
- **WHEN** an owner, a new gym or a member verifies a number with WhatsApp
- **THEN** it works as before

#### Scenario: still works: the screens ask which way is on
- **WHEN** a sign-in screen opens
- **THEN** it learns the way from the status answer, as before

#### Scenario: still works: the old way when "Verify with WhatsApp" is off
- **WHEN** "Verify with WhatsApp" is switched off
- **THEN** the old way sends a code and accepts the right one

#### Scenario: the database cannot be read
- **WHEN** "Verify with WhatsApp" is set up and its table cannot be read
- **THEN** the status says that nothing is available, and the old way stays closed

#### Scenario: still works: ForgotPin.tsx in both ways
- **WHEN** an owner opens Forgot PIN with the one way or the other set up
- **THEN** the screen shows that way and the new PIN is saved

#### Scenario: still works: SignInForms.tsx in both ways
- **WHEN** a person sets up a new gym with the one way or the other set up
- **THEN** the number is verified as before

### Requirement: Asking for a code keeps its limits, also in the same moment
The server SHALL count an ask in the same database step that checks the limits: 1 a minute, 3 an hour and 5 a day for a number, 10 an hour for an address.

#### Scenario: many asks in the same moment
- **WHEN** 30 asks for one number arrive together
- **THEN** one code is made and 29 asks are refused
