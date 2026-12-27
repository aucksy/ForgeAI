# invite-members Specification

## Purpose

What the page "Invite members" tells the desk.

## Requirements

### Requirement: The invite page says how an iPhone member joins
The page "Invite members" SHALL say that on an iPhone the link opens TestFlight, and that the member taps the link again after the install.

#### Scenario: English
- **WHEN** the desk opens "Invite members"
- **THEN** the text under the link names TestFlight for an iPhone and does not say that the iPhone app is coming soon

#### Scenario: Hinglish
- **WHEN** the desk uses Hinglish
- **THEN** the same text says the same in Hinglish

#### Scenario: Android stays the same
- **WHEN** the desk reads the text
- **THEN** it still says that Android gets the app from Google Play and that the gym opens by itself after install
