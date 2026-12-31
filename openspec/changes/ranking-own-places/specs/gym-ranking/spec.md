# gym-ranking

## ADDED Requirements

### Requirement: Each person has an own place
The gym's ranking SHALL give each person in a list a place of its own: 1, 2, 3 and so on, with no place two times and no place left out.

#### Scenario: equal workouts
- **WHEN** three members have 5 workouts in the past 30 days and different kg
- **THEN** they stand on the places 3, 4 and 5, more kg first

#### Scenario: equal kg
- **WHEN** two members have the same kg in the past 30 days
- **THEN** the one with more workouts stands higher, each with an own place

#### Scenario: equal in both
- **WHEN** two members have the same workouts and the same kg
- **THEN** the one who joined the gym first stands higher, and a second look gives the same order

#### Scenario: workouts without a weight
- **WHEN** two members have 2 workouts, one with 0 kg
- **THEN** the member with kg stands higher, and the member with 0 kg is not in the kg list

#### Scenario: the own place agrees with the list
- **WHEN** a member of the first ten opens the ranking
- **THEN** "You: 4th" says the same place as the member's row

#### Scenario: still works: the old list in old apps
- **WHEN** an app from before this change opens the ranking and a gym mate's row
- **THEN** it reads the answer as before, and the row opens the right person

#### Scenario: still works: a member whom the owner hid
- **WHEN** the owner hides a member
- **THEN** no other member sees this member, this member reads the own place, and the owner's list shows the member as hidden

#### Scenario: still works: a member who is not verified
- **WHEN** a member with no WhatsApp check opens the ranking
- **THEN** only the own row shows, with the own place

States that do not apply: signed out, no gym, paused, request pending, killed mid-step (a read only, no step to break); offline (the app shows the kept answer, as before).
