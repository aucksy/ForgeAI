# gym-join-link (F480)

## ADDED Requirements

### Requirement: Every phone gets the phone way
The pages /j/CODE, /app and /c/CODE SHALL treat a phone as a phone also when its browser says that it is a computer. States that
do not apply: account states (the pages know no account).

#### Scenario: Android phone in computer mode opens the gym QR (his case F480)
- **WHEN** an Android phone whose browser asks for computer pages opens /j/CODE
- **THEN** it sees "Join {gym} on MettleUp" with the button "Join in the app", and no QR code and no App Store box

#### Scenario: the button opens the Google Play app with the gym
- **WHEN** that member has no MettleUp app and taps "Join in the app"
- **THEN** the Google Play app opens on MettleUp, and the address holds referrer gym=CODE

#### Scenario: Android phone in computer mode opens the app link
- **WHEN** it opens /app
- **THEN** it sees "Get the MettleUp app" with the Google Play button only, and the button opens the Google Play app

#### Scenario: Android phone in computer mode opens the check-in poster
- **WHEN** it opens /c/CODE
- **THEN** it sees "Check in with the MettleUp app", not the iPhone and computer words

#### Scenario: iPhone or iPad in computer mode
- **WHEN** it opens /j/CODE or /app
- **THEN** it goes to the same place as every iPhone, also when the gym server is down: TestFlight now, the App Store once it is set

#### Scenario: Android tablet, computer mode by default
- **WHEN** an Android tablet whose Chrome asks for computer pages by itself opens /j/CODE
- **THEN** it gets the phone way

### Requirement: A scanner's own view never loses the page
In an app's own view the buttons on /j/CODE and /c/CODE SHALL never replace the page with an error.

#### Scenario: a scanner that opens other apps
- **WHEN** a member without MettleUp taps "Join in the app" in a scanner's own view
- **THEN** the Google Play app opens on MettleUp with referrer gym=CODE

#### Scenario: a scanner that calls itself a computer
- **WHEN** a scanner's own view on an Android phone sends a computer name and the member taps "Join in the app"
- **THEN** it works as every other scanner's own view, and the page is not replaced by an error

#### Scenario: a scanner that blocks other apps
- **WHEN** the scanner opens nothing
- **THEN** the button says "Opening..." at once, the page stays, and after 2.5 seconds it shows the Google Play link, the install steps and the gym code

#### Scenario: the app link in a scanner's own view
- **WHEN** a person opens /app in a scanner's own view on an Android phone
- **THEN** the page "Get the MettleUp app" shows and its button opens the Google Play app

#### Scenario: a slow phone or a question on the screen
- **WHEN** the MettleUp app opens slowly, or the phone asks which app to use, also when the member answers just before the next step
- **THEN** Google Play does not open over it

#### Scenario: a page that never has the focus
- **WHEN** a member taps the button in an app that shows the page and never gives it the focus
- **THEN** every step still runs, and the help shows when nothing opened

#### Scenario: check-in with the MettleUp app in a scanner that opens only intent addresses
- **WHEN** a member with MettleUp taps the check-in button there
- **THEN** the page also tries the app's intent address, without a fallback, before it shows "Get the MettleUp app first"

#### Scenario: check-in poster in a scanner's own view
- **WHEN** a person without MettleUp taps the check-in button there
- **THEN** the page stays and shows "Get the MettleUp app first"

### Requirement: No dead end when Google Play does not help
The page /j/CODE on an Android phone SHALL offer a next step when the button did not work.

#### Scenario: Google Play did not open
- **WHEN** the page is still in front 2 seconds after the tap
- **THEN** it shows "Get it on Google Play", how to install by hand, and the help with the gym code

#### Scenario: old phone that Google Play refuses
- **WHEN** the member tapped the button, Google Play said no, and the member comes back to the page
- **THEN** the page says to ask the gym's front desk to add them as a member

#### Scenario: the member comes back to the page
- **WHEN** the member tapped the button, left the page and returns to it
- **THEN** "Get it on Google Play" shows, the "did not open" line does not show, and the gym code stays closed behind "Gym not showing in the app?"

#### Scenario: the member installs by hand
- **WHEN** the tap opened nothing, the page shows the help, and the member leaves the page and comes back
- **THEN** the install steps and the gym code are still there

#### Scenario: the gym code steps match the app
- **WHEN** the gym code is open
- **THEN** the steps name what the app has: "Gym", "Type a gym code", "Next"

#### Scenario: no Google Play and no gym server
- **WHEN** the gym server does not answer and the tap opens nothing
- **THEN** the help shows with the gym code from the address

#### Scenario: no gym code before a tap
- **WHEN** the page opens and nobody tapped anything
- **THEN** the gym code is not on the page

### Requirement: One list of phones for every gym link
deploy/panel/phoneVisitors.mjs SHALL hold every kind of visitor and its answer for each gym link.

#### Scenario: a visitor with no answer
- **WHEN** a kind of phone or a link is added with no answer
- **THEN** appLink.test.mjs fails and names it

#### Scenario: a phone that gets the computer page
- **WHEN** any visitor with `phone: true` gets the computer page
- **THEN** appLink.test.mjs fails and names it

### Requirement: Neighbours stay the same
Nothing else on these pages SHALL change.

#### Scenario: still works: gym QR page on a computer
- **WHEN** a computer, a laptop with a touch screen or a Chromebook opens /j/CODE
- **THEN** it sees the QR code and both stores

#### Scenario: still works: Android Chrome gym link goes to Google Play
- **WHEN** Android Chrome in normal mode opens /j/CODE
- **THEN** it gets one 302 to Google Play with the gym code

#### Scenario: still works: wrong gym link
- **WHEN** an Android phone or a computer opens a code that is no gym (an iPhone goes to its app page first, as today)
- **THEN** it sees "Link not found"

#### Scenario: still works: gym server down
- **WHEN** the gym server does not answer
- **THEN** an Android phone, also in computer mode, sees "Try again" and the button still works

#### Scenario: still works: app page on a computer
- **WHEN** a computer opens /app
- **THEN** it sees the QR code and both stores

#### Scenario: still works: app page on an iPhone
- **WHEN** no iPhone address is set and an iPhone opens /app
- **THEN** it sees "iPhone app coming soon"

#### Scenario: still works: check-in page on an iPhone
- **WHEN** an iPhone opens /c/CODE
- **THEN** it sees "Check in at the front desk", as today

#### Scenario: still works: check-in poster on Android, older ForgeAI app too
- **WHEN** Android Chrome opens /c/CODE
- **THEN** the button opens MettleUp, then the older ForgeAI app, then the "Get the MettleUp app first" state

#### Scenario: still works: language switch
- **WHEN** a member taps "Hinglish"
- **THEN** all words, also the new ones, are in Hinglish, and the choice is kept

#### Scenario: still works: online join page link
- **WHEN** the gym takes members online
- **THEN** "Become a member" is on the page and opens /m/CODE

#### Scenario: still works: panel news and help page
- **WHEN** an owner opens What's new or the poster help
- **THEN** the older entries are unchanged and the new line is there
