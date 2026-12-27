# watch-workout

## ADDED Requirements

### Requirement: The first questions of the watch app
The watch app MUST ask up to three things on pages of its own, each with "Allow" (or "Open settings") and "Not now": heart rate, rest alerts, and
"Alarms & reminders" on a watch where they are off. Each is asked one time, and only with no workout open.

#### Scenario: First opening with no workout
- **WHEN** a member opens the watch app for the first time and no workout is open
- **THEN** the pages come in this order, and an answered page does not come back

### Requirement: No question while a workout is open
The watch app MUST NOT show a question about heart rate, rest alerts or "Alarms & reminders" while a workout is open, with any phone app.

#### Scenario: First workout, the watch app was never opened
- **WHEN** a new member installs the watch app, does not open it, and starts a workout on his phone
- **THEN** the first page of the workout on his watch is his first set, and no question shows before the workout ends

#### Scenario: Every page of the workout
- **WHEN** questions are left and a workout is open: a set, a rest, "Rest over", the effort question, or "Not saved"
- **THEN** that page shows, and no question

#### Scenario: Phone away in a workout
- **WHEN** questions are left, a workout is open, and the phone is out of reach
- **THEN** the page of today shows (the rest, or "Phone not connected"), and no question

#### Scenario: The phone's link comes before the workout
- **WHEN** the phone opens the watch app and the workout arrives some seconds later
- **THEN** no question shows in between, and the set shows when it arrives

#### Scenario: The phone's link and no workout
- **WHEN** the phone opens the watch app and no workout arrives in 15 seconds
- **THEN** the first question shows after these 15 seconds

#### Scenario: The watch opens itself for a workout
- **WHEN** the phone's message about a new workout makes the watch app open itself, and the workout's data arrives some seconds later
- **THEN** no question shows in between

#### Scenario: The watch app is installed or opened in the middle of a workout
- **WHEN** a member opens the watch app by himself for the first time while a workout is open on his phone
- **THEN** the watch reads the phone's data first (2 seconds at most) and shows the set, and no question before it

### Requirement: The questions come when no workout is open
With no workout open the watch app MUST ask what is left, in the order heart rate, rest alerts, "Alarms & reminders". "Workout saved" MUST show first.

#### Scenario: Just finished
- **WHEN** the member taps Finish on his phone and questions are left
- **THEN** the watch shows "Workout saved" for 4 seconds, and then the first question that is left

#### Scenario: Discarded workout, or an older phone app
- **WHEN** the workout closes without "Workout saved"
- **THEN** the first question that is left shows at once
- **AND** a tap in the first half second does nothing

#### Scenario: He opens the app himself
- **WHEN** a member with questions left opens the watch app and no workout is open, also with the phone away
- **THEN** the first question that is left shows

#### Scenario: A workout starts in the middle of the questions
- **WHEN** a member has answered heart rate, sees "Rest alerts", and a workout starts on his phone
- **THEN** the set shows at once, and a tap in the first half second does not press Done
- **AND** after the workout "Rest alerts" comes back

#### Scenario: MettleUp is still in front at Finish
- **WHEN** alerts were never allowed, the arm was down in the workout, and the member taps Finish on his phone
- **THEN** MettleUp is in front, "Workout saved" shows, and then the first question that is left
- **AND** when he raises the arm the page is bright

#### Scenario: He does not look at the watch after the workout
- **WHEN** a question showed after a workout and the member did not answer it
- **THEN** it comes again when he opens the watch app, and after the next workout

### Requirement: The number on a question is true
The number MUST count only the questions that this watch shows in this round, and MUST go on where it was after a workout or after the app was ended.

#### Scenario: Three questions
- **WHEN** a new member has a watch where "Alarms & reminders" are off
- **THEN** the pages say "1 of 3", "2 of 3" and "3 of 3"
- **AND** no fourth question follows in the same opening

#### Scenario: Two questions
- **WHEN** "Alarms & reminders" are on already
- **THEN** the pages say "1 of 2" and "2 of 2"

#### Scenario: One question
- **WHEN** this watch has only one question to ask
- **THEN** the page has no number

#### Scenario: The app ends between two questions
- **WHEN** the member answered "1 of 3" and the watch app is ended, by him, by the watch or by a restart
- **THEN** the next page says "2 of 3"

#### Scenario: He allows one in the watch's settings
- **WHEN** a member allows something in the watch's settings before MettleUp asked for it
- **THEN** that page does not come, and the numbers count one less

