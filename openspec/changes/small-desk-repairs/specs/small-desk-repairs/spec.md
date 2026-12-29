## ADDED Requirements

### Requirement: A fault says that it is a fault
The panel SHALL NOT say that a part is switched off, or that there is no internet, when the server answered with a fault.

#### Scenario: S1 Payments cannot be read
- **WHEN** the owner opens Settings, Payments and the server answers with a fault
- **THEN** the page says "Could not read your online payments just now" with "Try again", a tap reads it again, and nothing on the page says "not switched on yet"

#### Scenario: S2 payments are off
- **WHEN** the server says that payments are not on
- **THEN** the page says "not switched on yet", with no "Try again"

#### Scenario: S3 a payment link fails
- **WHEN** the server refuses a payment link
- **THEN** the desk reads "Could not make the payment link. Try again.", never "No internet"
- **AND WHEN** the payment company refuses it
- **THEN** both buttons stay, for the UPI QR or a new try

### Requirement: The card number finds the member
The search SHALL find a member by the whole number on the member card.

#### Scenario: S4 the desk types the card number
- **WHEN** the desk types "4821 0937" or "48210937" in the search
- **THEN** that member shows; another number of 8 digits does not bring this member

### Requirement: HQ says when a plan starts
HQ SHALL say, before a payment is confirmed, that Starter starts only after the Pro time or the free trial that still runs.

#### Scenario: S8 Starter bought during Pro
- **WHEN** a gym with Pro paid until 20 November pays for Starter
- **THEN** the question says that Pro stays until the time already paid for ends, then Starter starts

### Requirement: HQ keeps typed text
HQ SHALL keep what is typed on a page when the sign-in has ended.

#### Scenario: S5 the look of every minute
- **WHEN** the sign-in ends while a message is typed
- **THEN** the page and the text stay, and the top of the page says that the sign-in has ended

#### Scenario: S6 a save after that
- **WHEN** "Send to every gym" is tapped
- **THEN** a line says that the sign-in has ended, with a button to the sign-in page in a new tab, and the text stays

#### Scenario: S7 a page is opened after that
- **WHEN** another HQ page is opened
- **THEN** the sign-in page opens, as before
