## ADDED Requirements

### Requirement: The challenge in the app before this change (today)
The app SHALL show the gym's challenge with its title, the count, the end date and a bar; the free days only after the goal is reached, with the words "Show this screen at the desk". The answer is kept only in memory.

#### Scenario: baseline of the challenge (today)
- **WHEN** a member of 0.89.0 has done 5 of 12 workouts of a challenge with 7 free days
- **THEN** the page Ranking shows "5 of 12 workouts · ends 29 Jan" and no word about free days

### Requirement: The card says how far, and what for
The card under "My gym" SHALL say the count, what is still to do, the free days when this person can get them, and the end date. The words are C1 to C15 of design.md, letter by letter.

#### Scenario: the promise at 5 of 12
- **WHEN** a member with a running membership has 5 workouts in a challenge of 12 workouts for 7 free days that ends on 29 January 2027, and it is December 2026
- **THEN** the card shows "5 of 12 workouts" and "Do 7 more workouts and get 7 free days on your gym membership. The challenge ends on 29 Jan 2027."

#### Scenario: one more
- **WHEN** the same member has 11 workouts
- **THEN** the card says "Do 1 more workout and get 7 free days on your gym membership."

#### Scenario: one free day
- **WHEN** the prize is 1 free day
- **THEN** each sentence says "1 free day" or "your free day", and never "1 free days"

#### Scenario: no prize
- **WHEN** the challenge has no free days
- **THEN** the card says "Do 7 more workouts to reach the goal." and names no free days

#### Scenario: visits
- **WHEN** a challenge counts visits, and the member has 5 of 12
- **THEN** the card says "5 of 12 visits" and "Make 7 more visits and get 7 free days on your gym membership.", with the number of the gym, never one of the phone

#### Scenario: kg
- **WHEN** a challenge counts kg, and the member has 3,200 of 10,000 kg
- **THEN** the card says "3,200 of 10,000 kg" and "Lift 6,800 kg more and get 7 free days on your gym membership.", in lb for a member who counts in lb

#### Scenario: a challenge that has not started
- **WHEN** the first day is still to come
- **THEN** the card says "The challenge starts on 30 Jan." and nothing about workouts still to do

#### Scenario: no challenge
- **WHEN** the gym has no challenge, or its pack has no ranking, or the member is in no gym
- **THEN** there is no card and no empty room, and without the ranking pack no call goes out

### Requirement: The card tells the winner the truth
After the goal the card SHALL say when the gym adds the days, and never send the member to the desk while the desk can do nothing.

#### Scenario: goal reached, the challenge runs
- **WHEN** the server says that the goal is reached on 20 January, and nothing is missing
- **THEN** the card says "You reached the goal. Your gym adds your 7 free days after 29 January.", and "Show this screen at the desk" is nowhere in the app

#### Scenario: not verified
- **WHEN** a member who is not verified reaches the goal
- **THEN** the card says C6 with the button "Verify with WhatsApp", which opens the present verify page; after the verify the card says C5 at the next look

#### Scenario: verified, but not on the gym's list
- **WHEN** a member with a verified number that the gym's list does not know reaches the goal
- **THEN** the card says C7 and does not ask for a second verify

#### Scenario: membership ended
- **WHEN** a member whose membership has ended reaches the goal
- **THEN** the card says "Your membership has ended. Renew it to get your 7 free days."; after the renewal it says C5 or C9

#### Scenario: never had a membership here
- **WHEN** a visitor with no membership in the gym's records reaches the goal
- **THEN** the card says that the prize is on a gym membership and names the front desk; the word "Renew" is not there

#### Scenario: a booked membership
- **WHEN** the membership has ended and the next one is paid already
- **THEN** nothing is missing: the card says C5 or C9

#### Scenario: the owner skipped this winner
- **WHEN** the server says none with the reason skipped
- **THEN** the card says C12, and no sentence promises free days

#### Scenario: second entry of the same person
- **WHEN** the server says none with the reason same
- **THEN** the card says C13

### Requirement: A pass member never reads a promise
A member who comes with a pass (Fitpass, Cult) and has no membership of the gym SHALL never read about free days, with each server.

