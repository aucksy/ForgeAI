# Pass visits

## ADDED Requirements

### Requirement: Pass members and their visits (today)
A member marked "Comes with a pass" SHALL have a pass company, no plan and no dues, and each of their visits SHALL count
under Visits > Pass visits for that company. The desk writes the company on a visit it makes; a visit made by the QR,
another branch or a door machine has none, and the panel reads the company from the member's page.

#### Scenario: A desk check-in of a pass member (today)
- **WHEN** the desk taps "Pass visit" on Asha's page and she is on FITPASS
- **THEN** the message says "Pass visit counted for FITPASS." and Pass visits shows one FITPASS visit

### Requirement: A past pass visit stays where it is when the member is edited
The panel SHALL keep, on the member's record, each pass company they had with its first and final day, and SHALL count a
visit that has no company of its own for the company the member had on that day.

#### Scenario: His case: the company changes and earlier QR visits stay
- **WHEN** Riya, on FITPASS since 1 November, has 12 QR visits with no saved company and the desk changes her to cultpass
  on 28 November
- **THEN** Pass visits for November shows FITPASS 12, and visits from 28 November count for cultpass

#### Scenario: The pass is unticked and earlier visits stay
- **WHEN** the desk unticks "Comes with a pass" on 28 November
- **THEN** the visits from 1 to 27 November still count for FITPASS and new visits are normal visits

#### Scenario: The pass is ticked again
- **WHEN** a member who stopped FITPASS on 10 November is ticked again on 20 November
- **THEN** the visits to 9 November and from 20 November count for FITPASS, and those from 10 to 19 November do not

#### Scenario: Unticked and ticked again on the same day
- **WHEN** the desk unticks the pass by mistake and ticks it again on the same day with the same company
- **THEN** the member's record is exactly as before and no count changes

#### Scenario: Another detail is edited
- **WHEN** the desk changes only the phone number of a pass member, including one with no saved first day
- **THEN** no pass visit changes and the first day stays as it was

#### Scenario: The member is archived and restored
- **WHEN** a pass member is archived, and later restored
- **THEN** every pass visit counts as before

#### Scenario: A removed member
- **WHEN** a member's record is gone and a visit has its own saved company
- **THEN** the visit still counts, under "A removed member"

### Requirement: Today's visit follows the member's page until midnight
The panel SHALL change the company of a visit made today when the member's pass changes today, and SHALL never do so for
an earlier day unless the owner asks.

#### Scenario: Scanned first, then the desk changes the company
- **WHEN** a member on FITPASS scans the QR at 7:00 and the desk changes them to cultpass at 7:05
- **THEN** that visit counts for cultpass

#### Scenario: A normal member becomes a pass member after the visit
- **WHEN** a member checks in at 7:00 and the desk marks them FITPASS at 10:00 the same day
- **THEN** that visit counts for FITPASS and the button says "Pass counted today"

#### Scenario: The day after
- **WHEN** the same edit happens at 00:05 the next day
- **THEN** the visit of the day before keeps its company

### Requirement: The owner can correct a company picked by mistake
The edit form SHALL show "Earlier visits" to the owner when the pass company changes or is unticked and earlier visits
count for the old company. "Keep" SHALL be picked at first. The desk and trainers SHALL see only the line that says the
visits stay.

#### Scenario: The owner moves the earlier visits
- **WHEN** the owner changes FITPASS to cultpass, picks "Move to cultpass" and saves
- **THEN** all visits since the member's first FITPASS day count for cultpass, in the table, the people list and the file

#### Scenario: The owner stops counting a wrong pass
- **WHEN** the owner unticks the pass, picks "Stop counting them" and saves
- **THEN** none of those visits is a pass visit any more

#### Scenario: The desk cannot move earlier visits
- **WHEN** a desk person changes the company
- **THEN** they see the keep line and "If FITPASS was a mistake, the owner can correct these visits on this page.", and no
  buttons to move them

#### Scenario: No earlier visits
- **WHEN** the member has no earlier pass visit
- **THEN** nothing extra shows and Save works as before

#### Scenario: The form is closed before saving
- **WHEN** the owner picks "Move to cultpass" and closes the form or the browser
- **THEN** nothing changes

### Requirement: A back-dated check-in takes the company of that day
A check-in added for an earlier day SHALL count for the pass company the member had on that day, and for none when they had
none.

#### Scenario: A missed day before a switch
- **WHEN** Riya changed from FITPASS to cultpass on 28 November and on 29 November the desk adds a visit for 20 November
- **THEN** that visit counts for FITPASS

#### Scenario: A day before the pass began
- **WHEN** the desk adds a visit for a day before the member's first pass day
- **THEN** it is a normal visit

### Requirement: One visit per person per day, the same in every place
The table, the people list, the Excel file and the member's tile SHALL use one shared count: one visit per person per day,
the earliest saved when there are two.

#### Scenario: QR and desk on the same day
- **WHEN** two saved visits exist for one member on one day
- **THEN** each place counts one visit, for one company

