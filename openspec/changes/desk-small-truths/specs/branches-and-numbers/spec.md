# branches-and-numbers

States that apply: owner with two or more branches, owner with one, payments waiting, refused payment, offline, archived members, a month that is not final.

## ADDED Requirements

### Requirement: Another branch opens only when all is sent

#### Scenario: a payment waits
- WHEN one payment waits to be sent and the owner is on All branches
- THEN "Another branch opens when everything saved on this device is sent." shows one time on the page, and each "Open" to another branch is grey

#### Scenario: all is sent
- WHEN the payment is sent
- THEN the line goes and "Open" works, with no reload

#### Scenario: a member of the branch that is open now
- WHEN a payment waits and the owner taps "Open" at a member of this branch
- THEN the member's page opens

#### Scenario: a refused payment does not lock the branches
- WHEN the server refused a payment and nothing else waits
- THEN "Open" works

#### Scenario: no internet
- WHEN the device is offline after "Add branch"
- THEN "Open {name}" is grey with "Needs internet", as today, and the line about sending does not show

#### Scenario: a branch that was just added
- WHEN a payment waits after "Add branch"
- THEN "Open {name}" is grey with the same words

### Requirement: Lists of All branches say what they leave out

#### Scenario: plans that ended
- WHEN the owner picks "Plan ended (last 30 days)"
- THEN the plan that ended most recently is first

#### Scenario: a search with many finds
- WHEN a search finds more than 50
- THEN 50 rows and "Showing the first 50. Type more of the name or number." show; with exactly 50 the line does not show

### Requirement: One rule for each number

#### Scenario: new members in the Monday summary
- WHEN two people joined in the week and one of them is archived
- THEN the summary, the assistant's week answer and "Your numbers" all say 1

#### Scenario: Your growth says how it counts
- WHEN the owner reads "Active members" or "New members" on Your growth
- THEN both lines say that members archived later are counted, and only the line of "Active members" says that plans shorter than 7 days are not

#### Scenario: a month that is not final in the Excel file
- WHEN a month's renewals are not final yet
- THEN its row has all the numbers it has today, and "Not yet" in the last column "Final"

#### Scenario: clock times in the data file
- WHEN a member checked in at 7:00 am India time and the owner downloads the data
- THEN the sheet Check-ins says 07:00, and a file made at 1:00 am has the day of India in its name

### Requirement: Neighbours keep working

#### Scenario: still works: a final month keeps its figures
- WHEN a month is final
- THEN its row in the Excel file is the same as today, with "Yes" in the last column "Final"

#### Scenario: still works: totals and Fees due order
- WHEN the owner opens All branches
- THEN the totals are the same as today, "Fees due" starts with the most money, and "Plan ends in 7 days" with the soonest

#### Scenario: still works: a downloaded file is imported again
- WHEN the owner imports the file from "Download all your gym's data"
- THEN the members come in as today

#### Scenario: still works: the growth print page
- WHEN the owner shares the report
- THEN the paper shows the report only, never the update line
