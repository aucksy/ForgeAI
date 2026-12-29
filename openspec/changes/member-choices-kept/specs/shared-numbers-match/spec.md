# shared-numbers-match

The same for each member who shares. It does not apply without a gym or with sharing off: then nothing is sent.

## ADDED Requirements

### Requirement: The kg for gym mates and trainers counts as the member's phone does
The app SHALL count the kg that it sends for gym mates and trainers with the member's counting choice and never with body weight. This requirement SHALL reach members only together with, or after, the leaderboard's kg by the same rule (R-856).

#### Scenario: two dumbbells of 10 kg
- **WHEN** a member does 3 sets of 10 with "two dumbbells" of 10 kg
- **THEN** a gym mate sees 600 kg for this workout, not 300, and the week that the phone sends for the trainer has 600 kg too

#### Scenario: the member changed the counting
- **WHEN** a member changes an exercise from "as one" to "two dumbbells"
- **THEN** old sets keep the old counting and new sets count two times, as on the phone

#### Scenario: an old app or an old server
- **WHEN** the member has an old app, or the gym's server is old
- **THEN** the mate page shows the number as it was sent, with no error

#### Scenario: offline
- **WHEN** the phone has no internet after a workout
- **THEN** the next send has all days with the new count

#### Scenario: a failed read on the phone
- **WHEN** the phone cannot read the exercises or their counting while it makes the numbers for gym mates
- **THEN** nothing is sent this time, the gym keeps the numbers from before, and the phone tries again after the next workout or when the app opens and the last send is 6 hours old

#### Scenario: still works: a pull-up workout shares no body weight
- **WHEN** a member does only pull-ups with no added weight
- **THEN** the shared kg is 0

#### Scenario: still works: only workouts since joining
- **WHEN** a member has workouts from before this gym
- **THEN** no kg, best set or new best from that time is sent

### Requirement: The trainer's new bests are the phone's records
The list of new bests SHALL hold the "Heaviest weight" records that the phone shows for the last 30 days.

#### Scenario: Start records fresh
- **WHEN** a member starts an exercise's records fresh, lifts 40 kg and then 45 kg on a later day
- **THEN** the trainer sees 45 kg as a new best, also when the member lifted 60 kg before

#### Scenario: the first workout of an exercise
- **WHEN** a member does an exercise for the first time
- **THEN** it is no new best

#### Scenario: a new member's second workout
- **WHEN** a member who started 2 weeks ago lifts more in the second workout with an exercise
- **THEN** the trainer sees this lift as "New best" in My members, and the member stands above the members with no news

#### Scenario: still works: My members in the admin app
- **WHEN** a trainer opens My members
- **THEN** each member has one line, and the order is as before: asked for help, no workout for some days, new best, no workouts yet, the rest

### Requirement: One weekly goal
The Workout tab and the coach SHALL use the member's own goal, else the days a week that the followed plan itself states, else no goal. Both SHALL count the workouts since Monday (R-1346, 27 Dec 2026; before: the days).

#### Scenario: a plan and no own goal
- **WHEN** a member follows a ready 3-day plan of 2 routines, has no own goal and did 1 workout
- **THEN** Up next says "This week: 1 of 3 workouts" and the coach gets the goal 3 and 1 workout done

#### Scenario: a plan that states no days
- **WHEN** a member with no own goal follows an own folder with one routine, an imported folder with seven routines, or a plan from the gym
- **THEN** Up next shows no goal line, the coach gets no goal, and the widget is as before

#### Scenario: two workouts on one day
- **WHEN** a member with the goal 3 did two workouts today and none before in this week
- **THEN** Up next says "This week: 2 of 3 workouts", the home-screen widget says "2 of 3", and the coach gets 2 workouts done of 3

#### Scenario: the own goal wins
- **WHEN** the member sets 4 as the weekly goal
- **THEN** Up next says "of 4 workouts", and with the goal off again it follows the plan

#### Scenario: Settings says that the number comes from the plan
- **WHEN** a member with no own goal follows a plan that states 3 days a week and opens Settings
- **THEN** the row "Weekly goal" says "From your plan: 3 a week", and its page shows 3 and says "This number comes from your plan. Pick your own number to replace it."

#### Scenario: a picked number replaces the number of the plan
- **WHEN** this member taps plus on the Weekly goal page
- **THEN** the own goal is 4, the line about the plan is gone, and Settings says "4 a week"

#### Scenario: no plan and no goal
- **WHEN** a member has neither
- **THEN** no goal line shows, Settings says "Off", and the coach gets no goal

#### Scenario: still works: the widget's goal
- **WHEN** the widget is on the home screen
- **THEN** it shows the same goal as before

#### Scenario: still works: the workout reminders
- **WHEN** a member turns the workout reminders on and has too few workouts to know the usual days
- **THEN** the first days come from the plan's days a week, or from the number of routines, as before

#### Scenario: still works: the coach's snapshot
- **WHEN** a member asks the coach how the week goes
- **THEN** all the other facts are as before
