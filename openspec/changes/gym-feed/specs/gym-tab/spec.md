## ADDED Requirements

### Requirement: Parts of the Gym tab before this change (today)
With a gym joined, the Gym tab SHALL have "Shop" (first and opened first, only when the gym sells something), "My gym" and "Ranking".
"Ranking" holds the monthly challenge and two lists of the past 30 days. The row "What my gym can see" in Settings shows after
the leaderboard has answered once.

#### Scenario: baseline of the parts (today)
- **WHEN** a member of a gym with a shop opens the Gym tab in a version before this change
- **THEN** the parts are "Shop", "My gym", "Ranking", and "Shop" is open

### Requirement: The parts are Feed, My gym, Shop
The Gym tab SHALL have the parts "Feed", "My gym" and "Shop" in this order, each only when it applies.

#### Scenario: gym with a shop
- **WHEN** the gym sells at least one product
- **THEN** the parts are "Feed", "My gym", "Shop" in this order

#### Scenario: gym without a shop
- **WHEN** the gym sells nothing
- **THEN** the parts are "Feed" and "My gym"

#### Scenario: feed switched off by the gym
- **WHEN** the owner has switched the feed off
- **THEN** the parts are "My gym", and "Shop" if there is one; with one part only, no row of parts shows

#### Scenario: which part opens for a member who shares
- **WHEN** a member with the Gym feed on opens the Gym tab
- **THEN** "Feed" is open

#### Scenario: which part opens for all others
- **WHEN** the feed is not on, or is closed for this member
- **THEN** "My gym" is open, and "Feed" has the small dot until the first visit

#### Scenario: the member's pick
- **WHEN** a member picks another part
- **THEN** it stays while the app is open

#### Scenario: names fit on a narrow phone
- **WHEN** the phone is 360 wide with the owner's text size
- **THEN** "Feed", "My gym" and "Shop" stand in one line and are not cut

### Requirement: The leaderboard goes in the same release as the feed
The leaderboard SHALL leave the app in the same release that brings the Gym feed, and old app versions SHALL keep working.

#### Scenario: nothing of it is left in the app
- **WHEN** a member has the new version
- **THEN** no screen has "Ranking", "Leaderboard", the two lists, "Show my name on my gym's leaderboard" or "Let my gym mates see my workouts"; older entries of What's new keep their words

#### Scenario: never before the feed
- **WHEN** a version without the feed is in use
- **THEN** its leaderboard is still there

#### Scenario: member who had the old switches on
- **WHEN** a member with one of the old switches on installs the new version
- **THEN** the workouts shared in the old way are deleted at the first start, the feed is off, and the first page asks

#### Scenario: old app versions that still ask for the leaderboard
- **WHEN** an old version asks for the leaderboard or a gym mate's page after the release
- **THEN** the server answers in the old form, without an error, for 60 days after the release is in both stores
- **AND** after that it answers "no leaderboard", the old version shows its normal line for that, and its challenge still shows

#### Scenario: old and new versions in one gym
- **WHEN** some members have the old and some the new version
- **THEN** members with the new version have no name in the old lists; while a challenge counts workouts or kg they can stand there as "A member"

#### Scenario: daily numbers stop
- **WHEN** no challenge of the gym counts workouts or kg
- **THEN** the new version sends no day totals, and the server deletes those saved before
- **AND** never while a challenge runs, starts within 7 days, ended at most 7 days ago, or still waits for its result

#### Scenario: join screens
- **WHEN** a member joins a gym in the new version
- **THEN** the page says that the gym gets day totals only during a challenge, and that the Gym feed is off until the member turns it on

#### Scenario: panel without the leaderboard
- **WHEN** the owner opens Challenges
- **THEN** the running challenge, winners, ready and past challenges are there, the leaderboard is not, and a line leads to "Gym feed"

#### Scenario: papers and price page
- **WHEN** a visitor reads the privacy notice (English or Hindi), terms, delete-account page, data agreement, price page or help
- **THEN** none of them promises a leaderboard, and each says the same about the Gym feed

#### Scenario: people are told
- **WHEN** the release goes out
- **THEN** What's new in the app has one line on the feed with a button and one line on the leaderboard, and the panel's news tells owners about the page "Gym feed", the challenge's new place and the shop's new place

### Requirement: The monthly challenge lives under My gym
The monthly challenge SHALL show as a card under "My gym" and SHALL not depend on the feed.

#### Scenario: running challenge
- **WHEN** the gym runs a challenge
- **THEN** a card under the membership card shows its title, the member's own progress, the end day and, when reached, "You hit the goal" with the free days

#### Scenario: no challenge
- **WHEN** there is none, or the last one ended more than 7 days ago
- **THEN** there is no card and no gap

#### Scenario: challenge and feed are apart
- **WHEN** a member has the feed off, is not verified, is closed in the feed, or hides a workout
- **THEN** the challenge counts as before

