# Spec: gym-code-box-room

## ADDED Requirements

### Requirement: The code box and its button stand above the keyboard
When the gym code box on the Gym tab of a member with no gym has the cursor and the keyboard is open, the page SHALL show the box and its "Next" button above the keyboard,
with no scroll by hand, on Android and iPhone.

#### Scenario: New member, Android, default settings
- **WHEN** a member with no gym taps "Type a gym code" in the Gym tab
- **THEN** the keyboard opens, and the box and "Next" are both fully seen above it

#### Scenario: Android, large display size and text 1.3
- **WHEN** the same member has large display and text settings
- **THEN** the box and "Next" are both fully seen above the keyboard

#### Scenario: iPhone
- **WHEN** the same member uses an iPhone
- **THEN** the box and "Next" are both fully seen above the keyboard
- **AND** when the keyboard closes, no empty space stays at the end of the page

#### Scenario: A gym is remembered
- **WHEN** a member with a remembered gym comes to the Gym tab from "Type a gym code" on Find my gym
- **THEN** the box opens under the card of the remembered gym, and box and "Next" are both seen above the keyboard

#### Scenario: A wrong code
- **WHEN** she types a code that is too short and taps "Next" while the keyboard is open
- **THEN** the error line shows between box and button, and box, line and button are all seen above the keyboard

#### Scenario: A card comes in above the box while she types
- **WHEN** the card "Your gym added you" comes in above the join card while the code box has the cursor
- **THEN** the page moves again, and box and "Next" are both seen above the keyboard

#### Scenario: Next with the keyboard open
- **WHEN** she taps "Next" with a right code and the keyboard open
- **THEN** the keyboard closes and the join page opens with no empty band

#### Scenario: Offline
- **WHEN** the phone has no internet
- **THEN** the page moves in the same way, because nothing is asked of a server

#### Scenario: The window is too short for both
- **WHEN** the free space above the keyboard is shorter than box and button together
- **THEN** the box stays seen under the clock, and she can scroll to "Next"

### Requirement: Nothing else moves
A page SHALL not move or get room when no part of it asks for it.

#### Scenario: still works: joining with a code
- **WHEN** a member types a right code and taps "Next", or taps the keyboard's go key
- **THEN** the join page of that gym opens, as today

#### Scenario: still works: My membership card
- **WHEN** a member whose membership card shows "Join your gym" opens the code box there
- **THEN** the card looks as today, and on a page that gives the room the box and "Next" stand above the keyboard

#### Scenario: still works: the body part card
- **WHEN** a member opens the closed "Train by body part" row on the Workout tab
- **THEN** the page scrolls just enough to show the whole card, as today

#### Scenario: still works: pages with no such ask
- **WHEN** a keyboard opens on any other page
- **THEN** that page behaves as today
