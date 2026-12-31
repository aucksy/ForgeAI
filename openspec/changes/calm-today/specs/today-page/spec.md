## ADDED Requirements

### Requirement: Today says first who needs somebody now
The Today page SHALL show one list "Needs you" with one button on each line, and a line only when it has something.

#### Scenario: a busy day
- WHEN more than 5 kinds of jobs wait
- THEN 3 lines show with one button each, then "Show N more" with the names of the first two hidden jobs, and "Stopped coming" stands under them

#### Scenario: a new person stands first
- WHEN a person wants to join, another asks to be added, 2 members ask for a pause and a renewal, and a member typed a number at the poster
- THEN the lines stand in this order: asks to be added, wants to join, the 2 requests; the number is the last line of the list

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

#### Scenario: the person has a plan already
- WHEN a person wants to join and is on the list with a plan now or later
- THEN "Review" shows the row with "Close the request", and no membership form opens by itself

#### Scenario: a join request for a later day
- WHEN the only join request waits for a day in 20 days
- THEN a quiet line says "1 join request for a later day" and opens Enquiries, and the card still says "Nobody is waiting for you"

#### Scenario: a form is open when an alert is tapped
- WHEN the desk has a half-filled form open and the alert of another job opens Today
- THEN the form and its words stay; when it is closed, the line of the alert opens

#### Scenario: the PIN question is closed before the records are read
- WHEN the front desk opens the alert of a join request, signs in with a one-time code, and closes or saves the PIN question while the gym's records are still being read
- THEN the line of the request opens first, and the request's form opens in it, where it can be seen and used, on a phone and on a computer

#### Scenario: a form that opens late
- WHEN the desk taps "Make member", "Call later" or "Decline", and opens another line or closes the line before the state of the online payments is known
- THEN the form opens where the desk sees it, its line is the open one, and after it is closed the page scrolls

#### Scenario: an answer in words that comes late
- WHEN the desk taps "Call later" or "Decline", opens another line, and the online payments cannot be read
- THEN the line of the request opens again, and the desk reads "Could not check their online payment. Check your internet and try again."
- AND for "Make member" the question "Did Neha pay online?" opens there, with "Check again"

#### Scenario: a late form and another form
- WHEN the desk has the form of another person open when that answer comes
- THEN nothing opens over it, nothing typed is lost, and the request still has its button

#### Scenario: two alerts, one after the other
- WHEN the desk taps an alert, and then a second alert before the form of the first one is open
- THEN the page goes to the request of the second alert, and the form of the first one does not open

#### Scenario: a pause at the front desk
- WHEN one member asks for a pause and the front desk looks at Today
- THEN the button says "Open" and the small line says "Only the owner can approve a pause."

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

#### Scenario: the records of the gym are not answered
- WHEN the newest read of the gym's records failed, and the lists were answered
- THEN the card says "Could not look for new requests." with "Try again", never that nobody is waiting, and "Try again" reads the records too

#### Scenario: no answer from the server
- WHEN the first look has no answer in 10 seconds
- THEN the card says "Could not look for new requests." with "Try again"

#### Scenario: one list is not answered
- WHEN the server answers all lists but the plan requests
- THEN the card says "Could not look for new requests." and never that nobody is waiting; the list is asked again at the next look

### Requirement: The members who stopped coming stand on the first screen
The Today page SHALL show up to 3 members who stopped coming, with their days away, their habit and a ready message.

#### Scenario: a member with a habit
- WHEN Meera usually comes every 2 days, has a running plan and is away for 8 days
- THEN her line says "8 days away. Usually comes 4 times a week." and "Message" opens the ready message with no plan date and no fee

#### Scenario: a member who comes once a week
- WHEN a member usually comes once a week and is away for 8 days
- THEN they are not on the list

#### Scenario: a gym where few members check in
- WHEN a gym has 10 or more members with a running plan, and fewer than half of them were checked in in the last 8 weeks
- THEN only a member with 4 visits or more can be on the list, and an empty list says "Fewer than half of your members are checked in. So this list can show only members who come often. Check in more members to see who else stays away."

#### Scenario: a member who comes two times a week
- WHEN a member comes on Tuesday and Thursday and is away for 7 days
- THEN they are not on the list before the 10th day

#### Scenario: the first days of a register
- WHEN a gym began to check members in 5 days ago and a member of last year has no visit
- THEN this member is not on the list before the 14th day of the register, and an empty list says "You began check-ins less than 2 weeks ago. After 2 weeks you see here who stops coming."

#### Scenario: a freeze or closed days
- WHEN a member is on a freeze, or nobody came to the gym on 3 or more days in a row
- THEN these days do not count as away

#### Scenario: somebody wrote already
- WHEN the desk opened the message for a member of the list
- THEN the member leaves the 3 places for 3 days, the next one comes in, and the number in the title stays

#### Scenario: a gym that writes down no visits
- WHEN the gym has no check-ins
- THEN the page says "Check members in for a few days. Then you see here who stops coming." and never that everybody comes

#### Scenario: a line is read alone
- WHEN 10 members came in today and 3 of them have an ended plan or fees due
- THEN the line says "3 members came in with an ended plan or fees due", also under "Show 5 more", so that it never looks like the number "10 came in"

#### Scenario: nobody stopped
- WHEN nobody is on the list
- THEN the title stays and the line says "Nobody stopped coming.", and it sends the reader to "Plans to renew" only when that row is on the page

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

#### Scenario: still works: a payment that is not saved
- **WHEN** a payment of a member could not be saved on this device, and this member is the one person of a line ("came in today", "fees due today", "plan ends today")
- **THEN** the line says "A payment or plan of this member is not saved. Open their page first.", as their row in "Plans to renew" and "Fees to collect" does

#### Scenario: still works: a line that MettleUp sent
- **WHEN** the latest news holds a line from MettleUp and not from a member
- **THEN** the row reads "Latest from your members and MettleUp"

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
