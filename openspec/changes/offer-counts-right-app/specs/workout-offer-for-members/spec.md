## ADDED Requirements

### Requirement: The workout offer in the app before this change (today)
The app SHALL show the gym's workout offer above the shop, with "Join the offer", then the count of the gym as dots. It hides an offer above 60 workouts, 90 days or 30 free days. The permission to send dates is kept only on the phone where the member joined.

#### Scenario: baseline of the offer (today)
- **WHEN** a member of 0.89.0 has joined an offer of 10 workouts in 30 days and has 6 counted days
- **THEN** the card shows "6 of 10 workouts", 10 dots, "Until 21 Nov" and "Counts on days you check in at the gym."

### Requirement: The app shows every offer that the server sends
The app SHALL show an offer with any whole number of workouts, days and free days from 1. No number is cut, and no offer is hidden because of its size.

#### Scenario: a long and large offer, not joined
- **WHEN** the gym's offer has 200 workouts, 366 days and 100 free days, and a verified member with a running plan opens My gym
- **THEN** the card says "Train 200 times in 366 days, get 100 extra days" with "Join the offer", and the consent page has the same three numbers

#### Scenario: a long offer, joined
- **WHEN** this member has 120 counted days
- **THEN** the card says "120 of 200 workouts" with one bar that is 60% full, and no dots

#### Scenario: up to 30 workouts
- **WHEN** the offer has 30 workouts or fewer
- **THEN** the card has one dot for each workout, as today

#### Scenario: the smallest numbers
- **WHEN** an offer has 1 workout, 1 day and 1 free day
- **THEN** each sentence has the form for one: "Train 1 time in 1 day, get 1 extra day"

#### Scenario: an answer that is no offer
- **WHEN** a number is 0, is not whole, or is missing
- **THEN** there is no card, and the app does not crash

#### Scenario: large number of days given
- **WHEN** the gym has added 45 days
- **THEN** the reminder and the card say 45, and never the 30 of the old limit

### Requirement: The card says what is still to do, and for what
The card of a joined member SHALL name the workouts still to do, the day the window ends, and the free days.

#### Scenario: 6 of 10
- **WHEN** a member has 6 of 10, the window ends on 21 November 2027, the membership runs to that day or longer, and it is November 2027
- **THEN** the card says "Do 4 more workouts by 21 Nov and get 3 extra days on your membership."

#### Scenario: one more
- **WHEN** the member has 9 of 10
- **THEN** the card says "Do 1 more workout by 21 Nov and get 3 extra days on your membership."

#### Scenario: the membership ends before the window
- **WHEN** the membership has ended, or ends on a day before the window ends, and no renewal is booked
- **THEN** the card says "Do 4 more workouts by 21 Nov. The prize is 3 extra days on a gym membership."

#### Scenario: the year
- **WHEN** the window is longer than 60 days, or ends in another year
- **THEN** each date on the card has the year

#### Scenario: goal reached and the membership has ended
- **WHEN** the goal is reached, the days are not added, and the membership answer has no running and no booked plan
- **THEN** the card says "10 of 10. Your membership has ended. Renew it to get your 3 extra days." and does not say that the desk will add them

#### Scenario: pass member without a membership
- **WHEN** a member who comes with a pass and has no membership sees the offer
- **THEN** the card says "This offer is for members with a gym membership. Ask at the desk." and has no button to join

#### Scenario: not verified
- **WHEN** a member whose number is not verified sees the offer
- **THEN** the card says "Verify your number with WhatsApp to join this offer.", and the button for it is on the membership card above; after the verify the card has "Join the offer"

### Requirement: A new phone goes on counting
A member who is in the offer SHALL be able to go on from a new phone with one tap, also after the last day to join. No date leaves a phone before that tap.

#### Scenario: new phone, same sign-in
- **WHEN** a member with 6 of 10 signs in on a new phone and opens My gym
- **THEN** the card says "6 of 10 workouts", K1 and "Keep counting on this phone", and nothing was sent

#### Scenario: the tap after the last day to join
- **WHEN** the member taps "Keep counting on this phone", and joining closed 10 days ago
- **THEN** the phone does not ask to join, sends the missing dates, and the card counts on with "Do 3 more workouts by ..." when one of them matched

#### Scenario: the tap without internet
- **WHEN** the member taps the button without internet
- **THEN** the card says "No internet. Your workouts go to your gym when you open MettleUp with internet.", and at the next opening with internet the dates go without a second tap

#### Scenario: two taps
- **WHEN** the member taps the button two times quickly
- **THEN** there is one send

#### Scenario: a leave that waits
- **WHEN** a member left the offer without internet, and opens My gym again before the gym has heard it
- **THEN** there is no card and no "Keep counting on this phone", also when the kept answer says that the member is in the offer

#### Scenario: the tap with an old leave on the phone
- **WHEN** a leave still waits on the phone at the moment of the tap
- **THEN** it is deleted before the first call, the gym does not hear it, and all counted days stay

