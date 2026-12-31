## ADDED Requirements

### Requirement: The sharing switches can always be reached
While the member is in a gym, Settings SHALL show the row "What my gym can see". Its line SHALL speak of the leaderboard only after the leaderboard answered in this run of the app; before that, and at a gym with no leaderboard, it says "What you share with your gym". Each switch that is on SHALL show on its page, also offline, and SHALL stay until the page is left. The page itself (which switch shows when, and what it says with no answer) is the page of R-1302 (openspec/changes/server-fault-words). The paragraph about what the gym always sees SHALL be on the page in each case. The line under the trainers switch SHALL name everything that the phone can send, and be the short one only when the gym's server said that it takes no recent workouts.
#### Scenario: F1 a gym with no leaderboard
- **WHEN** the gym has no leaderboard, it has the trainer view, and the member opens Settings
- **THEN** the row shows with "What you share with your gym" under it, and its page shows "Share my workouts with my trainers", which can be switched off
#### Scenario: F1b offline with the name switch on
- **WHEN** the phone is offline since the app opened, and the member's name switch is on
- **THEN** the row and the name switch show, and switching it off is kept and sent later
- **AND** the switch stays on the page after the tap, so the member sees "off" and can change their mind
#### Scenario: F1d offline with trainer sharing on
- **WHEN** the phone is offline since the app opened, and "Share my workouts with my trainers" is on
- **THEN** that switch shows, and switching it off is kept and sent later
- **AND** the page does not say that the leaderboard is not switched on
- **AND** the line under the switch says that the phone sends the workouts of up to 12 months
#### Scenario: F1f the machines switch with no answer
- **WHEN** the leaderboard answered earlier, the question about Busy machines ends with no answer, and "Share which machines I use" is on
- **THEN** that switch shows and can be switched off
#### Scenario: still works: a gym with a leaderboard
- **WHEN** the leaderboard answered
- **THEN** the row and the page have the same words and switches as before

### Requirement: The photo copy can always be stopped
While "Include photos in my backup" is on, the page "Backup and restore" SHALL show its card with the switch. A member who has it off SHALL see no card there. While it is on, the card SHALL say that it can not be switched on again after the page is left. The account's line about privacy SHALL say of progress photos only that they are not saved to the account.
#### Scenario: F2 a member who has it on
- **WHEN** the photo copy is on and the member opens "Backup and restore" and switches it off
- **THEN** the copies on the phone are deleted, and the card stays until they leave the page
#### Scenario: F2b an iPhone with the setting from a restored file
- **WHEN** an iPhone holds the setting "on"
- **THEN** "Backup and restore" shows no photo card, as before
#### Scenario: still works: one backup
- **WHEN** the photo copy is off
- **THEN** the page has the MettleUp account, the two file rows and the Drive link, as before

### Requirement: The demo is never taken for the member's own workouts in a file or a text
"Save as a spreadsheet", the workout report for the gym and "Ask an AI" SHALL leave the demo's workouts out.
#### Scenario: F3 the demo and one own workout
- **WHEN** the demo is loaded and the member logged one workout
- **THEN** the file and the text have only that workout, and the text counts from its day
#### Scenario: F3b only the demo
- **WHEN** the demo is loaded and the member logged nothing
- **THEN** no file is made, and both pages say that there is nothing yet
#### Scenario: still works: no demo
- **WHEN** the demo is not loaded
- **THEN** the file and the text are the same as before, byte for byte

### Requirement: A tap opens what its words say
A tap on the gym widget, on the note about the two setup answers and on the rest alerts row SHALL open the page that its words name. The share sheet of a routine SHALL say where the other member opens the file.
#### Scenario: F4 an old reading on the gym widget
- **WHEN** the widget says "Not known now" and that the Gym tab in MettleUp shows how busy the gym is now, and the member taps it
- **THEN** the Gym tab opens; a tap on "Check in" opens the camera to check in
#### Scenario: F4b the member left the gym
- **WHEN** the widget says "Join your gym" or "Open"
- **THEN** a tap anywhere on it, also on those words, opens the Gym tab
#### Scenario: still works: a fresh reading on the gym widget
- **WHEN** the reading is not older than 30 minutes and the member taps the widget
- **THEN** the camera to check in opens
#### Scenario: F5 the note about the two setup answers
- **WHEN** the member taps "Open Profile" on the note
- **THEN** the page with "goal" and "experience" opens, and the note is gone
#### Scenario: F5b the phone holds MettleUp back
- **WHEN** Android restricts MettleUp in the background
- **THEN** the rest alerts row says what to do on the page that it opens: open "Battery" and let MettleUp run in the background
#### Scenario: F5c a routine file
- **WHEN** the member opens the share sheet of a routine
- **THEN** it says where the other member opens the file, in a line that is never cut, also with a large text size

### Requirement: A trainer's new plan name reaches the phone
A plan's folder SHALL take the trainer's new plan name only while it still has the name that the gym sent. A name that the member gave, or that the phone cannot explain, SHALL stay.
#### Scenario: F6 the trainer renames a plan
- **WHEN** a plan's folder has the name that the gym sent, and the gym sends a new version with a new name
- **THEN** the folder has the new name
#### Scenario: F6b the member's own name
- **WHEN** the member renamed the folder and the gym sends a new version, with or without a new name
- **THEN** the folder keeps the member's name
#### Scenario: F6c a folder from before this change
- **WHEN** the folder holds no name from the gym yet, and a new version comes with a plan name that is not the folder's name
- **THEN** the folder keeps its name, now and at later renames by the trainer: the phone cannot know who gave the old name
#### Scenario: F6d a folder from before this change, before the rename
- **WHEN** the folder holds no name from the gym yet, the gym sends the same version again, and the folder has the plan's name
- **THEN** the phone remembers that name, so the next rename by the trainer reaches the folder

### Requirement: A waiting watch update has a place
While a connected watch has an older MettleUp than the phone, Settings and the watch page SHALL say so, and a tap SHALL open Play Store on the watch. No word SHALL promise that an update exists.
#### Scenario: F7 the update waits
- **WHEN** a connected watch has an older MettleUp than the phone
- **THEN** Settings says "Older version on your watch" under "Your watch"; the page has a row that says so; a tap opens Play Store on the watch and says what to do there
- **AND** no word promises that an update exists, because Play can be later than the phone
#### Scenario: F7c two watches
- **WHEN** one connected watch has an older MettleUp than the phone, and another one has no MettleUp
- **THEN** Settings says "Install on watch" under "Your watch", and its page has both rows: that one, and the one about the older version
#### Scenario: still works: a watch that is up to date
- **WHEN** the watch has the phone's version, or Wear OS cannot say
- **THEN** the row says "Installed", as before
#### Scenario: F7b the app does not open on the watch by itself
- **WHEN** "Open MettleUp on my watch" is off and the member taps the "Installed" row
- **THEN** the words do not promise that it opens by itself

### Requirement: Shared routines and new plans follow the member's choices
The text of a shared routine SHALL have the rep ranges that the routine's page shows. A plan that the app builds, and a swap that it offers in it, SHALL leave out each exercise that the member hid.
#### Scenario: F8 a chosen rep range
- **WHEN** the member chose a rep range in Settings and shares a routine
- **THEN** in the text each exercise has the range that the routine's page shows; a timed exercise has its own
- **AND** the file keeps the routine's own range, because the phone that opens it has its own setting
#### Scenario: F9 a hidden exercise
- **WHEN** the member hid an exercise and the app builds a plan ("Build a plan" or "Make my plan") or offers a swap in it
- **THEN** the exercise is in neither, and it is not in the member's own list of exercises to leave out
