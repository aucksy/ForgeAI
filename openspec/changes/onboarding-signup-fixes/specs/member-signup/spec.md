# member-signup

User states that apply: new, returning (with a gym link, and with no gym link), signed out, unverified, verified (from
Find my gym), offline, slow network, app killed mid-step, the gym-colour redraw. Not apply: paused, plan expired,
request pending (change 1b), second phone (no new rule here; a second phone signs in as today).

## ADDED Requirements

### Requirement: Sign-in first, then the join screen (today)
After sign-in with Google (Android and iPhone) or Apple (iPhone), a member with a gym code sees the join screen (the
Quiet list: gym logo, heading, lead line, Name and Phone rows, Additional benefits, "Join and verify with WhatsApp").
Joining waits for the WhatsApp proof (L5).

#### Scenario: still works: verified join from Find my gym
- WHEN a member reaches the join screen from Find my gym with a fresh proof for this gym
- THEN the phone row shows "✓ Verified", the heading is "Join {gym}" and the button is "Join {gym}"

#### Scenario: still works: welcome back
- WHEN a returning member signs in on a new phone with no gym link and workouts come back
- THEN the screen says "Welcome back, {first}" and "Verify with WhatsApp", as today

### Requirement: The name from sign-in is filled in and survives the redraw
The first and last name from the Google or Apple answer fill the join screen's Name row. They stay after the app
redraws in the gym's colours, after the gym preview loads, and after "Not your gym?" and back. The member can edit them.

#### Scenario: Google name fills the join screen (new member, Android)
- WHEN a new member scans a gym QR, installs, and signs in with a Google account named "Sita Sharma"
- THEN the join screen's Name row shows "Sita Sharma" and the note "From your Google account. One letter is fine for the last name."

#### Scenario: Google name fills the join screen (returning member with a gym link, iPhone)
- WHEN a returning member opens a gym link on an iPhone and signs in with Google named "Ravi K"
- THEN the Name row shows "Ravi K"

#### Scenario: Apple name fills the join screen (iPhone)
- WHEN a member signs in with Apple and Apple gives "Asha Rao"
- THEN the Name row shows "Asha Rao"; WHEN Apple hides the name THEN the Name row opens with empty First and Last boxes

#### Scenario: the gym-colour redraw keeps the name
- WHEN the name is filled and the app redraws in the gym's colours (the look changes)
- THEN the Name row still shows the same name (the owner's reported case F397)

#### Scenario: the app is killed on the join screen
- WHEN the app is killed on the join screen before "Join and verify with WhatsApp" and opened again within 24 hours
- THEN the account is still signed in, the join screen shows again, and the name comes from the account (Google name kept in the account profile) or the held join

### Requirement: The join screen heading says what verifying unlocks
For a new member and for a returning member with a gym link, the join screen heading is "Verify your gym membership to
unlock MettleUp Plus" on Android and "Verify your gym membership to unlock every MettleUp feature" on iPhone (L8). The
lead line is "{gym} members get MettleUp Plus free while their plan is active." (iPhone: "every MettleUp feature
free"). The gym logo stays. All other rows and the button stay.

#### Scenario: Android heading (owner's case F399)
- WHEN a member reaches the join screen for Crispy Curves on Android
- THEN the heading reads "Verify your gym membership to unlock MettleUp Plus" and the lead reads "Crispy Curves members get MettleUp Plus free while their plan is active."

#### Scenario: iPhone heading never says Plus
- WHEN the same member uses an iPhone while iPhone payments are off
- THEN the heading reads "Verify your gym membership to unlock every MettleUp feature" and no line on the screen contains "Plus"

#### Scenario: verified face keeps its heading
- WHEN the join screen shows verified (from Find my gym)
- THEN the heading stays "Join {gym}"

### Requirement: WhatsApp opens with no flash of the send view
When the app opens WhatsApp by itself, the waiting card shows "Opening WhatsApp…" with a spinner and a small "Start
again" until the app leaves. If the app is still in front 4 seconds later, the send view shows (the message to send,
"Open WhatsApp", "Start again"). Back from WhatsApp: "Verifying your number…" for 20 seconds, then "We have not got your
message yet" with "Open WhatsApp again". This holds on every screen that runs the WhatsApp step.

#### Scenario: no send view before WhatsApp opens (owner's case F422)
- WHEN the member taps "Join and verify with WhatsApp" and WhatsApp opens within 4 seconds
- THEN the "Open WhatsApp" button never shows before WhatsApp covers the app

#### Scenario: WhatsApp did not open
- WHEN WhatsApp is not installed or did not open within 4 seconds
- THEN the send view shows with "Open WhatsApp"

#### Scenario: back without sending
- WHEN the member comes back from WhatsApp without sending
- THEN "Verifying your number…" shows for 20 seconds, then "We have not got your message yet" and "Open WhatsApp again"

#### Scenario: save failed keeps the send view
- WHEN the phone refused to save the running step (R-972)
- THEN WhatsApp is not opened by itself and the send view shows at once with its keep-MettleUp-open line

#### Scenario: still works: WhatsApp step on every screen
- WHEN the WhatsApp step runs on Find my gym, Settings phone backup, or the welcome phone sign-in
- THEN each shows the same opening, verifying and slow views

### Requirement: The number step uses "verify" words everywhere
Every line a member, owner, desk person or trainer reads on the number step says "verify", "verifying" or "verified",
in English and Hinglish, in the member app, the join web page and the panel sign-in (L7). "Check in" stays for visits.

#### Scenario: app waiting lines
- WHEN the member is back from WhatsApp
- THEN the line reads "Verifying your number…" and the slow line reads "Still waiting for your message…"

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
After the proof, the join path shows "Verifying your number…" until it moves on. A line about the backup shows only
if signing in with the proof failed, once, after landing in the app.

#### Scenario: no saving line (owner's case F421)
- WHEN the member's proof arrives on the join screen
- THEN no line about saving workouts to the number shows

#### Scenario: saving failed
- WHEN signing in with the proof fails or takes over 20 seconds
- THEN after landing the app shows once: "Your backup is not on yet. Turn it on in Settings → "Backup and restore"."

#### Scenario: still works: Settings backup line
- WHEN the member turns on backup in Settings with the phone number
- THEN Settings still shows its saving line while it saves

### Requirement: Name and phone boxes offer the phone's saved details
Every phone box in the member app asks for a phone number by its autofill hint (Android "tel", iPhone
telephoneNumber). Every first, last and full name box asks for that name. The 10-digit rule stays (L11).

#### Scenario: Gym tab phone box (owner's case F427)
- WHEN the member taps the phone box on Find my gym or Verify your gym membership
- THEN the box carries the phone-number hint (the same props as the join screen box)

#### Scenario: autofill pastes +91
- WHEN autofill fills "+91 98765 43210"
- THEN the box keeps "9876543210"

### Requirement: "Used MettleUp before?" is gone from the welcome
The welcome shows no "Used MettleUp before? Bring back your workouts" link (L9). Google and Apple sign-in bring workouts
back (L12).

#### Scenario: no returning link
- WHEN a signed-out member opens the app (store build or QA build)
- THEN no "Used MettleUp before?" link shows

#### Scenario: still works: Google sign-in brings workouts back
- WHEN a member with a Google backup signs in on a new phone
- THEN the workouts come back and "Welcome back" shows, as today