#### Scenario: pass, new server
- **WHEN** the server sends `prize` 0 beside `prizeDays` 7
- **THEN** the card and the line after a workout name no free days

#### Scenario: pass, server of today
- **WHEN** the server sends only `prizeDays` 7, and the membership answer says pass and no membership
- **THEN** no free days are named, before and after the goal

#### Scenario: the membership is not known yet
- **WHEN** the server sends no `prize`, and this phone has no membership answer yet
- **THEN** the card shows the words without free days first, and the full words when the membership answer is there

#### Scenario: pass and a running membership
- **WHEN** a member has a pass mark and a membership that runs
- **THEN** the card names the 7 free days as for each member

#### Scenario: a pass now, a membership during the challenge
- **WHEN** the membership ended on a day inside the challenge, and the member comes with a pass now
- **THEN** on the server of today the free days stay in the words, as Admin's file 0236 decides it

#### Scenario: pass, goal reached and ended
- **WHEN** a pass member has 12 of 12 and the challenge has ended
- **THEN** the card says "The challenge ended on 29 Jan." and "You reached the goal.", and nothing more

### Requirement: The card stays until the promise is kept
An ended challenge that this member took part in SHALL stay on the screen beside the next one, as design D4 says.

#### Scenario: after the end, winners not fixed
- **WHEN** it is 30 January, 9:00, and the member has 12 of 12
- **THEN** the card says "The challenge ended on 29 Jan." and "Your gym looks at the winners now. Then it adds your 7 free days."

#### Scenario: the next challenge starts at once
- **WHEN** it is 30 January, 13:00, and the gym's next challenge runs
- **THEN** the winner sees two cards: first the ended one with its 7 free days, then the new one with its own count

#### Scenario: the next challenge starts at once, server without `earlier`
- **WHEN** the same happens with the server of today or with 0236 and 0237
- **THEN** the phone shows the ended one from its own record with C10, until 12 February

#### Scenario: days added
- **WHEN** the owner has tapped Give
- **THEN** the card says "Your gym added your 7 free days to your membership." for 14 days, then it goes

#### Scenario: goal not reached
- **WHEN** a member ended with 9 of 12
- **THEN** the card says "9 of 12 workouts" and "The challenge ended on 29 Jan." for 7 days, also beside the next challenge on the server of step 2

#### Scenario: the challenge was replaced or cancelled
- **WHEN** the kept challenge runs still, and the new answer has another one or none
- **THEN** the old card goes at once, and no record of it stays

#### Scenario: the server gets the new key later
- **WHEN** the phone has a record of an ended challenge, and an answer comes with `earlier`, also an empty one
- **THEN** only the server's entries show, and the record is deleted

### Requirement: The app never cuts a number and never hides a long challenge
Free days, goal and length SHALL show as the gym set them.

#### Scenario: twelve months
- **WHEN** a challenge runs from 30 December 2026 to 29 December 2027
- **THEN** each date on the card has its year

#### Scenario: large numbers
- **WHEN** the challenge has 100 free days and 200 workouts
- **THEN** the card says "100 free days" and "of 200 workouts"

#### Scenario: a goal in kg above every small limit
- **WHEN** the goal is 1,500,000 kg
- **THEN** the card shows it

### Requirement: The phone and the gym agree on the count
The count SHALL be one number: the gym's when it has everything, else the phone's own (design D2).

#### Scenario: a workout is not sent yet
- **WHEN** the gym has 5, and the 6th workout is on this phone only
- **THEN** the card and the line after the workout say 6

#### Scenario: new phone
- **WHEN** the gym has 9, a new phone has none of them, and the member does one workout on it
- **THEN** the app says 10, not 1

#### Scenario: a workout is deleted
- **WHEN** the member deletes one of 9 workouts without internet
- **THEN** the card says 8, and the next workout makes it 9

#### Scenario: four workouts on one day
- **WHEN** a member saves a 4th workout on one day
- **THEN** the count does not go up, and the page after the workout has no line about the challenge

#### Scenario: at the goal on the phone only
- **WHEN** the phone counts 12 of 12 and the gym has 11, because the phone had no internet
- **THEN** the card says C4, and never "You reached the goal"

