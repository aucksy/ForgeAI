# join-start

## ADDED Requirements

### Requirement: Android keeps asking Play for the gym (F483)
The app SHALL count Play's answer as read only when Play really answered. A failed, late or empty answer SHALL be asked again.

#### Scenario: reset or erased on the welcome, came by the QR
- **WHEN** the owner reset the person, or the person tapped "Erase and start fresh", and the app was opened or installed by the gym's QR
- **THEN** the new member screens open, and after sign-in "Join {gym}" opens
