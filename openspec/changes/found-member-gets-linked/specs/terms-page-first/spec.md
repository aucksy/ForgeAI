# terms-page-first

## ADDED Requirements

### Requirement: The terms page comes first
While "We've updated our terms" is open, no gym page opens over it. It is answered by Continue or by going back. Then the waiting gym page opens.

#### Scenario: an update brings new terms and a gym code
- **WHEN** a member of one gym updates the app from another gym's page, and the terms page is open when the gym code from Google Play comes
- **THEN** the terms page stays; after Continue the page "Switch to {gym}" opens

#### Scenario: she goes back from the terms page
- **WHEN** a gym code waits and she goes back from the terms page with no tick
- **THEN** the join page opens, and the terms page comes again at the next opening of the app, as today

#### Scenario: a gym link while the terms page is open
- **WHEN** the terms page is open, she scans a gym's QR code with the camera, and the link opens the app
- **THEN** the terms page is still in front; after it closes, that gym's page opens one time

#### Scenario: a check-in poster while the terms page is open
- **WHEN** the terms page is open and she scans the gym's check-in poster
- **THEN** the check-in page opens after the terms page closes

#### Scenario: the app is closed on the terms page
- **WHEN** a gym code waits behind the terms page and the app is closed
- **THEN** the next start shows the terms page, and the gym page is there after it

#### Scenario: a link starts the app
- **WHEN** the app was closed and a gym link opens it with new terms to read
- **THEN** the terms page comes over the join page; after she answers it, the join page is there

#### Scenario: the terms page never came up
- **WHEN** the app tried to open the terms page and it is not on the screen after 3 seconds
- **THEN** the waiting gym page opens

#### Scenario: the app went to the welcome meanwhile
- **WHEN** a gym code waits behind the terms page and the app moves to the welcome
- **THEN** no page opens over the welcome, and the code is kept

#### Scenario: a verify page that waited
- **WHEN** the phone closed the app during a WhatsApp check, and the next start has new terms
- **THEN** the verify page opens after the terms page

#### Scenario: still works: a start with no terms page (landing on the Workout tab, gym code from Google Play, check-in poster)
- **WHEN** no terms page is due
- **THEN** the landing on the Workout tab, a gym code from Google Play and a check-in poster open as today, with no longer wait

#### Scenario: still works: a gym code during a workout
- **WHEN** a gym code from Google Play waits for the terms page and a workout is open when the page closes
- **THEN** the gym page waits for the end of the workout, as today

#### Scenario: still works: the terms page opens once (start check, check on return)
- **WHEN** the start check and the check on return both find new terms
- **THEN** one terms page is open, and closing it closes every copy

#### Scenario: still works: other links and app icon shortcuts
- **WHEN** a link that is no gym page and no check-in opens the app, or she uses a shortcut of the app icon
- **THEN** it opens as today, also over the terms page

States that do not apply: no gym and no account (the terms page is never due); offline changes nothing here.
