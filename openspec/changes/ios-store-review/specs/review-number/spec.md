# Review number (panel Worker, member app)

## ADDED Requirements

### Requirement: Verify with WhatsApp (today)
Every app verify starts a row for a 10-digit number (purpose 'member'), the member sends "MettleUp code <6 digits>"
from that number to MettleUp's WhatsApp number, and the app's 3-second poll gets a 15-minute proof. The limits of each number and
address stay as they are.
A new start leaves the waiting one alive. A proof with no gym found serves the next join for 15 minutes.

#### Scenario: still works: a normal number
- WHEN a member types her own number at any verify step
- THEN the start answer has no `review` field, WhatsApp opens by itself as today, the page stays until the app has left and then the waiting card shows, and the limits of the number apply

#### Scenario: still works: the panel's Forgot PIN, new-gym check and the join web page
- WHEN purposes 'pin', 'signup' or 'join' start, also with the review number
- THEN they behave as today (no review mode), and their rows can never be verified with the review code (NOT_REVIEW)

### Requirement: The review number verifies with a fixed review code, only for a signed-in member at the demo gym
When the typed number is MettleUp's own WhatsApp business number (8690560741), the purpose is 'member' and the secret
REVIEW_PHONE_CODE and the setting REVIEW_WRONG_PER_DAY exist, the start answer says `review: true`. The app shows a code box only to a signed-in member
joining or verifying at the demo gym (<demo gym code>) or using Find my gym. The right code verifies the number like a WhatsApp
message. Every use is logged; too many wrong codes in a day pause the review code. A code is compared only after it
is counted.

#### Scenario: reviewer joins the demo gym (iPhone and Android)
- WHEN a reviewer signed in with their own Apple ID (or Google) joins with code <demo gym code>, types first name Review, last name Apple and number 8690560741
- THEN the verify card shows "This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.", a "6-digit review code" box, "Verify" and "Start again"; WhatsApp does not open, and once the server has answered no "Opening WhatsApp…" and no words about a WhatsApp message show
- AND after the right code and "Verify" the card says "Verifying your number…" and finishes within one poll (3 s); the join links the list member "Review Apple" of Crispy Curves
- AND the app opens the Workout tab with "Your Crispy Curves membership is verified."; the Gym tab then shows the gym and its plan (a start from the card on the Gym tab ends on the Gym tab)

#### Scenario: the reviewer leaves the app to read the code
- WHEN the reviewer goes to another app and comes back, also after more than 20 seconds
- THEN the same card with the code box shows, never "We have not got your message yet"

#### Scenario: the phone closed the app while the code box was open
- WHEN the join page's check was running and the app was closed and opens again within the check's time
- THEN the card with the code box comes back, and WhatsApp does not open

#### Scenario: a second reviewer on another account, the same hour
- WHEN a second reviewer account starts the review number while the first one's row is still waiting
- THEN both rows stay live, both verify with the code, and neither sees "This number is on another account"

#### Scenario: wrong code
- WHEN the code is wrong
- THEN 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.' shows; after too many wrong codes on one row the card shows 'This review attempt has ended. Tap "Start again" and enter the code once more.'

#### Scenario: guessing is stopped
- WHEN the wrong review codes of a day reach the limit
- THEN every review code, also the right one, is refused until the count falls, and the card shows "Review codes are paused for today. Write to us at contact@mettleup.fit."

#### Scenario: many guesses at the same moment
- WHEN many wrong review codes arrive at the same moment
- THEN never more are compared with the code than the limit of the day, and the others are refused

#### Scenario: the log cannot be written
- WHEN the database gives an error while a review code is counted
- THEN the code is refused without a comparison, also when it is right, and the card shows "That did not work. Try again."

#### Scenario: the proof never serves another gym
- WHEN the review number was verified in Find my gym, no gym was found, and another gym's code is typed next
- THEN the app keeps no proof, starts a new check, and shows the demo-gym-only line

#### Scenario: the WhatsApp alarm is not fooled
- WHEN reviewers start checks, or verify with the code
- THEN HQ's WhatsApp alarm does not count them as people who wait, or as a message that arrived

#### Scenario: review code switched off
- WHEN REVIEW_PHONE_CODE or REVIEW_WRONG_PER_DAY is not set, or cannot be read
- THEN the review number behaves like any number (WhatsApp step), and a code sent to the review route answers OFF ("We turned off the review code. Write to us at contact@mettleup.fit.")

#### Scenario: review number at another gym
- WHEN a signed-in member types the review number while joining or verifying at a gym other than <demo gym code>
- THEN the card shows "You can use the app review phone number only at the demo gym. Enter your own mobile number." with no code box

#### Scenario: review number at phone sign-in
- WHEN anyone, signed in or not, types the review number on a phone sign-in screen (Settings "Continue with your phone number", or the welcome's phone page)
- THEN the same demo-gym-only line shows, with no code box, and no phone account is made

#### Scenario: review number while signed out
- WHEN a signed-out person reaches a gym's verify card or Find my gym with the review number
- THEN "Sign in with Apple or Google first. Then join the demo gym." shows, with no code box, and the proof never signs anyone in

#### Scenario: review code sent for another row
- WHEN the review route gets the id of a row started for another number, or for purpose 'pin', 'signup' or 'join'
- THEN it answers NOT_REVIEW and that row stays as it was

#### Scenario: every use is logged
- WHEN a review start or a review code answer happens
- THEN one row is added to D1 review_number_uses (time, what, ok, coded network address), never the code; rows older than 1 year are deleted by the daily cron

#### Scenario: offline at Verify
- WHEN the reviewer taps Verify with no internet
- THEN "No internet. Connect and try again." shows and the box keeps the typed code

States that do not apply: paused, plan expired, request pending (the review list member has a 10-year plan); under 18
(the reviewer ticked 18+ at sign-in); second phone (each reviewer has their own account and row).

### Requirement: The review notes match the build
docs/ios/APP-STORE-LISTING.md section 2 item 4 of the notes says the exact steps (stay signed in, "Type a gym code" when "Find your gym" shows, code <demo gym code>, name
Review Apple, number 8690560741, REVIEW_CODE filled at submission) and the delete line says Apple asks to confirm.

#### Scenario: notes never hold the code
- WHEN the listing file is read
- THEN it names the number 8690560741 and never the review code
