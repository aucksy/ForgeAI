## ADDED Requirements

### Requirement: HQ says which job of ours stopped
HQ's "Needs you" SHALL show one line for each job below while it does not do its work, and no line when it does.

#### Scenario: the payment look
- WHEN the 10-minute look at online payments had no good end for more than 60 minutes
- THEN HQ shows "The 10-minute look at online payments has not worked since <time>. …", red, and it counts and rings once
- AND the line goes away after the next good end

#### Scenario: one bad look
- WHEN one look fails and the next one works
- THEN HQ shows nothing

#### Scenario: the billing night
- WHEN the nightly billing job failed last night, or did not run for 54 hours
- THEN HQ shows which part is not done and since when; the line goes away after a good night

#### Scenario: the AI money of the month is used up
- WHEN a question in Help, or of a trial gym, gets no AI answer because of the limit
- THEN HQ shows who gets no answers until the new month; on the first of the month in India the line is gone

#### Scenario: the AI costs more than the mark
- WHEN all AI of this month costs more than ₹2,000
- THEN HQ shows the cost and the mark, and nothing stops

#### Scenario: still works: before the panel is updated
- WHEN there is no row or the numbers cannot be read
- THEN HQ shows none of these lines, and every other line as before

### Requirement: Prices show their paise
HQ and a gym's web page SHALL show an amount with its paise when it has some, and without them when it has none.

#### Scenario: a plan of ₹1,499.50
- WHEN a visitor opens the gym's page
- THEN the price is "₹1,499.50", the same as on the join page

#### Scenario: a payment that is 50 paise short
- WHEN HQ shows it
- THEN it says "₹0.50 less", never "₹0 less"

#### Scenario: still works: whole rupees
- WHEN the price is ₹1,500
- THEN it says "₹1,500"
