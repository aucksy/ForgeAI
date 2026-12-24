# website-truth Specification

## Purpose

TBD - created by archiving change website-says-today. Update Purpose after archive.

## Requirements

### Requirement: The websites say what the product does today
The two websites MUST NOT promise something that the privacy notice or the product does not do.

#### Scenario: where the data is kept
- WHEN an owner reads the tile about the place of the data, in English or Hindi
- THEN it says that the main copy is in Mumbai, and that backup copies are kept in many countries and are deleted after 7 days

#### Scenario: a member reads about the saved workouts
- WHEN a visitor reads mettleup.fit
- THEN it says that workouts are saved on the phone and in the MettleUp account
- AND it does not name Google Drive

#### Scenario: a visitor on an iPhone
- WHEN a visitor opens mettleup.fit on an iPhone
- THEN the note says that the iPhone app is coming soon, until the App Store version is out

#### Scenario: a new phone
- WHEN the page says that workouts come back on a new phone
- THEN it says that the member signs in again

#### Scenario: still works: the website in both languages
- WHEN a visitor changes the page to Hindi
- THEN the new lines stand in Hindi, with no sideways scroll at 360 wide

#### Scenario: still works: the demo form
- WHEN an owner sends the demo form
- THEN it works as before