#### Scenario: the tap while another look runs
- **WHEN** the look of the card has not come back yet, and the member taps the button
- **THEN** the phone waits for it and then sends the missing dates, with no second tap

#### Scenario: joined on another entry
- **WHEN** the server says that this person may join, and sends a row with counted days
- **THEN** the card shows the count with "Keep counting on this phone", and the tap joins again and keeps the count and the window

#### Scenario: refused
- **WHEN** that join is refused because the offer has closed
- **THEN** the words "This offer has closed. Ask at the desk." stand under the button, and the phone sends nothing

#### Scenario: permission for an older offer
- **WHEN** this phone has the permission for an earlier offer, and the member joined the new one on another phone
- **THEN** the card shows the button, and nothing goes out before the tap

#### Scenario: window over, new phone
- **WHEN** the window ended 3 days ago at 9 of 10, and the new phone has one trained day in it that the gym does not have
- **THEN** the card has "Send my workouts"; after the tap it says "10 of 10" when the gym has a check-in of that day

#### Scenario: window over, nothing to send
- **WHEN** the window is over, and the phone has no missing day
- **THEN** the card has only the words of the ended offer

#### Scenario: a person who left the offer
- **WHEN** a member left the offer by choice and joining is open
- **THEN** the card is the usual offer to join, without a count

#### Scenario: two phones from one backup
- **WHEN** two phones hold the same permission and both send the same day
- **THEN** the day counts one time

#### Scenario: under 18
- **WHEN** the profile says that the person is under 18
- **THEN** no date goes out and there is no button to go on

### Requirement: Only missing days are sent
The phone SHALL send only days that the gym has not counted, in lots of at most 60, and never the same lot again without a reason.

#### Scenario: a year of training
- **WHEN** a member in an offer of 300 workouts has 150 counted days and trains
- **THEN** one call goes out with one date

#### Scenario: more than 60 missing days
- **WHEN** a member allows a new phone after 130 trained days of which the gym has none
- **THEN** three lots go out, the newest first, each with at most 60 dates, and all days with a check-in count

#### Scenario: a refusal in the middle
- **WHEN** the server answers TOO_MANY to the second lot
- **THEN** no third lot goes out, and the rest goes on the next day

#### Scenario: nothing new
- **WHEN** My gym is opened five times on a day with nothing new
- **THEN** the answer is read each time, and no date goes out again

### Requirement: A check-in after the workout counts at once
The dates SHALL go to the gym again when this phone learns of a new visit, by each way.

#### Scenario: QR after the save
- **WHEN** a member saves a workout at the gym, reads "6 of 10", and then scans the QR
- **THEN** the card says "7 of 10 workouts" a few seconds after the check-in, on the same day

#### Scenario: QR when the desk was first
- **WHEN** the scan is answered with "You were already checked in"
- **THEN** the dates go again too

#### Scenario: the desk after the save
- **WHEN** the desk checks the member in after the save, and the member opens My gym
- **THEN** the card says "7 of 10 workouts" in the same look, also when the look of the offer card began before the new number of visits came

#### Scenario: location, but the desk was first
- **WHEN** the visit by location is answered with "already in"
- **THEN** the dates go again

#### Scenario: QR on the day after the window
- **WHEN** the window ended yesterday, the workout of yesterday has no check-in, and the member scans now
- **THEN** yesterday does not count, and the card does not say that it does

#### Scenario: QR without an offer
- **WHEN** a member who never joined an offer scans the QR
- **THEN** no call about an offer goes out, and the check-in page shows its answer without waiting

### Requirement: The offer keeps its neighbours
Everything in the impact map of the offer SHALL work as before.

#### Scenario: still works: join and leave the offer
- **WHEN** a member joins and later leaves the offer
- **THEN** the consent page, the question before leaving, and the stop of all sends are as before

#### Scenario: still works: the consent page
- **WHEN** a member opens "Join the offer" for 10 workouts in 30 days
- **THEN** every word and the version of the words are as before

#### Scenario: still works: after a save
- **WHEN** a workout is saved with a check-in of that day
- **THEN** its date goes out at once and the count goes up, as before

#### Scenario: still works: the reminders of the offer
- **WHEN** the gym has switched on the reminders "offer ending" and "almost there"
- **THEN** they come at the same time and with the same words as before, also with a window of 200 days

#### Scenario: still works: leave and erase
- **WHEN** a member leaves the gym, erases the data or deletes the account
- **THEN** the permission, the kept offer, the sent record, waiting visits and lost visits are gone

#### Scenario: still works: old versions
- **WHEN** a member with 0.89.0 is in an offer within the old limits, on the server with Admin's file
- **THEN** the card, the join and the count are as before

#### Scenario: the page after a workout has one gift line
- **WHEN** a member in an offer, in a challenge and with a place for Plus for life open finishes a workout
- **THEN** only the line of the gym challenge stands there, and no line about the offer
