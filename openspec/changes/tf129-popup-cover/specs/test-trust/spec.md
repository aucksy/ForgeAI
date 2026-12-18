# test-trust (delta: tf129-popup-cover)

## Purpose

Phone tests go red only for a real app fault, never because the app showed what it should.

## ADDED Requirements

### Requirement: Phone tests get past the app's own pop-up and a gym left from an earlier part

Before the shared Settings opener (sub-settings-open.yaml) taps the Settings gear, it SHALL push away any pop-up
banner at the top of the screen. The check-in join test (checkin-f1.yaml) SHALL leave a gym the phone is still in
from an earlier part before it joins its own gym.

#### Scenario: a gym message banner covers the Settings gear
- **WHEN** a test has sent a gym message and its pop-up banner is still over the top of the screen
- **THEN** sub-settings-open.yaml swipes the banner away and its gear tap opens Settings

#### Scenario: the phone is still in an earlier part's gym
- **WHEN** INV-f1 opens its gym's link and the app shows "Switch to <gym>" / "Stay at <old gym>"
- **THEN** the flow scrolls to and taps "Stay at", leaves the old gym (any of its three leave buttons), opens the link again with the gym code the runner passed, and joins from the Quiet join screen

#### Scenario: still works: opening Settings
- **WHEN** no banner is on screen and a flow opens Settings through sub-settings-open.yaml
- **THEN** the upward swipe at most scrolls the feed below the header, the gear tap opens Settings, and Settings is scrolled to its top as before

#### Scenario: still works: a check-in join from no gym
- **WHEN** the phone is in no gym and INV-f1 (or uatr781j) opens the gym's link
- **THEN** the Quiet join screen shows within 15 s, the "Stay at" branch does not run, and the join goes on as before
