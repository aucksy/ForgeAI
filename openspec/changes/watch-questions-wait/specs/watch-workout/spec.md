# watch-workout

## ADDED Requirements

### Requirement: The first questions of the watch app (today)
Today the watch app MUST ask up to three things on pages of its own, each with "Allow" (or "Open settings") and "Not now": heart rate, rest alerts, and
"Alarms & reminders" on a watch where they are off. Each is asked one time. This is the baseline; the next requirements change the moment and the number.

#### Scenario: Baseline
- **WHEN** a member opens the watch app for the first time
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

#### Scenario: He does not look at the watch after the workout
- **WHEN** a question showed after a workout and the member did not answer it
- **THEN** it comes again when he opens the watch app, and after the next workout

### Requirement: The number on a question is true
The number MUST count only the questions that this watch shows in this round, and MUST go on where it was after a workout or after the app was ended.

#### Scenario: Three questions
- **WHEN** a new member has a watch where "Alarms & reminders" are off
- **THEN** the pages say "1 of 3", "2 of 3" and "3 of 3"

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
Each question MUST be asked one time. "Not now" and any answer in the watch's own box MUST count as the answer. A box that closed without an answer MUST NOT count.

#### Scenario: All answered
- **WHEN** a member allowed all, or answered every page before this version
- **THEN** he sees none of these questions again

#### Scenario: Not now
- **WHEN** a member taps "Not now"
- **THEN** that page does not come back, also after a new start
- **AND** on "Rest alerts" the "Alarms & reminders" page does not come either, as today

#### Scenario: A permission is taken away later
- **WHEN** a member allowed something on its page and takes it away in the watch's settings
- **THEN** MettleUp does not ask again, as today

#### Scenario: A workout closes the watch's own box
- **WHEN** the watch's own box is open after "Allow" and the phone opens MettleUp for a workout
- **THEN** the set shows, nothing is saved as answered, and the same question comes back after the workout with the same number

#### Scenario: Two taps on Allow
- **WHEN** a member taps "Allow" two times quickly
- **THEN** one box opens, and only what he taps there counts

### Requirement: A rest ends with a buzz also in the first workout
Without any permission the member MUST feel the end of his rest: from the watch, or from the phone's alert that the watch copies. The heart rate stays away.

#### Scenario: MettleUp in front
- **WHEN** no permission is given, a rest ends, and MettleUp is on the watch's screen, bright or dim
- **THEN** the watch buzzes within 2 seconds after the end

#### Scenario: MettleUp closed
- **WHEN** no permission is given, a rest ends, and MettleUp is closed on a watch with Wear OS 5 or newer
- **THEN** the watch lets the phone's "Rest is over" through
- **AND** when the phone is out of reach, the watch buzzes by itself, some seconds or more after the end

#### Scenario: No heart rate
- **WHEN** heart rate was not asked yet and a rest runs
- **THEN** no heart rate shows and nothing marks its place, as F378 has it for "not allowed"

### Requirement: The neighbours stay the same
Everything that shares a page, a message or a check with the questions MUST work as before.

#### Scenario: still works: the lock screen
- **WHEN** a member without MettleUp Plus on the watch has questions left
- **THEN** the MettleUp Plus page shows first, as today

#### Scenario: still works: the other pages with no workout
- **WHEN** no question is left and no workout is open
- **THEN** "New on your watch", "Phone not connected", "Get MettleUp on your phone" and "Start a workout on your phone" show in the order of today

#### Scenario: still works: the steps question
- **WHEN** heart rate, rest alerts and "Alarms & reminders" have their answers and the steps question is left
- **THEN** it shows at its own moment as F378 built it, without a number, and never before one of these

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
- **THEN** the watch buzzes one time, on time, and the phone's alert is not copied

#### Scenario: still works: the look of the three pages
- **WHEN** a question shows on a small or a large watch, bright or dim
- **THEN** only its number differs from the page of today

#### Scenario: still works: the picture round
- **WHEN** the cloud picture round of the watch runs
- **THEN** its parts A to D give the same checks and pictures as before

States that do not apply: signed out, unverified, paused, request pending, plan expired, no gym (the watch app knows none of them; a member without MettleUp Plus is
"locked"); second phone (the questions belong to the watch).
