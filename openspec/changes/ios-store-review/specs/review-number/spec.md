# Review number (panel Worker, member app)

## ADDED Requirements

### Requirement: Verify with WhatsApp (today)
Every app verify starts a check for a 10-digit number (purpose 'member'), the member sends "MettleUp code <6 digits>"
from that number to MettleUp's WhatsApp number, and the app's 3-second poll gets a 15-minute proof. Limits: per number
1 a minute, 3 an hour, 5 a day; per network address 10 an hour.

#### Scenario: still works: a normal number
- WHEN a member types her own number at any verify step
- THEN the start answer has no `review` field, the WhatsApp step shows as today (after 1a: WhatsApp opens by itself), and the per-number limits apply

#### Scenario: still works: the panel's Forgot PIN, new-gym check and the join web page
- WHEN purposes 'pin', 'signup' or 'join' start a check, also with the review number
- THEN they behave as today (no review mode)

### Requirement: The review number verifies with a fixed review code
When the typed number is MettleUp's own WhatsApp business number (8690560741), the purpose is 'member' and the secret
REVIEW_PHONE_CODE exists, the start answer says `review: true` and the app shows a code box instead of WhatsApp. The
right code verifies the number exactly like a WhatsApp message. Every use is logged. Nothing else accepts a fixed code.

#### Scenario: reviewer joins the demo gym (iPhone and Android)
- WHEN a reviewer signed in with their own Apple ID (or Google) joins with code 3A9DE2, types first name Review, last name Apple and number 8690560741
- THEN the verify step shows "This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.", a "6-digit review code" box and "Verify", and WhatsApp does not open
- AND after the right code and "Verify" the step finishes within one poll (3 s), the join links the list member "Review Apple" of Crispy Curves, and the Gym tab shows the gym and its plan

#### Scenario: a second reviewer on another account
- WHEN a second reviewer account does the same, the same day
- THEN it verifies and links the same way (no per-number limit, no "This number is on another account")

#### Scenario: wrong code
- WHEN the code is wrong
- THEN "That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again." shows; after 5 wrong codes the check ends with the screen's existing "too many tries" words and a new start works

#### Scenario: review code switched off
- WHEN REVIEW_PHONE_CODE is not set
- THEN the review number behaves like any number (WhatsApp step), and a code sent to the review route gets "We turned off the review code. Write to us at contact@mettleup.fit."

#### Scenario: review number at phone sign-in
- WHEN anyone types the review number on a phone sign-in screen (Settings "Continue with your phone number", or the QA phone start)
- THEN "You cannot sign in with the app review phone number. Enter your own mobile number to sign in." shows, with no code box, and no phone account is made

#### Scenario: review code sent for a normal number's check
- WHEN the review route gets the id of a check started for any other number
- THEN it answers NOT_REVIEW and the check stays waiting

#### Scenario: every use is logged
- WHEN a review start or a review code answer happens
- THEN one row is added to D1 review_number_uses (time, what, ok, coded network address), never the code; rows older than 1 year are deleted by the daily cron

#### Scenario: offline at Verify
- WHEN the reviewer taps Verify with no internet
- THEN the screen's existing offline words show and the box keeps the typed code

States that do not apply: paused, plan expired, request pending (the review list member has a 10-year plan); under 18
(the reviewer ticked 18+ at sign-in).

### Requirement: The review notes match the build
docs/ios/APP-STORE-LISTING.md section 2 removes item 3 from the blockers list once this change is archived, and item 4
of the notes says the exact steps (code 3A9DE2, name Review Apple, number 8690560741, REVIEW_CODE filled at submission).

#### Scenario: notes never hold the code
- WHEN the listing file is read
- THEN it names REVIEW_NUMBER's value 8690560741 and never the review code
