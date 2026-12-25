# leaderboard-counts-lifted-kg

## ADDED Requirements

### Requirement: The gym leaderboard and what the phone sends (today)
A phone in a gym SHALL send, for this day and each of the 30 days before it with a workout, the number of workouts and the kg. Each send SHALL clear the member's days from 31 days ago on and write the days that were sent. The list SHALL cover the past 30 days. This is so today and it stays.

#### Scenario: A send replaces the days before it
- **WHEN** the phone sends a day of 2,400 kg and the server holds 3,660 kg for that day
- **THEN** the server holds 2,400 kg for that day, and no second row

### Requirement: The leaderboard counts the kg that the member lifted
The kg of a day SHALL be the sum, over its working sets, of the weight typed × reps, with two dumbbells and both sides counted in full. The member's body weight SHALL NOT be in it.

#### Scenario: Push day with dips
- **WHEN** a member logs bench press 3 × 8 with 60 kg, incline dumbbell press 3 × 10 with two dumbbells of 20 kg, dips 3 × 10 with no added weight, and a machine 3 × 12 with 25 kg
- **THEN** the day counts 1 workout and 3,540 kg

#### Scenario: Pull-ups with an added weight
- **WHEN** a member logs pull-ups 3 × 6 with +10 kg, a barbell row 3 × 10 with 50 kg, and curls 3 × 10 with two dumbbells of 12 kg
- **THEN** the day counts 1 workout and 2,400 kg, of which the pull-ups are 180 kg

#### Scenario: An assisted machine counts nothing
- **WHEN** a member logs assisted pull-ups 3 × 8 with 20 kg of help and a pulldown 3 × 10 with 45 kg
- **THEN** the day counts 1,350 kg; the help adds nothing and takes nothing away from the pulldown

#### Scenario: Only body-weight training
- **WHEN** a member logs only pull-ups, push-ups and a plank
- **THEN** the day counts 1 workout and 0 kg

#### Scenario: Plate machine, pounds, warm-ups
- **WHEN** a member who uses pounds logs a plate machine, with a warm-up first
- **THEN** the kg are the typed pounds turned into kg × reps, the warm-up counts 0, and the list shows the total in pounds

### Requirement: The first open of the new version puts the past 31 days right
The first send of the new version SHALL hold this day and the 30 days before it by the new rule, with nothing for the member to do.

#### Scenario: A member with pull-ups updates the app
- **WHEN** the server holds 3,660 kg for a day by the old rule and the member opens the new version with internet
- **THEN** within 60 seconds the server holds 2,400 kg for that day

#### Scenario: Offline at the first open
- **WHEN** the phone has no internet at the first open
- **THEN** nothing shows as an error, the old number stays, and the next open, look at the Gym tab or saved workout with internet sends the new one

#### Scenario: The app is not opened for weeks
- **WHEN** a member does not open the app for weeks
- **THEN** their old days leave the list one by one after 30 days, and the first open sends what is left by the new rule

#### Scenario: An old version beside a new version
- **WHEN** one member has the old version and another has the new one
- **THEN** both are on the same list, each with the count of their own version, and nothing breaks

#### Scenario: A reinstall, and the gym joins the two entries
- **WHEN** a member reinstalls, the gym joins the old and the new entry, and the old entry holds a greater kg for a day
- **THEN** the greater kg stands until the phone's next send, which writes the day by the new rule

#### Scenario: Two phones of one member
- **WHEN** a member uses two phones and one has the old version
- **THEN** the phone that sent most recently gives the number, as today; when both have the new version, both send the same rule

### Requirement: A kg challenge counts by the same rule
A kg challenge SHALL use the same days as the list. A kept result SHALL NOT change.

#### Scenario: A kg challenge is running at the update
- **WHEN** a member in a running kg challenge opens the new version
- **THEN** their progress is counted again for all its days, also when it drops below the goal, and the challenge says what counts

#### Scenario: An old version in the same challenge
- **WHEN** another member in that challenge still has the old version
- **THEN** their progress keeps the old count, and the panel's news and the hint of the kg goal say so

