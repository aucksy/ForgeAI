# weights-read-the-same

## ADDED Requirements

### Requirement: A set's weight shows its true decimals (today)
The set row, the target line, the records and the text of a workout SHALL show a set's weight with up to 2 decimals in kilos and 1 decimal in pounds. This is so today and it stays.

#### Scenario: The set row and the target line today
- **WHEN** a member who uses kilos has a set or a target of 41.25 kg
- **THEN** the set row shows "41.25" and the target line shows "41.25 kg"

### Requirement: One rule for a set's weight in the member app
Every place in the member app that shows the weight of one set, target, bar or load SHALL use the one rule and the one rounding of `wNum`: up to 2 decimals in kilos and 1 decimal in pounds, with no zeros at the end. The number that is saved SHALL NOT change.

Three places are outside this rule, by name:
- a gym mate's profile (`mateProfile.ts:94`) and the trainer's copy (`trainerRecent.ts`, `trainerShare.ts`): the copy has 1 decimal, because the server keeps 1;
- the coach chat (`src/ai/unitText.ts`): it is switched off;
- the example on the import page (`src/app/import/index.tsx`): "135 lb (61.2 kg)" explains the units and is not a logged set.

#### Scenario: The shared picture shows the weight that was lifted
- **WHEN** a member who uses kilos shares a workout whose top set is 11.25 kg × 10
- **THEN** the picture shows "11.25 kg × 10", as the workout page does, and never "11.3 kg"

#### Scenario: The target box and the planned weight
- **WHEN** a target or a routine row plans 21.25 kg
- **THEN** the target box, its reason and the routine page show "21.25 kg"

#### Scenario: The history of an exercise
- **WHEN** a member opens the history of an exercise with a set of 61.25 kg × 5
- **THEN** each row there shows "61.25", also in the "before:" part of a new record

#### Scenario: A member who uses pounds
- **WHEN** the same set shows for a member who uses pounds
- **THEN** the weight has 1 decimal at most, as today

#### Scenario: Two places never round one number in two ways
- **WHEN** a set of 61.235 kg shows in the set row, the target box, the weight box and the shared picture
- **THEN** each of them shows "61.24"

#### Scenario: A set in kilos of a pound plate
- **WHEN** a member who uses kilos has a set that was logged as 50 lb
- **THEN** every place shows "22.68 kg"

#### Scenario: A gym mate's profile is an exception
- **WHEN** a member opens the profile of a gym mate whose best set is 61.25 kg
- **THEN** it shows "61.3 kg", as today

#### Scenario: A new place with its own rounding is caught
- **WHEN** somebody adds a file that turns kilos into the member's unit and also rounds by itself, and the file is not on the list in the test
- **THEN** the unit test of the family fails and names the file

### Requirement: The plate calculator shows real plates
The plate calculator and the 1-rep max page SHALL show each plate with its true weight in both units.

#### Scenario: 62.5 kg on a 20 kg bar
- **WHEN** a member types 62.5 as the target with a 20 kg bar and the standard plates
- **THEN** each side shows "20" and "1.25", and no plate shows "1.3"

#### Scenario: A pound plate of 1.25
- **WHEN** a member who uses pounds has a 1.25 lb plate and it is needed
- **THEN** the plate shows "1.25"

### Requirement: The weight box is short and the saved weight stays exact
The weight box SHALL show at most 2 decimals in kilos. A set that the member does not change SHALL keep its exact saved weight.

#### Scenario: A set that was logged in pounds
- **WHEN** a member logged 135 lb, changed to kilos, and the box shows that set
- **THEN** the box shows "61.23" and the saved weight is still the exact 135 lb

#### Scenario: The member types in the box
- **WHEN** the member types "61.5" in that box
- **THEN** the saved weight is 61.5 kg

### Requirement: The body weight change equals the two weights that show
The change in a report and the change on the Body page SHALL be the difference of the two values as they show, in the member's unit.

#### Scenario: Two weigh-ins in pounds
- **WHEN** the report shows 176.4 lb and 179.1 lb
- **THEN** the change shows "+2.7", not "+2.6"

#### Scenario: The Body page and the report agree
- **WHEN** a member who uses pounds has exactly two weigh-ins, 80.3 kg and 81.0 kg, in one month
- **THEN** both screens show 177 and 178.6, and both changes say "+1.6"

#### Scenario: One weigh-in only
- **WHEN** the month has fewer than two weigh-ins
- **THEN** the report shows no body weight line and the Body page shows no change, as today

### Requirement: Neighbours of the weight rule stay as they are
The change SHALL NOT alter estimates, body weight, totals, money or whole weights.

#### Scenario: still works: a whole or half kilo reads as before (set row, target box, share picture, Statistics, quick workout)
- **WHEN** a set is 60 kg or 62.5 kg
- **THEN** every place shows "60" or "62.5" as before

#### Scenario: still works: pounds in the weight box, the 1-rep max page and the bars
- **WHEN** a member uses pounds
- **THEN** 100 kg shows as "220.5", a bar as "45 lb", and 135 typed stays "135"

#### Scenario: still works: the body weight question keeps 1 decimal
- **WHEN** a member types a body weight that looks like a slip
- **THEN** the question shows both weights with 1 decimal, as today

#### Scenario: still works: the body weight change in kilos
- **WHEN** two weigh-ins are 77.6 kg and 78.8 kg
- **THEN** the change shows "+1.2"

#### Scenario: still works: body sizes and the chart of the Body page
- **WHEN** a waist goes from 82 cm to 80.5 cm
- **THEN** the Body page says "−1.5 cm since" with the first date, and the chart has the same points as before

#### Scenario: still works: an estimate and money
- **WHEN** an estimated 1-rep max is 101.27 kg and a shop price is 1,499 rupees and 50 paise
- **THEN** they show "101.3 kg" and "₹1,499.50"
