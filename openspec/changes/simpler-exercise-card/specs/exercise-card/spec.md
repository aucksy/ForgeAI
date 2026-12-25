# exercise-card

## ADDED Requirements

### Requirement: The box is the one place for totals (today)
The exercise card SHALL show one box above the sets with "TOTAL OF ALL SETS: Previous X · Target Y", what is done and what is left, and a bar. The box SHALL show no marks on set numbers and SHALL stay at the top of the card.

#### Scenario: A normal day
- **WHEN** a member with Plus opens a workout with Bench Press, done before at 60 kg for 10, 9 and 8 reps, range 8 to 12
- **THEN** the rows show 60 kg with 11, 10 and 9 reps, and the box says "TOTAL OF ALL SETS: Previous 1,620 kg · Target 1,800 kg"

### Requirement: A weight-change day names the new weight
On a day the Target weight goes up, the head of the box SHALL be "New weight X · Target Y". On a step back it SHALL be "Lighter weight X · Target Y". The heading "TOTAL OF ALL SETS" SHALL stand before the done line on these days. The head SHALL be the same when the Target still beats Previous.

#### Scenario: The owner's report, the weight goes up
- **WHEN** every set of 100 kg reached 12 reps in the previous workout, range 8 to 12, Weight step Standard
- **THEN** the box says "New weight 105 kg · Target 3,150 kg", under it "TOTAL OF ALL SETS: 0 kg done · 3,150 kg to go", and nowhere "Previous 3,600 kg · Target 3,150 kg"

#### Scenario: A step back
- **WHEN** two workouts in a row stayed under 8 reps at 40 kg
- **THEN** the head starts with "Lighter weight", and the tip says "You did under 8 reps in 2 workouts in a row, so the weight goes down."

#### Scenario: Words that belong together stay on one line
- **WHEN** the box says "TOTAL OF ALL SETS: 0 kg done · 2,835 kg to go" on a phone 360 dp wide
- **THEN** the line breaks only after "SETS:" or at the "·", and "go" never stands alone

#### Scenario: One word on See exercises
- **WHEN** the member opens See exercises with a weight-change exercise and a normal one
- **THEN** both totals say "target" ("2,100 kg target", "908 kg target · +10% on previous"), and no total says "to beat"

#### Scenario: See exercises on a weight-change day
- **WHEN** the member opens See exercises and the weight of Bench Press goes up to 105 kg
- **THEN** "New weight 105 kg" stands on its own line above the heading "TOTAL OF ALL SETS", and under the heading stands "3,150 kg target"

#### Scenario: Profile on a weight-change day
- **WHEN** the weight of one exercise of the next workout goes up and its goal is under the previous total
- **THEN** Profile "Next" says "The weight goes up on 1 exercise, so you do fewer reps.", with no arrow down, and never "450 kg less than previous"

#### Scenario: Dumbbells
- **WHEN** the weight of a dumbbell exercise that counts one dumbbell goes up to 22.5 kg
- **THEN** the head says "New weight 22.5 kg each · Target 608 kg" and breaks only at the "·"

#### Scenario: The member stays at the old weight
- **WHEN** the member ticks set 1 at 20 kg on a day that suggested 22.5 kg
- **THEN** the head says "Previous 720 kg · Target 720 kg" and the weight-up tip goes

#### Scenario: All sets done on a weight-change day
- **WHEN** every set is ticked at the Target
- **THEN** the box says "Target reached!", or "Previous total beaten!" when the total is above Previous

### Requirement: A tip can be closed and comes back
Every tip in the box, of every kind, SHALL have an X. The X SHALL close the tip for this exercise in all workouts. The "i" on the box SHALL bring it back. A new, different tip SHALL show again. The Target line, the totals and the bar SHALL stay. There SHALL be no setting for tips.

#### Scenario: The owner's report, Pull Up
- **WHEN** the box of Pull Up shows "Under 8 reps for 4 workouts. Assisted Pull-Up builds you up to it" and the member taps the X
- **THEN** the tip and its Switch button go, the sets move up, the totals and the bar stay, and an "i" stands at the end of the line with what is done

#### Scenario: The "i" brings it back
- **WHEN** the member taps the "i"
- **THEN** the same tip shows again with its X and its Switch button, and the "i" goes

#### Scenario: The next workout
- **WHEN** a tip was closed and the member does the exercise again, also after the app was closed
- **THEN** the same tip stays closed and the "i" shows

#### Scenario: A different tip
- **WHEN** "Back after 8 weeks, so a lighter start." was closed, and later the weight goes up, or a break of 7 weeks comes
- **THEN** the new tip shows

