## ADDED Requirements

### Requirement: Days when nobody came to the gym do not count as staying away
In a gym that uses its register, 3 or more days in a row with no visit of anybody SHALL NOT count in how long a member has been away, on every list, count, message group and answer of the panel.

#### Scenario: the gym was closed for 7 days
- WHEN 40 members came the day before a closure of 7 days, and the gym opens again
- THEN none of them is on "Losing the habit", in "Stopped coming", in "Not seen for 10+ days" or in the menu count

#### Scenario: the member really stays away
- WHEN one of them has not come for 9 more days after the opening
- THEN the member is listed, and the sentence names the true days since the last visit

#### Scenario: a usual week
- WHEN the gym is closed each Sunday
- THEN every list is as before this change

#### Scenario: a gym that writes down only some visits
- WHEN fewer than half of the 56 days before an empty stretch have a visit, or the register is empty each Friday to Sunday
- THEN every list is as before this change

#### Scenario: a long closure
- WHEN the gym is closed for 35 days, after 8 weeks with a full register
- THEN none of the 35 days counts, before and after the first check-in of the opening day

#### Scenario: one of two branches is closed
- WHEN branch A is closed for 7 days and 3 of its members train at branch B
- THEN the 7 days do not count for the other members of A

#### Scenario: the AI Assistant
- WHEN the owner asks who has not come for 10 days, soon after a closure
- THEN the same people as on Visits are named, and the headline says that days when nobody came are not counted

#### Scenario: a new member and a closure
- WHEN a member joined 12 days ago, came 1 time, 9 days ago, and the gym was closed for the last 7 days
- THEN the member is not "Not settled in" because of the closed days

#### Scenario: a freeze and a closure together
- WHEN a freeze ended on day 3 of a 7-day closure
- THEN the days are counted from the end of the freeze, without the closed days after it

#### Scenario: nobody is on the list after a closure
- WHEN nobody checked in for 3 days or more, up to yesterday or until less than a week ago, and no member is on the list
- THEN the empty list names these days and asks to add visits that were not written down, and does not say that everybody is coming as usual

### Requirement: The colour of "Last visit" agrees with the label
On a member's page, "Last visit" SHALL be red for a member with a running plan only when the label is "Slipping", "Gone quiet", or "Not settled in" after 14 days away.

#### Scenario: a weekly member after 15 days
- WHEN a member who comes one time a week was last here 15 days ago
- THEN the label is "Training" and "Last visit" is not red

#### Scenario: a new member who stopped
- WHEN a member joined 20 days ago and came 1 time, 16 days ago
- THEN the label is "Not settled in" and "Last visit" is red

#### Scenario: no plan runs
- WHEN the plan ended and the last visit was 14 days ago
- THEN "Last visit" is red, as before
