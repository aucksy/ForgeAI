## ADDED Requirements

### Requirement: Words are filtered before they are posted
The server SHALL filter each text that a member typed before a gym mate can read it.

#### Scenario: rude word in a workout name
- **WHEN** the workout's name holds a word of the block list (English, Hindi, Hindi in English letters), a phone number or a link
- **THEN** the post shows "Workout" as its name, and the member's own app keeps the typed name

#### Scenario: rude word in an exercise the member made
- **WHEN** the name of an exercise is caught, whatever the phone says about where it comes from
- **THEN** the post shows "Exercise" there

#### Scenario: line about the person
- **WHEN** the bio of Profile is caught
- **THEN** the feed shows no bio, the member's own app keeps it, and "Edit profile" says "Please change this line. Gym mates will see it."

#### Scenario: normal words stay
- **WHEN** a name holds a normal gym word such as "Snatch" or "Butt kicks", or numbers of sets such as "5x5 100 120 140"
- **THEN** it is not caught

#### Scenario: terms before the first post
- **WHEN** a member sees the switch "Share my workouts with gym mates" while it is off, in Feed, at the ranking or in Settings
- **THEN** the line under it says "By turning this on, you agree to our Terms and Privacy notice.", and each of the two opens
- **AND** the terms forbid abusive, sexual, false and unlawful content, and the server keeps the yes with the version of the papers

#### Scenario: nobody else is asked
- **WHEN** a member who agreed to the terms of 28 December 2026 opens the new version and does not turn sharing on
- **THEN** no page asks for a new yes; What's new has one line about Feed, and the papers have the new date

### Requirement: A member can report a post or a person
A member who shares SHALL be able to report a post or a person, and SHALL never be named to the reported person.

#### Scenario: report a post
- **WHEN** a member picks "Report this post" and a reason ("Rude or sexual", "The photo is not okay", "Pretends to be someone else", "Something else")
- **THEN** the post is gone from this member's feed at once, the app says "Thank you. We will look at it within 24 hours"
- **AND** the page offers "Block this person too"

#### Scenario: report a person
- **WHEN** a member picks "Report this person" on a profile
- **THEN** the report holds the photo, the name and the line as they were at that moment

#### Scenario: the reported person
- **WHEN** a person is reported
- **THEN** nobody tells that person who reported, in no app and no message

#### Scenario: two reports
- **WHEN** two different members report the same post or person
- **THEN** it is hidden from all until the gym or HQ decides

#### Scenario: reported again after "Keep it"
- **WHEN** a report was decided with "Keep it" and other members report the same unchanged post or person again
- **THEN** the new reports reach the gym and HQ, and nothing is hidden until one of them decides

#### Scenario: same member reports again
- **WHEN** one member reports the same thing twice, or sends more than 10 reports in a day
- **THEN** it counts once, and the rest is refused with "We have your report"

#### Scenario: report without internet
- **WHEN** there is no internet
- **THEN** the post is hidden on this phone at once and the report is sent when the phone is online

#### Scenario: contact
- **WHEN** a member opens the menu of a gym mate's post, the menu of a gym mate's profile, or the feed's settings
- **THEN** "Write to MettleUp" is there and opens the help page with the contact address

### Requirement: A member can block a person
A member who shares SHALL be able to block a person, so that neither sees the other in the feed.

#### Scenario: block
- **WHEN** a member blocks a person and confirms
- **THEN** from the next answer of the server neither sees the posts, likes or profile of the other, also with an old screen open

#### Scenario: silent
- **WHEN** a person is blocked
- **THEN** that person gets no message and no hint

#### Scenario: take a block back
- **WHEN** the member opens "Blocked people" in the feed's settings and taps "Unblock"
- **THEN** both see each other again after the next refresh

#### Scenario: a block stays
- **WHEN** either of the two turns the feed off and on, gets a new phone, joins another branch, or gets a new entry on the gym's list with the same number
- **THEN** the block is still there

#### Scenario: like, report or block with the id of a stranger
- **WHEN** a call names a post or a person that the caller may not see (another gym, stopped, hidden, not shown yet)
- **THEN** the answer is the same as for an id that does not exist, and holds no name

### Requirement: The gym's team sees the feed and can remove from it
The panel SHALL show the feed to the owner and the desk. Both can remove a post; only the owner can stop a member or switch the feed off.