#### Scenario: two phones
- **WHEN** a member uses two phones, and both have looked with internet
- **THEN** both show the number of the gym

#### Scenario: under 18
- **WHEN** the under-18 hold is on
- **THEN** nothing is sent, there is no line after a workout, C4 never shows, and the kept record is deleted

#### Scenario: sample data
- **WHEN** the phone holds the sample workouts
- **THEN** they are not in the count and there is no line after a workout

### Requirement: No workout is lost on the way to the gym
Each saved or deleted workout SHALL reach the gym with each server, as soon as the app is open with internet.

#### Scenario: Finish within 15 seconds after the app came to the front
- **WHEN** the app sent its numbers at 18:40:00, and the member taps Finish at 18:40:08
- **THEN** the workout is sent at 18:40:16 or later, and the gym counts it

#### Scenario: the app is closed before the send
- **WHEN** the member closes the app right after Finish, and opens it 3 minutes later
- **THEN** the numbers are sent at once, without the wait of 10 minutes

#### Scenario: internet comes back while the app is open
- **WHEN** a workout waits to be sent and the phone gets internet
- **THEN** it is sent within 20 seconds, with no tap

#### Scenario: nothing new
- **WHEN** no workout waits, and the app comes to the front 3 minutes after a send
- **THEN** nothing is sent, as today

### Requirement: The days that are sent
The app SHALL send 31 days, and more only when the server names an earlier first day.

#### Scenario: server of today
- **WHEN** the answer has no `daysFrom`, also when the challenge is longer than 31 days
- **THEN** the call has at most 31 days and no new value

#### Scenario: long challenge
- **WHEN** the answer says `daysFrom` 30 December 2026, and it is 20 May 2027
- **THEN** the call has all days with a workout since 30 December, and `p_from` 2026-12-30

#### Scenario: the server went back a step
- **WHEN** a call with `p_from` is answered with "no such function"
- **THEN** the same moment sends 31 days without it, and the sends go on

### Requirement: The line after a workout
The page after a workout SHALL say in one quiet line what this workout did for the challenge (F1 to F4), and never more than one gift line.

#### Scenario: 6 of 12
- **WHEN** a member finishes the 6th workout
- **THEN** the page says "You did 6 of 12 workouts in the gym challenge. Do 6 more and get 7 free days on your gym membership.", also without internet

#### Scenario: the goal, with internet
- **WHEN** the 12th workout is saved and the server's answer says that the goal is reached
- **THEN** the page says "You reached the goal of the gym challenge. Your gym adds your 7 free days after 29 January."

#### Scenario: the goal, without internet
- **WHEN** the 12th workout is saved and the send fails
- **THEN** the page says "You did 12 of 12 workouts in the gym challenge. Open MettleUp when you have internet, so that your gym gets this workout."

#### Scenario: the answer never comes
- **WHEN** no answer comes in 25 seconds
- **THEN** the same words as without internet show, and a later answer still changes them to F3

#### Scenario: the goal, something is missing
- **WHEN** a member who is not verified reaches the goal
- **THEN** the page says "Open Gym, then My gym, to see what to do next.", and names no free days

#### Scenario: a workout after the goal
- **WHEN** a member finishes the 13th workout
- **THEN** there is no line about the challenge

#### Scenario: this workout does not count
- **WHEN** the workout has no working set, or its day is outside the challenge, or the challenge counts visits
- **THEN** there is no line about the challenge

#### Scenario: the kept answer is old
- **WHEN** the phone has had no answer for 49 hours
- **THEN** there is no line about the challenge; at 47 hours there is

#### Scenario: challenge and Plus for life at once
- **WHEN** a workout counts for the challenge and for Plus for life
- **THEN** only the challenge has a line, the promise of Plus is not noted as seen, and the page "MettleUp Plus is yours." comes as before

### Requirement: The membership card explains its new date
The membership card SHALL say for 14 days after Give that the end date includes the free days.

#### Scenario: after Give
- **WHEN** the days were added 3 days ago
- **THEN** the card shows its new end date and "The end date includes your 7 free days from the gym challenge."

