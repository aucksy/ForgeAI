# gym-changes-in-time

## ADDED Requirements

### Requirement: How a gym change reaches the phone (today)
The gym's server sends one pop-up when a workout plan, a diet plan or a measurement changes. The phone keeps a copy and asks the gym again when the page opens, at most each 10 minutes. The member's own edits of a gym plan are kept when a new version comes.

#### Scenario: a plan that nobody changed
- **WHEN** a member opens the Workout tab twice in 10 minutes and no pop-up came
- **THEN** the phone asks the gym one time

### Requirement: A tap shows the new thing at once

#### Scenario: a changed plan, the tab was open a minute ago
- **WHEN** a member opened the Workout tab 1 minute ago, the trainer changes the plan, and the member taps the pop-up
- **THEN** the Workout tab shows the new plan 5 seconds after the tap or earlier

#### Scenario: the app was closed
- **WHEN** the app is closed and the member taps "Your gym changed your workout plan"
- **THEN** the app opens on the Workout tab with the new plan

#### Scenario: the Workout tab is already open under the pop-up
- **WHEN** the app is open on the Workout tab and the member taps the pop-up
- **THEN** the same tab reads the gym again and shows the new plan

#### Scenario: a pop-up arrives and is not tapped
- **WHEN** an Android member has the app open on the Workout tab, the pop-up arrives, and the member swipes it away
- **THEN** the tab shows the new plan with no tap

#### Scenario: new measurements
- **WHEN** a member opened the Body page 1 minute ago and taps "Your gym saved your body measurements"
- **THEN** the Body page shows the new measurements 5 seconds after the tap or earlier

#### Scenario: a changed diet plan
- **WHEN** a member opened the Diet plan page 1 minute ago and taps the pop-up of a changed diet plan
- **THEN** the page shows the new diet plan 5 seconds after the tap or earlier

#### Scenario: back in the app with the Workout tab open
- **WHEN** the app comes back to the front on the Workout tab, and the phone asked the gym more than 10 minutes ago
- **THEN** the phone asks the gym and shows what changed

#### Scenario: off-line, then on-line
- **WHEN** the member taps the pop-up with no internet, and opens the Workout tab again 1 minute later with internet
- **THEN** the first time the kept plan shows with no error, and the second time the new plan shows

#### Scenario: two reads at the same time
- **WHEN** the tab is reading the gym and the member taps the pop-up
- **THEN** the phone reads once more after the first read, and the tab shows the new plan

#### Scenario: in no gym
- **WHEN** a member who left the gym taps an old pop-up
- **THEN** the Workout tab opens, the gym is not asked, and no plan is added

#### Scenario: an old pop-up from another gym
- **WHEN** a member changed gyms and deleted a plan of the new gym that changed since, and taps an old pop-up of the old gym, with the app open or closed
- **THEN** the Workout tab opens with the plans of the new gym, and the deleted plan stays away

#### Scenario: an older answer comes late
- **WHEN** the phone reads the measurements two times at once, and the older answer comes after the newer one
- **THEN** the newer measurements stay, on the page and in the kept copy

#### Scenario: a good answer, and a later read that failed
- **WHEN** the phone reads the measurements or the diet plans two times at once, the newer read finds no internet or a server error, and then the older answer comes
- **THEN** the older answer is kept and shows

#### Scenario: the Diet plan page with nothing kept
- **WHEN** a member with no kept diet plan opens the Diet plan page
- **THEN** "Loading…" stays until the ask ends, and then the plan, the line of the desk or "No diet plan yet" shows; with no internet or a server error it is "Couldn't load your diet plan" with "Try again"

### Requirement: A changed plan that was deleted comes back after the tap

#### Scenario: deleted, then changed, then tapped
- **WHEN** a member deleted a gym plan with this app version, the trainer changes its exercises, and the member taps the pop-up
- **THEN** the plan is on the Workout tab again, with the new exercises, and it is not the followed plan

#### Scenario: deleted, then changed, not tapped
- **WHEN** a member deleted a gym plan, the trainer changes it, and the member opens the app from its icon
- **THEN** the plan stays away

#### Scenario: deleted and not changed
- **WHEN** a member deleted plan A, the trainer changes plan B, and the member taps the pop-up
- **THEN** plan B shows the change and plan A stays away

#### Scenario: the trainer only gives the plan to one more member
- **WHEN** a member deleted a plan and the trainer gives the same plan to another member
- **THEN** the plan stays away for the first member

#### Scenario: two deleted plans that changed
- **WHEN** a member deleted plans A and B, the trainer changes A and then B, and the member taps a pop-up
- **THEN** only plan B comes back

#### Scenario: the pop-up of a new plan
- **WHEN** a member deleted plan A, and taps "New workout plan from your gym" for another plan
- **THEN** the new plan shows and plan A stays away

#### Scenario: a phone that updates from an older app version
- **WHEN** plans were deleted before this app version, and the member taps a pop-up of the gym
- **THEN** they stay away, because the phone cannot know whether they changed

