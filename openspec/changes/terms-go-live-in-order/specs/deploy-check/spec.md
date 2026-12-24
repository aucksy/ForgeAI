# Deploy check

## ADDED Requirements

### Requirement: The terms date is live in the database before the panel
The check before a gym panel deploy MUST stop when the live gym database does not have the terms date of that panel.

#### Scenario: the database change is live
- WHEN the last change that writes the list of dates is in the live list and holds the panel's date
- THEN the check has no problem with the terms

#### Scenario: the database change is not live yet
- WHEN its number is not in the live list
- THEN the check says NO and names the number

#### Scenario: no database change holds the date
- WHEN the panel has a date that no database change holds
- THEN the check says NO

#### Scenario: the live list cannot be read
- WHEN `docs/release/live-db.json` is missing or broken
- THEN the check says NO

#### Scenario: still works: the panel deploy check
- WHEN the terms did not change
- THEN the check judges the cards as before