#### Scenario: owner opens "Gym feed" in the panel
- **WHEN** the owner opens the page
- **THEN** it shows how many members share, open reports first, then the posts of all branches with full names, day, workout name and photo, and removed posts of the past 30 days

#### Scenario: desk
- **WHEN** desk staff open the page
- **THEN** they see the same for their own gym only, never for another branch (the server gives no more, file 0239), and can remove a post; and "Stop this member" and "Feed on" are not there

#### Scenario: trainer
- **WHEN** a trainer opens the panel
- **THEN** there is no page "Gym feed", and its calls are refused

#### Scenario: owner of another gym
- **WHEN** a call comes with the key of another business
- **THEN** it gets nothing

#### Scenario: remove a post
- **WHEN** the owner or the desk removes a post and confirms
- **THEN** it is gone for all at their next refresh, the member reads "Your gym removed this workout from the feed. It is still in your own app"

#### Scenario: put back
- **WHEN** the owner puts a removed post back within 30 days
- **THEN** it shows again at its old place

#### Scenario: stop and allow a member
- **WHEN** the owner stops a member and gives a reason
- **THEN** posts, likes and profile are hidden from all in every branch, and the member sees the closed page, also after joining another branch
- **AND WHEN** the owner allows the member again **THEN** all is as before, without a new question

#### Scenario: a report in the bell
- **WHEN** a member reports
- **THEN** within 60 seconds the bell of the owner and the desk says "A member reported a post in the Gym feed" and opens the report

#### Scenario: a report about the gym's own team
- **WHEN** the reported person is the owner or works at the gym
- **THEN** the report goes to HQ only

#### Scenario: feed off for the gym
- **WHEN** the owner switches the feed off for the gym
- **THEN** the Feed part goes for all members at their next opening, and posts are deleted after 30 days
- **AND WHEN** it is switched on within 30 days **THEN** all is as before

#### Scenario: gym with nobody sharing
- **WHEN** no member shares
- **THEN** the page says how members turn it on, with "Copy a message for your WhatsApp group"
- **AND** before the app version with the feed is out, the line "Members can turn it on with the next app version: Gym, then Feed." stands in place of that button

#### Scenario: owner without internet
- **WHEN** the panel has no internet
- **THEN** the buttons of the page are off and say why

#### Scenario: demo gym and try-out gym
- **WHEN** a visitor opens the demo gym, or an owner a try-out gym
- **THEN** the page shows made-up members only, and nothing is sent to a phone

### Requirement: HQ answers within 24 hours
Each report SHALL reach HQ with the time that is left of 24 hours, and HQ's decision SHALL stand above the gym's.

#### Scenario: report arrives
- **WHEN** a report is saved
- **THEN** within 60 seconds "Needs you" in HQ shows the gym, the reason, the time left of 24 hours, and the reported text or photo only

#### Scenario: HQ answers the report
- **WHEN** HQ removes or keeps it
- **THEN** the gym's page shows "Decided by MettleUp", and the gym cannot put back what HQ removed; this also works for a gym on hold

#### Scenario: HQ is told in time
- **WHEN** a report is open and its 24 hours end within 6 hours, or in the night or the morning after
- **THEN** HQ gets an email before 22:00 that says until when it must be answered

#### Scenario: many blocks
- **WHEN** 3 or more people have blocked the same person within 30 days
- **THEN** HQ sees the gym, the short name and the number, and the gym sees nothing of it

#### Scenario: gym decided first
- **WHEN** the gym has decided within the time
- **THEN** the entry in HQ closes by itself with the gym's decision

#### Scenario: report kept
- **WHEN** a report is 180 days old
- **THEN** the nightly clean-up deletes it with the copy of the text and photo

### Requirement: The server holds the rules alone
The server SHALL check each right, limit and number itself and SHALL not trust the app.

#### Scenario: direct table read
- **WHEN** somebody reads the feed's tables with the app's public key
- **THEN** there is no row and no right

#### Scenario: too many calls
- **WHEN** one member sends likes, posts or reads far above normal use
- **THEN** the server refuses for a short time, and other members notice nothing

#### Scenario: impossible numbers
- **WHEN** a post comes with more than 60,000 kg, more than 24 hours, more than 3 posts for one day, or a day in the future
- **THEN** the server refuses it, and the workout in the app stays as it is

#### Scenario: post for another member
- **WHEN** a call tries to post, like, hide or delete for another member
- **THEN** it is refused
