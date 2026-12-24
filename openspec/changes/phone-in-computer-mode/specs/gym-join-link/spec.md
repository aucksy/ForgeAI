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

#### Scenario: "Desktop site" is big enough to read
- WHEN a phone draws the gym link, the app page or the check-in page for a wide screen ("Desktop site")
- THEN the words and the button are as big as on the phone, and the button is on the screen without scrolling

### Requirement: A scanner's own view never loses the page
In an app's own view the buttons on /j/CODE and /c/CODE SHALL never replace the page with an error. The one exception is a
scanner that loads every address, also one inside a hidden frame, as its own page (design.md, Known limits).

#### Scenario: a scanner that opens other apps
- **WHEN** a member without MettleUp taps "Join in the app" in a scanner's own view
- **THEN** the Google Play app opens on MettleUp with referrer gym=CODE

#### Scenario: a scanner that calls itself a computer
- **WHEN** a scanner's own view on an Android phone sends a computer name and the member taps "Join in the app"
- **THEN** it works as every other scanner's own view, and the page is not replaced by an error

#### Scenario: a scanner that blocks other apps
- **WHEN** the scanner opens nothing and leaves the page alone
- **THEN** the button says "Opening..." at once, the page stays, and after 2.5 seconds it shows how to install by hand and, under the title "Your gym code", the gym code; it shows no Google Play web link, which ends on an error page there, and no line that the gym opens by itself

#### Scenario: the app link in a scanner's own view
- **WHEN** a person opens /app in a scanner's own view on an Android phone
- **THEN** the page "Get the MettleUp app" shows and its button opens the Google Play app

#### Scenario: a slow phone or a question on the screen
- **WHEN** in a real browser the MettleUp app opens slowly, or the phone asks which app to use, also when the member answers just before the next step
- **THEN** Google Play does not open over it

#### Scenario: a page that never has the focus
- **WHEN** a member taps the button in an app that shows the page and never gives it the focus
- **THEN** every step still runs, and the help shows when nothing opened

#### Scenario: check-in with the MettleUp app in a scanner that opens only intent addresses
- **WHEN** a member with MettleUp taps the check-in button there
- **THEN** the page also tries the app's intent address, without a fallback, before it shows "Get the MettleUp app first"

#### Scenario: check-in poster in a scanner's own view
- **WHEN** a person without MettleUp taps the check-in button there
- **THEN** the page stays and shows "Get the MettleUp app first", or Google Play opens over it (a scanner that opens Google Play by itself for a missing app)

#### Scenario: Google Play does not open from the check-in poster page
- **WHEN** a person taps "Get it on Google Play" there and nothing opens
- **THEN** the page stays and shows how to install by hand, with the gym code; before that the page shows no gym code

#### Scenario: no web address of Google Play in a scanner's own view
- **WHEN** /j/CODE, /app or /c/CODE is open in a scanner's own view, before or after the help shows
- **THEN** no link on the page leads to Google Play's https address, and the page never goes there

### Requirement: An old Chrome gets a button that works
An Android browser with a Chrome number under 100 SHALL get the page with one button on /j/CODE and /app, never a jump.

#### Scenario: old Chrome in normal mode opens the gym QR
- **WHEN** Android Chrome 69 or 99 in normal mode opens /j/CODE or /app
- **THEN** it sees the page with one button, and a tap opens the Google Play app

#### Scenario: Samsung Internet with an old Chrome number
- **WHEN** an Android browser of another maker with "Chrome/87" in its name opens /j/CODE or /app
- **THEN** it gets the same page with one button

#### Scenario: a newer phone skips the page
- **WHEN** Android Chrome 100 or newer, or an Android browser with no Chrome number, opens /j/CODE or /app
- **THEN** it gets one 302 to Google Play, as today

### Requirement: No dead end when Google Play does not help
The page /j/CODE on an Android phone SHALL offer a next step when the button did not work.

#### Scenario: Google Play did not open
- **WHEN** the page is still in front 2 seconds after the tap
- **THEN** it shows "Get it on Google Play" (not in a scanner's own view), how to install by hand, and the help with the gym code

#### Scenario: old phone that Google Play refuses
- **WHEN** the member tapped the button, Google Play said no, and the member comes back to the page
- **THEN** the page says to ask the gym's front desk to add them as a member

#### Scenario: the member comes back to the page
- **WHEN** the member tapped the button, left the page and returns to it
- **THEN** "Get it on Google Play" shows (not in a scanner's own view), the "did not open" line does not show, and the gym code stays closed behind "Gym not showing in the app?"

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
- **WHEN** Android Chrome 100 or newer in normal mode opens /j/CODE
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
