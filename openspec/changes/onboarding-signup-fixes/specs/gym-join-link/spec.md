# gym-join-link

States that apply: Android real browser, Android in-app browser, iPhone/iPad, computer, link preview bot, wrong code,
app installed (Android App Link). Not apply: member account states (the link runs before the app).

## ADDED Requirements

### Requirement: The gym link by phone kind
/j/{code} (the gym QR and the invite link) sends Android to Google Play with the gym in the install referrer, iPhone to
the iPhone invite link, a computer to the QR page, and a link preview bot to the preview page (L1, L2).

#### Scenario: Android browser goes to Play (owner's case F398)
- WHEN an Android phone opens /j/CRISPY in Chrome
- THEN the answer is a 302 to Google Play for com.mettleup.app with referrer "gym=CRISPY"

#### Scenario: Android in-app browser goes to Play
- WHEN Google Lens, the Google app or Instagram opens /j/CRISPY on Android
- THEN the answer is the same 302 to Google Play

#### Scenario: iPhone goes to the invite link
- WHEN an iPhone opens /j/CRISPY while the App Store address is empty
- THEN the answer is a 302 to https://testflight.apple.com/join/g6kf32E3

#### Scenario: App Store address wins later
- WHEN the App Store address is set
- THEN an iPhone goes to the App Store, as today

#### Scenario: wrong code
- WHEN any phone opens /j/ with a code no gym has
- THEN the gym page answers "not found" (404), as today

#### Scenario: still works: link previews in WhatsApp
- WHEN WhatsApp fetches the link for a preview
- THEN it gets the page with the gym's title and logo, never a redirect

#### Scenario: still works: computer QR page
- WHEN a computer opens /j/CRISPY
- THEN the QR page shows

#### Scenario: the live switch is on
- WHEN the panel Worker is deployed
- THEN the live setting JOIN_LINK_PLAY reads "on" and IOS_INVITE_URL holds the invite link (read from the live Worker, not a test copy)