#### Scenario: the next change after the update
- **WHEN** a plan was deleted before this app version, the app has read the gym one time since the update, the trainer then changes this plan, and the member taps the pop-up
- **THEN** the plan comes back

#### Scenario: a new phone (today)
- **WHEN** a member deleted a gym plan, and then opens MettleUp on a new phone or restores a backup there
- **THEN** the plan shows on the Workout tab again, because the backup does not know what was deleted, and it stays away on this phone when the member deletes it there

### Requirement: The member's own changes stay, and the app says so

#### Scenario: one changed exercise
- **WHEN** a member changed the sets of an exercise in "Push 1", and the trainer sends a new version of the plan
- **THEN** the member's sets stay, the other exercises are the trainer's, and the line "Your own changes in Push 1 are kept." shows under the plan

#### Scenario: two and more routines
- **WHEN** own changes were kept in 2 routines, and in 3 routines
- **THEN** the line says "Your own changes in Push 1 and Legs are kept." and "Your own changes in 3 routines are kept."

#### Scenario: nothing was kept
- **WHEN** a new version comes and the member changed nothing
- **THEN** no such line shows, and an older line goes

#### Scenario: a routine of the line is renamed or deleted
- **WHEN** the line names "Push 1" and "Legs", and the member renames "Push 1" to "My push" and then deletes "Legs"
- **THEN** the line says "Your own changes in My push are kept.", and it goes when that routine is deleted too

#### Scenario: a routine is open in the editor while the new version comes
- **WHEN** the member has "Push 1" of the gym's plan open, a new version of the plan is saved, and the member then changes the sets of an exercise that is still in it
- **THEN** the change is saved in the new version, and the next version keeps it as the member's own change

#### Scenario: the exercise in the open editor is no longer in the plan
- **WHEN** the new version has no "Barbell Squat", and the member changes, swaps or writes a note on it in the editor that was open
- **THEN** a sheet says "Your last change was not saved" and "This routine changed while you had it open, and Barbell Squat is no longer in it. You now see the newest version. To put the exercise back, tap "Add exercise"."; the page shows the newest version, and no "Try again" stays that can never work

#### Scenario: the routine in the open editor is no longer in the plan
- **WHEN** the new version has no such routine, and the member changes something in the editor that was open
- **THEN** a sheet says "Your last change was not saved" and "This routine was removed while you had it open.", and the page says "Routine not found"

#### Scenario: Follow during the read
- **WHEN** the member taps Follow on a gym plan while its new version is being saved
- **THEN** the plan is followed from that day, and the line about the kept changes shows too

#### Scenario: the line with a screen reader
- **WHEN** a screen reader reads the folder of a plan with a kept change, on Android and on iPhone
- **THEN** it also says "Your own changes in Push 1 are kept."

### Requirement: Reading in the app takes the pop-up away

#### Scenario: gym news read from the bell
- **WHEN** a gym message popped up and the member reads it in Messages, not through the pop-up
- **THEN** its pop-up is gone from the phone's list

#### Scenario: a trainer's reply read in the app
- **WHEN** a trainer's reply popped up and the member opens "Message your gym" from the Gym tab
- **THEN** its pop-up is gone, and the red count is 0

#### Scenario: a second message arrives during the read
- **WHEN** a reply arrives while the page is still loading
- **THEN** the pop-up of this new reply stays

#### Scenario: nobody opened the page
- **WHEN** the app starts, or its 15-minute check runs, and the member opens no message
- **THEN** no pop-up goes and the red count does not go down

#### Scenario: read off-line
- **WHEN** a member with no internet reads a kept gym message in Messages
- **THEN** its pop-up goes, and the gym hears "seen" when the internet is back

#### Scenario: a gym reply with the app open raises the red count
- **WHEN** an Android member has the app open on the Workout tab and the gym replies
- **THEN** the red count on the Gym tab goes up with the pop-up

### Requirement: The neighbours of a gym change stay the same

#### Scenario: still works: every other pop-up opens its own page
- **WHEN** a member taps "Rest is over", "Time to train", an order, or a reply
- **THEN** the same page opens as before

#### Scenario: still works: a plan that is no longer sent keeps its folder
- **WHEN** the trainer takes a plan back, or the member leaves the gym
- **THEN** the folder stays with "No longer sent by" and the gym's name

#### Scenario: still works: measurements and diet plans show off-line
- **WHEN** a member with no internet opens the Body page or the Diet plan page
- **THEN** the kept copy shows

#### Scenario: still works: the member's own folders do not change
- **WHEN** a gym plan is added, changed or brought back
- **THEN** each folder that the member made is as before, and the followed plan is as before

#### Scenario: still works: a tab switch does not ask the gym each time
- **WHEN** a member switches between the tabs 5 times in one minute with no pop-up
- **THEN** the phone asks for the workout plans one time

#### Scenario: still works: the desk sees that the member read the message
- **WHEN** the member reads a gym message in Messages
- **THEN** the desk's "seen" number for it goes up by one

#### Scenario: still works: one message pops up once
- **WHEN** a gym message came as a push and the 15-minute check runs after it
- **THEN** it does not pop up a second time
