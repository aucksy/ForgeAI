## ADDED Requirements

### Requirement: Parts of the Gym tab before this change (today)
With a gym joined, the Gym tab SHALL have "Shop" (first and opened first, only when the gym sells something), "My gym" and "Ranking".
"Ranking" holds the monthly challenge and two lists of the past 30 days. The row "What my gym can see" in Settings shows after
the leaderboard has answered once.

#### Scenario: baseline of the parts (today)
- **WHEN** a member of a gym with a shop opens the Gym tab in a version before this change
- **THEN** the parts are "Shop", "My gym", "Ranking", and "Shop" is open

### Requirement: The tabs are Feed, Shop, My gym
The Gym tab SHALL have the tabs "Feed", "Shop" and "My gym" in this order, each only when it applies. There SHALL be no tab "Ranking".

#### Scenario: gym with a shop
- **WHEN** the gym sells at least one product
- **THEN** the tabs are "Feed", "Shop", "My gym" in this order

#### Scenario: gym without a shop
- **WHEN** the gym sells nothing
- **THEN** the tabs are "Feed" and "My gym"

#### Scenario: sharing switched off by the gym
- **WHEN** the owner has switched sharing off for the gym
- **THEN** the tabs are "Shop", if there is one, and "My gym"; with one tab only, no row of tabs shows; the challenge is under "My gym" as before

#### Scenario: first visit after the update
- **WHEN** a member who was in the gym already opens the Gym tab for the first time with the new version
- **THEN** "Feed" is open

#### Scenario: which tab opens for a member who shares
- **WHEN** a member with the switch on opens the Gym tab after a start of the app
- **THEN** "Feed" is open

#### Scenario: which tab opens while the switch is off
- **WHEN** a member has seen Feed before, and the switch is off or Feed is closed for this member
- **THEN** "My gym" is open

#### Scenario: a new member
- **WHEN** a person joins a gym, renews or verifies in the app
- **THEN** "My gym" opens with the plan first, and "Feed" has the small dot until its first visit

#### Scenario: the member's pick
- **WHEN** a member picks another tab
- **THEN** it stays while the app is open; it does not change by itself when an answer comes or the switch is turned

#### Scenario: names fit on a narrow phone
- **WHEN** the phone is 360 wide with the owner's text size
- **THEN** "Feed", "Shop" and "My gym" stand in one line and are not cut

### Requirement: The tabs stay in place
The row of tabs SHALL stay on the screen, under the title, wherever the page is moved to.

#### Scenario: the page is moved to its end
- **WHEN** a member moves "My gym", "Shop" or "Feed" to its end
- **THEN** the names of all tabs and the line under the open one are whole and can be tapped; no text of the page shows through them

#### Scenario: another tab from far down
- **WHEN** a member taps another tab while the page is far down
- **THEN** the other tab shows from its first card, right under the row of tabs

#### Scenario: gym without its own logo
- **WHEN** the gym has no logo and nothing stands over the tabs
- **THEN** the row of tabs stays in place in the same way

