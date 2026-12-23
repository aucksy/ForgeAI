## ADDED Requirements

### Requirement: Lowercase member lines say "previous", never "last", for a workout

User states: any member (new, with workouts, metric or imperial), Android and iPhone; gym owners and staff for the
poster; any visitor for the website.

#### Scenario: the rest-days tile
- **WHEN** a member opens Calendar 2 days after a workout
- **THEN** the tile says "2 days" with "since previous workout" under it

#### Scenario: a long break
- **WHEN** a member's Bench Press was 6 weeks ago
- **THEN** the Target reason says "6 weeks since your previous Bench Press. ..." or "Your previous Bench Press was 6 weeks ago. ..."

#### Scenario: the finish coach line
- **WHEN** a push workout lifts 5% more than the previous push workout
- **THEN** the line says "5% more kg lifted than your previous push workout (10,000 kg)."

#### Scenario: an engine coach reason
- **WHEN** the old coach plan gives the same weight and one more rep after 60 kg × 8
- **THEN** it says "You did a solid 60 kg × 8 in your previous workout — keep the same weight and go for 9 reps this workout."

#### Scenario: the gym poster and the website
- **WHEN** a gym owner opens the member poster, or a visitor opens the member website
- **THEN** the headline says "Beat your previous workout."

#### Scenario: still works: time windows and other kept words
- **WHEN** a line says "in the last 30 days", "Last 7 days", "last name", "last seen", "last came", "Last sent" or a body-weight "your last"
- **THEN** it keeps its words

#### Scenario: still works: numbers, targets and order
- **WHEN** a member opens the same screens, targets and share text
- **THEN** the numbers, dates, targets and order are the same as before; only the words changed

#### Scenario: still works: old saved coach cards
- **WHEN** a coach plan card was saved with the old words
- **THEN** it shows its saved words, as before
