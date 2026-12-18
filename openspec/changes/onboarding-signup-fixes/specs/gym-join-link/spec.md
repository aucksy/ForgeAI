# gym-join-link

States that apply: Android real browser (Chrome, and Chrome tabs opened by Google Lens or the Google app), Android
in-app browser (a web view: user agent with "; wv)", e.g. WhatsApp, Instagram), iPhone/iPad, computer, link preview bot,
wrong code, app installed (Android App Link), Play production not ready. Not apply: member account states (the link
runs before the app).

## ADDED Requirements

### Requirement: The gym link by phone kind
/j/{code} (the gym QR and the invite link) sends Android Chrome to Google Play with the gym in the install referrer,
keeps today's gym page for Android in-app browsers and iPhone, the QR page for a computer, and the preview page for a
link preview bot (L1; L2 as changed by the owner's answer to Q1). The Android switch turns on only when the public Play
production app is 0.83.0 or newer.

#### Scenario: Android browser goes to Play (owner's case F398)
- WHEN an Android phone opens /j/CRISPY in Chrome (the camera's QR scan) and the switch is on
- THEN the answer is a 302 to Google Play for com.mettleup.app with referrer "gym=CRISPY"

#### Scenario: Android in-app browser keeps the page
- WHEN WhatsApp or Instagram opens /j/CRISPY inside its own browser on Android
- THEN the gym page shows with its "Get it on Google Play" button (today's R-579 page), never a 302

#### Scenario: iPhone keeps the page until the App Store
- WHEN an iPhone opens /j/CRISPY while the App Store address is empty
- THEN today's gym page shows ("Become a member" on the web, and the front desk line); never a TestFlight link

#### Scenario: App Store address wins later
- WHEN the App Store address is set
- THEN an iPhone goes to the App Store, as today

#### Scenario: Play production not ready
- WHEN task 4.0 reads that Play production is not "Available on Google Play" with 0.83.0 or newer
- THEN the switch stays "off", Android Chrome keeps today's page, and the change records "4.1 waits"

#### Scenario: wrong code
- WHEN any phone opens /j/ with a code no gym has
- THEN the gym page answers "not found" (404), as today

#### Scenario: still works: link previews in WhatsApp
- WHEN WhatsApp fetches the link for a preview
- THEN it gets the page with the gym's title and logo, never a redirect

#### Scenario: still works: computer QR page
- WHEN a computer opens /j/CRISPY
- THEN the QR page shows

#### Scenario: still works: Become a member from the app
- WHEN an Android member who is not on the gym's list taps "Become a member" in the app
- THEN the gym's join page opens with her verified number handed over (R-950), as today

#### Scenario: the live switch is on
- WHEN the panel Worker is deployed after task 4.0 passed
- THEN the live setting JOIN_LINK_PLAY reads "on" (read from the live Worker with curl, not a test copy)