#### Scenario: A reason about some sets only
- **WHEN** the member taps the "i" and a reason about some sets shows
- **THEN** it has an X, and a tap on the X hides it again and the "i" is back

#### Scenario: A tip is open and a reason about one set waits
- **WHEN** the step-back tip of Squat is open and "Set 1 gets an extra rep so the total beats previous." waits
- **THEN** the tip has its X and the "i" shows too; a tap on the "i" opens the second reason and leaves only the X; a tap on the X closes both and leaves only the "i"

#### Scenario: The "i" never takes room from the head
- **WHEN** the "i" shows on a card with "Lighter weight 55 kg · Target 2,035 kg"
- **THEN** the head uses the full width of the box, and the "i" stands at the right of the done line

#### Scenario: Every kind of tip
- **WHEN** any of the 12 kinds of tips of the app of 24 December 2026 shows in the box
- **THEN** it has an X, and a 13th kind in the code turns a test red

#### Scenario: Another exercise
- **WHEN** a tip is closed on one exercise
- **THEN** the tips of every other exercise stay as they were

#### Scenario: The tip was the only line of the box
- **WHEN** the member closes the tip of an easy week, or of an exercise without totals
- **THEN** the box stays with its short line, for example "This is an easy week.", and the "i"

#### Scenario: A screen reader
- **WHEN** a member uses a screen reader
- **THEN** the X says "Close this tip", the "i" says "Show the tip again", and each one can be reached, on Android and on iPhone, because it stands beside the text and not inside it

### Requirement: One switch turns suggestions off
Settings SHALL have one switch, "Suggest my next weight and reps", on by default, for members with Plus. Off SHALL show only previous numbers: in the rows, the previous total and its bar in the box, and no Target, tip or badge. Another weight that the member puts on a set SHALL carry to the sets after it when the previous sets had one weight. It SHALL work at once, also in an open workout.

#### Scenario: Nothing changes by itself
- **WHEN** a member updates the app and does not touch the switch
- **THEN** the switch is on and every number is the same as before this part

#### Scenario: Off
- **WHEN** the member turns it off and opens a workout with Bench Press 60 kg for 10, 9 and 8
- **THEN** the rows show 60 kg with 10, 9 and 8, the box says "TOTAL OF ALL SETS: Previous 1,620 kg" and "0 kg done · 1,620 kg to match", and no "Target" is on the card

#### Scenario: Off, a set with more or fewer reps
- **WHEN** the switch is off, the previous workout was 60 kg for 10, 9 and 8, and the member does set 1 with 11 reps, or with 8
- **THEN** sets 2 and 3 still show 60 kg with 9 and 8 reps, on the phone, the watch and the notification card

#### Scenario: Off, a heavier set 1
- **WHEN** the switch is off, the previous workout was 60 kg for 10, 9 and 8, and the member does set 1 with 65 kg
- **THEN** sets 2 and 3 show 65 kg with 9 and 8 reps, on the phone, the watch and the notification card; when the previous sets were 60, 70 and 80 kg, sets 2 and 3 stay at 70 and 80 kg

#### Scenario: Off, a machine of another routine
- **WHEN** the switch is off, and the previous sets of a machine or a cable come from another routine
- **THEN** the card has no box, and its rows ask for the weight

#### Scenario: Off, all sets done
- **WHEN** the member does 1,800 kg, or 1,500 kg
- **THEN** the box says "Previous total beaten! +180 kg", or "Done 1,500 kg · Previous 1,620 kg"

#### Scenario: Off or on during a workout
- **WHEN** the member ticks set 1, turns the switch off, comes back, and later turns it on
- **THEN** set 1 stays as it was done, the open rows show previous numbers and then the suggestions again, and the watch and the notification card follow within 2 seconds

#### Scenario: Off, fewer sets than before
- **WHEN** the switch is off, the previous workout had 3 sets of 40 kg for 10 reps, and the card has 2 sets
- **THEN** the box says "Previous 800 kg for 2 sets", and after 2 sets of 11 reps "Previous beaten for 2 sets! +80 kg", never "Previous total beaten!"

#### Scenario: Off, no previous total
- **WHEN** the exercise was never done, or it is a hold, an assisted move, or the week is an easy week
- **THEN** the card has no box, and the rows show previous numbers or stay empty

#### Scenario: Off, before the workout
- **WHEN** the member opens See exercises, Profile or asks the AI coach
- **THEN** See exercises says "6 exercises. Your previous numbers show when you start.", each exercise says "3 sets · 8–12 reps", Profile "Next" shows the previous total, the coach and its card name no suggested weight, no "increase" and no badge, and the Start button works

