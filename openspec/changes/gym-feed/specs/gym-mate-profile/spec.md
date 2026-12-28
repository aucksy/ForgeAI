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
- **THEN** the page "How gym mates see you" opens with the same blocks, and with "Change my photo", "Change my line" and "Turn the Gym feed off"

### Requirement: What a profile shows
A profile SHALL show only: photo or initials, name, branch if the gym has more than one, the line about the person,
"Workouts in 12 weeks", the hours of each of the 12 weeks, and the posts of the past 90 days.

#### Scenario: full profile
- **WHEN** the gym mate has shared for 12 weeks or more
- **THEN** the number of workouts equals the posts of these 12 weeks, and each bar equals the sum of "Time" of the posts in its week, also for a person with 60 posts in 12 weeks

#### Scenario: shares since a short time
- **WHEN** the gym mate began 2 weeks ago
- **THEN** the page says "Shares since 14 Dec", and the weeks before are drawn as not shared, not as zero hours

#### Scenario: a workout was hidden
- **WHEN** the gym mate hid a workout
- **THEN** it is in no number and no bar, and nothing says that something is hidden

#### Scenario: no workouts yet
- **WHEN** the gym mate shares and has no post
- **THEN** the page says "No workouts yet" under the name

#### Scenario: what never shows
- **WHEN** any profile or post is read from the server
- **THEN** the answer has no phone number, age, body weight, body photo, note, hour of a workout, or number of workouts before the switch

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
- **WHEN** a member changes the photo in Profile while "Show my photo" is on
- **THEN** gym mates keep seeing the old one, and "How gym mates see you" offers "Use my profile photo"
- **AND WHEN** the member taps it **THEN** gym mates get the new one with their next refresh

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
- **WHEN** the name on the first page is wrong
- **THEN** a line says "Wrong name? The desk can change it", and the new name shows at the next refresh after the desk changed it

#### Scenario: two people with the same short name
- **WHEN** two gym mates are both "Asha R."
- **THEN** each has the own photo or own colour of initials, and a tap opens the right one

### Requirement: A profile closes when the person does
The server SHALL answer a profile as closed as soon as its person is no longer visible to the reader, and SHALL not say why.

#### Scenario: gym mate stopped sharing
- **WHEN** the person turned the feed off, left, was stopped, or one of the two blocked the other, and the profile is opened from an old screen
- **THEN** the page says "This member is not in the feed right now" with "Back to the feed", and never says why

#### Scenario: profile without internet
- **WHEN** there is no internet
- **THEN** the page shows what the phone holds with "No internet. As of <time>", or "Try again" when it holds nothing
