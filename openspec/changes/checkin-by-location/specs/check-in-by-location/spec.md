# check-in-by-location

## ADDED Requirements

### Requirement: The app asks once, with the reasons
The app SHALL ask for location only when the member's own gym has a spot that is on, the server says that it is for this member, and a workout has started. It SHALL show its own sheet before the phone's question.

#### Scenario: the first workout after the gym set its spot
- **WHEN** a linked member starts a workout and was never asked for this gym, also right after joining, verifying, or the owner's save
- **THEN** the workout opens and its clock runs; 2 seconds later the sheet comes; "Continue" opens the phone's own question; on an iPhone the sheet has only "Continue", no × and no close by a tap beside it

#### Scenario: not now, or no
- **WHEN** the member taps "Not now" or closes the sheet on Android, or says no to the phone's question
- **THEN** the workout goes on, the sheet never comes by itself again, and the row in the Gym tab stays with its next step

#### Scenario: allowed for one time only
- **WHEN** the member chose "Only this time" (Android) or "Allow once" (iPhone), and that time is over
- **THEN** the row says "Your phone allowed this one time only." with "Set up", which asks the phone again; the sheet comes one more time by itself at the next workout start, and after that never

#### Scenario: nobody to ask
- **WHEN** the member has no gym, is signed out, is not verified, waits for the gym's yes, has left the gym, is a pass member, is under 18, looks at sample data, or the gym has no spot that is on, is paused, or has more than one branch
- **THEN** there is no sheet, no row, no question and no look, and the server gives no spot and takes no visit

#### Scenario: another person signs in on this phone
- **WHEN** a second person signs in on a phone whose gym link belongs to the first one
- **THEN** there is no sheet, no row, no look and no visit for either of them, until the first person signs in again or the second one joins a gym

#### Scenario: still works: a workout starts at once
- **WHEN** a member starts an empty workout, a routine, a repeat or a quick workout
- **THEN** it starts as fast as before, with or without internet, whatever the answer about location is

#### Scenario: still works: every sheet opens and closes as before
- **WHEN** another sheet, a question of the phone or the keyboard is open after the start of a workout
- **THEN** the location sheet waits up to 60 seconds for it to close, else until the next workout start; the other sheet is never covered or closed

### Requirement: A workout started at the gym counts as a visit
The app SHALL look at most two times for each started workout, only while it is in front, and SHALL save at most one visit for each India day.

#### Scenario: at the gym
- **WHEN** a member who allowed exact location starts a workout 40 m from the spot
- **THEN** within 15 seconds the app says "You're checked in at <gym>." for 4 seconds and the gym has the visit

#### Scenario: a second look
- **WHEN** the first look says "not near" or "cannot tell", and 10 minutes later the app is in front and the workout still runs
- **THEN** the app looks one more time, and never a third time for this start

#### Scenario: a second workout on the same day
- **WHEN** the visit of the day is there already
- **THEN** the app says nothing and does not look again on that day

#### Scenario: at home
- **WHEN** the member starts a workout 3 km from the gym
- **THEN** no visit is saved, nothing shows during the workout, the gym sees nothing, and the Gym tab says that the phone was not near, with "Scan QR"

#### Scenario: the app goes behind another app during a look
- **WHEN** the member leaves the app before the look has finished
- **THEN** that look does not count, and the app looks when it is in front again

#### Scenario: no internet in the gym
- **WHEN** the phone is at the gym and has no internet, or the answer takes too long
- **THEN** the app says that the visit is saved when the internet is back, and sends it when it is next in front with internet within 24 hours, for the day and time of the look, with no second visit; yesterday's and today's waiting visits are both sent

#### Scenario: midnight
- **WHEN** the app looks at 11:50 pm and the visit is sent at 0:20 am
- **THEN** the visit is on the day of the look, and the new day is still free for its own visit

#### Scenario: the app was killed
- **WHEN** the app opens again during that workout, less than 3 hours after its start
- **THEN** the app goes on with the looks that are left; when it is never opened, there is no visit and no message

