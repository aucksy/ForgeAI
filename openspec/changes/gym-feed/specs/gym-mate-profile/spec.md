## ADDED Requirements

### Requirement: A name or photo in the feed opens the profile
A tap on a name or photo in the feed SHALL open the profile of that person.

#### Scenario: tap on a name or picture in a post
- **WHEN** a member who shares taps the name or the photo on a gym mate's post
- **THEN** that gym mate's profile opens, and Back returns to the same place in Feed

#### Scenario: tap in the list of likes
- **WHEN** a member taps a name in the list of likes
- **THEN** the same profile opens

#### Scenario: tap on the own name
- **WHEN** a member taps the own name
- **THEN** the member's own Profile opens

### Requirement: What a profile shows
A gym mate's profile SHALL look like the app's own Profile page and SHALL show only: photo or initials, name, bio, "Workouts", "Streak"
and "Records", the line graph of the last 3 months, and the posts of the past 90 days under their months. The numbers and the graph SHALL never tell of a workout before its post shows.

#### Scenario: full profile
- **WHEN** a member opens the page of a gym mate who has a visible post
- **THEN** "Workouts", "Streak" and "Records", the line graph and the workout cards stand in the order and look of the own Profile, and a week without a workout is a point on zero
- **AND** the range is the plain words "Last 3 months", and each month's heading has the number of all visible posts of that month, also for a person with 60 posts
- **AND** a workout that gym mates do not see yet is in no number and in no point of the graph, also when two or more posts wait at the same time

#### Scenario: a workout was hidden
- **WHEN** the gym mate hid a workout
- **THEN** it is in no number and in no point of the graph, and nothing says that something is hidden
- **AND** the other numbers stay, also when it was the only post

#### Scenario: no workouts yet
- **WHEN** the gym mate shares and no post shows yet
- **THEN** the numbers and the graph stand there as always, and in place of the cards one line says "New workouts will show here."

#### Scenario: the gym removed the only post
- **WHEN** the gym or MettleUp removed the only post of a gym mate
- **THEN** the numbers and the graph stay, and the card is gone

#### Scenario: what never shows
- **WHEN** any profile or post is read from the server
- **THEN** the answer has no phone number, age, body weight, body photo, note, or hour of a workout; the numbers and the graph hold only totals, never a single workout from before the switch

#### Scenario: no followers and no Compare
- **WHEN** a profile is open
- **THEN** there is no follow button, no follower number, no Compare and no routine

### Requirement: The photo is the member's own choice
A member's photo SHALL show in the feed only when the member chose it, and initials SHALL stand in its place in all other cases.

#### Scenario: photo missing
- **WHEN** a gym mate has no photo or chose initials
- **THEN** a round mark with the initials shows in each place, in the same size

#### Scenario: photo does not load
- **WHEN** the photo cannot be read or is broken
- **THEN** the initials show, with no empty circle and no error text

#### Scenario: photo changed
- **WHEN** a member changes the photo or the bio in Profile while the feed is on
- **THEN** gym mates get it with their next refresh, the photo only while "Show my photo" is on, and "Edit profile" says "Gym mates see your photo and bio."

#### Scenario: photo switched off
- **WHEN** a member switches "Show my photo" off
- **THEN** the server deletes the photo at once, and phones of gym mates drop it with their next refresh

#### Scenario: photo of the gym's desk
- **WHEN** the gym's desk has a photo of the member
- **THEN** it is never used in the feed

### Requirement: The name comes from the gym's list
The feed SHALL show the first name and the first letter of the family name from the gym's list.

#### Scenario: name
- **WHEN** the gym's list says "Asha Rao"
- **THEN** the feed shows "Asha R.", also when the member typed another name in the app

#### Scenario: wrong name
- **WHEN** the name in "What gym mates see about you" is wrong
- **THEN** a line there says "Wrong name? The front desk can change it.", and the new name shows at the next refresh after the desk changed it

#### Scenario: two people with the same short name
- **WHEN** two gym mates are both "Asha R."
- **THEN** each has the own photo, or the same grey initials without one (the look that the owner approved on 2 January 2027), and a tap opens the right one

### Requirement: A profile closes when the person does
The server SHALL answer a profile as closed as soon as its person is no longer visible to the reader, and SHALL not say why.

#### Scenario: gym mate stopped sharing
- **WHEN** the person turned the feed off, left, was stopped, or one of the two blocked the other, and the profile is opened from an old screen
- **THEN** the page says "This member is not in the feed right now" with "Back to the feed", and never says why

#### Scenario: profile without internet
- **WHEN** there is no internet
- **THEN** the page shows what the phone holds with "No internet. As of <time>", or "Try again" when it holds nothing
