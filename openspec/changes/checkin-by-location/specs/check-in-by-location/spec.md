# check-in-by-location

## ADDED Requirements

### Requirement: The app asks once, with the reasons
The app SHALL ask for location only when the member's own gym has a spot that is on, the server says that it is for this member, and a workout has started. It SHALL show its own sheet before the phone's question.

#### Scenario: the first workout after the gym set its spot
- **WHEN** a linked member starts a workout and was never asked for this gym, also right after joining or verifying, and at most 12 hours after the owner's save
- **THEN** the workout opens and its clock runs; 2 seconds later the sheet comes; "Continue" opens the phone's own question; on an iPhone the sheet has only "Continue", no × and no close by a tap beside it

#### Scenario: the app asks the gym for its spot
- **WHEN** a member opens the app 5 times and starts 2 workouts within 12 hours
- **THEN** the app asks the gym for its spot one time, also when the gym has none; after 12 hours it asks one more time; after a join, a switch of gym, or the first time that the gym knows this member it asks at once; after a failed read, or when the phone's clock was set back, the next app start or workout start asks again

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

### Requirement: A saved workout at the gym counts as a visit
The app SHALL look at most two times for each started workout, only while it is in front, and SHALL send the visit only after the member saved that workout, at most one for each India day.

#### Scenario: at the gym
- **WHEN** a member who allowed exact location starts a workout 40 m from the spot and later saves it
- **THEN** nothing is sent before the save; the workout is saved as fast as before; within 15 seconds after the save the summary page says "You're checked in at <gym>.", and the gym has the visit with the time of the look

#### Scenario: a workout that is not saved
- **WHEN** the member was at the gym and discards the workout, or has no ticked set to save
- **THEN** no visit is sent, and the next workout looks anew

#### Scenario: the member leaves before the save
- **WHEN** the app saw the phone at the gym and the member saves the workout later at home
- **THEN** the visit is saved, with the time at the gym

#### Scenario: a second look
- **WHEN** the first look says "not near" or "cannot tell", and 10 minutes later the app is in front and the workout still runs
- **THEN** the app looks one more time, and never a third time for this start; one "near" is enough

#### Scenario: a second workout on the same day
- **WHEN** the visit of the day is there already
- **THEN** there is still one visit; after a visit by location the app does not look again on that day; after a QR scan on this phone there is no look and no line; after a desk check-in the line on the summary page goes away in place

#### Scenario: at home
- **WHEN** the member starts a workout 3 km from the gym
- **THEN** no visit is saved, nothing shows during the workout, the gym sees nothing, and the Gym tab says that the phone was not near, with "Scan QR"

#### Scenario: the app goes behind another app during a look
- **WHEN** the member leaves the app before the look has finished
- **THEN** that look does not count, and the app looks when it is in front again

#### Scenario: no internet in the gym
- **WHEN** the member saves the workout with no internet, or the answer takes too long
- **THEN** the workout is saved as today, the summary page says "Your visit at <gym> is saved when the internet is back.", and the app sends it when it is next in front with internet within 48 hours of the look, for the day and time of the look, with no second visit; the visits of two days are both sent

#### Scenario: the dates arrive before the visit
- **WHEN** the member is in a workout offer, and the dates of the workouts reach the server before the visit by location does
- **THEN** the app sends the dates once more after the visit is saved, and the day counts for the offer, also when the visit came a day later or on the last day of the offer

#### Scenario: midnight
- **WHEN** the app looks at 11:50 pm and the member saves the workout at 0:20 am
- **THEN** the visit is on the day of the look, and the new day is still free for its own visit

#### Scenario: the app was killed
- **WHEN** the app opens again during that workout, less than 3 hours after its start
- **THEN** the looks that are done still count and the app goes on with those that are left; the save sends the visit; an app that was killed directly after the save sends it at its next start; when the workout is never saved, there is no visit and no message

#### Scenario: a past workout or an edit
- **WHEN** a member writes in a past workout or changes an old one
- **THEN** the app does not look and does not ask

#### Scenario: plan ended
- **WHEN** no plan covers the day
- **THEN** the visit is saved, as with the QR, and the member reads once, on the summary page or, when the visit is sent later, in the row of the Gym tab: "Your visit is saved. Your gym membership is not active today. Please see the desk."

#### Scenario: two people on one number
- **WHEN** a father and a son share one number on the gym's list
- **THEN** a visit by location is saved for the right person when the gym knows which one uses this app, and otherwise nothing is asked and nothing is saved

#### Scenario: an offer that counts only the desk
- **WHEN** the member is in a running workout offer that counts only desk check-ins
- **THEN** the row and the summary page say "For your workout offer, check in at the desk."; in every other case nobody reads it

#### Scenario: still works: saving a workout
- **WHEN** a member saves any workout, with or without internet, with location on, off or refused
- **THEN** the save, the records and the summary page are as before, and the save never waits for the visit

#### Scenario: still works: records of a saved workout
- **WHEN** a member saves a workout with a new best, at the gym or not
- **THEN** the same records are saved and shown as before; a visit by location adds and removes none

#### Scenario: still works: streaks
- **WHEN** a member saves a workout, and the visit is saved, refused or still waiting
- **THEN** the weeks in a row count the saved workout as before; a visit alone never counts for them

#### Scenario: still works: the watch
- **WHEN** a member with a watch saves or discards a workout on the phone
- **THEN** the watch hears "saved" or "not saved" as before, and does not wait for the visit

#### Scenario: the server says no
- **WHEN** the server refuses the visit
- **THEN** the app does what the table D9 in design.md says for that answer, and shows no error

#### Scenario: still works: the new record line
- **WHEN** a member breaks a record while the "could not find" line shows or waits
- **THEN** the record shows at once and in full, and the other line comes after it

#### Scenario: still works: the gym reminders
- **WHEN** a visit by location is saved
- **THEN** the "we have not seen you" reminder counts from that visit, as after a QR scan

### Requirement: The QR poster is the backup
When the app cannot tell where the phone is, it SHALL say so at most once a day and offer the poster.

#### Scenario: cannot tell
- **WHEN** both looks are done, none said "near", and at least one could not tell (no location in 12 seconds, or too unsure)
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
- **THEN** the call comes after the save and holds the member's key, the gym's code and the number of minutes since the look, and nothing else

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
