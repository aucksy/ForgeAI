# backup-truth

States that do not apply: gym, plan and join states. The backup belongs to the account, not to the gym.

## ADDED Requirements

### Requirement: The app says that the backup stopped (today)
The app SHALL show the card "Your workouts are not being backed up" on the Workout page while the account sign-in on this phone is lost, and "Not now" SHALL hide it for 3 days.

#### Scenario: she comes to the Workout page (today)
- **WHEN** the sign-in is lost and she opens the Workout page
- **THEN** the card shows with "Sign in again" and "Not now"

### Requirement: The card tells the truth in the same moment
The app SHALL show and take away the card while the Workout page is open, under 1 second after the app learns it.

#### Scenario: the sign-in is lost while the page is open
- **WHEN** the Workout page is open and the app learns that the sign-in is lost
- **THEN** the card shows with no tap and no new visit

#### Scenario: the sign-in works again while the page is open
- **WHEN** the card shows and the app learns that the sign-in works
- **THEN** the card goes away with no tap

#### Scenario: the card stays away with no internet
- **WHEN** the Workout page is open and the phone has no internet
- **THEN** no card shows, because the app does not know that the sign-in is lost

#### Scenario: "Not now" in the same moment
- **WHEN** the app began to read the mark just before she taps "Not now", or the mark is written again just after it
- **THEN** the card stays away

#### Scenario: the workouts came back
- **WHEN** "Backup and restore" says "Sign in again" and "Bring back my workouts" brings 3 workouts back
- **THEN** "Sign in again" is gone there, and the card is gone on the Workout page

#### Scenario: "Backup and restore" is open
- **WHEN** that page is open and the app learns that the sign-in is lost
- **THEN** it says "Sign in again", and never "Signed in as"

#### Scenario: another page is in front
- **WHEN** the sign-in is lost while she is on another page
- **THEN** the card shows when she comes to the Workout page

### Requirement: The neighbours of the backup stay as they are
The app SHALL keep the other backup and sign-in ways (today).

#### Scenario: still works: Settings Backup and restore, sign out and Bring back my workouts
- **WHEN** she signs in, signs in again, uses sign out or taps "Bring back my workouts" with a good sign-in
- **THEN** the page shows the same words and buttons as before

#### Scenario: still works: Not now for 3 days and one notice at a time
- **WHEN** she taps "Not now", or another notice waits
- **THEN** the card is away for 3 days, and one card shows at a time

#### Scenario: still works: copy after a workout
- **WHEN** she finishes a workout with a good sign-in
- **THEN** it goes to her account, and no card shows
