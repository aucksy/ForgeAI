# Spec: offer-numbers-free

## ADDED Requirements

### Requirement: The numbers of a workout offer (today)
An owner starts one workout offer at a time with 4 to 30 workouts, within 7 to 60 days of joining, for 1 to 7 extra days. A bigger or smaller number is refused by the panel and by the server.

#### Scenario: today 10 extra days are refused
- **WHEN** the owner types 10 extra days before this change
- **THEN** the panel says "Reward: a whole number of days from 1 to 7." and the offer cannot start

### Requirement: The owner types what the gym wants
The owner SHALL be able to start an offer with 2 to 60 workouts, within 2 to 90 days, for 1 to 30 extra days.

#### Scenario: S1 the offer of the reel
- **WHEN** the owner types 20 workouts, 60 days and 10 extra days, and taps "Start offer"
- **THEN** the offer starts, and members see "Train 20 times in 60 days, get 10 extra days"

#### Scenario: S2 the smallest and the biggest
- **WHEN** the owner starts an offer of 2 workouts in 2 days for 1 day, or of 60 workouts in 90 days for 30 days
- **THEN** the server saves it with these numbers

#### Scenario: S3 the biggest offer to its end
- **WHEN** a member of the biggest offer has 59 workouts that count, and then the 60th
- **THEN** at 59 nothing is given, and at 60 the plan gets 30 days one time, with the line "+30 days (Reward - Workout offer)"

### Requirement: A slip is seen and stopped
The panel and the server SHALL refuse a number outside the range, and more workouts than days.

#### Scenario: S4 the plain line
- **WHEN** the 3 numbers are right
- **THEN** under the boxes stands "20 workouts within 60 days = 10 extra days", in Hinglish "60 din mein 20 workouts = 10 din extra"

#### Scenario: S5 100 in place of 10
- **WHEN** the owner types 100 extra days
- **THEN** the box keeps 100, the plain line is empty, the words "Reward: a whole number of days from 1 to 30." stand above the button, and the button is off

#### Scenario: S6 more workouts than days
- **WHEN** the owner types 20 workouts within 14 days
- **THEN** the words are "One workout a day counts. Give at least as many days as workouts." and the button is off

#### Scenario: S6b a lost or an extra zero
- **WHEN** the extra days are more than the workouts, and the owner taps "Start offer"
- **THEN** one question comes, for example "Give 10 extra days to each member who does 2 workouts?"; "Cancel" starts nothing

#### Scenario: S6c no false picture
- **WHEN** a number is wrong
- **THEN** "What members see" says "The offer shows here when the numbers are right."

#### Scenario: S7 a call past the panel
- **WHEN** somebody sends 61 workouts, 91 days, 31 extra days or 0 extra days straight to the server
- **THEN** the server says INVALID and saves nothing; the table itself refuses them too

#### Scenario: S8 the desk
- **WHEN** the front desk tries to start an offer
- **THEN** the server refuses, as before

### Requirement: Nothing else moves
A running offer, older apps and an older server SHALL work as before.

#### Scenario: S9 a running offer
- **WHEN** an offer of 10 workouts runs and the owner changes how the days are given
- **THEN** its 10 workouts, 30 days and 3 extra days stay

#### Scenario: S10 every member app can read it
- **WHEN** the panel's range is compared with the range that the member app reads
- **THEN** the panel's top is never above the app's top

#### Scenario: S11 the server file is not there yet
- **WHEN** the new panel sends 10 extra days to a server without the file
- **THEN** the panel says "The server did not accept these numbers. Check them and try again." and no offer starts

### Requirement: The member app never hides an offer (later, with the version after 0.89.0)
The member app SHALL show an offer that it does not understand with its title and the way to the desk.

#### Scenario: S12 a number that the app does not know
- **WHEN** an offer has a number above what the app reads
- **THEN** the card shows the title and "Ask at your front desk.", with no "Join the offer"

#### Scenario: S13 more than 60 workout days
- **WHEN** a member has 70 workout days in the offer and an early one is not counted yet
- **THEN** the app sends that early day again
