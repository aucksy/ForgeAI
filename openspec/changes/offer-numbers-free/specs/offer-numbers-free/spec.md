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

#### Scenario: S3b given by themselves, 20 workouts in 60 days for 10 days
- **WHEN** the owner picks "MettleUp gives them when a member qualifies", and a member logs the 20th workout that counts
- **THEN** 10 days are on the plan at once, one time, and nobody taps

#### Scenario: S3c one of the days came by location only
- **WHEN** the same offer runs, and at least one of the 20 check-ins came by location only
- **THEN** the member waits under "Ready for reward", and one tap of the desk gives the same 10 days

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

#### Scenario: still works: a running offer keeps its numbers when the owner changes how the days are given
- **WHEN** an offer of 10 workouts in 30 days for 3 days runs, and the owner changes how the days are given
- **THEN** its numbers stay 10, 30 and 3

#### Scenario: still works: a member joins, reaches the number, and gets the days one time
- **WHEN** a member of an old offer reaches its number, and the phone sends the same dates again
- **THEN** the days are on the plan one time

#### Scenario: still works: a member reaches 10, and the desk gives 3 days with one tap
- **WHEN** the desk taps "Give 3 days"
- **THEN** the plan's last day moves 3 days, and the button is gone

#### Scenario: still works: the history says "Extended free by 3 days (reward)"
- **WHEN** the owner opens the page of a member who got the reward
- **THEN** the plan's history says "Extended free by 3 days (reward)"

#### Scenario: still works: the app reads each number that the panel can send
- **WHEN** a member with an app from 0.80.0 to 0.89.0 opens the Gym tab
- **THEN** the card of the offer shows with its numbers

#### Scenario: still works: the form opens on 10, 30 and 3
- **WHEN** the owner opens "Workout offer" and no offer runs
- **THEN** the boxes say 10, 30 and 3

#### Scenario: still works: the list of members shows who is ready
- **WHEN** a member reached the number
- **THEN** the list says "Ready for reward" with the count, for example "10 of 10 workouts"

#### Scenario: still works: the member page shows the new last day
- **WHEN** the days were given
- **THEN** the member page shows the new last day of the plan

#### Scenario: still works: a printed receipt shows the last day that was paid for
- **WHEN** a receipt is printed again after the reward
- **THEN** it shows the plan as it was paid, without the free days

#### Scenario: still works: its dots show the count of the target
- **WHEN** a member joined and has 4 of 20 workouts
- **THEN** the card shows 4 of 20

#### Scenario: still works: the join page says the numbers of the offer
- **WHEN** the member opens "Join the offer"
- **THEN** the page says how many workouts, in how many days, for how many extra days

### Requirement: The member app never hides an offer (later, with the version after 0.89.0)
The member app SHALL show an offer that it does not understand with its title and the way to the desk.

#### Scenario: S12 a number that the app does not know
- **WHEN** an offer has a number above what the app reads
- **THEN** the card shows the title and "Ask at your front desk.", with no "Join the offer"

#### Scenario: S13 more than 60 workout days
- **WHEN** a member has 70 workout days in the offer and an early one is not counted yet
- **THEN** the app sends that early day again
