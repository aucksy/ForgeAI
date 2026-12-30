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
The page SHALL show the card about the first 200 members only while HQ says that the offer runs and 10 or more places are left, and the card about the iPhone's own 200 places only when these places exist. HQ SHALL answer only yes or no.

#### Scenario: Offer off
- **WHEN** the offer is off in HQ
- **THEN** no visitor sees a word about MettleUp Plus

#### Scenario: The owner starts or stops the offer
- **WHEN** the owner taps the switch in HQ, or fewer than 10 places are left
- **THEN** the card comes or goes within 10 minutes, without a deploy

#### Scenario: HQ does not answer
- **WHEN** HQ is down, slow (1.5 seconds) or older than this change
- **THEN** the page opens without the card

### Requirement: Help about the new app waits for the new app
The help SHALL have the two articles about check-in by location only from the day that app 0.89.0 is on Google Play for everyone. HQ SHALL say so with one yes or no: yes from the moment that the owner starts "Plus for life", also after the offer stops. No deploy is needed for it.

#### Scenario: Before the new app is out
- **WHEN** a member or an owner asks the help about check-in by location, the offer never ran and no gift was given
- **THEN** the answer does not use the two articles

#### Scenario: The owner starts the offer
- **WHEN** the owner taps "Start the offer" in HQ
- **THEN** the help uses the two articles within 10 minutes, without a deploy, and still does after the offer stops

#### Scenario: HQ does not answer the help
- **WHEN** HQ is down, slow (1.5 seconds) or older than this change
- **THEN** the help answers as before, without the two articles

### Requirement: A picture shows what the app is
The page SHALL show one real picture of a workout in the app, and the picture SHALL NOT push the Google Play button off the first screen.

#### Scenario: Phone and computer
- **WHEN** the page opens on a phone, or on a computer
- **THEN** the picture is under the buttons on the phone, and next to them on the computer

### Requirement: Links from a gym keep the straight way
The gym links and /app SHALL work as before.

#### Scenario: The gym's WhatsApp message
- **WHEN** a member taps /app in the message of the gym
- **THEN** an Android phone goes straight to Google Play, and an iPhone goes to TestFlight, with no page between
