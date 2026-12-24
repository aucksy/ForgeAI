# HQ alarms on his devices

## ADDED Requirements

### Requirement: HQ rings the MettleUp app on one phone
HQ MUST send each alarm also to the MettleUp app on the phone that he added, and MUST NOT need a browser for it.

#### Scenario: an alarm with a phone added
- WHEN a part stops and a phone is added
- THEN the email, his browsers and the MettleUp app on that phone get the alarm at the same time
- AND the text on the phone is one short sentence under the title "MettleUp HQ"

#### Scenario: no phone added
- WHEN no phone is added
- THEN the email and the browsers get the alarm as before

#### Scenario: only the phone app takes the alarm
- WHEN the email is refused and no browser takes the alert, but the phone app does
- THEN the alarm does not come again 10 minutes later
- AND the email goes out at a later check

#### Scenario: a tap on the alert
- WHEN he taps the alert on the phone
- THEN the MettleUp app opens, and no page of a gym or of the member opens by itself

#### Scenario: a guess by night on the phone
- WHEN "no WhatsApp message came" is told from 10 pm to 8 am
- THEN the phone app gets nothing, only the email goes out

### Requirement: A phone is added from his own message and his yes
HQ MUST add a phone only from a message of the member app that he picks himself, and only after he says that the test showed.

#### Scenario: the phone is added
- WHEN he sends a message in the app, picks it in HQ, and taps "Yes, it showed"
- THEN the card says that this phone gets the alerts of HQ
- AND the message is no open question any more, and its phone address is empty

#### Scenario: no message yet
- WHEN no message of the member app came in the last 10 minutes
- THEN the card says so and offers to look again

#### Scenario: a member writes at the same time
- WHEN a member's message stands in the list and he picks his own
- THEN the member's message stays an open question, and the reply still reaches that member

#### Scenario: the page is loaded again before his answer
- WHEN he loads HQ again, or taps twice, between the test and "Yes, it showed"
- THEN his message is still in the list, and nothing is lost

#### Scenario: a phone that sent no address
- WHEN the picked message has no phone address
- THEN the card says what the phone needs, and nothing is saved

#### Scenario: the test did not go out
- WHEN Google does not take the test
- THEN the card does not ask if it showed, and says to try again

#### Scenario: the test did not show
- WHEN he taps "No, nothing came"
- THEN no phone is added, and the card names the phone setting and offers the test again

### Requirement: The card says only what HQ knows
The card MUST NOT say that alerts are on when HQ does not know it.

#### Scenario: the app was deleted
- WHEN Google says that the address of the phone is dead
- THEN the card says "This phone is not reached any more" and offers to add it again
- AND no alarm is sent to it any more

#### Scenario: a browser that took nothing for a long time
- WHEN no alert was taken for this browser in the last 7 days
- THEN the card does not say "Alerts are on", and it offers "Send me a test"

#### Scenario: a test by hand
- WHEN he taps "Send me a test"
- THEN the phone app and his browsers get "This is a test." at once, the browser in his hand first
- AND the card says for each way if the alert went out, never that a device rang

#### Scenario: signed out of all devices, the phone app too
- WHEN he taps "Sign out of all devices"
- THEN the phone app gets no alarm until he adds the phone again
- AND an alarm that runs in the same minute does not bring the phone back

### Requirement: Old addresses never take the place of a live device
HQ MUST ring the next device when an address is dead.

#### Scenario: a phone that was set up again and again
- WHEN 3 old addresses of one phone are newer than the laptop's address
- THEN the next alarm still reaches the laptop, and the old addresses leave the list

#### Scenario: a browser with a new address
- WHEN a browser makes a new address in the place of one that it still holds, and HQ opens there
- THEN its old address leaves the list

### Requirement: An alert has its own short words
Each alarm MUST have a short text for the alert, with no web address, no "Tell Claude" and no "TEST:" at the front.

#### Scenario: each alarm has short words
- WHEN any alarm goes out
- THEN its alert has the title "MettleUp HQ" and a text of 120 letters at most

#### Scenario: still works: alarm emails keep their words
- WHEN any alarm goes out
- THEN the email has the subject and the text as before

#### Scenario: still works: pop-ups of that minute
- WHEN an alarm check runs in the same minute as many pop-ups of gyms
- THEN all of them go out, some a minute later, and the run stays under 50 outside calls

#### Scenario: still works: a help question and its reply
- WHEN a member sends a help question and HQ replies
- THEN the reply reaches the member's phone as before

#### Scenario: still works: sign out everywhere
- WHEN he taps "Sign out of all devices"
- THEN every sign-in ends as before

#### Scenario: still works: a gym message on the phone
- WHEN a gym sends a message to its members
- THEN it shows and opens the inbox as before

## MODIFIED Requirements

### Requirement: A device joins with one tap, and comes back by itself
HQ MUST add a browser only for a signed-in owner, MUST send it one alert when it is new, MUST save only one that the push company took, MUST keep the 6 used last and ring the 3 used last.

#### Scenario: a seventh browser
- WHEN a seventh browser joins
- THEN the one that was not used for the longest time leaves the list

### Requirement: The alert opens HQ
A tap on an alert in the browser MUST open "Needs you"; a tap on an alert of the MettleUp app opens that app.

#### Scenario: a tap in the browser
- WHEN he taps the alert of the browser
- THEN "Needs you" opens in the open HQ window, or in a new one
