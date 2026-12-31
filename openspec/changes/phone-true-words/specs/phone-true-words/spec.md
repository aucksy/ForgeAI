## ADDED Requirements

### Requirement: A plan in the renew list shows its price
The member app SHALL show the gym's own price on each plan of "Renew my plan" and "Choose a plan" when the gym gave that plan a price, also when the gym takes money only at the desk.

#### Scenario: renew at a gym that takes money at the desk
- **WHEN** a member with a plan opens "Renew my plan" and Gold costs ₹4,500 for 3 months
- **THEN** the row reads "3 months · ₹4,500", the text says "Pick a plan. The desk sets it up and tells you the total. You pay at the desk." and the button says "Send to the desk"

#### Scenario: a first plan at the same gym
- **WHEN** a person who never had a plan opens "Choose a plan"
- **THEN** each row shows its price and the text also says "The desk may add a joining fee."

#### Scenario: a plan with no price
- **WHEN** the gym left the price empty or made it ₹0, or an old server sends none
- **THEN** the row shows only the length, and with no price in the whole list the text is as before: "Pick a plan. The desk sets it up, and you pay at the desk."

#### Scenario: still works: renew online, pause, take back a request
- **WHEN** the gym takes money online, or the member pauses or takes a request back
- **THEN** the list, "How you pay", the pause page and the buttons are as before

### Requirement: Words name only what is there and what is true
The member app SHALL name a button, page or folder only when it exists at that moment, and SHALL say that something was saved only when it knows.

#### Scenario: the save window is closed without saving
- **WHEN** a member taps "Save the backup file" and closes the phone's window
- **THEN** the page says "Your file is ready" with its name and size, and tells them to tap "Save the backup file" again if they did not choose a place

#### Scenario: a full Drive or a damaged Drive backup
- **WHEN** Google says that the Drive is full, or a backup from Drive or from a file cannot be read
- **THEN** the words name no "Back up now" and, for Drive, no file to pick; the damaged one says that nothing was changed and gives contact@mettleup.fit

#### Scenario: a backup file whose end is missing
- **WHEN** a member picks a MettleUp backup file that is cut off, as after a download that stopped
- **THEN** the page says the same as for a damaged file, and does not tell them to pick the file that starts with "mettleup-backup"

#### Scenario: setup, sounds and reminders
- **WHEN** a member reads the kilograms or pounds page, the "Workout sounds" row, or the phone's own page for workout reminders
- **THEN** they read "Settings", "A sound when rest is over" and "Settings → Reminders"

#### Scenario: a workout saved as a routine while the plan is called "My routines"
- **WHEN** the followed plan is called "My routines" and the member saves a workout as a routine without another pick
- **THEN** the message names "Other routines", the folder it is in; after the finish page the card says "Next time, find it on the Workout tab."

#### Scenario: still works: the picker, the routine limit, "Open routine"
- **WHEN** the member picks a folder or the plan, or is at the routine limit
- **THEN** the message names that folder or the plan, and the limit page opens as before

### Requirement: A failure gives a way to reach MettleUp
The member app SHALL give contact@mettleup.fit when a help message fails on our side, on the page "We couldn't find this gym", and when a screen crashes.

#### Scenario: our server fails while a help message is sent
- **WHEN** the server answers with an error
- **THEN** the message stays in the box and the line gives the address

#### Scenario: a code that no gym has
- **WHEN** a member comes to the page "We couldn't find this gym"
- **THEN** under the buttons one line gives the address, and both buttons work as before

#### Scenario: a screen crashes
- **WHEN** a screen cannot be drawn, or the whole layout cannot
- **THEN** "Try again" comes first and one line under the buttons gives the address

#### Scenario: still works: help message, join and check-in with a wrong code, a crash
- **WHEN** a help message is sent or is refused with a reason, or the member taps a button of the "no gym" card or of the crash page
- **THEN** the thanks, the reason and each button are as before