#### Scenario: A challenge that ended, with a kept result
- **WHEN** the result was kept with 12,000 kg and the member then updates the app
- **THEN** the member still reads that they hit the goal, the gym still sees 12,000 kg in the winners and in "Copy this list", and the line that says what counts is not in the challenge

### Requirement: The list says what counts
The "Kg lifted" list SHALL show: "Your number here counts the weight on the bar, dumbbells or machine. Pull-ups and dips count only the weight you add. Assisted pull-ups and dips count 0." A kg challenge that still runs SHALL show the same line, and then the list SHALL NOT repeat it.

#### Scenario: A member opens "Kg lifted"
- **WHEN** a member taps "Kg lifted"
- **THEN** the line stands under the tabs, and it is not there on "Workouts"

#### Scenario: A kg challenge is on top
- **WHEN** a kg challenge is on top and its last day is not over
- **THEN** the line stands in the challenge, on both tabs, one time only

#### Scenario: An ended kg challenge is on top
- **WHEN** the kg challenge on top ended 1 to 7 days ago
- **THEN** the challenge shows its result without the line, and "Kg lifted" shows the line under the tabs

#### Scenario: A member who is not on the kg list
- **WHEN** a member logged no weight in the past 30 days and others did
- **THEN** the list says "You are not on this list yet. Log a set with a weight to join."

#### Scenario: Nobody logged a weight
- **WHEN** the kg list is empty
- **THEN** it says "Nobody has logged a weight yet. Log a set with a weight to start this list."

### Requirement: The gym knows what the kg mean
The panel SHALL say what a kg goal counts and from which app version, in words that are true before and after the app release. Two news lines SHALL tell the owner and the staff about the change.

#### Scenario: The owner sets a kg goal
- **WHEN** the owner picks "Kg lifted" for a new challenge
- **THEN** the hint says "Total kg that each member lifts on the days of the challenge, from the workouts saved in the app. From app version 0.88.0, pull-ups and dips count only the added weight. For these two, older versions also count body weight.", and the Hinglish panel says the same

#### Scenario: The owner reads the news
- **WHEN** the owner opens the panel after its deploy
- **THEN** one line says what counts from app version 0.88.0 and that a number can go down, and one line says that older versions still count body weight, what that means in a running kg challenge, and that free days can be added by hand

#### Scenario: The panel's kg list is empty
- **WHEN** no member logged a weight in the past 30 days
- **THEN** the panel says "No kg to show yet. Totals appear after members save a workout with weights in the MettleUp app."

### Requirement: Neighbours of the leaderboard number stay as they are
The change SHALL NOT alter a saved workout, the member's own totals, or any number outside the leaderboard and the kg challenge.

#### Scenario: still works: the Profile chart, history, the finish screen, reports, badges and the Next line
- **WHEN** a member with a body weight of 70 kg logs pull-ups 3 × 6 with +10 kg
- **THEN** their own screens still count 1,440 kg for them

#### Scenario: still works: the gym mate's page and the trainer's chart
- **WHEN** a gym mate or a trainer opens the member's workouts
- **THEN** they read the same kg as before

#### Scenario: still works: the share picture and the share text
- **WHEN** the member shares the workout
- **THEN** the picture and the text hold the same numbers as before

#### Scenario: still works: the Workouts list and a workouts challenge
- **WHEN** a member logs a body-weight workout
- **THEN** it counts as 1 workout on the "Workouts" list and in a workouts challenge

#### Scenario: still works: a deleted, edited, imported or watch workout
- **WHEN** a workout of the past 31 days is deleted, edited, imported or saved from the watch
- **THEN** the next send holds the days as the phone's log has them now

#### Scenario: still works: name switch off, hidden member, under 18, no gym, sample data
- **WHEN** the name is switched off, the gym hid the member, the member is held as under 18, the phone has no gym, or the sample data is on
- **THEN** the list says "A member", leaves the hidden member out, or gets nothing sent, each as today

#### Scenario: still works: a day above 60,000 kg and a fourth workout on one day
- **WHEN** a day has more than 60,000 kg by the new rule, or 4 workouts
- **THEN** that day is left out, or counts 3 workouts, as today

#### Scenario: still works: What my gym can see, the join screen and the privacy notice
- **WHEN** a member reads these texts
- **THEN** they have the same words as before, and the words are true
