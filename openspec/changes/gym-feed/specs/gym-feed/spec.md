## ADDED Requirements

### Requirement: Only open members get into the Gym feed
The server SHALL decide at each call whether the caller is an open member: joined, membership verified, on the gym's list, plan running or ended at most 15 days ago, not stopped by the gym, 18 or older in the app and by the birthday on the gym's list. The app never decides it alone.

#### Scenario: member of no gym
- **WHEN** a person has joined no gym
- **THEN** the Gym tab shows "Join your gym" as now, with no Feed part

#### Scenario: joined but not verified
- **WHEN** a member has joined with a code, link or poster and has not verified the membership
- **THEN** Feed shows "Verify your gym membership to see your gym mates" and the button "Verify with WhatsApp"
- **AND** the server gives no count, no name and no post, and accepts no post

#### Scenario: verified but not on the gym's list
- **WHEN** the number is verified and the gym's list does not have it
- **THEN** Feed says that the gym's list does not have this number, with "Verify another number" and "Ask the desk to add me"
- **AND** the server gives nothing of the feed

#### Scenario: a number that two people on the list share
- **WHEN** the server cannot tell which person on the list the member is
- **THEN** Feed is closed and says "Ask the desk to give you your own number", and nothing is shared

#### Scenario: on the list with no plan yet
- **WHEN** the member has no plan, or the first plan of all starts on a later day
- **THEN** Feed says "Feed opens for you when your plan starts", with "Ask the front desk"

#### Scenario: plan running
- **WHEN** the plan runs, or a pass company pays for the member
- **THEN** the member can turn the feed on and use it

#### Scenario: paused plan
- **WHEN** the plan is paused
- **THEN** the feed works as with a running plan, because a paused member still belongs to the gym

#### Scenario: plan ended a few days ago
- **WHEN** the plan ended 1 to 15 days ago
- **THEN** the feed works as before

#### Scenario: plan ended long ago
- **WHEN** the plan ended more than 15 days ago
- **THEN** Feed says "Your plan ended. Renew it to open Feed again" with "Renew my plan"
- **AND** gym mates no longer see this member's posts, likes and profile

#### Scenario: renewed after a long break
- **WHEN** that member renews within 90 days after the 15 days
- **THEN** the feed is on again without a new question, and the posts that are not older than 90 days show again
- **AND WHEN** the member renews later **THEN** name, photo, line and switch are deleted already, and the switch stands in Feed again

#### Scenario: taken off the list by the desk
- **WHEN** the desk archives or deletes the person on the gym's list
- **THEN** within 60 seconds the server gives this member nothing more and gym mates get none of the posts, likes, photo or profile
- **AND** the posts are deleted after 30 days, so that a slip of the desk can be put right

#### Scenario: left and came back
- **WHEN** a member leaves the gym in the app
- **THEN** all posts, likes, the photo and the switch are deleted at once
- **AND WHEN** the member joins again **THEN** the switch is off, and no old post comes back

#### Scenario: stopped by the gym
- **WHEN** the gym's owner has stopped this member
- **THEN** Feed says "Your gym has stopped your posts. Ask the desk, or write to MettleUp" with both buttons, and the member sees no posts

#### Scenario: under 18 on the gym's list
- **WHEN** the birthday on the gym's list says that the member is under 18, and the app says 18 or older
- **THEN** Feed says "Feed is for members aged 18 or older" with "Ask the front desk", gym mates see nothing of this member at once, and the feed's data is deleted the same night
- **AND WHEN** the desk puts a wrong birthday right **THEN** the feed opens at the next opening

#### Scenario: a fault while the gym's list is saved
- **WHEN** the feed cannot work out a person's state from a saved list entry
- **THEN** the desk's save goes through, this person is closed in the feed until the state is known again (the next night at the latest), and HQ's list of faults counts it

#### Scenario: feed switched off for all gyms
- **WHEN** MettleUp switches the feed off for every gym
- **THEN** the Feed part goes at the next answer in every app, without an error text, and turning off and deleting still work

#### Scenario: gym on hold at MettleUp
- **WHEN** MettleUp has suspended the gym
- **THEN** Feed says "Sharing at your gym is paused right now", takes no new post, and turning off still works

