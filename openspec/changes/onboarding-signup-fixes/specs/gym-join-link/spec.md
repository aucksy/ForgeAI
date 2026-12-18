# gym-join-link

States that apply: Android real browser (Chrome, and Chrome tabs opened by Google Lens or the Google app), Android
in-app browser (a web view: user agent with "; wv)", e.g. WhatsApp, Instagram), iPhone/iPad, computer, link preview bot,
wrong code, app installed (Android App Link), Play production not ready. Not apply: member account states (the link
runs before the app).

## ADDED Requirements

### Requirement: The gym link by phone kind
/j/{code} (the gym QR and the invite link) sends Android Chrome to Google Play with the gym in the install referrer,
sends every iPhone to the TestFlight public link (owner decision, 17 Dec 2026) until the App Store address is set,
keeps today's gym page for Android in-app browsers, the QR page for a computer, and the preview page for a link
preview bot (L1, L2). The Android switch turns on only when the public Play production app is 0.83.0 or newer. The
iPhone link is set only when a build with this change has passed Apple's beta review.

#### Scenario: Android browser goes to Play (owner's case F398)
- WHEN an Android phone opens /j/CRISPY in Chrome (the camera's QR scan) and the switch is on
- THEN the answer is a 302 to Google Play for com.mettleup.app with referrer "gym=CRISPY"

#### Scenario: Android in-app browser keeps the page
- WHEN WhatsApp or Instagram opens /j/CRISPY inside its own browser on Android
- THEN the gym page shows with its "Get it on Google Play" button (today's R-579 page), never a 302

#### Scenario: iPhone goes to the TestFlight link (owner's ask F398)
- WHEN an iPhone opens /j/CRISPY (Safari or an in-app browser) while IPHONE_TEST_URL is the TestFlight public link
  and the App Store address is empty
- THEN the answer is a 302 to https://testflight.apple.com/join/g6kf32E3; /app does the same

#### Scenario: iPhone before the test build is approved
- WHEN IPHONE_TEST_URL is empty (task 4.3 has not found an APPROVED build with this change)
- THEN an iPhone gets today's gym page ("Become a member" on the web, and the front desk line)

#### Scenario: a wrong TestFlight address is ignored
- WHEN IPHONE_TEST_URL holds anything but https://testflight.apple.com/join/<letters and digits>
- THEN an iPhone gets today's gym page, never a 302 to that address

#### Scenario: App Store address wins later
- WHEN the App Store address is set (with or without IPHONE_TEST_URL)
- THEN an iPhone goes to the App Store, as today

#### Scenario: iPhone member finds the gym after install
- WHEN an iPhone member installs MettleUp from the TestFlight link and signs in
- THEN after the setup steps the app opens "Find your gym" with "Scan the gym's QR again" and "Type a gym code"
  (R-1060 D15; the gym code cannot ride through an iPhone install)

#### Scenario: the TestFlight link has room
- WHEN task 4.3 reads the link's tester limit
- THEN it is the limit he chose in question 1 (1,000 for A); with 5, the change records "iPhone link limited to 5"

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

#### Scenario: the live switch stays off in 1a
- WHEN the panel Worker is deployed with 1a (task 4.2)
- THEN the live setting JOIN_LINK_PLAY reads "off", so an Android Chrome scan of /j/<CODE> gets the gym page (read from the live Worker with curl, not a test copy); gym-links-open-the-app tasks section 7 turns it "on" after its task 6.7
