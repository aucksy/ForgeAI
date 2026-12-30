## ADDED Requirements

### Requirement: The rest screen offers heart rate and steps that were never answered
While a rest runs, the bright rest screen MUST show one small button "Turn on" at the place of a number that this watch can give and that the member has never answered about: heart rate first, then steps. A tap MUST open the watch's own permission box, and nothing else may open it in a workout. Any answer MUST take the button away for good.

#### Scenario: O1 heart rate is on, steps were never answered
- **WHEN** a member who starts each workout on the phone is in a rest, and the watch can count steps
- **THEN** the heart rate is on the left, and "Turn on" with the footprints and "steps" is on the right

#### Scenario: O2 they tap it and allow
- **WHEN** the member taps "Turn on" and then "Allow" in the watch's own box
- **THEN** the rest goes on all the time, the button is gone, and the steps show at that place when the watch gives a number

#### Scenario: O3 they say no
- **WHEN** the member taps "Turn on" and then "Don't allow"
- **THEN** the button is gone in this rest and in each later one, and the other number stands in the middle

#### Scenario: O4 a new watch
- **WHEN** neither heart rate nor steps was ever answered
- **THEN** one button for heart rate stands in the middle; after its answer the one for steps shows

#### Scenario: O5 a second tap on Done
- **WHEN** the rest starts after a tap on Done, and a second tap comes in the first second
- **THEN** no box opens, and the rest goes on

#### Scenario: O6 the box closes with no answer
- **WHEN** a new workout, or MettleUp opened again from the watch face, closes the box
- **THEN** nothing is saved, and the button shows again in the next rest

#### Scenario: O6b they swipe the box away
- **WHEN** the member closes the box with a swipe
- **THEN** it counts as "Don't allow", as on the calm page

#### Scenario: O7 no button
- **WHEN** the screen is dim, the watch is locked, the watch cannot give that number, or no rest runs
- **THEN** no button shows

#### Scenario: O8 a double tap on the answer
- **WHEN** the member taps "Allow" or "Don't allow" two times quickly
- **THEN** the second tap does nothing: the rest goes on, no set is logged, no second box opens

#### Scenario: O9 the rest or the workout ends under the box
- **WHEN** the rest ends, or the member taps Finish on the phone, while the box is open
- **THEN** the watch buzzes at the end of the rest as always, the box stays until they answer, and then the page of that moment shows, bright

#### Scenario: O10 answered before
- **WHEN** the member said "Not now" before, or allowed it once and it is off now
- **THEN** no button shows in the rest, and the calm page has its button

#### Scenario: still works: the orange line ends the rest
- **WHEN** a button shows and the member taps the orange line
- **THEN** the rest ends, and no box opens

#### Scenario: still works: the places of heart rate and steps
- **WHEN** both are allowed, or one was refused
- **THEN** the numbers stand where they stood before

#### Scenario: still works: a workout closes the Allow box
- **WHEN** a box is open and a new workout begins on the phone
- **THEN** the box closes, the first set shows, and nothing is saved as an answer

#### Scenario: still works: the calm page and its questions
- **WHEN** no workout is open
- **THEN** the questions and the button of the calm page come as before

## MODIFIED Requirements

### Requirement: The rest screen shows the clock, the heart rate and the steps
The rest screen MUST show the time of day alone at the top, larger than today. It MUST show the heart rate on the left and the steps of the day on the
right, in the space where Skip was. It MUST NOT show a "Skip" button. The heart rate MUST NOT show twice.

#### Scenario: Both numbers
- **WHEN** a rest runs, the watch reads the heart rate, and it has a step count of this day
- **THEN** the heart rate is on the left and the steps are on the right, each with its mark and its name under it
- **AND** the steps have a comma for thousands ("6,420")
- **AND** no "Skip" button shows

#### Scenario: Only one number
- **WHEN** this watch can show only the heart rate or only the steps (the other one was refused, or the watch cannot measure it)
- **THEN** that number stands in the middle, and nothing marks the missing one

#### Scenario: No number
- **WHEN** both were refused, or the watch can measure neither
- **THEN** that space is empty, and the other parts do not move

#### Scenario: No steps yet
- **WHEN** steps are allowed, but the watch gave no number yet, or the number is 0
- **THEN** the right side is empty and the heart rate stays on the left

#### Scenario: The sensor searches or the strap is loose
- **WHEN** the watch has no heart rate reading yet, or it is not on the wrist
- **THEN** the left side says "Reading..." or "Check strap", as the clock row did before

#### Scenario: Big numbers on a small round watch
- **WHEN** the heart rate is 188, the steps are 28,640, the countdown is 10:00, and the watch is the smallest round size
- **THEN** nothing overlaps, nothing is cut, and the ring touches no text
- **AND** the digits of the countdown stand level with the middle of -15s and +15s, as for 1:23

### Requirement: One question about steps, one time
The watch MUST ask for the steps permission by itself one time, and only while no workout is open. The answer "no" MUST change nothing else.

#### Scenario: First time after the update
- **WHEN** a member opens MettleUp on the watch with no workout open, or his workout was just saved and "Workout saved" is gone
- **THEN** the watch shows "Steps", "See your daily steps while you rest.", "Allow" and "Not now"

#### Scenario: Never in a workout
- **WHEN** a workout is open, in a set, in a rest or between sets
- **THEN** the question does not show; a rest may show the small button "Turn on", which opens nothing without a tap

#### Scenario: The workout starts while the question could show
- **WHEN** the phone opens the watch app and the workout data comes a moment later
- **THEN** the question does not show, and no tap meant for it can press Done

#### Scenario: The member says no
- **WHEN** the member taps "Not now", or "Don't allow" in the system question
- **THEN** the question never comes back, the heart rate stands in the middle, and the rest timer works as before

#### Scenario: The watch cannot count steps
- **WHEN** the watch says that it has no step count, or it gives no answer
- **THEN** no question shows

#### Scenario: A new watch
- **WHEN** a member installs the watch app for the first time
- **THEN** the questions come in this order: heart rate, rest alerts and, where it is off, Alarms & reminders, with a true number (watch-questions-wait), and at the next opening steps, with no number
