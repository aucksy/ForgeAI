# visit-lists

## ADDED Requirements

### Requirement: A freeze is not staying away
The panel SHALL not list a member as stopped coming while a freeze runs, and SHALL count from its last day after that. A freeze ends on its last day, on the second visit day after it began, or with the plan, whichever comes first. For a freeze given by hand, visits end it only when the member came back after 8 or more days away; the second visit day is then counted from the day he came back. For a pause from the app, every visit day after its first day counts.

#### Scenario: ill with a freeze (the reported case)
- **WHEN** Asha usually comes every 2 days, last came 12 days ago, and got "Freeze - medical" of 15 days 11 days ago
- **THEN** she is not in "Losing the habit", not in the group "Stopped coming", and the WhatsApp box offers no "Haven’t seen you"

#### Scenario: every day of the freeze
- **WHEN** any day up to the last day of the freeze comes
- **THEN** she is not listed

#### Scenario: away after the freeze
- **WHEN** the freeze ended 10 days ago and she did not come
- **THEN** she is listed, and the line names the true days since her last visit

#### Scenario: comes in once while ill
- **WHEN** a member with a freeze of 15 days comes in once on day 5
- **THEN** the freeze goes on, and he is listed on day 25 at the earliest

#### Scenario: really back
- **WHEN** a member with a freeze of 30 days comes on days 18, 19 and 20 and then stops
- **THEN** the freeze is over on day 19, and he is listed on day 30

#### Scenario: travel, told before (accepted)
- **WHEN** a member who trains as usual gets 15 days on day 0, trains on days 1 and 2, and then stays away
- **THEN** the freeze goes on until day 15, and he is listed on day 25

#### Scenario: a second freeze inside the first
- **WHEN** a member gets 15 days on day 0 and 30 more on day 3, and never comes
- **THEN** the freeze ends on day 45, and he is listed on day 55

#### Scenario: days owed back, and she trains again
- **WHEN** Meena was away for 19 days, came back on day 0, got 15 days on day 0, comes on days 1, 2 and 3, and then stops
- **THEN** she is listed on day 13, as without a freeze

#### Scenario: days owed back, and she never comes again (accepted)
- **WHEN** Meena came only on day 0
- **THEN** she is listed on day 25, after the 15 days

#### Scenario: not "Not settled in" for the ill days
- **WHEN** a member joined on day -10, came on -9 and -7, got 14 days on day 0, and comes on day 15
- **THEN** the member is not listed as "Not settled in" on days 15 to 20

#### Scenario: a pause that the owner gave by hand
- **WHEN** the owner taps "Yes, close the request" for a pause
- **THEN** the days of the request count as the freeze, not the day on which the days were given

#### Scenario: a pause approved from the app
- **WHEN** a pause of 10 days starts 12 days after the approval and the member trains until then
- **THEN** the member is not listed during the pause

#### Scenario: never came
- **WHEN** a member joined 20 days ago, never came, and got a freeze of 15 days 10 days ago
- **THEN** the member is not listed until 6 days after the last day of the freeze

#### Scenario: free words from the assistant
- **WHEN** the reason is "was ill"
- **THEN** it counts as a freeze; "Gift - extra days" and a reward do not

#### Scenario: a gift after a freeze
- **WHEN** a gift, a reward or a second freeze follows
- **THEN** the first freeze keeps its days

#### Scenario: the member's page
- **WHEN** a freeze runs and the last visit is 2 days ago or longer
- **THEN** the label says "On a freeze" and "Last visit" is not red; after the freeze, the label is 'Not back yet' until she comes or is listed, from the day that her last visit is as long ago as the list allows her (10 days for most members; before that it is "Training", as for every member); the red is as before; with a visit today or yesterday both are as before

#### Scenario: still works, a member with no freeze
- **WHEN** a member has no freeze, and all visits lie inside one run of plans
- **THEN** every list, number and sentence is as before

### Requirement: A new plan after a gap starts a new count
The panel and the assistant SHALL count days away from the first day of the running plan when it is later than the last visit.

#### Scenario: renewed after a gap (the reported case)
- **WHEN** Ravi last came 60 days ago and his new plan began 2 days ago after a gap
- **THEN** he is not on Today, Visits, the menu number, "Stopped coming" or the assistant's "no visit in 10 days"

#### Scenario: a freeze on the old plan
- **WHEN** the old plan had a freeze of 30 days and ended, and after a gap the new plan began 12 days ago
- **THEN** the assistant names him, with "Last came 60 days ago"

#### Scenario: still works, renewed without a gap
- **WHEN** the plans follow each other and the last visit was 11 days ago
- **THEN** he is named, as before

#### Scenario: still works, joined today
- **WHEN** a member joined today and did not come yet
- **THEN** the member is not named
