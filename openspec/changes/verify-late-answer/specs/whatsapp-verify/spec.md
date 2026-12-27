# whatsapp-verify

## ADDED Requirements

### Requirement: A verification that arrived in time counts for 17 minutes
The server SHALL give the first proof to the holder of the id until 17 minutes after the message arrived (10 minutes for a new PIN), and the same proof again for 2 minutes after that. With the 10-minute job on time it SHALL hold neither the number nor the proof more than 30 minutes after the message arrived.

#### Scenario: back after 16 minutes
- **WHEN** the message arrived and the first question comes 16 minutes later
- **THEN** the answer has the proof

#### Scenario: back after 18 minutes
- **WHEN** the first question comes 18 minutes after the message arrived, and the 10-minute job did not run yet
- **THEN** the answer is "verified" with no proof, and the store holds no number

#### Scenario: a new PIN, back after 11 minutes
- **WHEN** the message for a new PIN arrived and the first question comes 11 minutes later
- **THEN** the answer is "verified" with no proof, and the store holds no number

#### Scenario: the 10-minute job did not run
- **WHEN** a box is older than 17 minutes and any person starts a verification
- **THEN** that start empties the old box, and the start itself works as always

#### Scenario: the clean-up stands still
- **WHEN** a number is still in the store 60 minutes after its message arrived, on two nights
- **THEN** HQ says under "Needs you" that the clean-up of the codes does not work

#### Scenario: nobody comes back
- **WHEN** nobody asks after the message arrived
- **THEN** the first job later than 17 minutes empties the number

#### Scenario: still works: a lost answer
- **WHEN** the first good answer does not reach the phone and the same id is asked again within 2 minutes
- **THEN** the same proof comes, with the same end time

#### Scenario: still works: a stranger with the same number
- **WHEN** another person starts a verification of the same number
- **THEN** that verification waits for its own message and gets no proof

### Requirement: The gym panel and the join page ask again after the end of the code
The page SHALL ask when the code's 10 minutes are over. After a real answer it SHALL stop. With no answer it SHALL ask again for 2 minutes, and after each return to the page. It SHALL say "This code has run out" (join page: "Time ran out") when 5 seconds pass after the first late question with no real answer.

#### Scenario: Forgot PIN, back late, message in time
- **WHEN** the owner sent the message in minute 9 and comes back to the panel in minute 12
- **THEN** the new PIN card opens, and "This code has run out" does not show

#### Scenario: new gym, back late, message in time
- **WHEN** the same happens in "Set up a new gym"
- **THEN** the number is verified and the set-up goes on

#### Scenario: a question on the way at the end of the code
- **WHEN** a question leaves in the last second of the 10 minutes and "waiting" comes back after them
- **THEN** the page asks again, and the card never stands at 0:00 with no question on the way

#### Scenario: the good late answer is lost
- **WHEN** the first late question gets no answer, and the next one, 5 seconds later or after a return to the page, brings the proof
- **THEN** the person goes on

#### Scenario: a new code after the old one ran out
- **WHEN** the owner starts again and the new code is there
- **THEN** the card shows the new code at once, and "This code has run out" is gone before the first answer

#### Scenario: away for more than 2 minutes in the late time
- **WHEN** the first late question never reached the server, and the person comes back to the page 3 minutes later, still in the 17 minutes
- **THEN** the page asks at once, and a good answer lets the person go on
- **LIMIT** when the server did answer and only its answer was lost, the proof is gone after 2 minutes: the page says that the code has run out, and the person starts again

#### Scenario: a tap on the button while the late question runs
- **WHEN** "This code has run out" shows, the owner taps "Verify with WhatsApp", and the old good answer comes before the new code
- **THEN** the next card opens with its button to save (join page: the green tick, with no error under it), and the new code changes nothing

#### Scenario: the same tap with no internet
- **WHEN** the new start fails
- **THEN** the card with "Verify with WhatsApp" stays with the reason, and a good answer for the old code still opens the next card

#### Scenario: a start that is not wanted any more
- **WHEN** a new start hangs on a phone, the owner taps "Use a different number", and then the start answers
- **THEN** WhatsApp does not open, and the screen does not change

#### Scenario: join page, another number while a start hangs
- **WHEN** a new start hangs, the person types another number, and then the start answers
- **THEN** the page shows no code and no error for the old number, and the next tap verifies the new number

#### Scenario: join page, a new code after "Time ran out"
- **WHEN** "Time ran out" shows while a new start is on its way, and the start succeeds
- **THEN** the new code shows, and the red line is gone at once

#### Scenario: back late, no message
- **WHEN** no message arrived and the 10 minutes are over
- **THEN** the panel asks one time, says "This code has run out", and asks no more

#### Scenario: back late with no internet
- **WHEN** the owner comes back in minute 12 with no internet, and the internet comes in minute 13
- **THEN** "This code has run out" shows within 5 seconds, and the good answer in minute 13 opens the new PIN card

#### Scenario: a new code meanwhile
- **WHEN** the new code is on the card and a late answer for the old code comes
- **THEN** the old answer changes nothing

#### Scenario: too late
- **WHEN** a new gym's owner comes back 18 minutes after the end of the code, or an owner who forgot the PIN 11 minutes after it
- **THEN** the panel says "This code has run out" and asks nothing

### Requirement: A question that hangs does not stop the panel
The panel SHALL end a question after 15 seconds and ask again.

#### Scenario: a weak signal
- **WHEN** a question gets no answer for 15 seconds
- **THEN** the panel asks again, does not say that there is no internet, and a good answer opens the next card

#### Scenario: still works: no internet
- **WHEN** the browser itself says that the question failed
- **THEN** the panel says that there is no internet, as before
