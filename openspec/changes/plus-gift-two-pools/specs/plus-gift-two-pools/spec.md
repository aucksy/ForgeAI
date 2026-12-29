# plus-gift-two-pools

## ADDED Requirements

### Requirement: Each phone type has its own 200 places
The server SHALL give the gift from the pool of the phone that sends the 4th counted workout: Android or iPhone, 200 places each.

#### Scenario: 4th workout on an Android phone
- **WHEN** a member with an Android phone sends the 4th workout and Android places are free
- **THEN** the member gets MettleUp Plus for life, and the Android pool has one place less

#### Scenario: 4th workout on an iPhone
- **WHEN** a member with an iPhone sends the 4th workout and iPhone places are free
- **THEN** the member gets the gift, the iPhone pool has one place less, and the Android pool does not change

#### Scenario: the Android pool is full and the iPhone pool is not
- **WHEN** 200 Android places are in use and an iPhone member sends the 4th workout
- **THEN** the iPhone member gets the gift, and an Android member does not

#### Scenario: the phone does not say its type
- **WHEN** the server cannot read the type of the phone
- **THEN** the gift counts in the Android pool

#### Scenario: the same member asks from the other phone type
- **WHEN** a member with the gift signs in on the other phone type
- **THEN** the member keeps the one gift, and no second place is taken

#### Scenario: signed out, offline, or the app is closed in the middle
- **WHEN** the member has no account, or the ask does not reach the server
- **THEN** no place is taken; the next ask with an account and internet counts as planned in plus-for-life

### Requirement: A gift sleeps while the member has a running gym plan
A gift SHALL not hold its place while the gym's own list shows a running plan or a pass for that member. The server SHALL count this at the moment of the ask and SHALL keep no list of it.

#### Scenario: a gift member joins a gym
- **WHEN** a gift member verified the number at a gym and that gym's list shows a plan that covers this day
- **THEN** the place is free for another member at the next ask, and the gift member sees no change

#### Scenario: a gift member comes on a pass
- **WHEN** the gym's list shows the member with a pass
- **THEN** the gift sleeps

#### Scenario: the first and the last day of the plan
- **WHEN** the plan starts or ends on this day
- **THEN** the gift sleeps on this day

#### Scenario: no running plan
- **WHEN** the plan ended, starts later, or was cancelled
- **THEN** the gift counts as in use

#### Scenario: the gym cannot tell who it is
- **WHEN** the number is not proved and the desk did not name the person, or two people on the list share the number and none is known, or the person is archived
- **THEN** the gift counts as in use

#### Scenario: the name on the gym's list is written in another way
- **WHEN** the member proved the number and the gym's list has another first name for it
- **THEN** the gift sleeps, as "My membership" shows the plan

#### Scenario: the desk named the person
- **WHEN** the desk confirmed who the member is, and that person has a running plan
- **THEN** the gift sleeps, also when the number is shared or was not proved

#### Scenario: a plan in two gyms
- **WHEN** one gift member has running plans in two gyms
- **THEN** one place is free, not two

#### Scenario: a gift that took no place
- **WHEN** a second account of the same number, or a test number of the owner, has a running gym plan
- **THEN** no place comes back for it

#### Scenario: a Google sign-in without a number
- **WHEN** a member signed in with Google joined the gym in the app and has no number in the account
- **THEN** the gift sleeps while the gym plan runs

#### Scenario: joined while signed out
- **WHEN** a member joined the gym while signed out and has no number in the account
- **THEN** the gift counts as in use, and the member keeps it

#### Scenario: the account is deleted while the gift sleeps
- **WHEN** a member with a sleeping gift deletes the account
- **THEN** the gift goes, its place counts as used, and nobody else loses anything

### Requirement: The gift wakes up when the gym plan ends
The member SHALL keep MettleUp Plus for life when the gym plan ends or the member leaves the gym, also when all places are in use.