#### Scenario: a stranger with a code or an old key
- **WHEN** a call comes with no key, a wrong key, or the key of a member who left
- **THEN** the server gives the same refusal in each case, with no count and no name

### Requirement: The feed covers all branches of one gym
The feed SHALL show the posts of open members of all branches of one business, and of no other gym.

#### Scenario: gym with one branch
- **WHEN** the gym has one branch
- **THEN** only its members are in the feed, and no post names a branch

#### Scenario: two branches
- **WHEN** a gym has two branches and members of both share
- **THEN** each sees the posts of both, and each post names the branch of its member

#### Scenario: member changes the branch
- **WHEN** a member leaves branch A in the app and joins branch B of the same gym
- **THEN** the posts from A are gone, and in B the switch is off

#### Scenario: a branch leaves the business
- **WHEN** a branch no longer belongs to the business
- **THEN** from the next call its members and the others do not see each other

### Requirement: See and share are one switch, off until the member turns it on
One switch SHALL serve seeing and sharing, in Feed and in the ranking. It is off for everybody until the member turns it on, also for a member who had an old switch on. Turning it off deletes what was shared.

#### Scenario: first opening of Feed
- **WHEN** an open member opens Feed and the switch is off
- **THEN** the first thing is the switch "Share my workouts with gym mates" with "They see your name, profile and workouts. You see theirs.", and under it how many people of the gym share
- **AND** that line names the photo ("They see your name, photo, profile and workouts. You see theirs.") while the photo goes too: the member has a profile photo and did not switch "Show my photo" off
- **AND** all other reading matter is behind the closed row "What gym mates see about you": a short preview of the member's own post, the photo switch, what gym mates see and never see,
  that the gym's team can see and remove posts, and, where the gym has a ranking, that the name and the numbers stand in it
- **AND** no name, no place and no post of another member is on the page or in the server's answer

#### Scenario: turning it on
- **WHEN** the member turns the switch on
- **THEN** the switch shows that it works, the server saves the yes with its time and the version of the text, and Feed opens with the ranking row, where the gym has a ranking
- **AND** the workout of the preview becomes the first post, only if it was done in the 7 days before

#### Scenario: turning it on fails
- **WHEN** the server does not answer or refuses
- **THEN** the switch goes back to off with "We couldn't turn it on. Please try again.", nothing is shared, and a second try asks the server afresh

#### Scenario: no workout for the preview
- **WHEN** the member has no workout of the 7 days before
- **THEN** the preview in "What gym mates see about you" shows name and photo with "Your next workout will be your first post", and nothing is posted

#### Scenario: not now
- **WHEN** the member leaves Feed without turning the switch on
- **THEN** nothing is sent, the dot on Feed goes, and Feed shows the same switch at the next visit

#### Scenario: the switch in Settings
- **WHEN** the member opens "Gym feed settings" or "What my gym can see"
- **THEN** the same switch stands there with the same state, and a change in one place shows in all

#### Scenario: no internet for days
- **WHEN** a member who shares opens "What my gym can see" with no internet, and the posts on the phone are too old to show
- **THEN** the switch stands there, on, and "Stop sharing" works at once on the phone; the gym hears it when the phone is online

#### Scenario: only watching is not possible
- **WHEN** a member who does not share asks the server for posts, a profile or the names behind likes
- **THEN** the server refuses

#### Scenario: photo choice in the fold
- **WHEN** the member opens "What gym mates see about you" and switches "Show my photo" off
- **THEN** the preview changes at once to initials, and the photo is never sent

#### Scenario: turned off again
- **WHEN** a member turns the switch off and confirms "Your posts, likes and photo will be deleted"
- **THEN** the server deletes them at once, the posts kept on this phone are deleted, the person's row in the ranking is gone for all, and Feed shows the switch

#### Scenario: turned off without internet
- **WHEN** the phone has no internet at that moment
- **THEN** the app says "Your posts will be deleted as soon as your phone is online", sends nothing new, and tells the server at the next start or return

#### Scenario: off and on again
- **WHEN** the member turns it on again later
- **THEN** old posts do not come back; only the workout of the preview can be the first post

#### Scenario: a removed workout does not come back
- **WHEN** the gym or MettleUp removed a workout, or two reports hid it, and the member turns the feed off and on again, or deletes the workout and saves it again
- **THEN** no gym mate sees this workout again, and the member's other workouts show as before