### Requirement: Only an answer of the member counts
Each question MUST be asked one time by itself (R-1274). "Not now" and any answer in the watch's own box MUST count as the answer. A box that closed without an answer MUST NOT count.

#### Scenario: All answered
- **WHEN** a member allowed all, or answered every page before this version
- **THEN** he sees none of these questions again by itself (R-1274)

#### Scenario: Not now
- **WHEN** a member taps "Not now"
- **THEN** that page does not come back by itself, also after a new start (R-1274: the calm page has a button for it)
- **AND** on "Rest alerts" the "Alarms & reminders" page does not come either, as today

#### Scenario: A permission is taken away later
- **WHEN** a member allowed something on its page and takes it away in the watch's settings
- **THEN** MettleUp does not ask again by itself (R-1274: the calm page has a button for it)

#### Scenario: A workout closes the watch's own box
- **WHEN** the watch's own box is open after "Allow" and the phone opens MettleUp for a workout
- **THEN** the set shows, nothing is saved as answered, and the same question comes back after the workout with the same number

#### Scenario: A workout closes the watch's own box, without the phone's link
- **WHEN** the watch's own box is open, "Open MettleUp on my watch" is off (or the link was lost), and the workout's data arrives
- **THEN** the box closes, the set shows, nothing is saved as answered, and the question comes back after the workout

#### Scenario: He swipes the watch's own box away
- **WHEN** the member closes the watch's own box with a swipe
- **THEN** it counts as "Not now", and that question does not come back by itself (R-1274)

#### Scenario: A workout starts while he is in the watch's settings
- **WHEN** he tapped "Open settings" on "Alarms & reminders" and a workout brings MettleUp to the front before he changed anything
- **THEN** nothing is saved as answered, and the question comes back after the workout

#### Scenario: Back from the watch's settings
- **WHEN** he comes back from the watch's settings with no workout open, with or without a change there
- **THEN** that question counts as answered

#### Scenario: Two taps on Allow
- **WHEN** a member taps "Allow" two times quickly
- **THEN** one box opens, and only what he taps there counts

### Requirement: A rest ends with a buzz also without permissions
Without any permission the member MUST feel the end of his rest while his phone is near or MettleUp is in front. The heart rate stays away.

#### Scenario: MettleUp in front
- **WHEN** no permission is given, a rest ends, and MettleUp is on the watch's screen, bright or dim
- **THEN** the watch buzzes one time within 2 seconds after the end, and MettleUp has asked the watch to keep the phone's "Rest is over" away

#### Scenario: MettleUp closed, phone near
- **WHEN** no permission is given, a rest ends, and MettleUp is closed on a watch with Wear OS 5 or newer
- **THEN** the watch buzzes when the phone's message about the end comes
- **AND** MettleUp does not ask the watch to keep the phone's "Rest is over" away, so two buzzes are normal here

#### Scenario: MettleUp closed, phone away
- **WHEN** no permission is given, a rest ends, MettleUp is closed on a watch with Wear OS 5 or newer, and the phone is out of reach
- **THEN** the watch buzzes late by itself, up to 5 minutes after the end
- **AND** an alarm that comes later than that is silent

#### Scenario: The alerts question is still left
- **WHEN** a rest starts and the member has not answered the alerts question
- **THEN** MettleUp asks the watch to keep the phone's rest countdown away, so nothing buzzes at the start of a rest

#### Scenario: A member without MettleUp Plus rests
- **WHEN** his workout is locked on the watch (MettleUp Plus is needed), he never allowed alerts for the watch app, and a rest starts on the phone
- **THEN** MettleUp does not ask the watch to keep the phone's countdown away, as before this change, because the question about alerts cannot come to him
- **AND** when a workout opens without the lock and the question is still left, MettleUp asks the watch to keep the countdown away until he answers

#### Scenario: Not now to alerts, a rest starts
- **WHEN** a member said "Not now" to alerts and a rest starts
- **THEN** MettleUp does not ask the watch to keep the phone's rest countdown away, as today

#### Scenario: No heart rate
- **WHEN** heart rate was not asked yet and a rest runs
- **THEN** no heart rate shows and nothing marks its place, as F378 has it for "not allowed"

### Requirement: MettleUp stays in front in a workout without the alerts permission
While a workout is open, MettleUp is in front and the alerts permission is not given, MettleUp MUST keep the screen on and dim it itself, with any "Always-on screen" setting.

