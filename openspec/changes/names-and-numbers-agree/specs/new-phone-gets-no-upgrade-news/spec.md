# new-phone-gets-no-upgrade-news

## ADDED Requirements

### Requirement: Upgrade news needs an older version (today)
A phone with no older app version SHALL NOT get the "New in this version" card, new-feature dots or an "it moved" note. This is so today; a test now holds it.

#### Scenario: A new phone or a new install
- **WHEN** a member opens the app for the first time on a phone
- **THEN** no upgrade card, no dot and no "it moved" note shows

#### Scenario: A phone with an older version
- **WHEN** the phone ran an older version and the new one has news
- **THEN** the card shows one time