#### Scenario: the member leaves the gym while the pool is full
- **WHEN** 200 places are in use and a member with a sleeping gift leaves the gym
- **THEN** the member still has MettleUp Plus for life, and 201 places are in use

#### Scenario: the gift wakes up while the offer is off
- **WHEN** Aakash stopped the offer and a member with a sleeping gift leaves the gym
- **THEN** the member still has MettleUp Plus for life

#### Scenario: more than 200 in use
- **WHEN** 201 places are in use
- **THEN** no new member gets the gift until fewer than 200 are in use

#### Scenario: a place comes back
- **WHEN** a member with 4 workouts heard "all places are taken" and a place is free later
- **THEN** the member gets the gift at the next ask, at the latest 24 hours after the previous ask while the app is used

### Requirement: Each pool gives at most 400 gifts
A pool SHALL give no gift after 400 given gifts, also when gifts sleep.

#### Scenario: 400 gifts are given
- **WHEN** 400 Android gifts are given and 250 of them sleep
- **THEN** no new Android member gets the gift, every gift member keeps the gift, and the iPhone pool goes on

### Requirement: The change goes live while the offer runs
The database file SHALL keep each gift that exists, and SHALL count it in the Android pool.

#### Scenario: the file goes live while the offer is on
- **WHEN** 60 gifts are given, 12 of these members have a running gym plan, and the file goes live
- **THEN** each member keeps the gift, HQ says 48 Android places in use and 60 gifts given, 0 for iPhone, and the offer stays on

#### Scenario: the way back
- **WHEN** the undo file runs after new gifts were given
- **THEN** each member keeps the gift, and HQ shows one pool with all given gifts

### Requirement: The page "Get the app" names the iPhone places
The page SHALL show the iPhone card only while the offer is on and 10 or more iPhone places are free.

#### Scenario: a visitor on an iPhone while the offer runs
- **WHEN** the offer is on and 10 or more iPhone places are free
- **THEN** the page shows "MettleUp Plus, free for life" with "iPhone members get their own 200 places. Finish 4 workouts when the app is out."

#### Scenario: the offer is off, or fewer than 10 iPhone places are free
- **WHEN** a visitor opens the page
- **THEN** the page does not name the iPhone places

#### Scenario: HQ does not answer
- **WHEN** HQ gives no answer in 1.5 seconds
- **THEN** the page shows without the two cards

#### Scenario: still works: the Android card on the page
- **WHEN** the offer is on and 10 or more Android places are free
- **THEN** the page shows "200 places for members who finish 4 workouts."

### Requirement: The papers are true before the change is live
The terms and the privacy notice (English and Hindi) SHALL say how the places work, before the first gift by these rules.

#### Scenario: a member reads the terms
- **WHEN** a member opens section 3a
- **THEN** it says 200 places for Android and 200 for iPhone, that the place is free for another member during a gym plan, that the gift stays for life, and that at most 400 gifts are given for each phone type

#### Scenario: a member reads the privacy notice
- **WHEN** a member opens section 4A
- **THEN** it says that we keep the phone type of the gift, and that we count how many gift members have a running gym plan

### Requirement: What works now keeps working
The change SHALL not alter an answer that the present app, the owner or the member uses.

#### Scenario: still works: the app of 0.89.0
- **WHEN** version 0.89.0 asks with its present message
- **THEN** each answer has the same names and the same meaning as before

#### Scenario: still works: two phones for one place
- **WHEN** one place is free and two members ask at the same moment
- **THEN** exactly one gets it

#### Scenario: still works: my membership
- **WHEN** a gym member opens "My membership"
- **THEN** the page shows the same as before

#### Scenario: still works: delete my account
- **WHEN** a gift member deletes the account
- **THEN** the gift goes, and nobody else loses anything

#### Scenario: still works: the legal pages in English and Hindi
- **WHEN** a visitor opens the terms or the privacy notice
- **THEN** each page opens with the new date and all its sections
