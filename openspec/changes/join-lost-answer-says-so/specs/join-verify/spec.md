# join-verify

The rule for a sent request with no answer is in join-answers (change join-one-journey). This area holds only the step after the WhatsApp verification.

## ADDED Requirements

### Requirement: After the verification the app reads the gym's list (today)
The app SHALL ask the gym with the verified number, and SHALL join her when the number is on the list. The way she came (QR, link, code or name search) and an earlier gym make no difference.

#### Scenario: the number is not on the list (today)
- **WHEN** the gym answers that the number is not on its list
- **THEN** the card "Your number is not on the list" shows the buttons that this gym has

### Requirement: A lost list answer has a reason and a way on
The app SHALL say why the card "Your number is not on the list" has no answer from the gym, and SHALL ask again with the same verified number.

#### Scenario: the server is slow
- **WHEN** her number is not on the list and the next answer does not come in time
- **THEN** the card says "The gym did not answer. Wait a moment, then tap “Try again”." and shows "Try again"

#### Scenario: the phone is offline
- **WHEN** her number is not on the list and the phone then reaches no server
- **THEN** the card says "You are offline. Tap “Try again” when you are back online." and shows "Try again"

#### Scenario: the answer comes after "Try again"
- **WHEN** she taps "Try again" and the gym answers
- **THEN** "Ask the desk to add me" shows, and "Become a member" when the gym has it, with no second WhatsApp

#### Scenario: "Try again" sends no desk request
- **WHEN** she taps "Try again" on this card
- **THEN** the gym gets no request

#### Scenario: two fast taps
- **WHEN** she taps "Try again" two times fast
- **THEN** the app asks one time

#### Scenario: the gym removed this join
- **WHEN** her join is gone at the gym and the app asks for the list
- **THEN** the "no longer joined" card shows with "Join again"

#### Scenario: the answer comes after she left
- **WHEN** she taps "Change" or leaves the gym while the answer is on its way
- **THEN** the late answer changes nothing on the screen, and the verified number is not kept

#### Scenario: the desk added her meanwhile
- **WHEN** she taps "Try again" and her number is on the list now
- **THEN** she is in the gym

#### Scenario: no answer again
- **WHEN** she taps "Try again" and the answer gets lost again
- **THEN** the card stays, with the reason of now

#### Scenario: her verified number is too old
- **WHEN** she taps "Try again" more than 15 minutes after the verification
- **THEN** the card says "Your number verification has expired. Verify your number again to send your request." and shows "Verify your number again"

#### Scenario: Under 18
- **WHEN** a member under 18 is on this card and the answer comes after "Try again"
- **THEN** the desk's button shows, and never "Become a member" or "Ask the desk to add me"

#### Scenario: The kept number goes away
- **WHEN** she taps "Change" or "Skip for now", leaves the gym, signs out or erases the phone
- **THEN** the verified number is not used again

### Requirement: A lost good answer costs no second WhatsApp
The app SHALL ask again after a lost answer, and SHALL count the 15 minutes of a verified number from the first lost answer.

#### Scenario: Find my gym
- **WHEN** the first good answer gets lost and the second one comes
- **THEN** her gym shows, with one WhatsApp

#### Scenario: verify your gym membership
- **WHEN** the first good answer gets lost and the second one comes
- **THEN** her membership is verified, with one WhatsApp

#### Scenario: phone number page
- **WHEN** the first good answer gets lost and the second one comes
- **THEN** she is signed in, with one WhatsApp

#### Scenario: phone backup in Settings
- **WHEN** the first good answer gets lost and the second one comes
- **THEN** the backup with her number is on, with one WhatsApp

#### Scenario: the time counts from the lost answer
- **WHEN** the good answer came 90 seconds after a lost one
- **THEN** the app holds the number as 90 seconds old

### Requirement: The neighbours stay as today
The app SHALL keep the other ways of the join as they are (today).

#### Scenario: still works: join with a number on the list
- **WHEN** her number is on the list
- **THEN** she is in the gym, and this card never shows

#### Scenario: still works: Welcome back, verify from the Gym tab and number taken
- **WHEN** she verifies on "Welcome back" or from the Gym tab, or her number belongs to another account
- **THEN** each page shows the same words and buttons as before

#### Scenario: still works: desk request that failed
- **WHEN** her own "Ask the desk to add me" got no answer and she taps "Try again"
- **THEN** the request goes again, one time

#### Scenario: still works: request that waits, form that was sent, app back to the front
- **WHEN** she comes back to the app after a sent request or a sent form
- **THEN** the card shows "Request sent to …", as before

#### Scenario: still works: Find my gym, no gym found
- **WHEN** the request to the desk gets no answer there
- **THEN** it says "We could not send your request. Please try again."

#### Scenario: still works: Become a member
- **WHEN** she taps "Become a member" less than 15 minutes after the verification
- **THEN** the join page opens with her number
