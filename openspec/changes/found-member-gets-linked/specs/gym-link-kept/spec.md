# gym-link-kept

## ADDED Requirements

### Requirement: How a proven number is linked (today)
After a join, the app sends the WhatsApp proof to the gym one time. The server takes a proof once, and for 20 minutes at most; the app keeps it for 15 minutes, in memory only.

#### Scenario: still works: a join with a good connection
- **WHEN** a member in the welcome join, in a switch of gym, or on the page "Verify your gym membership" verifies with WhatsApp and the gym answers
- **THEN** she is linked with one try, the app opens as today, and no repeat is kept

#### Scenario: still works: Find my gym with a good connection, and the join page of the gym she is in
- **WHEN** a member joins a gym that "Find my gym" found, or opens the join page of the gym she is in, and the gym answers
- **THEN** she is linked with one try, and the "verified" card shows one time

#### Scenario: still works: the card "your gym added you" with a good connection
- **WHEN** a member with a phone sign-in taps "Join" on the card and the gym answers
- **THEN** she is linked with one try, with no card, as today

### Requirement: A lost answer is tried again
When the gym gives no answer or an error of its own, the app tries again. It reads the membership before each repeat.

#### Scenario: the connection drops at the last step
- **WHEN** a member verified with WhatsApp and the link gets no answer, and the membership read finds nothing
- **THEN** the page says "We could not reach your gym. We will keep trying. You can also tap the button to try now."

#### Scenario: the app links her by itself
- **WHEN** this line shows, she does nothing, and the gym answers again within 15 minutes
- **THEN** the next try (after 30 seconds, then every 2 minutes, or when the internet is back) links her, and the app opens on the Workout tab with "Your {gym} membership is verified."

#### Scenario: a tap needs no second message
- **WHEN** this line shows and she taps the button within 15 minutes after the first message
- **THEN** the button shows that it works, WhatsApp does not open, and the gym is asked again

#### Scenario: the link went through and the answer was lost
- **WHEN** the first try linked her on the server and its answer never came
- **THEN** the next read finds the membership, she is let in, and the proof is not sent again

#### Scenario: she comes back to the app
- **WHEN** she leaves the app after the failure and comes back more than 30 seconds after the last try
- **THEN** the app tries at once

#### Scenario: she chose Verify later
- **WHEN** the line shows, she taps "Verify later", and a repeat links her
- **THEN** the Workout tab shows the "verified" card one time, and no page closes under her

#### Scenario: a found gym
- **WHEN** a member joined a gym that "Find my gym" found, and the link got no answer
- **THEN** the app tries again by itself; when it is linked, the card shows and MettleUp Plus opens with the end date that the search showed

#### Scenario: the added-you card
- **WHEN** a member with a phone sign-in tapped "Join" on the card and the link got no answer
- **THEN** the app tries again by itself while it is open, for up to 30 days; after the app was closed it goes on at the next opening

#### Scenario: the sign-in finishes late
- **WHEN** on a slow connection the same WhatsApp proof signs her in to her account after the line showed
- **THEN** the repeats go on, and a tap still needs no WhatsApp

#### Scenario: she closes the page on an iPhone
- **WHEN** this line shows on the join page, she swipes back, and a repeat links her
- **THEN** the "verified" card shows one time, and her next scan of the gym's QR shows "Check in now"

#### Scenario: no internet for an hour
- **WHEN** the phone has no internet for an hour after her WhatsApp message
- **THEN** the proof ends after 15 minutes, the line becomes "We could not verify your number. Please try again.", and the next tap opens WhatsApp

### Requirement: A clear answer stops the tries

#### Scenario: not on the list, first try
- **WHEN** the gym answers that the number is not on its list
- **THEN** today's page with the front desk shows, and nothing is repeated

#### Scenario: not on the list, found by a repeat
- **WHEN** the first try got no answer and a repeat hears that the number is not on the list
- **THEN** the repeats stop, the line becomes "We could not verify your number. Please try again.", and a tap within the 15 minutes shows the page with the front desk with no WhatsApp

#### Scenario: she tries another number
- **WHEN** a link is owed for one number and she verifies another number
- **THEN** the first number is not tried any more, whatever the gym answers about the second one

#### Scenario: the name does not match
- **WHEN** the gym answers that the name does not match
- **THEN** the repeats stop

#### Scenario: the proof is used up or too old
- **WHEN** the server refuses the proof, and the membership read says that she is not linked
- **THEN** the page says "We could not verify your number. Please try again.", and nothing is repeated

#### Scenario: an unknown refusal
- **WHEN** the server gives a refusal that this app does not know
- **THEN** nothing is repeated

#### Scenario: the gym removed her
- **WHEN** the gym removed this member before a repeat
- **THEN** the repeats stop and no other gym is linked

#### Scenario: still works: not on the list (ask the desk, become a member)
- **WHEN** a member on the "not on the list" page asks the desk to add her, or taps to become a member
- **THEN** both work as today with the same proof

### Requirement: The proof stays in memory
The number and the proof are never written to the phone's storage by this work.

#### Scenario: the app is closed before the repeat
- **WHEN** the app is closed after the failure and opened again
- **THEN** no proof is left, the kept work is dropped, and the Gym tab shows today's card for a number that is not verified

#### Scenario: what is on the phone
- **WHEN** a link is owed
- **THEN** the kept work holds only the way, the member's id, the gym's id and the account's id

#### Scenario: another person, another gym
- **WHEN** she signs out, another account signs in, or she joins another gym before the repeat
- **THEN** the kept work is dropped, and nothing is linked and nothing is shown

#### Scenario: still works: leave gym, erase and sign-out forget the number
- **WHEN** she leaves the gym, erases the app's data, or signs out
- **THEN** no other person gets the proof or the number, as today, and the owed link is gone; after Leave gym and an erase they are gone for her too; after a sign-out alone, the same account can use its own number for 15 minutes, only while the app stays open

#### Scenario: still works: the other kept work (Health removal, help rating, records rebuild)
- **WHEN** a Health removal, a help rating or a rebuild of records waits beside an owed link
- **THEN** each is sent by its own rule, as today

States that do not apply: paused, plan expired (the link has no plan rule); under 18 (never joins). A second phone has its own link and its own proof.