#### Scenario: Arm down with Always-on on
- **WHEN** alerts are not allowed, "Always-on screen" is on, a workout is open and the arm is down for 3 minutes
- **THEN** MettleUp is in front, dimmed, and not the watch face

#### Scenario: Not now to alerts
- **WHEN** a member said "Not now" to alerts and a workout is open
- **THEN** MettleUp stays in front in the same way, in every workout

#### Scenario: "Rest over" on the dimmed page
- **WHEN** a rest ends while MettleUp holds its own dimmed page
- **THEN** "Rest over" shows for 5 seconds and then the next set, not at the next full minute

#### Scenario: Alerts are allowed in a workout
- **WHEN** the alerts permission is given while a workout is open
- **THEN** the hold ends within 5 seconds, and the watch dims as today

#### Scenario: Sets logged on the phone before the heart rate question
- **WHEN** the heart rate question is not answered yet and the member logs his sets on the phone only
- **THEN** each change counts as use, and MettleUp is still in front after 12 minutes

#### Scenario: No use for 12 minutes, or Battery Saver
- **WHEN** nothing changes and nobody uses the watch for 12 minutes, or Battery Saver is on
- **THEN** MettleUp lets the screen go, as today

#### Scenario: The workout ends
- **WHEN** the workout is finished or discarded
- **THEN** the hold ends, and the watch turns its screen off or dims it by its own rule

### Requirement: The neighbours of the watch questions stay the same
Everything that shares a page, a message or a check with the questions MUST work as before.

#### Scenario: still works: the lock screen
- **WHEN** a member without MettleUp Plus on the watch has questions left
- **THEN** the MettleUp Plus page shows first, as today
- **AND** after that workout nothing is asked, also not when he opens the app himself, until a workout opens without the lock

#### Scenario: still works: the other pages with no workout
- **WHEN** no question is left and no workout is open
- **THEN** "New on your watch", "Phone not connected", "Get MettleUp on your phone" and "Start a workout on your phone" show in the order of today

#### Scenario: still works: the steps question
- **WHEN** heart rate, rest alerts and "Alarms & reminders" have their answers and the steps question is left
- **THEN** it shows at the next opening with no workout, without a number, and never before or directly after one of these

#### Scenario: still works: the first tap on Done after a question
- **WHEN** a workout takes the place of a question and the member taps Done after half a second
- **THEN** the set is logged

#### Scenario: still works: a kept set is sent
- **WHEN** the watch app was ended during the effort question and opens again within 10 minutes
- **THEN** the set goes to the phone, as R-1170 has it

#### Scenario: still works: the workout service after heart rate is allowed
- **WHEN** heart rate is allowed and a workout is open
- **THEN** the workout keeps MettleUp in front, as today

#### Scenario: still works: one buzz with permissions
- **WHEN** rest alerts and "Alarms & reminders" are allowed and a rest ends
- **THEN** the watch buzzes one time, on time, and MettleUp has asked the watch to keep the phone's countdown and "Rest is over" away

#### Scenario: still works: the watch's own dim state with alerts allowed
- **WHEN** alerts are allowed, "Always-on screen" is on, and the arm goes down in a workout
- **THEN** the watch dims MettleUp by itself, and MettleUp does not hold the screen

#### Scenario: still works: the app's own dim screen with Always-on off
- **WHEN** "Always-on screen" is off and a workout is open
- **THEN** MettleUp dims, wakes and lets the screen go as before

#### Scenario: still works: a rest after a restart
- **WHEN** the watch starts again while a rest runs, or up to 5 seconds after its end
- **THEN** the rest comes back, or buzzes one time; an older one is quiet

#### Scenario: still works: one opening for each workout
- **WHEN** a workout starts on the phone and no box is open on the watch
- **THEN** the watch app opens one time, and not at all with "Open MettleUp on my watch" off

#### Scenario: still works: the look of the three pages
- **WHEN** a question shows on a small or a large watch, bright or dim
- **THEN** only its number differs from the page of today (R-1274: the third page has its own title and picture)

#### Scenario: still works: the picture round
- **WHEN** the cloud picture round of the watch runs
- **THEN** its parts A to D give the same checks and pictures as before

States that do not apply: signed out, unverified, paused, request pending, plan expired, no gym (the watch app knows none of them; a member without MettleUp Plus is
"locked"); second phone (the questions belong to the watch).