#### Scenario: a past workout or an edit
- **WHEN** a member writes in a past workout or changes an old one
- **THEN** the app does not look and does not ask

#### Scenario: plan ended
- **WHEN** no plan covers the day
- **THEN** the visit is saved, as with the QR, and the member reads once that day "Your visit is saved. Your gym membership is not active today. Please see the desk."

#### Scenario: two people on one number
- **WHEN** a father and a son share one number on the gym's list
- **THEN** a visit by location is saved for the right person when the gym knows which one uses this app, and otherwise nothing is asked and nothing is saved

#### Scenario: free days need a scan or the desk
- **WHEN** a workout offer or a visit challenge runs for this member
- **THEN** the sheet, the line and the row say "For your workout offer and challenges, scan the QR or check in at the desk.", or "check in at the desk" when only the desk counts; when nothing runs, or the offer is earned, given or ended, nobody reads it

#### Scenario: the server says no
- **WHEN** the server refuses the visit
- **THEN** the app does what the table D9 in design.md says for that answer, and shows no error

#### Scenario: still works: the new record line
- **WHEN** a member breaks a record while the line about the visit shows or waits
- **THEN** the record shows at once and in full, and the line about the visit comes after it

#### Scenario: still works: the gym reminders
- **WHEN** a visit by location is saved
- **THEN** the "we have not seen you" reminder counts from that visit, as after a QR scan

### Requirement: The QR poster is the backup
When the app cannot tell where the phone is, it SHALL say so at most once a day and offer the poster.

#### Scenario: cannot tell
- **WHEN** no location comes in 12 seconds, or the phone is too unsure to say near or far
- **THEN** the app shows "We could not find your location. At the gym? Scan the QR to check in." with "Scan QR", which opens the scanner; not a second time on that day

#### Scenario: a pretended location
- **WHEN** an Android phone says that the location is pretended
- **THEN** it does not count and the member gets the same line, with no blame

#### Scenario: only a rough location
- **WHEN** the phone gives the app only a rough location
- **THEN** the app does not look and shows nothing in the workout; only the row in the Gym tab says it, with "Open settings"

#### Scenario: the member changed the phone's settings
- **WHEN** location was allowed for some days and is now blocked, or off on the whole phone
- **THEN** the next start shows no sheet and no box of the phone, and the Gym tab says it with its next step; back in the app, the row shows the fresh answer

#### Scenario: still works: "Check in" opens the scanner
- **WHEN** the member taps "Check in" in the Gym tab
- **THEN** the scanner opens as before

### Requirement: The member's position stays on the phone
The app SHALL NOT send or keep the member's position, and SHALL look only while it is in front.

#### Scenario: what is sent
- **WHEN** a visit by location is saved
- **THEN** the call holds the member's key, the gym's code and the number of minutes since the look, and nothing else

#### Scenario: what is kept
- **WHEN** the app has looked
- **THEN** the phone keeps the time and the result, never a position, and no log, crash report or backup holds one

#### Scenario: never in the background
- **WHEN** the app is closed or behind another app
- **THEN** it does not look, and the store file of the app has no background location permission

#### Scenario: switched off by the member
- **WHEN** the member turns the row off
- **THEN** the app does not look and does not ask, until the member turns it on

#### Scenario: still works: nothing of the old gym stays
- **WHEN** the member leaves the gym, joins another gym, is let go by the gym, deletes the account or erases the phone's data
- **THEN** the old gym's spot, the newest look and a waiting visit are gone from the phone, and the next gym asks anew

#### Scenario: still works: the notice in English and Hindi
- **WHEN** a visitor opens the privacy notice before the app release
- **THEN** both languages say what is read, when, that the position stays on the phone, that the gym gets the visit, and how to stop it

#### Scenario: still works: no new permission but location
- **WHEN** the store file is built
- **THEN** its permission list is the old list plus approximate and precise location