#### Scenario: 15 days after Give
- **WHEN** the days were added 15 days ago
- **THEN** the line is gone and the date stays

#### Scenario: given by hand
- **WHEN** the owner marked the days as given by hand
- **THEN** the challenge card says C11, and the membership card has no line, because MettleUp does not know which date has them

#### Scenario: renewed after Give
- **WHEN** the member renews after Give
- **THEN** only one end date is on the screen, the newest one

### Requirement: The card without internet
The kept challenge SHALL show without internet, also after a restart of the app.

#### Scenario: app started without internet
- **WHEN** the member opens "My gym" without internet after a restart
- **THEN** the card shows the count and the words, with "No internet. As of ..." under them

#### Scenario: another gym, leaving, erasing
- **WHEN** the member changes the gym, leaves it, or erases the data
- **THEN** nothing of the old challenge shows, and the record is deleted

### Requirement: Your plan says how far Plus for life is
"Your plan" SHALL say how many of the 4 workouts are done while the offer is open for this person.

#### Scenario: 2 of 4
- **WHEN** a signed-in member without a gym plan has 2 workouts that count, and the server said "open" 3 hours ago
- **THEN** the page says "You did 2 of 4 workouts. Do 2 more and MettleUp Plus is yours, free for life. This offer is for the first 200 members."

#### Scenario: no offer for this person
- **WHEN** a gym or gym work gives Plus, or the member has it for life, or all places are taken, or nobody is signed in, or the answer is older than 24 hours, or it is an iPhone without Plus
- **THEN** the line is not there

### Requirement: Old versions go on
0.87.0 and 0.89.0 SHALL show each challenge and count as before.

#### Scenario: old version, long challenge and large prize
- **WHEN** a gym runs a challenge of 6 months with 100 free days
- **THEN** 0.89.0 shows the count and the end date, and after the goal "You hit the goal. Show this screen at the desk."

#### Scenario: still works: old versions
- **WHEN** an old version sends 31 days without `p_from` to the server of step 2
- **THEN** they are taken, and the older days of a long challenge stay

### Requirement: The neighbours stay as they are
Everything in the impact map SHALL work as before.

#### Scenario: still works: the name switch
- **WHEN** the member changes the switch for the name
- **THEN** it goes to the gym at once, also less than 16 seconds after another send

#### Scenario: still works: shares and busy machines after a workout
- **WHEN** a workout is saved while the send of the day totals waits its 16 seconds
- **THEN** the shares with gym mates and the busy machines go out at once, as before

#### Scenario: still works: the Settings row "What my gym can see"
- **WHEN** the gym's server has answered one time
- **THEN** the row shows and opens as before

#### Scenario: still works: the page after a workout
- **WHEN** a workout is finished with the feed switched on, a saved visit, and no own routine
- **THEN** the feed line, the saved visit or the QR offer, and the routine card stand where they stood before

#### Scenario: still works: day totals
- **WHEN** a member of a gym without a challenge trains
- **THEN** the same 31 days with workouts and kg go out as before

#### Scenario: still works: the ranking lists
- **WHEN** the member opens the ranking
- **THEN** both lists of the past 30 days are the same as before, and the challenge does not stand over them

#### Scenario: still works: the QR offer names a visit challenge
- **WHEN** a visit was not found by location and a visit challenge runs
- **THEN** the offer to scan the QR says so, as before

#### Scenario: still works: the membership card
- **WHEN** a member with no challenge opens "My gym" or Settings, Your gym
- **THEN** the card has its lines and buttons of before

#### Scenario: still works: Plus for life after a workout
- **WHEN** a member without a challenge finishes a workout that counts for Plus
- **THEN** the line, the "taken" line and the page come as before

#### Scenario: still works: Your plan
- **WHEN** a member with a gym plan opens "Your plan"
- **THEN** the page is as before

#### Scenario: still works: leave and erase
- **WHEN** a member leaves the gym or erases the data
- **THEN** everything that was deleted before is deleted, and the two new records too

#### Scenario: still works: old gym facts
- **WHEN** a kept answer of the gym is older than its limit
- **THEN** no reminder and no line after a workout uses it
