## ADDED Requirements

### Requirement: A list that is cut says so
The panel's Shop and HQ's Feedback and Leads SHALL say that they show the newest rows when the list is full, and only then.

#### Scenario: a full list
- WHEN Shop has 300 orders, HQ Feedback 200 messages, or HQ Leads 300 leads
- THEN one line says that the newest ones show

#### Scenario: one row less
- WHEN the list has one row less
- THEN the line does not show

### Requirement: A new batch can always be added on a phone
"+ New batch" SHALL be the first choice of the batch row.

#### Scenario: five batches on a phone of 360 points
- WHEN the desk opens "Edit member" in a gym with five batches
- THEN "+ New batch" is inside the screen, and a tap opens the box "New batch name"

#### Scenario: still works: the member's own batch
- WHEN the member has a batch
- THEN that batch is the chosen one

### Requirement: The right to use a picture is said where it is picked
The panel SHALL say at the logo, the product photo and the web page's photos that the gym uses only what it has the right to use.

#### Scenario: a first photo
- WHEN the owner opens one of the three places
- THEN the sentence stands under or above the button, before a picture is picked
