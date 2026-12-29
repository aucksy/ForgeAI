## ADDED Requirements

### Requirement: Today says first who needs somebody now
The Today page SHALL show one list "Needs you" with one button on each line, and a line only when it has something.

#### Scenario: a busy day
- WHEN more than 5 kinds of jobs wait
- THEN 3 lines show with one button each, then "Show N more", and "Stopped coming" stands under them

#### Scenario: a new person stands first
- WHEN a person wants to join, another asks to be added, 2 members ask for a pause and a renewal, and a member typed a number at the poster
- THEN the lines stand in this order: join, add, the 2 requests; the number is the last line of the list

#### Scenario: one request starts with the name and its button does the next step
- WHEN one person wants to join
- THEN the line says "Neha Singh wants to join" with the plan and the price, and "Review" opens the join form, filled in
- WHEN one person asks to be added and nobody on the list has the same name
- THEN the line says "Om Prakash asks to be added", and "Add" opens the Add member form, filled in
- WHEN somebody on the list has the same name
- THEN the button says "Review" and no form opens by itself

#### Scenario: the job is done
- WHEN the desk finishes the job that a line opened
- THEN the line is gone

#### Scenario: a quiet day
- WHEN no job waits and the server has answered
- THEN the card says "Nobody is waiting for you" and "New requests show here by themselves."

#### Scenario: a request opens in place
- WHEN the desk taps the line of 2 plan requests
- THEN their card opens under the line, the button says "Close", and a second tap closes it with nothing lost

#### Scenario: the last request is answered
- WHEN the desk answers the only request of a kind
- THEN its line goes, and what the card has to say (Undo, an error, a next step) stays in view

#### Scenario: a member came in with an ended plan
- WHEN one member checked in today with an ended plan or fees due
- THEN the line names the member and the reason, and "Open" shows their page

#### Scenario: no internet
- WHEN the panel has no internet
- THEN the card says so, and never says that nobody is waiting

#### Scenario: no answer from the server
- WHEN the first look has no answer in 10 seconds
- THEN the card says "Could not look for new requests." with "Try again"

### Requirement: The members who stopped coming stand on the first screen
The Today page SHALL show up to 3 members who stopped coming, with their days away, their habit and a ready message.

#### Scenario: a member with a habit
- WHEN Meera usually comes every 2 days, has a running plan and is away for 8 days
- THEN her line says "8 days away. Usually comes every 2 days." and "Message" opens the ready message with no plan date and no fee

#### Scenario: a member who comes once a week
- WHEN a member usually comes once a week and is away for 8 days
- THEN they are not on the list

#### Scenario: a freeze or closed days
- WHEN a member is on a freeze, or nobody came to the gym on 3 or more days in a row
- THEN these days do not count as away

#### Scenario: somebody wrote already
- WHEN the desk opened the message for a member of the list
- THEN the member leaves the 3 places for 3 days, the next one comes in, and the number in the title stays

#### Scenario: a gym that writes down no visits
- WHEN the gym has no check-ins
- THEN the page says "Check members in for a few days. Then you see here who stops coming." and never that everybody comes

#### Scenario: nobody stopped
- WHEN every member with a running plan comes as usual
- THEN the title stays and the line says so

### Requirement: The rest stands in closed rows that tell their number
The Today page SHALL keep every tile, list and card of the older page in closed rows.

#### Scenario: the money of today
- WHEN the owner looks at the closed row "Today in numbers"
- THEN it shows the money and the check-ins of today, and a tap shows all tiles

#### Scenario: the front desk
- WHEN a person with the front desk key opens Today
- THEN no closed row and no tile shows a sum of money

#### Scenario: a row stays as it was left
- WHEN a person opens a row, leaves Today and comes back
- THEN the row is open in this browser for this gym and this role only

#### Scenario: a brand-new gym
- WHEN a gym has no records
- THEN the page shows "Start with your first member" and the gym code, and no zeros

#### Scenario: still works: an alert that opens one request
- WHEN the desk taps an alert about one request that stands behind "Show N more"
- THEN its line opens, the row has the ring, and its form opens as before

#### Scenario: still works: the number on the menu and the tab title
- WHEN requests wait
- THEN the menu and the tab title show the same number as before

#### Scenario: still works: the X, Undo and "seen" of the news
- WHEN news comes and the row "Latest from your members" stays closed
- THEN the news is still new; it is seen only when the row is opened

#### Scenario: still works: Visits, Your numbers and the AI Assistant
- WHEN a member is on the list of Today
- THEN the same member is on the list in Visits and in the count of Your numbers

#### Scenario: still works: every other page of the panel
- WHEN a person opens any other page or form
- THEN its cards and titles look as before

#### Scenario: still works: the owner's own choice and its "Try again"
- WHEN the owner changes the quick buttons and the save fails
- THEN the line "Could not save" with "Try again" shows as before

#### Scenario: still works: the two corner buttons on every other page
- WHEN the owner opens Members, Money or More on a phone, or any page on a computer
- THEN the poster button stands above the AI Assistant button, as before
- AND on a phone's Today page neither stands over the list; the rows "Gym code & QR poster" and "AI Assistant" open the same

#### Scenario: the number on the menu
- WHEN 1 number, 2 plan requests, 1 join request and 1 "add me" request wait, 3 members came in and 7 stopped coming
- THEN the number on "Today" and in the tab title is 5

#### Scenario: the panel in Hinglish
- WHEN the owner reads "Needs you" in Hinglish
- THEN no line and no button of the card is in English

#### Scenario: still works: the message sheet and the queue in Messages
- WHEN the owner opens "Haven't seen you" in Messages
- THEN the same new words show there
