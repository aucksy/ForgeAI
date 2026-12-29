## ADDED Requirements

### Requirement: The website's "Get the app" opens a page on every device
The address /get-app SHALL show one page to an Android phone, an iPhone, a computer and a link preview, and SHALL NOT send anybody to a store or to TestFlight without a tap.

#### Scenario: Android phone
- **WHEN** a person taps "Get the app" on the member website on an Android phone
- **THEN** the page shows the Google Play button first and "iPhone: coming soon" under it, and a tap opens the Google Play app

#### Scenario: iPhone, also one that asks for the computer page
- **WHEN** a person opens the page on an iPhone while no App Store address is set
- **THEN** the page says "iPhone app coming soon" first, then what the person can do now, then Google Play, and the page has no TestFlight link

#### Scenario: Computer
- **WHEN** a person opens the page on a computer
- **THEN** Google Play and "iPhone: coming soon" stand first, and the QR code under them opens the same page on the phone

#### Scenario: The iPhone app is out
- **WHEN** the App Store address is set
- **THEN** an iPhone and a computer see the App Store button in place of "coming soon"

### Requirement: A campaign code reaches Google Play
A campaign code in the address SHALL go with the visitor to Google Play, and nothing else of the address SHALL.

#### Scenario: From a reel over the website
- **WHEN** a person opens mettleup.fit with utm_source=instagram and utm_campaign=reel1 and taps "Get the app", then Google Play
- **THEN** the Google Play address has the referrer utm_source=instagram&utm_campaign=reel1

#### Scenario: Straight link with a code
- **WHEN** an Android phone opens /app with a campaign code
- **THEN** it goes straight to Google Play with the code

#### Scenario: A strange code
- **WHEN** the address holds other fields, or a code with other signs than letters, digits, dot, line and underline
- **THEN** they are left out, and the page works as without them

### Requirement: The lines about MettleUp Plus wait for the offer
The page SHALL show the line about the first 200 members only while the offer runs, and the line about the iPhone's own 200 places only when these places exist.

#### Scenario: Offer off
- **WHEN** both switches are false
- **THEN** no visitor sees a word about MettleUp Plus

### Requirement: Links from a gym keep the straight way
The gym links and /app SHALL work as before.

#### Scenario: The gym's WhatsApp message
- **WHEN** a member taps /app in the message of the gym
- **THEN** an Android phone goes straight to Google Play, and an iPhone goes to TestFlight, with no page between
