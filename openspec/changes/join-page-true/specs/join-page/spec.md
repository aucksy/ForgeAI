# join-page

## ADDED Requirements

### Requirement: The join page says what is true about the WhatsApp verification
The join page SHALL count a good verification also when its answer is slow or gets lost once, SHALL show the green tick only while the verification can be used, and SHALL give the true wait after too many tries.

#### Scenario: the good answer is slow
- **WHEN** the person sent the WhatsApp message and the good answer takes 4 seconds
- **THEN** the page shows the green tick, and never "Time ran out"

#### Scenario: the good answer gets lost
- **WHEN** the first good answer does not reach the phone and the page asks again within 2 minutes
- **THEN** the page gets the same proof and shows the green tick

#### Scenario: an answer never comes
- **WHEN** a question gets no answer
- **THEN** the page asks again by itself 2.5 seconds later, and that answer counts

#### Scenario: two questions at the same moment
- **WHEN** the same verification is asked for two times at once
- **THEN** both get one and the same proof

#### Scenario: a stranger with the same number
- **WHEN** another person starts a verification of the same number within these 2 minutes
- **THEN** that verification waits for its own message, and no proof comes to it

#### Scenario: more than 2 minutes later
- **WHEN** the same verification is asked for more than 2 minutes after its proof was given
- **THEN** no proof comes, and our store holds neither the number nor the proof

#### Scenario: back from WhatsApp after the 10 minutes
- **WHEN** the message arrived in time and the person comes back to the page after the code's 10 minutes
- **THEN** the page asks one more time and shows the green tick, also when the phone loaded the page new, up to 5 minutes after the end of the code

#### Scenario: nobody comes back
- **WHEN** a number was verified and nobody opens the page again
- **THEN** our store does not hold the number any more 30 minutes later

#### Scenario: WhatsApp is in front
- **WHEN** the page is hidden
- **THEN** it asks nothing, and it asks at once when it is back

#### Scenario: too many tries for one number
- **WHEN** a person asks for a 4th verification of one number from one network within an hour
- **THEN** the page says "Too many tries for this number. Wait an hour and try again. If that does not work, join at the gym desk.", in Hindi with the same meaning

#### Scenario: the verification has ended
- **WHEN** the verification is too old and the person taps Next on step 1, or goes Back to step 1
- **THEN** the tick is gone and "Verify with WhatsApp" is there, Next says "Please verify your number with WhatsApp again.", and a new verification lets them go on

### Requirement: A gym with nothing to pick says so at the start
The join page SHALL send the person to the gym desk before they type anything when the gym has no plan and no free trial.

#### Scenario: no plan and no free trial
- **WHEN** a person opens the page of such a gym
- **THEN** they see "... is not taking sign-ups online right now" and "Please join at the gym desk.", and no form

#### Scenario: the link preview of such a gym
- **WHEN** the link is shared on WhatsApp
- **THEN** its line says that the gym is not taking sign-ups online right now

#### Scenario: only a free trial
- **WHEN** the gym has a free trial and no plan
- **THEN** the form is there

### Requirement: The neighbours of the join page stay as they were
The repair SHALL change nothing for the other ways to join and to verify.

#### Scenario: still works: the 3 steps
- **WHEN** a person joins with good internet, on a phone or a computer, in English or Hindi
- **THEN** all is as before, and one form is sent

#### Scenario: still works: pay online, free trial, photo, many plans
- **WHEN** a person uses one of these on the join page
- **THEN** it is as before

#### Scenario: still works: number verified in the member app
- **WHEN** a person comes from the MettleUp app
- **THEN** the number stands there locked, with no WhatsApp step

#### Scenario: still works: message from the wrong number, a message with no code
- **WHEN** the WhatsApp message comes from another number or without the code
- **THEN** the page says so and goes on waiting

#### Scenario: still works: paused gym, wrong code, already a member, already sent
- **WHEN** a person opens the page in one of these states
- **THEN** it shows the same card as before

#### Scenario: still works: Forgot PIN, new gym, member app
- **WHEN** a person verifies there
- **THEN** it works as before
