# gym-one-time-alerts

One-time alerts of a gym on an Android phone: welcome, personal training running low, extra days added, almost there, and "we haven't seen you".

## ADDED Requirements

### Requirement: A gym welcomes a phone one time
The app SHALL show the welcome of a gym at most one time on a phone, until "Erase all data" or a new install. A leave, a new join or a new member entry SHALL NOT bring it back.

#### Scenario: leave and join again
- **WHEN** a member joins a gym, the welcome came at 9:30, the member leaves and joins the same gym again
- **THEN** no second welcome is set

#### Scenario: a new member entry at the same gym
- **WHEN** the welcome came, and the member starts as a new member at the same gym
- **THEN** no second welcome is set

#### Scenario: leave before the morning
- **WHEN** a member joins, leaves before the first 9:30, and joins the same gym again
- **THEN** the welcome of the first join is cancelled, and one welcome is set for the next free morning

#### Scenario: another gym
- **WHEN** a member whose welcome of gym A came joins gym B
- **THEN** one welcome of gym B is set

#### Scenario: a change of gym before the morning, then back
- **WHEN** a member joins gym A, changes to gym B before the first 9:30, and comes back to gym A two days later
- **THEN** one welcome of gym A is set, because the first one never came

#### Scenario: update from an older app
- **WHEN** the welcome came in app 0.86.0, the app is updated and the phone reads the gym
- **THEN** no second welcome is set, also after a leave and a new join

### Requirement: Only a new member is welcomed
The app SHALL set no welcome when the member was on the gym's list for 7 days or more on the day of the join in the app.

#### Scenario: a long-time member with a new phone
- **WHEN** the gym's list has a joining day of 2 years ago and the member joins in the app
- **THEN** no welcome is set

#### Scenario: day 7 comes before the alert
- **WHEN** a member who is on the list for 6 days joins in the evening, and the phone reads the gym again the next morning
- **THEN** the welcome stays set

#### Scenario: the gym did not give the joining day
- **WHEN** the phone has no joining day from the gym and the member joined in the app this week
- **THEN** one welcome is set for the next free morning

### Requirement: The other one-time alerts come one time too
The history of one-time alerts SHALL be kept for each gym and SHALL stay after a leave.

#### Scenario: extra days added, then leave and join again
- **WHEN** the alert "extra days added" came, and the member leaves and joins the same gym again
- **THEN** the same alert is not set again

#### Scenario: another person on the same phone
- **WHEN** another member entry at the same gym earned the same offer
- **THEN** their "extra days added" is set one time

### Requirement: Neighbours stay as they are
Leave SHALL cancel every alert that is still ahead. "Erase all data" SHALL remove the history.

#### Scenario: still works: the first join
- **WHEN** a new member joins a gym in the app for the first time
- **THEN** one welcome is set for the next free morning at 9:30

#### Scenario: still works: leave cancels
- **WHEN** a member leaves the gym
- **THEN** no gym alert is set on the phone, and the kept plan dates, join day and sharing day are gone

#### Scenario: still works: erase all data
- **WHEN** a member erases all data
- **THEN** no key of the gym alerts is on the phone, and the history is empty

#### Scenario: still works: the switch off and on
- **WHEN** a member turns "Reminders from my gym" off before the morning and on again
- **THEN** the welcome is set again for the next free morning

#### Scenario: still works: birthday, plan and fee alerts
- **WHEN** a member leaves and joins the same gym again
- **THEN** the birthday, plan and fee alerts are set as before
