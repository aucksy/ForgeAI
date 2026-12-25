# gym-first-and-records

States that change nothing here: unverified, verified, paused, request pending, plan expired (they change what "My gym" holds, not its place); signed out (no gym link: the no-gym screen). Records are on the phone, so offline and slow network change nothing for them.

## ADDED Requirements

### Requirement: The Gym tab has parts (today)
A joined gym's page has the parts "My gym" and "Ranking", and "Shop" when the gym lists a product. The member's pick holds while the tab stays open.

#### Scenario: still works: the Gym tab without a gym
- **WHEN** a member with no gym opens the Gym tab
- **THEN** "Join your gym" shows and no parts show

#### Scenario: still works: a gym without a shop
- **WHEN** a member of a gym with no products opens the Gym tab
- **THEN** the parts are "My gym" and "Ranking", "My gym" is open, and there is no bag

### Requirement: My gym is the first part
The Gym tab SHALL show "My gym", "Shop", "Ranking" in this order, and open on "My gym" when nothing asked for another part.

#### Scenario: a gym with a shop opens on My gym
- **WHEN** a member of a gym with a shop starts the app and opens the Gym tab
- **THEN** "My membership" and "Check in" show with no other tap, and "Shop" is the second part

#### Scenario: the product list comes late
- **WHEN** the list arrives while the member reads "My gym" (slow network)
- **THEN** "Shop" appears as the second part and the member stays on "My gym"

#### Scenario: offline with a kept list
- **WHEN** the member opens the Gym tab offline
- **THEN** "My gym" is open, and "Shop" holds the kept products

#### Scenario: still works: landings after a join
- **WHEN** a member joins, taps "See your membership", or taps a gym reminder
- **THEN** the app lands where it lands today

### Requirement: The shop's own pages lead to Shop
An order alert SHALL open "My orders", and the Gym tab SHALL show Shop the next time it is opened, when the shop is on. This holds one time, and only for the gym of that order.

#### Scenario: an order alert opens My orders, then the Gym tab shows Shop
- **WHEN** a member taps an order alert with the app closed, or with Workout, Profile or the Gym tab in front, goes Back, and opens the Gym tab
- **THEN** "My orders" opened first, Back gave the tab that was in front (Workout after a closed app), and the Gym tab shows "Shop"

#### Scenario: a new gym after an old order
- **WHEN** a member opened "My orders", whether or not she opened the Gym tab after it, leaves that gym and joins another gym with a shop, or the same gym again
- **THEN** the gym opens on "My gym"

#### Scenario: the shop was turned off
- **WHEN** a member taps an order alert of a gym that has no products any more
- **THEN** "My orders" opens, and the Gym tab shows "My gym" with its "My orders" row

#### Scenario: the shop opens again while she reads My gym
- **WHEN** the shop is off, a member opens her old orders and goes back to "My gym", and then the gym lists a product
- **THEN** "Shop" appears as the second part and she stays on "My gym"

#### Scenario: still works: order, cancel and collect
- **WHEN** a member opens "Shop", orders, cancels, or sees an order collected
- **THEN** each step works as before

### Requirement: A way to the plan opens My gym
Anything that speaks of the plan, and an old "Open the Gym tab" button, SHALL open "My gym", also when the member used Shop before.

#### Scenario: the plan card after a visit to Shop
- **WHEN** a member who used "Shop" in this run taps "Your plan ends on ..." on Workout
- **THEN** the Gym tab shows "My gym" with her plan

#### Scenario: an old What's new button
- **WHEN** a member who used "Shop" in this run taps "Open the Gym tab" in an old What's new note
- **THEN** the Gym tab shows "My gym"

#### Scenario: the note about the shop
- **WHEN** a member whose tab used to say "Shop" opens the Gym tab of a gym with a shop
- **THEN** "Your gym's shop is now inside the Gym tab." shows on "My gym" under the tabs, until she taps "Got it"

### Requirement: One total on every screen (today)
Every number called "Records" counts records.

