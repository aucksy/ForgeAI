# The total of one workout

## ADDED Requirements

### Requirement: What the number is (today)
The kg of a workout SHALL be weight × reps of each set, added up, without warm-up sets. Two dumbbells and both sides count when the exercise is counted that way, exercises like pull-ups and dips count the body weight that the member logged, and the help of an assisted machine is taken off. A gym mate gets the number without body weight, because body weight is private.

#### Scenario: the number does not change
- WHEN a member opens the same workout in the old and in the new version
- THEN the number is the same

### Requirement: One workout's number is named as a total
Each label over the kg of one workout SHALL say "Total kg lifted", or "Total lb lifted" for a member who counts in pounds.

#### Scenario: workout in the list of Profile
- WHEN a member looks at a workout with kg in the list on Profile
- THEN it says "Total kg lifted" over the number, and no label "Kg lifted" stands on a workout

#### Scenario: page of a workout
- WHEN a member opens that workout
- THEN the page says "Total kg lifted" over the same number

#### Scenario: after a workout
- WHEN a member finishes a workout with kg
- THEN the orange card says "Total kg lifted"

#### Scenario: member who counts in pounds
- WHEN the unit of the member is pounds
- THEN each of these places says "Total lb lifted"

#### Scenario: workout without kg
- WHEN a workout has only reps, time or a distance
- THEN it shows Reps or Distance as before, and no "Total kg lifted"

#### Scenario: gym mate's workout
- WHEN a member opens the page of a gym mate who shares workouts
- THEN each workout with kg says "Total kg lifted"
- AND the page says once "Body weight is not counted."

#### Scenario: missing body weight
- WHEN a workout has pull-ups and no body weight is logged
- THEN the page says "Log your body weight so pull-ups and dips count in your total kg lifted."

#### Scenario: only pull-ups and no body weight
- WHEN a workout has only pull-ups and no body weight is logged
- THEN no kg shows, no help line shows, and the line about the body weight stands there

### Requirement: The page of a workout says how the number is made
Under the numbers the page SHALL say how the total is made, with an example in the member's unit and only the extra facts that are true for this workout.

#### Scenario: plain workout
- WHEN a workout has only sets with one bar and no warm-up
- THEN the line is "Total kg lifted is weight × reps, all sets added up. Example: 60 kg × 10 reps = 600 kg."

#### Scenario: warm-up in the workout
- WHEN a warm-up set is in the workout
- THEN the line also says "Warm-up sets do not count."

#### Scenario: two dumbbells
- WHEN the workout has a counted set where the member types one of two dumbbells
- THEN the line also says "Both dumbbells count: two of 20 kg are 40 kg."

#### Scenario: one side at a time
- WHEN the workout has a counted set where the member types the reps of one side
- THEN the line also says "With one side at a time, both sides count."

#### Scenario: pull-ups with a known body weight
- WHEN the workout has pull-ups or dips and a body weight is logged
- THEN the line also says "Exercises like pull-ups and dips also count your body weight."

#### Scenario: assisted machine
- WHEN the workout has a counted set on an assisted pull-up or dip machine and a body weight is logged
- THEN the line also says "Exercises like pull-ups and dips also count your body weight. The help of an assisted machine is taken off."

#### Scenario: no kg, no line
- WHEN the workout shows no kg
- THEN no help line shows

States that do not apply: new, signed out, verified, gym plan, request pending, slow network, second phone. The number and its words come from the phone only.

### Requirement: Other numbers keep their words
Numbers that are not one workout's total SHALL keep the words "kg lifted".

#### Scenario: still works: Chart words, report words, ranking words
- WHEN a member reads the chart, a report, one exercise or the gym ranking
- THEN it says "Kg lifted" as before

#### Scenario: still works: Orange card after a workout
- WHEN a workout beats the previous one
- THEN the card shows the number once, with "+... kg more than previous", as before

#### Scenario: still works: Facts line and coach note
- WHEN a member finishes a workout
- THEN the facts line and the coach's text read as before

#### Scenario: still works: Gym mate page
- WHEN a member opens the page of a gym mate
- THEN names, dates, times and exercises are as before

#### Scenario: still works: Share picture
- WHEN a member shares a workout as a picture
- THEN the picture says "KG LIFTED" and has the same number as before

#### Scenario: still works: App update
- WHEN a member updates from the version in the store
- THEN each old workout is there with the same number, under the new words
