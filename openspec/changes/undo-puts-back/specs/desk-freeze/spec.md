# Freeze and extra days at the desk

## ADDED Requirements

### Requirement: One freeze is given one time
"Freeze / extra days" SHALL add days only to the last day that the page shows.

#### Scenario: two desks at the same moment
- WHEN two desks open the page for one plan and each adds 7 days
- THEN the plan gets 7 days, and the second desk reads that the plan was changed and when it ends now

#### Scenario: the answer of the first tap was lost
- WHEN the days were saved, the page says that there is no internet, and the person taps again
- THEN no second 7 days are added, and the page says when the plan ends now

#### Scenario: still wanted
- WHEN the second desk reads the new last day and taps the button again
- THEN the days are added to the new last day

#### Scenario: still works: one desk
- WHEN nobody else changed the plan
- THEN the days are added with one tap, as before
