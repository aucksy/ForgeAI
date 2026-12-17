# gym-tab-door

User states that apply: no gym, gym remembered after "Verify later" or Back (half-done sign-up), in a gym (verified,
not verified, plan expired), offline, slow network, app killed mid-step. Not apply: request pending (change 1b adds it).

## ADDED Requirements

### Requirement: The Gym tab with no gym (today)
With no gym, the Gym tab shows the "Gym added you" card when a gym added this number (F239), the join card ("Verify
with my phone number", "Scan the QR code at your gym", "Type a gym code"), the perks and "Recommend MettleUp to my gym".

#### Scenario: still works: Gym added you card
- WHEN a gym added this member's number
- THEN the "Gym added you" card shows with Join and Not now

#### Scenario: still works: join with a typed code
- WHEN the member taps "Type a gym code", types a 6-character code and taps Next
- THEN the gym's join screen opens

### Requirement: After a half-done sign-up, only the started gym shows
When a gym is remembered (the member left the join screen with Back or "Verify later"), the Gym tab shows only that
gym's card ("Join {gym}", "Verify your number with WhatsApp to join {gym}.", "Verify with WhatsApp") and a text link
"Join a different gym". The join card, perks and Recommend show only after that link (L9, his yes 17 Dec 2026).

#### Scenario: one card (owner's case F437)
- WHEN the member left the Crispy Curves join screen and opens the Gym tab
- THEN only "Join Crispy Curves" with "Verify with WhatsApp" shows, plus "Join a different gym"; no "Join your gym" card

#### Scenario: carries on from the step left
- WHEN the member taps "Verify with WhatsApp" on that card within 24 hours of a held join
- THEN the join screen opens with the same name, number and benefit choices; a WhatsApp step still running shows its waiting card

#### Scenario: a different gym
- WHEN the member taps "Join a different gym"
- THEN the join card ("Verify with my phone number", scan, type a code) shows below

#### Scenario: signed out or another account
- WHEN the remembered gym was saved under another account, or 60 days passed
- THEN the remembered card does not show and the normal no-gym tab shows

### Requirement: The Gym section loads once, then shows all cards
In a gym, the Gym section shows one row "Loading your gym…" with a spinner until the membership, busy, tip, offer and
bring-a-friend cards have their first answer, or 4 seconds pass. Then all cards show at once. A pull to refresh keeps
the cards on screen.

#### Scenario: no card replaces another (owner's case F433)
- WHEN a member who has not verified opens the Gym tab
- THEN "Loading your gym…" shows, then "Verify your membership" and "Check in" show together; "Check in" never shows alone first

#### Scenario: slow network
- WHEN the server takes over 4 seconds
- THEN after 4 seconds the cards that answered show, and each late card shows in its own place without moving the ones above

#### Scenario: offline with a kept answer
- WHEN the phone is offline and the membership card has a kept answer
- THEN the cards show at once from the kept answers with the usual offline line

#### Scenario: still works: pull to refresh links a number the desk added
- WHEN the member pulls to refresh after the desk added their number
- THEN the membership card reads again and links the number, as today

### Requirement: The gym logo offer comes after the first finished workout
The pop-up that offers the gym's logo for the home screen never shows during sign-up or right after joining. It shows
once per gym, when the member leaves the summary of a finished workout while in that gym, if this phone can add it
and it was never offered. Settings, Your gym keeps "Add to your home screen" (L10).

#### Scenario: no pop-up during sign-up (owner's case F423)
- WHEN a member verifies with WhatsApp and joins a gym
- THEN no logo pop-up shows

#### Scenario: after the first finished workout
- WHEN the member finishes their first workout in the gym and leaves the summary
- THEN the logo pop-up shows once; after "Not now" it never shows again for that gym

#### Scenario: still works: logo in Settings
- WHEN the member opens Settings, Your gym
- THEN "Add to your home screen" is there

#### Scenario: still works: gym unlink notice
- WHEN the gym lets this phone go
- THEN the "No longer in {gym}" notice shows as today
