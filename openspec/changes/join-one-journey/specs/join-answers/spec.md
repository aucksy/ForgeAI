## ADDED Requirements

### Requirement: How a waiting member is let in (today)
The app SHALL keep the member's join and desk request on the server. "Refresh" SHALL read the server. A finished verify SHALL open the Workout tab with "Your {gym} membership is verified.".

#### Scenario: still works: a waiting request
- **WHEN** the desk has not answered and the member taps "Refresh"
- **THEN** the card says "The desk has not replied yet. You will see it here as soon as they do."

### Requirement: A failed answer says the true reason (F475)
The app SHALL say "You are offline" only when its call did not reach a server. It SHALL use other words for a removed join and for a gym error, on every screen that reads the desk's answer.

#### Scenario: the gym removed the join (owner's case F475)
- **WHEN** the internet works, the join was deleted on the server, and the member taps "Refresh" on the "Request sent" card
- **THEN** the card says "This phone is no longer joined to {gym}" with "Join again" and "Skip for now", and never "You are offline"

#### Scenario: join again on the welcome
- **WHEN** the member taps "Join again" on the welcome
- **THEN** the join form of the same gym opens with their name filled in, and a new join starts only after WhatsApp verifies the number

#### Scenario: join again in the app
- **WHEN** the member taps "Join again" on the invite page or the verify page
- **THEN** the join form of the same gym opens

#### Scenario: join again after a reset, the old sign-in has ended
- **WHEN** the owner reset the person, the old sign-in no longer works, and the member taps "Join again" and verifies with WhatsApp
- **THEN** the verify works, the join is made, and a new account keeps their backup

#### Scenario: a late answer of the old gym
- **WHEN** the member switched to a new gym while a read of the old gym was running, and the old gym answers that the join is gone
- **THEN** the new gym stays on the phone

#### Scenario: still works: other gym errors
- **WHEN** another gym screen (shop, check-in) meets a server error
- **THEN** its words are as now

#### Scenario: skip after the join was removed
- **WHEN** the member taps "Skip for now" on that card
- **THEN** the Workout tab opens, their workouts are still there, and the Gym tab shows how to join

#### Scenario: another reader noticed first
- **WHEN** the app removed the link in the background while the "Request sent" card is open, and the member taps "Refresh"
- **THEN** the "no longer joined" card shows; the tap is never silent

#### Scenario: the join is gone when the member asks the desk
- **WHEN** the member taps "Ask the desk to add me" and the gym no longer knows this phone
- **THEN** the "no longer joined" card shows

#### Scenario: the gym server gives an error
- **WHEN** the internet works and the server gives any other error, also "statement timeout", or answers too slowly
- **THEN** the "Request sent" card stays and says "The gym did not answer. Wait a moment, then tap “Refresh”."; a member with no sent request sees the same line with “Try again”

#### Scenario: no internet
- **WHEN** there is no internet
- **THEN** the "Request sent" card stays and says "You are offline. Tap “Refresh” when you are back online."; a member with no sent request sees the same line with “Try again”

#### Scenario: Gym tab card
- **WHEN** the member taps "Refresh" on the waiting card of the Gym tab
- **THEN** no internet shows "You are offline. Tap “Refresh” when you are back online.", a gym error shows "The gym did not answer. Wait a moment, then tap “Refresh”.", and a removed join shows the join screen with "This phone is no longer joined to the gym. Join again with its code."

#### Scenario: still works: join form sent
- **WHEN** the member comes back from the gym's join page and the form arrived
- **THEN** "Request sent to {gym}" shows

#### Scenario: still works: under 18 verifies again
- **WHEN** a member under 18 comes back from the desk, the internet works and the number is not added
- **THEN** the card asks them to verify the number again; with no internet it says "You are offline"

#### Scenario: still works: workouts stay when a gym lets go
- **WHEN** the app removes the link because the gym no longer knows the phone
- **THEN** every workout on the phone stays

### Requirement: Every join ends in the right place (F477)
A verified join SHALL leave the invite page. It SHALL open the Workout tab with the verified card, or the check-in it came for, or the Gym tab when it started there.

#### Scenario: desk adds the member, app open on the invite page (owner's case F477)
- **WHEN** the request waits on the invite page, the desk adds the member, and the member taps "Refresh" or comes back to the app
- **THEN** within 10 seconds the Workout tab opens with "Your {gym} membership is verified.", and "You're already in" does not stay

#### Scenario: app closed while the request waits, the desk added the member
- **WHEN** the phone closed the app, the desk added the member, and the app opens on the invite page
- **THEN** the Workout tab opens with the verified card

#### Scenario: app closed while the request waits, the desk has not answered
- **WHEN** the app opens on the invite page and the request still waits
- **THEN** the Gym tab opens with the waiting card

#### Scenario: app closed, join removed meanwhile
- **WHEN** the app opens on the invite page and the gym no longer knows the phone
- **THEN** the join form of that gym shows

#### Scenario: app closed, no internet
- **WHEN** the app opens on the invite page with no internet
- **THEN** the page shows as it does now, and the next front read opens the Workout tab once the member is in

#### Scenario: the gym removed the join and the member scans the QR
- **WHEN** the phone still holds the gym, the gym removed the join, and the member scans the QR with internet
- **THEN** within 10 seconds the page becomes the join form; with no internet the page stays

#### Scenario: an old link does not come back
- **WHEN** a join from a link is finished and the app starts again
- **THEN** the invite page does not open by itself

#### Scenario: switch from another gym
- **WHEN** a member switches gyms and the new desk adds them later
- **THEN** the Workout tab opens with the new gym's verified card

#### Scenario: still works: scan the QR again
- **WHEN** a member with no waiting request scans the gym's QR, also while the verified card is still open, and also later on the day the desk added them
- **THEN** "You're already in {gym}." stays with "Check in now" and "Open your gym"

#### Scenario: still works: verify from the Gym tab
- **WHEN** the verify started from the Gym tab
- **THEN** it ends on the Gym tab

#### Scenario: still works: a waiting check-in link
- **WHEN** a check-in poster was scanned before set-up and the invite page opens first
- **THEN** the check-in link is still kept, and a check-in start still ends at the check-in

#### Scenario: still works: note tap
- **WHEN** the member taps the gym's "you were added" note
- **THEN** the Workout tab opens with the verified card

### Requirement: Welcome back only for an account that exists (F474)
Before "Welcome back", the Android app SHALL ask the server about the saved account. Only a clear server answer SHALL change what opens. Only a reset by the owner SHALL erase. No network fault SHALL erase or skip anything.

#### Scenario: iPhone
- **WHEN** the app is installed again on an iPhone
- **THEN** it starts as it does now

### Requirement: The Welcome back journey has a right end for every button
Each way in and each button of "Welcome back" SHALL end as the table in design D6 says, with the saved profile and the workouts kept.

#### Scenario: still works: other ways on the join form
- **WHEN** a new member taps "Not your gym? Other ways to start" on the normal join form
- **THEN** the join form closes, no join is made, and she goes on without this gym (a test build shows the old start page)
