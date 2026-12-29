# progress-compares-fairly

## ADDED Requirements

### Requirement: Statistics compares only full periods (today)
Statistics SHALL compare a period with the one before only when the member's log covers all of the period before. This is so today and it stays.

#### Scenario: A log that is too new for Statistics today
- **WHEN** a member started 40 days ago and opens the last 30 days in Statistics
- **THEN** it says that the log is too new to compare

### Requirement: The monthly report compares only with a full month
The monthly report SHALL compare with the month before only when the member's first workout is on or before the 1st of that month. Else the report shows no "Against" part and no "more than" or "fewer than" words.

#### Scenario: The first full month of a new member
- **WHEN** a member's first workout is on 25 December 2026, with 3 workouts in December and 14 in January, and the member opens the January report
- **THEN** the note starts with "You trained 14 times in January." and there is no "Against December"

#### Scenario: The month after that
- **WHEN** the same member opens the February report
- **THEN** it compares with January, because the log covers January from its 1st day

#### Scenario: A start on the 1st
- **WHEN** the first workout is on 1 December
- **THEN** the January report compares with December

#### Scenario: A start on the 2nd
- **WHEN** the first workout is on 2 January
- **THEN** the February report does not compare with January, and the March report compares with February

#### Scenario: An imported history
- **WHEN** a new member brought in workouts from 2025
- **THEN** the comparison shows from the first report on

#### Scenario: A pause is not a new log
- **WHEN** a member with an old log trained 2 times in December and 14 times in January
- **THEN** the January report still says "12 more than December"

### Requirement: The AI text counts the member's own days
The text of "Ask an AI about your workouts" SHALL count from the first workout when the member started inside the 4 weeks. It SHALL give a rate for each week only from 14 days on. It SHALL NOT hold a name, a phone number or a body weight.

#### Scenario: Started 5 days ago
- **WHEN** a member's first workout was 4 days before now and there are 3 workouts
- **THEN** the text says "My gym workouts since I started to log them" with the two dates, and "3 workouts in 5 days.", with no rate

#### Scenario: Started 16 days ago
- **WHEN** there are 6 workouts in 16 days
- **THEN** the text says "6 workouts in 16 days, about 2.6 a week."

#### Scenario: The page and the help article say the same
- **WHEN** a member opens "Ask an AI", or reads the help article about it
- **THEN** both say that the text holds the workouts "of the last 4 weeks, or since you started"

#### Scenario: No workout yet
- **WHEN** the member has no workout in the last 4 weeks
- **THEN** the text says "I logged no workouts in the last 4 weeks.", as today

### Requirement: A target after a long break says one thing
A target that plans a lighter start after a break of 6 weeks or more SHALL NOT carry the effort line of the plan week.

#### Scenario: Back after 8 weeks with effort on
- **WHEN** a member who logs effort comes back after 8 weeks and the target says to start lighter
- **THEN** the target has no "left in the tank" sentence and no effort number

#### Scenario: An exercise without a break in the same workout
- **WHEN** another exercise of that workout was done 5 days ago
- **THEN** that target keeps its effort line

### Requirement: The Profile goal follows the plan after a break
After a break of 6 weeks or more the goal on the Profile SHALL be the sum of what the exercise cards plan, and SHALL say why it is lower. The break belongs to each exercise by itself.

#### Scenario: A lighter goal with its reason
- **WHEN** every counted exercise is back after 8 weeks, the previous total was 5,200 kg and the cards plan 4,600 kg
- **THEN** the line shows 4,600 kg, "600 kg less than previous (5,200 kg).", and "You had a long break, so this goal is lower to start with."

#### Scenario: Only some exercises are back after a break
- **WHEN** the squat was 8 weeks ago, the bench press was last week, and the goal is lower than the previous total
- **THEN** the line says "Some exercises start lighter after a long break.", and not "You had a long break"

#### Scenario: No reason without a break
- **WHEN** the previous workout was last week
- **THEN** the sentence about the break does not show

### Requirement: Neighbours of the progress maths stay as they are
The change SHALL NOT alter saved workouts, plan weeks, easy weeks or the report of a longer log.

#### Scenario: still works: the share picture, the year in review and the Profile row of a report
- **WHEN** a member shares a report, opens the year in review, or opens a report from the Profile
- **THEN** the totals are the same as before

#### Scenario: still works: the AI text of a member with a longer log
- **WHEN** the first workout is older than 4 weeks and there are 3 workouts in the 4 weeks
- **THEN** the text still says "3 workouts in 4 weeks, about 0.8 a week."

#### Scenario: still works: sharing the text and the search in the help pages
- **WHEN** a member taps "Share to an AI app", or searches the help pages for "AI"
- **THEN** the phone's share list opens with the text, and the help article is found

#### Scenario: still works: the effort line on a normal week; the watch and the Today widget read the same target words
- **WHEN** a member who logs effort trains without a break
- **THEN** the target has its effort sentence, and the watch and the widget show the same weights and reps as before

#### Scenario: still works: the Next line and the goal in an easy week and a normal week
- **WHEN** it is an easy week, or a normal week
- **THEN** the easy week says "This is an easy week, so the goal is lower.", and the normal goal is never under the previous total
