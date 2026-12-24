# import-plans

## ADDED Requirements

### Requirement: An import makes plans and receipts from the sheet (today)
The panel SHALL make a membership from a row that has a plan and enough dates, SHALL use a plan of the same name when the gym has one, and SHALL keep a plan that it cannot date in the member's notes. Only the owner can add plans and payments this way.

#### Scenario: still works: names that were read right stay right
- **WHEN** a sheet has the names "3 Months", "6 Monthly", "3 monthly", "Quarterly Gym", "Half Yearly", "Annual + PT", "1 yr", "45 days", "1 week", "Monthly", "Package 12-Month", "Offer 3-Months", "3 - 6 Monthly", "Gold 1500,3 Months" and "3 Days Trial - Monthly Batch"
- **THEN** the lengths are 3, 6, 3, 3, 6, 12 and 12 months, 45 and 7 days, 1, 12, 3, 6 and 3 months, and 3 days, as before

#### Scenario: still works: a plan without a length and without an end date
- **WHEN** a row has the plan "Gold", a start date and no end date
- **THEN** no membership is made and the plan stays in the notes

#### Scenario: still works: undo of an import
- **WHEN** the owner taps "Undo this import"
- **THEN** the plans, members and receipts of that file go and stay as they did before this change

### Requirement: A price, a time or a weekly habit is never read as a length
The panel SHALL read a plan's length from its name only from a number that belongs to a length word, and SHALL leave out prices, times of day and "days a week".

#### Scenario: a price before the word (the reported case)
- **WHEN** a row has "Gold 1500 Monthly", start 1 Dec 2026 and no end date
- **THEN** the member's plan ends on 31 Dec 2026, and the new plan is 1 month long for later sales

#### Scenario: other ways to write a price
- **WHEN** the names are "999 Monthly", "₹500 Monthly", "1,500 Monthly", "Rs 1500 monthly" and "1200 Yearly"
- **THEN** the lengths are 1, 1, 1, 1 and 12 months

#### Scenario: days a week
- **WHEN** the names are "3 Days a Week Monthly", "Monthly 3 Days", "5 days/week 3 months" and "3x week quarterly"
- **THEN** the lengths are 1, 1, 3 and 3 months

#### Scenario: time of day
- **WHEN** the names are "Morning 6-7 Monthly", "Morning Plan 6-7 Monthly", "Evening 6pm-7pm 3 months", "24x7 Monthly", "24/7 Monthly" and "24×7 Monthly"
- **THEN** the lengths are 1, 1, 3, 1, 1 and 1 months

#### Scenario: a comma, a plan number and a plus
- **WHEN** the names are "Gold,3 Months", "Plan 2 - 6 Monthly", "12+3 Months" and "12+1M"
- **THEN** the lengths are 3, 6, 15 and 13 months

#### Scenario: a length beside a number of days
- **WHEN** the names are "5 Days 3 Months", "5 Days, 3 Months" and "15 Days/Month"
- **THEN** the lengths are 3, 3 and 1 months

#### Scenario: a length in Hindi words
- **WHEN** the names are "3 Mahine", "6 Mahina" and "2 Saal"
- **THEN** the lengths are 3, 6 and 24 months

#### Scenario: only days a week, with both dates in the sheet
- **WHEN** a row has "3 days a week", start 1 Dec 2026 and end 31 Dec 2026
- **THEN** the length is 1 month, from the dates

#### Scenario: the gym has a plan of that name
- **WHEN** the gym has a plan "Gold 1500 Monthly" already
- **THEN** its length does not change

### Requirement: The owner sees the length of each new plan before the import
The panel SHALL list each plan that the file will make, with its length, before the list is added.

#### Scenario: the owner reads the preview
- **WHEN** a file has two plan names that the gym does not have
- **THEN** "New plans from this file:" stands under "Plans and payments" with both names and lengths, and a line says how to correct a wrong length

#### Scenario: many new plans
- **WHEN** a file has 11 new plan names
- **THEN** 8 lines and "and 3 more" show

#### Scenario: a member stands in the file more than once
- **WHEN** a member's second row has another new plan name
- **THEN** that plan is in the list too, as the import will make it

#### Scenario: a file for several branches
- **WHEN** the rows go to two branches and both get the new plan "Gold 3 Months"
- **THEN** there is one line for each branch, with its name

#### Scenario: rows with dates and no plan name
- **WHEN** a file has no plan column
- **THEN** the line says that rows with no plan name get the plan "Imported plan", with its length, and no line asks to correct a plan name when it is the only one in the list

#### Scenario: the list cannot be worked out
- **WHEN** the trial run of the import fails
- **THEN** a line says that the lengths could not be read and to look at the Plans page after the import; the import itself still works

#### Scenario: no new plan
- **WHEN** the gym has every plan name of the file
- **THEN** the list does not show

#### Scenario: the owner corrects the file
- **WHEN** the owner changes a plan name in the file and chooses the file again
- **THEN** the list shows the new name and length, and nothing of the first file

#### Scenario: still works: the front desk sees no plans to add
- **WHEN** staff open the same file
- **THEN** they read today's sentence that only the owner can add plans, and no list

Not a case here: trainer (no import page), offline (import needs internet, as today), and all states of the member app.
