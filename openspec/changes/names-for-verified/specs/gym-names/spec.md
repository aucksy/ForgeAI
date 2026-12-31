# gym-names

## ADDED Requirements

### Requirement: Names and shared workouts are for verified people only
The server SHALL give the names of a gym's leaderboard and the workouts that members share only to a person whose number is verified with WhatsApp or who is on the gym's list.

#### Scenario: a verified member
- **WHEN** a member with a verified number opens the leaderboard and a gym mate
- **THEN** all names and the shared workouts are there, as before

#### Scenario: on the gym's list
- **WHEN** a person on the gym's list, with no WhatsApp check, opens the leaderboard
- **THEN** all names are there, as before

#### Scenario: joined, not verified, with workouts
- **WHEN** a person who only joined with the code opens the leaderboard and a gym mate
- **THEN** the own row and the own place are there, no other person, and the gym mate answers "not shared"

#### Scenario: joined, not verified, no workouts
- **WHEN** a person who only joined with the code and never logged opens the leaderboard
- **THEN** both lists are empty, and there is no number of another person

#### Scenario: verifies later
- **WHEN** that person verifies the number
- **THEN** all names are there at the next look

#### Scenario: still works: the own challenge number
- **WHEN** a person who is not verified takes part in a challenge
- **THEN** the own number of that challenge is there

#### Scenario: still works: share and stop sharing
- **WHEN** a person who is not verified switches sharing on and off
- **THEN** both are saved, and nothing is lost when the number is verified

#### Scenario: still works: refused after leaving
- **WHEN** a person left the gym
- **THEN** all three questions are refused, as before
