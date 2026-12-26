# whatsapp-verify

## ADDED Requirements

### Requirement: A verification that arrived in time counts for 17 minutes
The server SHALL give the proof to the holder of the id until 17 minutes after the message arrived, and SHALL hold neither the number nor the proof more than 30 minutes after it.

#### Scenario: back after 16 minutes
- **WHEN** the message arrived and the first question comes 16 minutes later
- **THEN** the answer has the proof

#### Scenario: back after 18 minutes
- **WHEN** the first question comes 18 minutes after the message arrived, and the 10-minute job did not run yet
- **THEN** the answer is "verified" with no proof, and the store holds no number

#### Scenario: nobody comes back
- **WHEN** nobody asks after the message arrived
- **THEN** the first job later than 17 minutes empties the number

#### Scenario: still works: a lost answer
- **WHEN** the first good answer does not reach the phone and the same id is asked again within 2 minutes
- **THEN** the same proof comes, with the same end time

#### Scenario: still works: a stranger with the same number
- **WHEN** another person starts a verification of the same number
- **THEN** that verification waits for its own message and gets no proof

### Requirement: The gym panel asks one more time after the end of the code
The panel SHALL ask one time when the code's 10 minutes are over, and SHALL say "This code has run out" only when no good answer comes.

#### Scenario: Forgot PIN, back late, message in time
- **WHEN** the owner sent the message in minute 9 and comes back to the panel in minute 12
- **THEN** the new PIN card opens, and "This code has run out" does not show

#### Scenario: new gym, back late, message in time
- **WHEN** the same happens in "Set up a new gym"
- **THEN** the number is verified and the set-up goes on

#### Scenario: back late, no message
- **WHEN** no message arrived and the 10 minutes are over
- **THEN** the panel asks one time, says "This code has run out", and asks no more

#### Scenario: back late with no internet
- **WHEN** the owner comes back in minute 12 with no internet, and the internet comes in minute 13
- **THEN** "This code has run out" shows within 5 seconds, and the good answer in minute 13 opens the new PIN card

#### Scenario: a new code meanwhile
- **WHEN** the owner taps "Verify with WhatsApp" for a new code and a late answer for the old code comes
- **THEN** the old answer changes nothing

#### Scenario: more than 17 minutes after the end
- **WHEN** the owner comes back 18 minutes after the end of the code
- **THEN** the panel says "This code has run out" and asks nothing

### Requirement: A question that hangs does not stop the panel
The panel SHALL end a question after 15 seconds and ask again.

#### Scenario: a weak signal
- **WHEN** a question gets no answer for 15 seconds
- **THEN** the panel asks again, does not say that there is no internet, and a good answer opens the next card

#### Scenario: still works: no internet
- **WHEN** the browser itself says that the question failed
- **THEN** the panel says that there is no internet, as before

### Requirement: The member app goes on after a lost answer
Each of the 4 places of the app that wait for WhatsApp (Find my gym, the join page, sign-in with the phone number, phone backup) SHALL go on with the next good answer when one answer is lost.

#### Scenario: the first good answer is lost
- **WHEN** the question that made the proof gets no answer in the app, and the next one brings the same proof
- **THEN** the app goes on, and "This took too long" never shows
