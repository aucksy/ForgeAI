# member-signup

## ADDED Requirements

### Requirement: Sign-in first, then the join screen (today)
After sign-in with Google (Android and iPhone) or Apple (iPhone), a member with a gym code SHALL see the join screen
(the Quiet list: gym logo, heading, lead line, Name and Phone rows, Additional benefits, "Join and verify with
WhatsApp"). Joining waits for the WhatsApp proof (L5).

#### Scenario: still works: verified join from Find my gym
- WHEN a member reaches the join screen from Find my gym with a fresh proof for this gym
- THEN the phone row shows "✓ Verified", the heading is "Join {gym}" and the button is "Join {gym}"

#### Scenario: still works: welcome back
- WHEN a returning member signs in on a new phone with no gym link and workouts come back
- THEN the screen says "Welcome back, {first}" and "Verify with WhatsApp", as today

### Requirement: The name from sign-in is filled in, also when it arrives late
The first and last name from the Google or Apple answer SHALL fill the join screen's Name row, also when the answer
arrives after the screen has drawn (the real Google sign-in marks the account signed in first). A box the member has
typed in is never overwritten. They stay after the gym preview loads and after "Not your gym?" and back.

#### Scenario: Google name fills the join screen (new member, Android)
- WHEN a new member scans a gym QR, installs, and signs in with a Google account named "Sita Sharma"
- THEN the join screen's Name row shows "Sita Sharma" and the note "From your Google account. One letter is fine for the last name."

#### Scenario: Google name fills the join screen (returning member with a gym link, iPhone)
- WHEN a returning member opens a gym link on an iPhone and signs in with Google named "Ravi K"
- THEN the Name row shows "Ravi K"

#### Scenario: Apple name fills the join screen (iPhone)
- WHEN a member signs in with Apple and Apple gives "Asha Rao"
- THEN the Name row shows "Asha Rao"; WHEN Apple hides the name THEN the Name row opens with empty First and Last boxes

#### Scenario: the name arrives after the join screen draws
- WHEN the join screen draws with empty name boxes and the Google name "Sita Sharma" arrives 1.5 seconds later
- THEN the Name row shows "Sita Sharma" (the owner's reported case F397)

#### Scenario: the member typed first
- WHEN the member types "Anu" in First before the Google name arrives
- THEN First keeps "Anu" and Last takes the Google last name

#### Scenario: the app is killed on the join screen
- WHEN the app is killed on the join screen before "Join and verify with WhatsApp" and opened again within 24 hours
- THEN the account is still signed in, the join screen shows again, and the name comes from the account (Google name kept in the account profile) or the held join

#### Scenario: a short offline moment on the join screen
- WHEN the join screen shows the offline card ("You're offline") and the phone is reachable again (for example one short "unreachable" from iOS on Home and back)
- THEN the join screen asks the gym again by itself and the form shows again with the typed name and number kept; "Try again" is not needed

#### Scenario: every returning sign-in shows the verify step (D33 changed by the owner, 21 Dec 2026)
- WHEN a member signs in on an empty or cleared phone, with or without a gym QR, and her account has a saved profile with NO gym name
- THEN the app shows "Welcome back" with the WhatsApp verify step (back mode with no gym code), never straight to the Workout tab; after the verify the app finds her gym by her number (none found: the Gym tab door); "Verify later" opens the app. His words: "When I launched the app for the first time, either by scanning the QR code or without scanning it, I sign in and then there is a bug which skips the WhatsApp verification screen and jumps me to the workout screen."

#### Scenario: the gym survives a new phone
- WHEN a member is in a gym on this phone (any join: welcome verify, Gym tab verify, join link or QR, the desk adding her) and Profile's gym name is empty
- THEN the app writes the gym's name into Profile's gym name (never over a name she typed), so the server copy carries it, and a later sign-in on a new or cleared phone opens "Welcome back" with the verify step (D33); a member who never joined a gym still goes straight in

### Requirement: The join screen heading says what verifying unlocks
For a new member and for a returning member with a gym link, the join screen heading on Android SHALL be "Verify
your gym membership to unlock MettleUp Plus" with the lead "{gym} members get MettleUp Plus free while their gym plan
is active." On iPhone (payments off, verifying unlocks nothing, L8) the heading SHALL be "Verify your gym membership"
with the lead "Send one WhatsApp message to verify your number and link the app to {gym}." The gym logo stays. All
other rows and the button stay.

#### Scenario: Android heading (owner's case F399)
- WHEN a member reaches the join screen for Crispy Curves on Android
- THEN the heading reads "Verify your gym membership to unlock MettleUp Plus" and the lead reads "Crispy Curves members get MettleUp Plus free while their gym plan is active."

#### Scenario: iPhone heading never says Plus
- WHEN the same member uses an iPhone while iPhone payments are off
- THEN the heading reads "Verify your gym membership", the lead reads "Send one WhatsApp message to verify your number and link the app to Crispy Curves." and no line on the screen contains "Plus", "unlock" or "free"

#### Scenario: verified face keeps its heading
- WHEN the join screen shows verified (from Find my gym)
- THEN the heading stays "Join {gym}"

### Requirement: WhatsApp opens with no flash of the send view
When the app opens WhatsApp by itself, the waiting card SHALL show "Opening WhatsApp…" with a spinner and a small
"Start again" until the app leaves (goes to the background, or turns inactive behind the iPhone "Open in WhatsApp?"
prompt). If the app is still active in front 4 seconds later, the send view shows (the message to send, "Open
WhatsApp", "Start again"). This holds on every screen that runs the WhatsApp step.

#### Scenario: no send view before WhatsApp opens (owner's case F422)
- WHEN the member taps "Join and verify with WhatsApp" and WhatsApp opens within 4 seconds
- THEN the "Open WhatsApp" button never shows before WhatsApp covers the app

#### Scenario: WhatsApp did not open
- WHEN the app is still active in front 4 seconds after it tried to open WhatsApp
- THEN the send view shows with "Open WhatsApp"

#### Scenario: no WhatsApp on Android
- WHEN WhatsApp is not installed and the link opens a browser, and the member comes back
- THEN "We have not got your message yet" shows with "Open WhatsApp", as today

#### Scenario: iPhone open prompt
- WHEN iPhone shows "Open in WhatsApp?" and the member waits 6 seconds before tapping Open
- THEN "Opening WhatsApp…" stays (the app is inactive, not in front) and the send view never flashes

#### Scenario: save failed keeps the send view
- WHEN the phone refused to save the running step (R-972)
- THEN WhatsApp is not opened by itself and the send view shows at once with its keep-MettleUp-open line

#### Scenario: still works: WhatsApp step on every screen
- WHEN the WhatsApp step runs on Find my gym, Settings phone backup, or the welcome phone sign-in
- THEN each shows the same opening, verifying and slow views

### Requirement: The number step uses "verify" words everywhere
Every line a member, owner, desk person or trainer reads on the number step SHALL say "verify", "verifying" or
"verified", in English and Hinglish, in the member app, the join web page and the panel sign-in (L7). "Check in"
stays for visits.

#### Scenario: app waiting lines
- WHEN the member is back from WhatsApp
- THEN the line reads "Verifying your number…" and the slow line reads "Still waiting for your WhatsApp message…"

#### Scenario: join web page lines (English and Hindi)
- WHEN a visitor verifies on the join web page and comes back
- THEN the line reads "Verifying your number… This takes a few seconds." (Hindi: "आपका नंबर वेरिफ़ाई हो रहा है… इसमें बस कुछ सेकंड लगते हैं।")

#### Scenario: panel sign-in lines (English and Hinglish)
- WHEN an owner signs in to the panel with WhatsApp
- THEN step 3 reads "3. Come back here. We verify it in a few seconds." and its Hinglish twin says "verify"

#### Scenario: no old word left
- WHEN the whole number step's words are searched in the three surfaces
- THEN no line uses the old word for checking about the number (a test greps the files named in design.md "Words")

### Requirement: No saving line after the WhatsApp step on the join path
After the proof, the join path SHALL show "Verifying your number…" until it moves on. A line about the backup shows
only if signing in with the proof failed, once, after landing in the app.

#### Scenario: no saving line (owner's case F421)
- WHEN the member's proof arrives on the join screen
- THEN no line about saving workouts to the number shows

#### Scenario: saving failed
- WHEN signing in with the proof ends in failure (also after the 20-second wait)
- THEN after landing the app shows once: "Your backup is not on yet. Turn it on in Settings → "Backup and restore".

#### Scenario: slow sign-in that ends well shows no note
- WHEN signing in with the proof takes 25 seconds and then succeeds
- THEN no backup note shows"

#### Scenario: still works: Settings backup line
- WHEN the member turns on backup in Settings with the phone number
- THEN Settings still shows its saving line while it saves

### Requirement: Name and phone boxes offer the phone's saved details
Every phone box in the member app SHALL ask for a phone number by its autofill hint (Android "tel", iPhone
telephoneNumber). Every first, last and full name box SHALL ask for that name. The 10-digit rule stays (L11).

#### Scenario: every name and phone box carries its hint
- WHEN the app's source is scanned
- THEN every phone box spreads the shared phone props and every name box has its name hint (Profile, edit profile, invite, find gym, welcome included)

#### Scenario: Gym tab phone box (owner's case F427)
- WHEN the member taps the phone box on Find my gym or Verify your gym membership
- THEN the box carries the phone-number hint (the same props as the join screen box)

#### Scenario: autofill pastes +91
- WHEN autofill fills "+91 98765 43210"
- THEN the box keeps "9876543210"

### Requirement: "Used MettleUp before?" is gone from the welcome
The welcome SHALL NOT show the "Used MettleUp before? Bring back your workouts" link (L9; owner yes "Yes, remove it",
17 Dec 2026). Google and Apple sign-in bring workouts back (L12).

#### Scenario: no returning link
- WHEN a signed-out member opens the app (store build or QA build)
- THEN no "Used MettleUp before?" link shows

#### Scenario: still works: Google sign-in brings workouts back
- WHEN a member with a Google backup signs in on a new phone
- THEN the workouts come back and "Welcome back" shows, as today

#### Scenario: still works: an old phone-number account signs in
- WHEN a member whose old account is a phone-number account taps the restore screen's phone button
- THEN the phone sign-in opens and the account comes back (privacy notice promise), as today

### Requirement: Back from WhatsApp, the app says it is verifying
Back from WhatsApp, the app SHALL show "Verifying your number…" for 20 seconds, then "We have not got your message
yet" with "Open WhatsApp again", on every screen that runs the WhatsApp step.

#### Scenario: back without sending
- WHEN the member comes back from WhatsApp without sending
- THEN "Verifying your number…" shows for 20 seconds, then "We have not got your message yet" and "Open WhatsApp again"