#### Scenario: baseline of the missing names (before this change)
- **WHEN** a version before this change has the page at its end
- **THEN** the names stand behind the title and only the coloured line is left (the owner's picture, 31 Dec 2026)

### Requirement: The ranking lives in Feed
The ranking SHALL be one row on top of Feed and a page behind it, only while the member's switch is on, and only for a gym whose pack has a ranking.

#### Scenario: the row in Feed
- **WHEN** a member with the switch on opens Feed
- **THEN** the first thing under the tabs is one row "Ranking: you are 1st of 5" with the member's own place by workouts; a tap opens the ranking page, and Back returns to Feed at the same place

#### Scenario: both lists
- **WHEN** the member opens the ranking page
- **THEN** it shows "Workouts" and "Kg lifted" of the past 30 days, 10 people each, with place, photo or initials, name and number; the own row says "You"; under the list stands how many people of the gym share, and that new workouts show at 10:00 am, 3:00 pm and 10:00 pm

#### Scenario: own place under the ten
- **WHEN** the member is at place 14
- **THEN** the ten rows show, and under them "You: 14th" with the own number

#### Scenario: tap on a row
- **WHEN** the member taps a row
- **THEN** the page of that gym mate opens; on the own row the own Profile

#### Scenario: nobody else shares yet
- **WHEN** the member is the only one with a number
- **THEN** the row says "Ranking: only you so far"
- **AND** when nobody else shares, the page says "You are the first at <gym>" with "Tell a gym mate"

#### Scenario: others share but have no number
- **WHEN** other people share and none of them has a workout that counts in the 30 days
- **THEN** the page does not say that the member is the first; it says "Gym mates show here after their next workout."

#### Scenario: no workout in the 30 days
- **WHEN** the member has none
- **THEN** the row says "Ranking: log a workout to get a place", and the page shows the others and says that the member is not on the list yet

#### Scenario: pounds
- **WHEN** the reader's app is set to pounds
- **THEN** the second list is "Lb lifted" and its numbers are in pounds

#### Scenario: old link while the switch is off
- **WHEN** an old link to "Ranking" is tapped and the switch is off
- **THEN** the ranking page shows the same switch as Feed and the own numbers "Your past 30 days: 6 workouts, 18,400 kg", with no place and no other person; turning it on there shows the lists on the same page

#### Scenario: closed for this member
- **WHEN** Feed is closed for the member (not verified, not on the list, plan over, stopped, under 18 on the gym's list)
- **THEN** there is no row in Feed, and an old link shows the same closed words with the own numbers

#### Scenario: gym without the ranking pack
- **WHEN** the gym's pack has no ranking
- **THEN** Feed works with the same switch, without the row; an old link opens "My gym"

#### Scenario: ranking without internet
- **WHEN** there is no internet
- **THEN** the page shows the newest lists of this run of the app with "No internet. As of <time>", or, without one, that it needs internet, with "Try again"

### Requirement: The ranking shows only people who share
A row in the ranking SHALL be a person who shares, with name and profile, and nobody SHALL see a row without sharing.

#### Scenario: only people who share
- **WHEN** a gym has 40 members with the app and 12 share
- **THEN** only those 12 can have a row; nobody stands there as "A member"

#### Scenario: a member who does not share asks the server
- **WHEN** a member with the switch off, or a stranger, asks for the ranking
- **THEN** the answer has no name, no number of another person and no place

#### Scenario: all branches in one ranking
- **WHEN** the gym has two branches
- **THEN** people of both stand in one list, each with the branch under the name; of another gym nobody

#### Scenario: blocked, stopped or gone
- **WHEN** a person is blocked by or has blocked the reader, is stopped, has turned the switch off, left, or has a plan that ended more than 15 days ago
- **THEN** that person has no row for the reader, and the places close up

#### Scenario: hidden by the owner
- **WHEN** the owner has tapped "Hide from the leaderboard" for a member in the panel
- **THEN** no other member sees that row; the member still sees the own place

### Requirement: Each row has its own place
Two rows SHALL never have the same place, in the new ranking and in the old list, and a person's own place SHALL agree with the list.

#### Scenario: equal workouts
- **WHEN** three people have 5 workouts each, behind two with more
- **THEN** their places are 3rd, 4th and 5th, the one with more kg in the same 30 days first

#### Scenario: equal kg
- **WHEN** two people have the same kg
- **THEN** the one with more workouts stands higher

#### Scenario: equal in both
- **WHEN** two people have the same workouts and the same kg
- **THEN** the one who joined the gym first stands higher, and it is so at each opening

#### Scenario: the own place agrees with the list
- **WHEN** a member compares the row in Feed, the own row in the list and "You: 14th"
- **THEN** the place is the same
- **AND** when the own number changed after the row was read, Feed asks again at its next opening

### Requirement: The ranking never tells who is in the gym now
For others, a workout SHALL count in the ranking only from the moment its post shows; the own number SHALL go up at once.

#### Scenario: a workout counts for others at 10:00, 15:00 or 22:00
- **WHEN** a member who shares saves a workout at 18:40
- **THEN** gym mates see the higher number from 22:00, together with the post, and not before

#### Scenario: the own number goes up at once
- **WHEN** that member opens Feed or the ranking at 18:45
- **THEN** the own number and the own place count the workout

#### Scenario: a workout that is kept private
- **WHEN** a member hides a workout
- **THEN** the number for others goes down by exactly this workout, in workouts and in kg; it counts in the member's own number
- **AND** it stays so after the switch was turned off and on again, and on a new phone

#### Scenario: two workouts wait at the same time
- **WHEN** a member saves one workout at 13:50 and one at 14:10
- **THEN** gym mates see one workout more from 15:00 and one more from 22:00

#### Scenario: the first day with the switch on
- **WHEN** a member with 9 workouts in the past 30 days turns the switch on, the newest one from this week
- **THEN** gym mates see 8 at once and 9 when the first post shows

#### Scenario: two friends compare their phones
- **WHEN** a member reads 13 workouts on the own phone and a gym mate reads 12 for that member
- **THEN** a line on the ranking page says when gym mates see new workouts

#### Scenario: a post that the gym removed
- **WHEN** the gym's team removes a post
- **THEN** the post is gone, and the workout still counts in the ranking

#### Scenario: a person who shares in the old list
- **WHEN** a member with an old version opens the old tab "Ranking" and a person who shares has just saved a workout
- **THEN** that person's number there, and the reader's own place, change only when the post shows; so nobody can compare the two rankings and see who trains right now
- **AND** the owner's list in the panel goes up at once, as before

### Requirement: The old ranking ends without a fault
Old app versions SHALL keep working, and the new version SHALL start with the new switch off.

#### Scenario: nothing of the old ranking is left
- **WHEN** a member has the new version
- **THEN** no screen has "Leaderboard", a row "A member", "Show my name on my gym's leaderboard" or "Let my gym mates see my workouts"; older entries of What's new keep their words

#### Scenario: member who had the old switches on
- **WHEN** a member with one of the old switches on installs the new version
- **THEN** at the first start the name goes off in the old list and the workouts shared in the old way are deleted; the new switch is off until the member turns it on

#### Scenario: old app versions
- **WHEN** a member uses a version before this change
- **THEN** the tab "Ranking" shows the old list as before, for 60 days after the release is in both stores
- **AND** after that it shows the own row and the challenge, without an error

#### Scenario: old and new versions in one gym
- **WHEN** some members have the old and some the new version
- **THEN** a member with the new version stands in the old list as "A member", and a member with the old version has no row in the new ranking

#### Scenario: join screens
- **WHEN** a member joins a gym in the new version
- **THEN** the page says that the gym gets two numbers for each day, and that other members see the name and the workouts only if the member shares with gym mates

#### Scenario: the owner reads what members see
- **WHEN** the owner opens Challenges
- **THEN** the leaderboard with all members is there as before, and the line over it says that members see a ranking only when they share, with only those who share

#### Scenario: papers
- **WHEN** a visitor reads the privacy notice (English or Hindi), terms, delete-account page, data agreement or help
- **THEN** each says the same about the feed, the ranking and the one switch

#### Scenario: people are told
- **WHEN** the release goes out
- **THEN** What's new in the app has one line on Feed with a button and one line on the new place of the ranking and of the challenge, and the panel's news tells owners about Feed, the challenge's new place and the shop's new place

### Requirement: The monthly challenge lives under My gym
The monthly challenge SHALL show as a card under "My gym" and SHALL not depend on the switch.

#### Scenario: running challenge
- **WHEN** the gym runs a challenge
- **THEN** a card under the membership card shows its title, the member's own progress, the end day and, when reached, "You hit the goal" with the free days

#### Scenario: no challenge
- **WHEN** there is none, or the last one ended more than 7 days ago
- **THEN** there is no card and no gap

#### Scenario: challenge and switch are apart
- **WHEN** a member has the switch off, is not verified, is closed in Feed, or hides a workout
- **THEN** the challenge counts and shows as before

#### Scenario: challenge without internet
- **WHEN** there is no internet
- **THEN** the card shows the newest answer of this run of the app, or no card, as before

### Requirement: The neighbours keep working
Every journey that touches the changed parts SHALL work as before.

#### Scenario: still works: links into the Gym tab
- **WHEN** a pop-up, What's new, "Renew my plan", the verify page or an invite opens the Gym tab
- **THEN** its own tab opens, never Feed by accident; an old link to "Ranking" opens the ranking page

#### Scenario: still works: the monthly challenge
- **WHEN** a challenge runs on the day of the update
- **THEN** progress, goal and prize are the same before and after, and the card keeps its Pro rule

#### Scenario: still works: the other rows of tabs
- **WHEN** a member opens an exercise page, or changes between "Workouts" and "Kg lifted"
- **THEN** those rows of tabs look and move as before

#### Scenario: still works: day totals
- **WHEN** a member with the new version saves, edits or deletes a workout, with the switch on or off, with or without internet, and never opens "My gym"
- **THEN** the same totals of the past 31 days reach the server at the same moments as before, only without the name; challenge progress, prize days and the panel's list are the same

#### Scenario: still works: the old list in old apps
- **WHEN** an old version opens "Ranking" after the server change
- **THEN** each row has its own place, a tapped name opens that person's page, and "You: 14th" agrees with the list

#### Scenario: still works: a member whom the owner hid
- **WHEN** the owner hides a member and shows the member again
- **THEN** the row goes from and comes back to the old list and the new ranking, and stays in the owner's list

#### Scenario: still works: a challenge that counts visits
- **WHEN** a visits challenge runs
- **THEN** each check-in counts, as before

#### Scenario: still works: the page "What my gym can see"
- **WHEN** a member of any gym opens Settings, "Your gym"
- **THEN** the row is there without a leaderboard answer, with the trainer and machine switches as before, and with the switch "Share my workouts with gym mates" when the gym has sharing on. With no answer from the gym the page has each switch that is on and says what the app does with a change (R-1302), and no switch comes over another

#### Scenario: still works: the trainer's summary
- **WHEN** a member shares with trainers and not with gym mates, or the other way round
- **THEN** each works alone

#### Scenario: still works: joining a gym
- **WHEN** a member joins by link, code, poster or found gym
- **THEN** the steps and the three share switches are the same, and sharing with gym mates is not switched on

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
- **WHEN** the owner starts, edits or ends a challenge, gives free days, copies the list or hides a member
- **THEN** it works in English and in Hinglish as before

#### Scenario: still works: the price page
- **WHEN** a visitor compares the packs
- **THEN** prices, packs and the line of the monthly challenge with a leaderboard are unchanged

#### Scenario: still works: the terms page asks once
- **WHEN** the terms get a new version
- **THEN** each member is asked once, and a member who does not agree keeps everything that is not optional

#### Scenario: still works: my own profile photo
- **WHEN** a member has a photo and the feed off
- **THEN** the photo stays on the phone and in the member's own backup only

#### Scenario: still works: What's new and its dots
- **WHEN** the new version opens for the first time
- **THEN** its dots work as before, and the button "Open Feed" opens Feed

#### Scenario: still works: both phones
- **WHEN** the same steps are done on Android and on iPhone
- **THEN** the words, order and results are the same