#### Scenario: new terms are waiting
- **WHEN** the member has not yet agreed to changed terms
- **THEN** no post is sent until the member agrees, and Feed leads to the terms page

### Requirement: Each finished workout becomes one post by itself
A post SHALL hold: workout name, day, length, kg lifted, number of records, exercises in order, and each set's weight and reps. It
SHALL never hold body weight, a number from which body weight can be worked out, notes, photos, the hour, or the place.

#### Scenario: a workout is finished
- **WHEN** a member who shares saves a workout
- **THEN** the save never waits for the feed
- **AND** the member sees the post at once, as a full card with "Gym mates see it at 10:00 pm" in place of the date
- **AND** gym mates get it with the day and no hour, from the first of 10:00, 15:00 and 22:00 that is at least 1 hour after the save (depends on question 3)

#### Scenario: the hour stays private
- **WHEN** a gym mate opens the feed again and again, or reads the server's answers
- **THEN** a new post appears only at 10:00, 15:00 or 22:00, and neither its place among the posts of that day nor its id follows the hour of the workout

#### Scenario: finished on the watch or from the notification
- **WHEN** the workout is finished there
- **THEN** the phone makes one post, one time, also when the phone was locked or without internet at that moment

#### Scenario: logged without internet
- **WHEN** a workout is saved without internet
- **THEN** it is posted when the phone is online again, with the day of the workout

#### Scenario: logged days later
- **WHEN** a member enters a workout with a day 1 to 7 days back, and not before the switch was turned on
- **THEN** it is posted with that day

#### Scenario: logged for a day longer ago, or imported
- **WHEN** the workout's day is more than 7 days back or before the switch, or it comes from an import, a backup or the sample data
- **THEN** it is never posted

#### Scenario: workout edited after it was posted
- **WHEN** the member changes the workout
- **THEN** the post changes in place, keeps its likes and its place, and there is no second post

#### Scenario: workout deleted after it was posted
- **WHEN** the member deletes the workout
- **THEN** the post and its likes are gone from the server at once, or as soon as the phone is online

#### Scenario: workout with no done set
- **WHEN** a workout has no done set, or an edit removes the last one
- **THEN** there is no post, and a post that was there goes

#### Scenario: very long workout
- **WHEN** a workout has more than 3 exercises
- **THEN** the post shows 3 and, for a workout of 12, "See 9 more exercises", as on the app's own workout card; the opened post shows each exercise and set without a new call to the server

#### Scenario: body weight exercises
- **WHEN** a workout has pull-ups or dips
- **THEN** kg lifted in the post counts only the weight added, as in the share picture

#### Scenario: member with pounds
- **WHEN** the reader's app is set to pounds
- **THEN** the post shows "Total lb lifted" and each weight in pounds

#### Scenario: hide one workout after finishing
- **WHEN** the member taps "Hide" beside "In the Gym feed at 10:00 pm" on the finished-workout page
- **THEN** there is no post, and the row says "Only you see this workout" and offers "Share it"

#### Scenario: hide one workout later
- **WHEN** the member picks "Hide from the Gym feed" in the menu of the own post or of the workout in Profile
- **THEN** the post is gone for all, the likes go, and an edit of the workout never brings it back

#### Scenario: the same account on two phones
- **WHEN** both phones hold the same workout
- **THEN** there is one post

#### Scenario: post older than 90 days
- **WHEN** a post is 90 days old
- **THEN** the nightly clean-up deletes it with its likes; the workout stays in the member's own app

### Requirement: Feed is easy to read and cheap to load
Feed SHALL show posts newest first and SHALL ask the server only when the member opens it, pulls it down, reaches the end of the list or taps "Try again".

#### Scenario: feed with posts
- **WHEN** a member who shares opens Feed
- **THEN** the cards start right under the ranking row (or under the tabs, where the gym has no ranking), newest first, with no count, no own page and no day heading above them; each card has its date under the name, never "Last"
- **AND** the numbers are labelled "Time", "Total kg lifted" and "Records" (F680)

#### Scenario: empty feed
- **WHEN** nobody else shares yet
- **THEN** Feed says "You are the first at <gym>", shows the member's own post, and offers "Tell a gym mate"

