# whatsapp-check

## ADDED Requirements

### Requirement: The card names the case and offers both ways
When the WhatsApp message of a number check comes from another number, the waiting card SHALL say so, SHALL show the number that the member typed, and SHALL offer to send the message again or to use another number.

#### Scenario: Message from the other WhatsApp
- **WHEN** a member types one number, and the first message comes from another number
- **THEN** within 3 seconds after the app knows it the card says "Your message came from another number", shows the number in the app, and has "Open WhatsApp again" and "Use another number"

#### Scenario: Use another number
- **WHEN** the member taps "Use another number", also on a first join by the gym's QR code
- **THEN** the number box is back, empty, with the cursor in it, and "Verify with WhatsApp" starts a new check with the number that is typed now

#### Scenario: Sends it again from the right number
- **WHEN** the member taps "Open WhatsApp again" and sends the message from the right number
- **THEN** the app says "Verifying your number…" after coming back, not that the message came from another number, and the number is verified with the same code

#### Scenario: Sends it again from the wrong number
- **WHEN** the second message comes from the other number too
- **THEN** the card is back 20 seconds after coming back, with the title "There is still no message from your number"

#### Scenario: The wrong WhatsApp opens
- **WHEN** the phone has two WhatsApp apps and opens the wrong one
- **THEN** the card tells her to hold the message to copy it and to send it to MettleUp, and shows "Send to" and "Message" on two lines; each can be copied without its label

#### Scenario: Right number, no code
- **WHEN** after a wrong message a message with no code comes from the right number
- **THEN** the app says "The message arrived without its code. Send it again without changing it."

#### Scenario: The number of an account
- **WHEN** the case happens in the welcome sign-in or in the phone backup of Settings
- **THEN** the card says to use the number of the MettleUp account

#### Scenario: Five wrong messages
- **WHEN** 5 messages came from other numbers
- **THEN** the card says "Too many messages came from other numbers. Tap Start again." and has "Start again"

#### Scenario: Each of the four places
- **WHEN** the case happens on the welcome, on find my gym, on "Verify your gym membership" or in the phone backup of Settings
- **THEN** the same card shows

### Requirement: The other number stays private
The app and the web page SHALL NOT show any part of the number that a wrong message came from.

#### Scenario: The card and the web page
- **WHEN** the message came from another number
- **THEN** neither the card nor the web page shows any part of that other number

### Requirement: The web page offers both ways
The web join page SHALL say both ways out when the message came from another number.

#### Scenario: Web join
- **WHEN** the message of a web join came from another number
- **THEN** the page says to send it from the typed number, or to change the number above and verify again

### Requirement: Every other answer of the check stays
The change SHALL NOT alter the check for a message from the right number, a check that ended, or a message with no code.

#### Scenario: still works: a normal check
- **WHEN** a member sends the message from the typed number
- **THEN** each of the four places goes on as before

#### Scenario: still works: the other lines
- **WHEN** the time ran out, or the message had no code
- **THEN** the card shows the present line and "Start again"

#### Scenario: still works: a closed app during a normal check
- **WHEN** the member closes the app during a check with no wrong message, and opens it again in time
- **THEN** the check goes on as before

#### Scenario: still works: Start again keeps the typed number
- **WHEN** the member taps "Start again"
- **THEN** the box is back with the typed number in it

#### Scenario: still works: web join with the right number
- **WHEN** a web joiner sends the message from the typed number
- **THEN** the page goes on as before