#### Scenario: Off, the phone widget
- **WHEN** the switch goes off and a "Today" widget with the numbers to beat is on the home screen
- **THEN** the widget shows "Bench Press: previous 60 kg × 10" for the same exercises, at once

#### Scenario: Off in Settings
- **WHEN** the switch is off
- **THEN** "Weight step", "Reps to aim for" and "Easy weeks" stay visible and can be changed, and the caption says that Weight step works again when the switch is on

#### Scenario: A member without Plus
- **WHEN** a member without Plus taps the switch
- **THEN** the page about Plus opens, and nothing is saved

#### Scenario: Plus ends or starts during a workout
- **WHEN** Plus ends or starts while a workout is open
- **THEN** the suggestions go or come at once, and the saved switch does not change

### Requirement: Neighbours of the exercise card stay as they are
The change SHALL NOT alter saved workouts, records, charts, reports, or anything a gym or a trainer sees.

#### Scenario: still works: Up next
- **WHEN** a member with the switch on opens the Workout tab
- **THEN** Up next names the same routine, and its Targets are the same as on the workout card

#### Scenario: still works: the start page
- **WHEN** a member opens the start page of the next workout, with the switch on or off
- **THEN** every exercise of the routine is listed, and Start opens the workout

#### Scenario: still works: the phone widgets
- **WHEN** a member has a MettleUp widget on the home screen
- **THEN** it shows the same next workout and the same exercises, with the switch on or off; with the switch on, its lines are the lines of today

#### Scenario: still works: See exercises
- **WHEN** a member opens See exercises
- **THEN** every exercise has a row with its heading "TOTAL OF ALL SETS", and Start opens the same workout

#### Scenario: still works: Profile Next
- **WHEN** a member opens Profile
- **THEN** "Next" shows the same total as the boxes of that workout added up

#### Scenario: still works: the watch and the notification card
- **WHEN** a set is ticked on the phone or on the watch
- **THEN** the next set has the same weight and reps on the phone, the watch and the notification card

#### Scenario: still works: the "Done" of a rest
- **WHEN** the member taps "Done" on the notification card after a rest, with nothing typed
- **THEN** the set is saved with the weight and reps that its row shows

#### Scenario: still works: the finish page
- **WHEN** every box is green at the end of a workout
- **THEN** the finish page says "Every target met."; with the switch off this line does not show

#### Scenario: still works: import
- **WHEN** a member imports a history from Hevy
- **THEN** the first workout after it aims from the imported sets

#### Scenario: still works: an easy week
- **WHEN** a followed plan is in an easy week
- **THEN** the card has half the sets at the same weight and fewer reps, as before

#### Scenario: still works: when the weight goes up or down
- **WHEN** the weight changes under any Weight step
- **THEN** the weight and the reps are the same as before this change; only the words of the box are new

#### Scenario: still works: body-weight and assisted moves
- **WHEN** a member does push-ups, a pull-up with added weight, or an assisted pull-up
- **THEN** push-ups count reps, added weight and help go up or down as before, and no kilos show on a move without weight

#### Scenario: still works: timed exercises
- **WHEN** a member held a plank for 30 seconds on every set
- **THEN** every set aims for 35 seconds, and there is no box of totals

#### Scenario: still works: supersets and the border
- **WHEN** a member ticks a set of an exercise that he added at the bottom of the list
- **THEN** the thin border moves to that exercise; in a superset it goes to the partner

#### Scenario: still works: a workout that is open during the update
- **WHEN** a workout with one ticked set is open, and the app is updated and opened again
- **THEN** the ticked set, the typed numbers and the time stay, and the box adds up what the open rows show

#### Scenario: still works: backup and restore of settings
- **WHEN** the switch is off, one tip is closed, and the backup is restored on a new phone
- **THEN** the switch is off and the tip is closed there

#### Scenario: still works: the AI coach
- **WHEN** a member with the switch on asks the AI coach about the next workout
- **THEN** it names the same Targets as Up next

#### Scenario: still works: a gym plan by a trainer
- **WHEN** a trainer's plan gives an exercise 3 sets of 10 to 15 reps
- **THEN** the card keeps this range, and the trainer sees the finished sets as before

#### Scenario: still works: kilos and pounds
- **WHEN** a member changes the unit
- **THEN** the same goals show, with weights that exist in that unit

#### Scenario: still works: "Same routine"
- **WHEN** "Same routine" is on
- **THEN** Previous and the Target read only the workouts that this choice gives, with the switch on or off

#### Scenario: still works: iPhone
- **WHEN** the same workout is done on an iPhone
- **THEN** the card, the X, the switch and the numbers are the same as on Android
