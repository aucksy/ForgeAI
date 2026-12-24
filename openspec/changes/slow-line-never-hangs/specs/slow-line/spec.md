## ADDED Requirements

### Requirement: No outside call of the member app waits for ever
Each outside call that a member, a queue or a busy flag waits for SHALL end by itself. The limit SHALL count while the sign-in is renewed and while the answer comes in.

#### Scenario: check-in with an old sign-in on a stalled line
- **WHEN** a signed-in member whose sign-in must be renewed taps "Check in", and the line gives no data
- **THEN** in 30 seconds at most she reads "We could not reach the gym. Wait a moment, then tap Check in."
- **AND** no check-in is sent after that by itself

#### Scenario: the line is back
- **WHEN** the line works again and she taps "Check in"
- **THEN** she is checked in at once, with one visit at the gym
- **AND** the sign-in is renewed by the first call that comes a minute after the failed renewal

#### Scenario: join in the minute after a failed renewal
- **WHEN** a signed-in member taps "Join" while the app still holds the failed renewal
- **THEN** nothing is sent, and she reads "The gym didn't answer. Try again in a moment."
- **AND** after a minute at most her tap joins her, and the gym has one entry for her

#### Scenario: member who is not signed in
- **WHEN** a member with a gym and no sign-in taps "Check in" on a stalled line
- **THEN** she reads the same words, never "Your phone is offline"

#### Scenario: no internet at all
- **WHEN** the phone is in airplane mode and she taps "Check in"
- **THEN** she reads "Your phone is offline. Check in at the front desk, or tap Check in when you are back online."

#### Scenario: sign-in on a stalled line
- **WHEN** a new or returning member signs in with Google, Apple or her number, and no answer comes
- **THEN** each step ends after 30 seconds with the words of a failed sign-in, and the button works again

#### Scenario: the answer stops half-way
- **WHEN** the server starts its answer and the line stalls before the end
- **THEN** the call ends at the same limit

#### Scenario: restore from Google Drive (Android)
- **WHEN** a member taps the Drive restore and Google gives no answer for 15 seconds, to the sign-in or to the search
- **THEN** the row stops turning and shows the words for no internet

#### Scenario: a slow line that moves
- **WHEN** an answer needs 12 seconds
- **THEN** the call works as today

#### Scenario: a new call without a limit
- **WHEN** a developer adds an outside call with no limit, also in a file that has one already
- **THEN** a test fails and names the file and the line

#### Scenario: still works: sign in and renewal
- **WHEN** the line is normal
- **THEN** sign in and the renewal work as before

#### Scenario: still works: join and shop order
- **WHEN** the answer to a join or an order is lost and the member taps again within 15 minutes
- **THEN** the gym has one member and one order

#### Scenario: still works: feedback, help replies, what's new and member pay
- **WHEN** their server answers
- **THEN** the page shows the whole answer as before

#### Scenario: still works: the second server address
- **WHEN** our first address is silent for 10 seconds
- **THEN** the next calls use the other address for 10 minutes, and a call that the app stopped earlier changes nothing

### Requirement: A slow line never signs a member out
The app SHALL keep the sign-in and SHALL NOT show "Sign in again" when the renewal failed only because of the line.

#### Scenario: the cloud copy after a failed renewal
- **WHEN** the renewal ended at its limit and the copy runs within the next minute
- **THEN** nothing is sent, the changes stay on the phone, and no "Sign in again" shows

#### Scenario: a sign-in that is really gone
- **WHEN** the server refuses the renewal
- **THEN** "Sign in again" shows as today

#### Scenario: still works: cloud copy, restore and account delete
- **WHEN** the sign-in is live
- **THEN** the copy, the restore and the account delete work as before

### Requirement: The how-to never stays an empty box
The clip download SHALL stop after 60 seconds without data on Android and iPhone.

#### Scenario: first how-to on a stalled line
- **WHEN** a member opens the how-to of an exercise whose clip is not on the phone, and no data comes
- **THEN** in 60 to 90 seconds the drawings show

#### Scenario: she leaves the app during the download (iPhone)
- **WHEN** the download stops because she left the app, and she comes back
- **THEN** the app downloads the clip one more time, and the clip shows

#### Scenario: a big clip on a slow line
- **WHEN** the download needs more than 60 seconds but data keeps coming
- **THEN** it is not stopped

#### Scenario: still works: exercise page and how-to sheet
- **WHEN** the line is normal, or the clip is on the phone already
- **THEN** the clip shows as before, also offline

### Requirement: The check-in page shows only today's check-in
The page SHALL NOT show a check-in of another day or of another poster.

#### Scenario: page left open, scan on the next day
- **WHEN** "You're checked in" was left open and the member opens the app or scans the poster on the next day
- **THEN** the page shows "Check in at {gym}" and the button "Check in"

#### Scenario: another gym's poster
- **WHEN** "You're checked in" is open and she scans the poster of another gym
- **THEN** the page is for the other gym, not the old result

#### Scenario: posters of two gyms that are not hers
- **WHEN** she scans the poster of gym A, and then the poster of gym B while the page is open
- **THEN** the page names gym B, and "Join this gym" opens gym B
- **AND** a late answer for gym A changes nothing on the page

#### Scenario: scan twice, Done, Back (R-835)
- **WHEN** she scans twice, taps "Done", then Back
- **THEN** no check-in page shows

#### Scenario: still works: poster scan again the same day, and check in after join
- **WHEN** she scans again on the same day, or checks in from the join screen
- **THEN** she sees that she is checked in, and the gym has one visit
