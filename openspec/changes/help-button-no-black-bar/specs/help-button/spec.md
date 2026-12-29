## ADDED Requirements

### Requirement: A page that scrolls runs to the bottom
The member app SHALL draw a page that scrolls down to the tab bar, or to the bottom edge of the phone, with no empty strip under it.

#### Scenario: Profile in the middle of a scroll
- **WHEN** a member scrolls Profile, Workout or Gym to the middle
- **THEN** rows show right down to the tab bar

#### Scenario: a page that is not a tab
- **WHEN** a member opens Settings and scrolls
- **THEN** rows show right down to the edge of the phone

#### Scenario: still works: a page with a fixed button at the bottom
- **WHEN** a member adds exercises to a workout
- **THEN** the fixed button and the round Help button are where they were, and neither covers the other

### Requirement: The round Help button steps aside while the member scrolls down
The round Help button SHALL step aside while the member scrolls down, and come back on a scroll up, at the top and at the end.

#### Scenario: a page at rest
- **WHEN** a member opens a page that is longer than the screen
- **THEN** the button is at its place over the page; it can lie over the right end of one row, and a scroll of 8 points moves it away

#### Scenario: a screen reader is on
- **WHEN** TalkBack or VoiceOver is on
- **THEN** the button never goes away

#### Scenario: the same page opened again
- **WHEN** the button is away and the same page opens again, or the member comes back to a page
- **THEN** the button is there

#### Scenario: scroll down
- **WHEN** a member scrolls down by 8 points or more
- **THEN** the button fades away, takes no tap and is not read aloud

#### Scenario: scroll up
- **WHEN** the member scrolls up by 8 points or more
- **THEN** the button is back at its place

#### Scenario: the end of a page
- **WHEN** the member reaches the end of a page
- **THEN** the button is back, and the last row is not under it

#### Scenario: another page
- **WHEN** the button is away and the member opens another page or tab
- **THEN** the button is there

#### Scenario: less motion
- **WHEN** the phone is set to remove animations
- **THEN** the button goes and comes at once

#### Scenario: still works: the switch, the drag, an unread answer, the Undo bar, the keyboard
- **WHEN** the member switches the button off, drags it, has an unread answer, sees an Undo bar or types
- **THEN** each works as before