#### Scenario: others share but no post shows yet
- **WHEN** other people share and none of their posts shows yet
- **THEN** Feed says that new workouts show at 10:00 am, 3:00 pm and 10:00 pm, and does not say that the member is the first

#### Scenario: one post only
- **WHEN** there is only one post
- **THEN** it shows in full, with no line of words around it

#### Scenario: end of the list
- **WHEN** the member scrolls to the oldest post
- **THEN** the list ends there, with no line of words

#### Scenario: refresh
- **WHEN** Feed opens and the newest answer is more than 5 minutes old, or the member pulls down
- **THEN** the app asks the server once, and a pull always gets fresh data; there is no asking in the background

#### Scenario: no internet
- **WHEN** there is no internet
- **THEN** Feed shows the posts kept on the phone with "No internet. As of <time>", and likes wait on the phone
- **AND** posts are not shown when the newest answer is more than 3 days old

#### Scenario: a post that is gone leaves the phone
- **WHEN** a post was hidden, deleted, removed or blocked, and the phone gets a fresh answer
- **THEN** it is gone from the list and from what the phone keeps, however old the post is

#### Scenario: slow answer or fault
- **WHEN** the server does not answer in time and the phone holds no posts
- **THEN** Feed says "Couldn't load your gym's feed" with "Try again", which asks the server afresh

#### Scenario: app closed in the middle
- **WHEN** the app is closed while a post, a like or a switch-off waits to be sent
- **THEN** it is sent at the next start, and never twice

### Requirement: Gym mates can like a post
A member who shares SHALL be able to like a gym mate's post and to take the like back.

#### Scenario: like and take back
- **WHEN** a member taps the thumbs up at the bottom left of a gym mate's post (never a heart)
- **THEN** the thumbs up is filled and the line "Liked by you ..." stands beside it at once; a second tap takes it back; the server gets the final state only

#### Scenario: own post
- **WHEN** a member looks at the own post
- **THEN** there are the names behind the likes and no like button, and its menu has "Hide from the Gym feed", "Open my workout" and "Gym feed settings"

#### Scenario: names behind the likes
- **WHEN** a member taps "Liked by Asha R. and 2 others"
- **THEN** a list of names and photos opens, and each opens a profile
- **AND** when the member is one of them, the line starts with "Liked by you"

#### Scenario: the liker is gone
- **WHEN** a person who liked turns the feed off, leaves, is stopped or is blocked
- **THEN** that name and that like do not count any more

#### Scenario: the post is gone at that moment
- **WHEN** a member likes a post that was just deleted
- **THEN** the post goes from the list with "This workout is no longer in the feed"

#### Scenario: how the poster hears of likes
- **WHEN** posts of a member got new likes
- **THEN** the number and the names stand under each post at the next opening
- **AND** at most one pop-up a day, at 19:00, says "Asha R. and 2 others liked your workout" and opens Feed, only if pop-ups are allowed and "Likes in the Gym feed" is on

#### Scenario: no likes, no pop-up
- **WHEN** there is no new like, or the member has already seen them in Feed
- **THEN** no pop-up comes

### Requirement: The feed ends cleanly for a person
The server SHALL delete a person's feed data when the person is under 18 or deletes the account, and SHALL keep it when only the phone changes.

#### Scenario: under 18
- **WHEN** the member's age is under 18, or is changed to under 18
- **THEN** there is no Feed part, nothing is sent, and all posts, likes, reports made and the photo are deleted with the rest of the shared data

#### Scenario: account deleted
- **WHEN** a member deletes the MettleUp account
- **THEN** posts, likes, photo, profile line and blocks are deleted at once
- **AND WHEN** the deletion fails **THEN** the account and the posts both stay as they are

#### Scenario: new phone
- **WHEN** a member signs in on a new phone and the gym membership is found again
- **THEN** the feed is on as before, with the posts from the server, and no workout is posted a second time

#### Scenario: phone erased and never set up again
- **WHEN** a phone is erased
- **THEN** the posts stay until they are 90 days old, or until the member turns the feed off on another phone

#### Scenario: old app version
- **WHEN** a gym mate still uses a version without the feed
- **THEN** that member is not counted as sharing, is not in Feed and not in the new ranking, and the old version works as before
