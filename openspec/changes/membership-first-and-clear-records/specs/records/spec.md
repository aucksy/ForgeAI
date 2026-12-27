# records

States that do not apply here: the gym states (no gym, paused, request waiting, plan ended) and a slow line. The records are made on the phone from the member's own workouts.

## ADDED Requirements

### Requirement: What counts as a record (today)
Each best that was beaten SHALL count as one record: heaviest weight, estimated 1-rep max, rep record, best set, best workout, most reps, longest time, best pace, longest distance. The first workout of an exercise SHALL NOT count.

#### Scenario: First workout of an exercise
- **WHEN** a member logs an exercise for the first time
- **THEN** it earns no record

### Requirement: One count for the total and the list
Profile, Charts and the Records page SHALL show the same total, and the labels in the list SHALL add up to it. The numbers SHALL be the same as before this change.

#### Scenario: Many records
- **WHEN** a member with 711 records on 32 exercises opens the Records page
- **THEN** the line says "711 records from 32 exercises, newest first", the list has 711 labels in all, and the line "One set can earn more than one record." stands on top

#### Scenario: One record
- **WHEN** a member has one record
- **THEN** Profile says 1, Charts says "1 record from 1 exercise", the page says "1 record from 1 exercise, newest first", and there is no line about more than one record

#### Scenario: No records
- **WHEN** a member with no record taps the number 0 on Profile
- **THEN** the page says "No records yet" and "Beat a previous best and it lands here."

#### Scenario: Imported history
- **WHEN** a member brings a history of 500 workouts from another app
- **THEN** Profile, Charts and the Records page show one and the same total, and the labels add up to it

#### Scenario: No internet
- **WHEN** the phone has no internet
- **THEN** the Records page and Charts show the same rows and the same total

### Requirement: One set stands one time
A set that beat more than one best SHALL stand in one row with a label for each of them, on the Records page and in the rows on Charts.

#### Scenario: One set that beat two bests
- **WHEN** Cable Crunch 35 kg × 14 on 9 Dec was a rep record and the best set
- **THEN** the page has one row "Cable Crunch", "35 kg × 14", "9 Dec 2026" with "Rep record, more weight for these reps" and "Best set, 490 kg in one set"

#### Scenario: Two different sets of one workout
- **WHEN** in one workout the heaviest weight came from one set and the best set from another
- **THEN** there are two rows, each with its own label

#### Scenario: Best workout
- **WHEN** a workout as a whole was the best one for an exercise
- **THEN** "Best workout" keeps its own row, because it belongs to no single set

#### Scenario: Runs and holds
- **WHEN** one run was the longest distance and had the best pace
- **THEN** there is one row with both labels, and both numbers can be read

#### Scenario: The rows on Charts are different exercises
- **WHEN** the newest set beat three bests and older records are of other exercises
- **THEN** Charts shows 3 rows of 3 different exercises, and each row names all labels of its set

#### Scenario: Fewer than 3 exercises with a record
- **WHEN** only one exercise has records
- **THEN** Charts shows one row

### Requirement: The explaining line is never cut
The grey text next to a label SHALL wrap to a new line and SHALL NOT be cut off.

#### Scenario: His phone and a small phone
- **WHEN** the Records page is open at 411 dp with a large display size, and at 360 dp
- **THEN** no grey text ends with "...", and no text runs over the number on the right

#### Scenario: Screen reader
- **WHEN** a screen reader reads the row of Cable Crunch
- **THEN** it says "Cable Crunch, 35 kg × 14, 9 Dec 2026. Rep record, more weight for these reps. Best set, 490 kg in one set." as one button

### Requirement: The Records number opens the list
The number "Records" at the top of Profile SHALL look tappable and SHALL open the Records page.

#### Scenario: Tap on the number
- **WHEN** a member taps "Records 711" at the top of Profile
- **THEN** it reacts at once, the Records page opens, and Back returns to Profile

#### Scenario: Double tap
- **WHEN** she taps the number two times fast
- **THEN** the page opens one time

#### Scenario: still works: the Records row under Your progress
- **WHEN** she taps the row "Records" under "Your progress"
- **THEN** the Records page opens, as before

#### Scenario: still works: See all from the month report
- **WHEN** she opens the records of September 2026 from the month report
- **THEN** the page lists only that month, the line says "14 records from 5 exercises in September 2026, newest first", and "See all 711 records" opens the whole list

#### Scenario: still works: the finish screen line
- **WHEN** she finishes a workout with records on 2 lifts
- **THEN** the line still says "2 lifts beat their best"

#### Scenario: still works: the month report heading
- **WHEN** she opens the report of a month with records on 4 lifts
- **THEN** its heading still says "4 lifts beat their best"

#### Scenario: still works: the records on workout cards
- **WHEN** she adds up "Records" of all her workout cards
- **THEN** the sum is the number at the top of Profile

#### Scenario: still works: the records on an exercise page
- **WHEN** she opens the page of an exercise
- **THEN** its records show the same labels, numbers and grey texts as before

#### Scenario: still works: the record pop-up
- **WHEN** a set beats a best during a workout
- **THEN** the pop-up shows the same words as before
