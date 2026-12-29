# gym-choices Specification

## Purpose

What a member chose for the gym on the join page (trainers, gym mates, leaderboard name, machines, messages) and what happens to it at the end of the set-up, with the demo, with a new person on the same phone and at an erase.

## Requirements

### Requirement: The gym settings follow the join page
At the end of the set-up, the switches that the join page saved (trainers, machines, messages, and the mark that the gym is still to be told) SHALL stay while the phone is in a gym. The name on the leaderboard and the workouts for gym mates SHALL go off, and the gym SHALL be told when they were on. The demo load SHALL change no gym setting while the phone is in a gym. In no gym, and at an erase, each gym setting SHALL go to its starting value.
#### Scenario: C1 trainers stay on
- **WHEN** a new member joins a gym on the first pages with the trainers switch on, and the set-up ends
- **THEN** "Share my workouts with my trainers" is on in "What my gym can see"
- **AND** the gym is told at the next return to the app or after the first workout
#### Scenario: C2 what was switched off stays off
- **WHEN** a new member switches machines and messages off while they join, and the set-up ends
- **THEN** both are off in Settings
#### Scenario: C3 the demo in a gym
- **WHEN** a member of a gym loads the demo
- **THEN** each gym setting is as it was
#### Scenario: C4 the next person joins
- **WHEN** the person before left every gym setting changed, and the next person joins a gym and ends the set-up
- **THEN** only the choices of the next person count, the name and the gym mates are off, and the gym is told
#### Scenario: still works: the next person joins no gym
- **WHEN** the next person ends the set-up with no gym
- **THEN** each gym setting is at its starting value
#### Scenario: still works: the phone's own settings
- **WHEN** the set-up ends
- **THEN** workout reminders and Health Connect are off, as before
#### Scenario: still works: the demo stays on the phone
- **WHEN** the demo is loaded and every switch is on
- **THEN** the trainers, the gym mates, the leaderboard and the busy machines get nothing of it
#### Scenario: still works: an erase
- **WHEN** the phone is erased
- **THEN** each gym setting is at its starting value