#### Scenario: still works: one total on every screen
- **WHEN** a member has 8 records in one workout from 2 lifts
- **THEN** Profile, Charts, the workout's card, the workout's page and the Records page all say 8

#### Scenario: still works: the month report
- **WHEN** a member opens a month's report and taps "See all"
- **THEN** the report says how many lifts beat their best, and the Records page lists only that month

### Requirement: A badge that counts lifts says lifts
The badge for 25 lifts SHALL never call its count "records". Its count does not change.

#### Scenario: the badge that counts lifts
- **WHEN** a member has 8 records from 2 lifts in one workout and opens Badges
- **THEN** the badge "25 lifts up" says "2 of 25 lifts"

#### Scenario: still works: who has a badge
- **WHEN** a member with the old badge "25 records" updates the app
- **THEN** she still has it, with the same date, under the name "25 lifts up"

### Requirement: The number says what it counts
The Records page and Charts SHALL say the number of records and of lifts.

#### Scenario: many records
- **WHEN** a member has 711 records from 32 lifts
- **THEN** the Records page says "711 records from 32 lifts, newest first" and Charts says "711 records from 32 lifts"

#### Scenario: one record
- **WHEN** a member has one record
- **THEN** the page says "1 record from 1 lift, newest first"

#### Scenario: one month only
- **WHEN** the page opens from the report of September 2026 with 14 records from 6 lifts
- **THEN** it says "14 records from 6 lifts in September 2026, newest first"

#### Scenario: no records
- **WHEN** a new member opens Records
- **THEN** "No records yet" shows with how to get one, and no count line shows

#### Scenario: a tap on the number on Profile
- **WHEN** a member taps the number under "Records" at the top of Profile
- **THEN** the Records page opens, one time also for two quick taps

#### Scenario: still works: the numbers on Profile
- **WHEN** a member looks at Workouts, Streak and Records on a 360 wide phone
- **THEN** they share one row and none is cut

### Requirement: One row for one set
Records of the same workout, exercise and set SHALL share one row with one badge for each record.

#### Scenario: one set beats two bests
- **WHEN** Cable Crunch 35 kg × 14 is a "Rep record" and a "Best set"
- **THEN** one row shows "35 kg × 14" with both badges, and the total counts 2

#### Scenario: two sets, or a whole workout
- **WHEN** two different sets of one exercise, or a set and the whole workout, each hold a record
- **THEN** each has its own row

#### Scenario: the grey line is whole
- **WHEN** the line is "490 kg in one set" on a 360 wide phone
- **THEN** all words show; the line wraps when it needs to

#### Scenario: a long value
- **WHEN** a set "22.5 kg each × 12" holds an "Estimated 1-rep max" on a 360 wide phone with text at 1.3
- **THEN** the value takes at most half of the row and goes on to a second line, the name is whole, and the badge stays on one line

#### Scenario: the month report shows a set once
- **WHEN** Cable Crunch 35 kg × 14 holds two records of the month
- **THEN** the report shows it as one row with both badges, as the Records page does

#### Scenario: pounds
- **WHEN** the member uses pounds
- **THEN** the rows and the total are the same, and the weights are in lb

#### Scenario: the preview on Charts
- **WHEN** the newest records belong to one exercise and older ones to others
- **THEN** Charts shows up to 3 different exercises, one row each

#### Scenario: still works: the other record texts
- **WHEN** a member sees a record on the exercise page, the pop-up, the finish screen or the share picture
- **THEN** its words are as before

### Requirement: A button says its name after it was busy
A button that shows a spinner SHALL say its name and "busy" while it works, and only its name after.

#### Scenario: a save that did not go on
- **WHEN** an Android member taps "Save" on "Add measures" and answers the question with "Fix it" or "Cancel"
- **THEN** the button's spoken name is "Save", not "busy"

#### Scenario: the watch card after a try that stopped
- **WHEN** an Android member taps "Install MettleUp on your watch", the try stops and the button is still there
- **THEN** its spoken name is the words on it, not "busy"

#### Scenario: still works: buttons before a loading
- **WHEN** a button has not loaded yet
- **THEN** its spoken name and state are exactly as before
