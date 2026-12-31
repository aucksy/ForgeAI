# share-picture

## ADDED Requirements

### Requirement: The gym is always on the picture
A share picture of a member in a gym SHALL show the gym's name, and its logo when there is one. The share sheet SHALL NOT offer to hide it.

#### Scenario: Member in a gym shares a workout
- **WHEN** a member in a gym opens "Share as a picture" of a workout
- **THEN** the picture shows the gym's logo and name, the sheet has "Size" and "Background" and no "Your gym" choice, and the line says "The picture shows your gym. It never shows your name or body weight."

#### Scenario: Member hid the gym before
- **WHEN** a member who chose "Hide" in an older version opens the share sheet after the update
- **THEN** the picture shows the gym's name

#### Scenario: Old backup with Hide
- **WHEN** a member restores a backup that holds the old "Hide" answer
- **THEN** the restore works, and the picture shows the gym's name

#### Scenario: Before and after picture
- **WHEN** a member in a gym makes a before and after picture
- **THEN** the picture shows the gym's name, and there is no "Your gym" choice

#### Scenario: Month report and year in review
- **WHEN** a member in a gym shares the month picture, the month report or the year in review
- **THEN** the picture shows the gym's name

### Requirement: No gym, no name
A share picture of a member with no gym SHALL NOT show a gym name.

#### Scenario: Member with no gym
- **WHEN** a member with no gym, or one who left the gym, opens the share sheet
- **THEN** no gym name is on the picture, and the line says "The picture never shows your name, your gym or your body weight."

#### Scenario: Removed by the gym
- **WHEN** the gym removed the member and the app knows it, and the member opens the share sheet
- **THEN** no gym name is on the picture, also before the next app start

### Requirement: The other choices stay
The share sheet SHALL remember Size and Background, and every other workout setting SHALL stay as it was.

#### Scenario: still works: Size and Background are remembered
- **WHEN** a member picks "Story" and "See-through", closes the sheet and opens it again
- **THEN** both picks are still on

#### Scenario: still works: the other workout settings stay
- **WHEN** a member with an old "Hide" answer updates the app
- **THEN** every other workout setting is as before, and the old answer is no longer kept on the phone

#### Scenario: still works: an old backup restores
- **WHEN** a member restores a backup of an older version
- **THEN** Size and Background come back
