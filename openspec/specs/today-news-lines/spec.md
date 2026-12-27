# today-news-lines Specification

## Purpose

How a person takes a news line off the page Today.

## Requirements

### Requirement: A news line on Today can be removed (F588)
"Latest from your members" on Today SHALL show an X on each line that is only news. The X SHALL take the line off Today and out of the bell's list for this person, with "Undo". A line that waits for the gym SHALL have no X.

#### Scenario: the panel stays open on Today
- **WHEN** a person joined and the owner taps the X of that line
- **THEN** the line goes at once, "Removed from your list." shows with "Undo", and the bell has the line in History

#### Scenario: Undo
- **WHEN** the owner taps "Undo" within 7 seconds
- **THEN** the line is back on Today and in the bell

#### Scenario: a new load
- **WHEN** the owner removed a line and loads the panel new, or opens it on another device
- **THEN** the line does not come back

#### Scenario: an old answer comes after the tap
- **WHEN** the panel asked for the list before the X was saved, and the answer comes after it
- **THEN** the line stays away, also when two lines are removed one after the other

#### Scenario: no internet
- **WHEN** the owner taps the X and the server does not get it
- **THEN** the line stands again on Today, and the card says "Not saved. Check your internet and try again."

#### Scenario: the fees line of today
- **WHEN** the line is "members have a fee due today"
- **THEN** it has no X on Today, and the bell keeps its "Due amount reminders" card

#### Scenario: still works: request lines on Today
- **WHEN** a person asked a question or asked to join
- **THEN** the line has no X, stays until it is done, and a tap opens it as before

#### Scenario: still works: the bell's cards
- **WHEN** a person opens the bell
- **THEN** each card has its X and "Undo" as before

#### Scenario: still works: the older list without 0098
- **WHEN** the gym server has no list for each person
- **THEN** Today shows the lines with no X, as before
