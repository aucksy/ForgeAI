# Review number (panel Worker, member app)

## ADDED Requirements

### Requirement: Verify with WhatsApp (today)
Every app verify starts a row for a 10-digit number (purpose 'member'), the member sends "MettleUp code <6 digits>"
from that number to MettleUp's WhatsApp number, and the app's 3-second poll gets a 15-minute proof. Limits: per number
1 a minute, 3 an hour, 5 a day; per network address 10 an hour. A new start replaces the waiting one.

#### Scenario: still works: a normal number
- WHEN a member types her own number at any verify step
- THEN the start answer has no `review` field, the WhatsApp step shows as today (after 1a: WhatsApp opens by itself), and the per-number limits apply

#### Scenario: still works: the panel's Forgot PIN, new-gym check and the join web page
- WHEN purposes 'pin', 'signup' or 'join' start, also with the review number
- THEN they behave as today (no review mode), and their rows can never be verified with the review code (NOT_REVIEW)

### Requirement: The review number verifies with a fixed review code, only for a signed-in member at the demo gym
When the typed number is MettleUp's own WhatsApp business number (8690560741), the purpose is 'member' and the secret
REVIEW_PHONE_CODE exists, the start answer says `review: true`. The app shows a code box only to a signed-in member
joining or verifying at the demo gym (3A9DE2) or using Find my gym. The right code verifies the number exactly like a
WhatsApp message. Every use is logged; wrong codes pause the review code for the day after 20.

#### Scenario: reviewer joins the demo gym (iPhone and Android)
- WHEN a reviewer signed in with their own Apple ID (or Google) joins with code 3A9DE2, types first name Review, last name Apple and number 8690560741
- THEN the verify card shows "This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.", a "6-digit review code" box and "Verify"; WhatsApp does not open and no "Opening WhatsApp…" or waiting words show
- AND after the right code and "Verify" the card says "Verifying your number…" and finishes within one poll (3 s); the join links the list member "Review Apple" of Crispy Curves, and the Gym tab shows the gym and its plan

#### Scenario: a second reviewer on another account, the same hour
- WHEN a second reviewer account starts the review number while the first one's row is still waiting
- THEN both rows stay live, both verify with the code, and neither sees "This number is on another account"

#### Scenario: wrong code
- WHEN the code is wrong
- THEN 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.' shows; after 5 wrong codes on one row the card shows 'This review attempt has ended. Tap "Start again" and enter the code once more.'

#### Scenario: guessing is stopped
- WHEN 20 wrong review codes arrive within 24 hours, from any addresses
- THEN every review code answer is LOCKED until the count falls, and the card shows "Review codes are paused for today. Write to us at contact@mettleup.fit."

#### Scenario: review code switched off
- WHEN REVIEW_PHONE_CODE is not set
- THEN the review number behaves like any number (WhatsApp step), and a code sent to the review route answers OFF ("We turned off the review code. Write to us at contact@mettleup.fit.")

#### Scenario: review number at another gym
- WHEN a signed-in member types the review number while joining or verifying at a gym other than 3A9DE2
- THEN the card shows "You can use the app review phone number only at the demo gym. Enter your own mobile number." with no code box

#### Scenario: review number at phone sign-in
- WHEN anyone types the review number on a phone sign-in screen (Settings "Continue with your phone number", or the QA phone start)
- THEN the same demo-gym-only line shows, with no code box, and no phone account is made

#### Scenario: review number while signed out
- WHEN a signed-out person reaches a verify card with the review number
- THEN "Sign in with Apple or Google first. Then join the demo gym." shows, with no code box, and the proof never signs anyone in

#### Scenario: review code sent for another row
- WHEN the review route gets the id of a row started for another number, or for purpose 'pin', 'signup' or 'join'
- THEN it answers NOT_REVIEW and that row stays as it was

#### Scenario: every use is logged
- WHEN a review start or a review code answer happens
- THEN one row is added to D1 review_number_uses (time, what, ok, coded network address), never the code; rows older than 1 year are deleted by the daily cron

#### Scenario: offline at Verify
- WHEN the reviewer taps Verify with no internet
- THEN the card's existing offline line shows and the box keeps the typed code

States that do not apply: paused, plan expired, request pending (the review list member has a 10-year plan); under 18
(the reviewer ticked 18+ at sign-in); second phone (each reviewer has their own account and row).

### Requirement: The review notes match the build
docs/ios/APP-STORE-LISTING.md section 2 item 4 of the notes says the exact steps (stay signed in, code 3A9DE2, name
Review Apple, number 8690560741, REVIEW_CODE filled at submission) and the delete line says Apple asks to confirm.

#### Scenario: notes never hold the code
- WHEN the listing file is read
- THEN it names the number 8690560741 and never the review code