#### Scenario: challenge without internet
- **WHEN** there is no internet
- **THEN** the card shows the kept progress with "No internet. As of <time>"

### Requirement: The neighbours keep working
Every journey that touches the changed parts SHALL work as before.

#### Scenario: still works: links into the Gym tab
- **WHEN** a pop-up, What's new, "Renew my plan", the verify page or an invite opens the Gym tab
- **THEN** its own part opens, never Feed by accident; an old link to "Ranking" opens "My gym"

#### Scenario: still works: the monthly challenge
- **WHEN** a challenge runs on the day of the update
- **THEN** progress, goal and prize are the same before and after, and the card keeps its Pro rule

#### Scenario: still works: counted without opening "My gym"
- **WHEN** a member with the new version trains during a workouts or kg challenge and never opens "My gym"
- **THEN** each workout counts right after its save, exactly as before the change

#### Scenario: still works: the first start after the update
- **WHEN** a challenge runs, and the member opens the new version for the first time
- **THEN** the workouts of the challenge's days that were counted before still count, and no total is deleted

#### Scenario: still works: first and final day of a challenge
- **WHEN** a member trains on the first day (also when the gym started the challenge that day) or on the final day until midnight
- **THEN** the workout counts with its save; a workout done before the gym started the challenge that day counts from the member's next opening of the app

#### Scenario: still works: a challenge workout without internet
- **WHEN** a workout of a challenge day is saved without internet
- **THEN** it counts when the phone is online again, also after the final day as long as the gym has no kept result, as before

#### Scenario: still works: two challenges one after the other
- **WHEN** one challenge ended yesterday and the next one starts today
- **THEN** the days of both count, and the ended card keeps the member's own number for 7 days

#### Scenario: still works: a challenge that counts workouts or kg
- **WHEN** such a challenge runs or starts
- **THEN** the phone sends the day totals of the challenge's days, also those before the update

#### Scenario: still works: a challenge that counts visits
- **WHEN** a visits challenge runs
- **THEN** each check-in counts, and no day totals are sent

#### Scenario: still works: the page "What my gym can see"
- **WHEN** a member of any gym opens Settings, "Your gym"
- **THEN** the row is there without a leaderboard answer, with the trainer and machine switches, and with the Gym feed switch when the feed is open to the member

#### Scenario: still works: the trainer's summary
- **WHEN** a member shares with trainers and has the feed off, or the other way round
- **THEN** each works alone

#### Scenario: still works: joining a gym
- **WHEN** a member joins by link, code, poster or found gym
- **THEN** the steps and the three share switches are the same, and the feed is not switched on

#### Scenario: still works: saving a workout
- **WHEN** a workout is saved with the feed on, off, or with the server down
- **THEN** the save takes the same time and never fails because of the feed

#### Scenario: still works: edit and delete without a feed
- **WHEN** a member of no gym edits or deletes a workout
- **THEN** nothing is sent

#### Scenario: still works: leaving and coming back
- **WHEN** a member with an open shop order leaves the gym, or installs the app again
- **THEN** orders, visits and alerts behave as before, and two installs that become one keep one set of posts

#### Scenario: still works: under-18 and account deletion
- **WHEN** one of the two deletions runs
- **THEN** all it deleted before is still deleted, and the feed's data too

#### Scenario: still works: the nightly clean-up
- **WHEN** the clean-up runs
- **THEN** each new table has its rule and the run has no fault

#### Scenario: still works: size of a try-out gym
- **WHEN** a try-out gym is measured
- **THEN** posts and photos count in its size

#### Scenario: still works: other pop-ups
- **WHEN** plan, order and message pop-ups are due on the day of a like pop-up
- **THEN** they come as before, and there is at most one like pop-up, at 19:00

#### Scenario: still works: the panel's bell
- **WHEN** join requests, orders and payments come in with reports open
- **THEN** each shows as before

#### Scenario: still works: HQ's list
- **WHEN** reports are open
- **THEN** leads, feedback, storage and the other entries are still there with the right count

#### Scenario: still works: the Challenges page
- **WHEN** the owner starts, edits or ends a challenge, or gives free days
- **THEN** it works in English and in Hinglish as before

#### Scenario: still works: the price page
- **WHEN** a visitor compares the packs
- **THEN** prices are unchanged and the Pro line reads "Monthly challenge" (depends on question 1)

#### Scenario: still works: the terms page asks once
- **WHEN** the terms get a new version
- **THEN** each member is asked once, and a member who does not agree keeps everything that is not optional

#### Scenario: still works: my own profile photo
- **WHEN** a member has a photo and the feed off
- **THEN** the photo stays on the phone and in the member's own backup only

#### Scenario: still works: What's new and its dots
- **WHEN** the new version opens for the first time
- **THEN** the dot leads to the Gym tab and to Feed, and goes after the first visit

#### Scenario: still works: both phones
- **WHEN** the same steps are done on Android and on iPhone
- **THEN** the words, order and results are the same