#### Scenario: The member's tile after a switch
- **WHEN** a member had 9 FITPASS visits and 3 cultpass visits this month and is on cultpass now
- **THEN** the tile says "Pass visits this month" 3 and "For cultpass"

### Requirement: Visits saved without a company are shown honestly
The panel and the server SHALL NOT write a company into an old visit that has none. The Pass visits page SHALL say how many
visits of the shown month have none.

#### Scenario: A month with such visits
- **WHEN** 3 of the visits counted in December have no saved company
- **THEN** a line under the table says "3 of these visits were saved without a pass company. We count them for the company
  on the member’s page, so match them with the company’s statement."

#### Scenario: A month with none
- **WHEN** every counted visit has its own company
- **THEN** the line does not show

### Requirement: Edits made without internet follow the same rules
A member edit kept on the device SHALL carry the pass record and today's visit when it is sent, and SHALL NOT put back a
value the desk did not change.

#### Scenario: The company is changed without internet
- **WHEN** the desk changes FITPASS to cultpass with no internet and the internet returns 10 minutes later
- **THEN** the server gets the new company, the FITPASS days and today's visit, and the counts match what the desk saw

#### Scenario: Only the phone number was changed without internet
- **WHEN** one desk edits a phone number offline while another desk changes the same member to cultpass
- **THEN** both changes are kept and the member stays on cultpass

#### Scenario: Two devices change the company
- **WHEN** both change it and one was offline
- **THEN** the later change is kept whole (company, first day and earlier companies together) and the desk reads the
  existing line about the other device

### Requirement: Every new visit saves its own company on the server
After 0181 is live the server SHALL save the pass company on each new visit, whichever way it is made, from the member's
record of the same gym for that day, and SHALL refuse to change a past visit to a company that the member's record does not
show for that day.

#### Scenario: The four ways a visit is made
- **WHEN** a pass member checks in by the QR, at the desk, at another branch's desk, or at the door machine
- **THEN** the saved visit names their company; a normal member's visit names none

#### Scenario: An old panel page is still open
- **WHEN** a panel page opened before this change edits the member's company
- **THEN** the visits that already name a company keep it

#### Scenario: A device sends another company for a past day
- **WHEN** a device sends a past visit with a company the member did not have that day, or with none
- **THEN** the saved company stays

#### Scenario: A door machine sends old entries late
- **WHEN** entries of 20 November arrive on 29 November, after a switch on 28 November
- **THEN** they name the company of 20 November

#### Scenario: A visit that was undone
- **WHEN** a check-in is undone and the member scans again the same day
- **THEN** the new visit takes the company of now, not of the undone one

### Requirement: The panel is safe before and after the live database change
The panel part SHALL work fully with 0181 not live, and 0181 SHALL be safe with an older panel.

#### Scenario: The panel is live and 0181 is not
- **WHEN** QR visits still arrive without a company and the member is edited in the new panel
- **THEN** the counts of past days do not move

#### Scenario: The database change is undone
- **WHEN** 0181 is taken back
- **THEN** visits already saved keep their company and new ones are read by the member's dates

### Requirement: Neighbours still work
Every journey that reads or writes visits or pass members SHALL work as before this change.

#### Scenario: still works: renewals, dues and the at-risk list leave pass members out
- **WHEN** a member is a pass member now
- **THEN** they are not on the renewal, dues or at-risk lists; after an untick they are judged as a normal member again

#### Scenario: still works: undo a check-in and check in again
- **WHEN** the desk undoes a visit in the register and checks the member in again
- **THEN** one visit remains, with the company of that day

#### Scenario: still works: an offline check-in is sent once
- **WHEN** a check-in made offline is sent and another desk already has that day
- **THEN** one visit remains

#### Scenario: still works: import fills blank details
- **WHEN** an import fills blank details of a pass member
- **THEN** the pass company, its dates and all visits stay

#### Scenario: still works: undo an import
- **WHEN** an import is undone
- **THEN** its members go as before, and visits that name a company show under "A removed member"

#### Scenario: still works: a member of another branch checks in here
- **WHEN** the desk checks in a visitor from another branch
- **THEN** the visit is kept in their own branch, with the company from their own branch's record

#### Scenario: still works: remove a test member
- **WHEN** a test member is removed completely
- **THEN** the member and their visits go, and nothing is saved on the removed visits

#### Scenario: still works: the member app says "FITPASS member"
- **WHEN** a pass member opens the Gym tab
- **THEN** it reads as before

#### Scenario: still works: the assistant and the door machine list
- **WHEN** the owner asks who has no plan, or the door machine list is built
- **THEN** pass members are treated as before

#### Scenario: still works: gym paused by MettleUp
- **WHEN** a paused gym saves an edit or a check-in
- **THEN** it is refused with the same words as before

#### Scenario: still works: the nightly backup and the busy-hours chart
- **WHEN** the backup runs or the busy-hours chart is read
- **THEN** both hold every visit as before
