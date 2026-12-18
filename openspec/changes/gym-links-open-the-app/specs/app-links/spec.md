# app-links

How a gym's https link (the join QR and invite link /j/CODE, the check-in QR /c/CODE) reaches the installed MettleUp
app on Android and iPhone, and what the live server must answer for the phones to trust those links.

States that apply: app installed or not; Android phone that verified the links (installed or updated after the files
went live) or not yet; iPhone with the app, and an iPhone whose owner once chose "Open in Safari"; link opened from
the phone camera, from WhatsApp, or inside an in-app browser (Instagram, Facebook); member new (signed out), signed in
with no gym, already a member of this gym, member of another gym; offline; app closed or already open. Not apply:
paused, request pending and plan expired (the opened screens handle those exactly as today; this change only opens
them); second phone (each phone verifies on its own, covered by "not yet verified").

## ADDED Requirements

### Requirement: The apps claim the gym links (today)
The Android app SHALL declare verified https links for app.mettleup.fit and forgeai.aakashpahuja.in with paths /j/ and
/c/ (apps/mobile/app.json intentFilters, autoVerify true), and the iPhone app SHALL declare the same 2 hosts as
associated domains (applinks:). The app routes /j/CODE to the join screen and /c/CODE to the check-in screen.

#### Scenario: still works: the app's link list matches the hosts
- **WHEN** apps/mobile/test/lib/r716AppleBasics.test.ts runs
- **THEN** the iPhone hosts equal the Android verified-link hosts, and the iPhone file's paths equal the Android path
  prefixes /j/* and /c/*

### Requirement: Today the live server sends the link files as a web page (today)
Until this change, GET /.well-known/assetlinks.json and GET /.well-known/apple-app-site-association on app.mettleup.fit
answer 200 text/html (the panel's index.html), so Google's checker reports "Wrong content type" and Apple's copy is
missing (404). A member with the app who opens a gym link gets the web page; on Android the page's "Join" button
opens the app (one more tap); on iPhone the page has no way into the app.

#### Scenario: the live check flags today's server
- **WHEN** scripts/ci/live_links_check.py runs against production before this change deploys
- **THEN** it prints "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json" and exits 1

### Requirement: The panel serves the link files as data
The panel Worker SHALL answer GET and HEAD on /.well-known/assetlinks.json and /.well-known/apple-app-site-association
itself, before any host redirect or static file, on every host: status 200, no redirect, Content-Type
application/json, Cache-Control public, max-age=3600, X-Content-Type-Options nosniff, body the file from
deploy/panel/wellKnown.js. The Android file names com.mettleup.app with the release key fingerprint and Google Play's
app signing key fingerprint, and com.forgeai.app with the release key. The iPhone file names
6LR22K4WZ9.com.mettleup.app with the paths /j/* and /c/*.

#### Scenario: Android file on the app host
- **WHEN** GET https://app.mettleup.fit/.well-known/assetlinks.json
- **THEN** 200, Content-Type application/json, and the body parses to the Android file with both fingerprints for
  com.mettleup.app

#### Scenario: iPhone file on the old host
- **WHEN** GET https://forgeai.aakashpahuja.in/.well-known/apple-app-site-association
- **THEN** 200, Content-Type application/json, no Location header, and the body holds appID
  6LR22K4WZ9.com.mettleup.app with /j/* and /c/*

#### Scenario: a redirect host never redirects these paths
- **WHEN** GET https://www.mettleup.fit/.well-known/apple-app-site-association (a host that redirects every page)
- **THEN** 200 JSON, not a 301

#### Scenario: HEAD answers without a body
- **WHEN** HEAD https://app.mettleup.fit/.well-known/assetlinks.json
- **THEN** 200 with the same headers and an empty body

#### Scenario: another well-known path is untouched (negative)
- **WHEN** GET https://app.mettleup.fit/.well-known/security.txt or a POST to /.well-known/assetlinks.json
- **THEN** the Worker answers exactly as before this change (wellKnownResponse returns null)

#### Scenario: still works: the old ForgeAI app
- **WHEN** a phone with the old com.forgeai.app checks the Android file
- **THEN** its entry with the release key is still there

### Requirement: The live files are checked every night
scripts/ci/live_links_check.py SHALL read both files on app.mettleup.fit and forgeai.aakashpahuja.in, Google's
statements:check for every com.mettleup.app fingerprint in the live Android file, and Apple's copy for
app.mettleup.fit, and fail with one plain line per problem. It runs in nightly.yml (job live-links).

#### Scenario: a web page instead of data is caught
- **WHEN** a fake fetch answers the Android file with text/html
- **THEN** problems() returns "app.mettleup.fit/.well-known/assetlinks.json: text/html, not application/json"

#### Scenario: Google does not link a fingerprint
- **WHEN** a fake Google answer has no "linked": true for a fingerprint
- **THEN** problems() names that fingerprint and "Google does not link it"

#### Scenario: Apple has no copy
- **WHEN** a fake Apple answer is 404
- **THEN** problems() returns "Apple's copy for app.mettleup.fit: 404" (and nothing for Apple with --skip-apple)

#### Scenario: all good
- **WHEN** every fake answer is right
- **THEN** problems() is empty and main() prints "Live app-link files: OK" and exits 0

### Requirement: A gym link opens the installed app on the gym
When the links are live and the phone trusts them, a member who has the app and opens /j/CODE (camera QR or a tap in
WhatsApp) SHALL land in the app on that gym's join screen, and /c/CODE SHALL open the app's check-in screen, on
Android and iPhone. A member without the app gets today's page (or 1a's store redirect).

#### Scenario: Android, new member, https join link (his F396 case, Android side)
- **WHEN** the Android app is installed, signed out, and opens https://app.mettleup.fit/j/{code} with the links approved
- **THEN** the app shows "Sign in to join {gym}", and no browser opens

#### Scenario: Android, member, https check-in link
- **WHEN** a member of the gym opens https://app.mettleup.fit/c/{code} with the links approved
- **THEN** the app shows "Check in at {gym}"

#### Scenario: iPhone, new member, camera QR (his F396 case)
- **WHEN** an iPhone with the TestFlight app scans the gym's join QR with the camera after Apple's copy is live
- **THEN** the camera offers "Open in MettleUp", and the app opens on "Sign in to join {gym}"

#### Scenario: iPhone, WhatsApp tap
- **WHEN** the same iPhone taps the gym's invite link in WhatsApp
- **THEN** the app opens on the gym, not Safari

#### Scenario: app already open
- **WHEN** the app is open on any screen and the member opens a gym link
- **THEN** the app comes to the front on that gym's screen (the link is not lost)

#### Scenario: member of this gym
- **WHEN** a member already joined to the gym opens its join link
- **THEN** the app shows that gym's member state, as today, and never a second join

#### Scenario: member of another gym
- **WHEN** a member of gym A opens gym B's join link
- **THEN** the app shows today's switch-gym join screen for gym B

#### Scenario: offline
- **WHEN** the phone is offline and opens a gym link
- **THEN** the app opens and the join screen shows today's offline line with "Try again"; "Try again" asks the server
  again

#### Scenario: Android phone not yet verified
- **WHEN** an Android phone installed the app before the files went live and has not updated since
- **THEN** the gym link opens today's web page, whose "Join" button still opens the app (no dead end)

#### Scenario: in-app browser keeps the page
- **WHEN** Instagram's own browser opens /j/{code}
- **THEN** the web page shows, as today (Instagram blocks app links), with its button

#### Scenario: still works: no app installed
- **WHEN** a phone without the app opens /j/{code}
- **THEN** the answer is exactly today's (or 1a's redirect once 1a's switches are live)

#### Scenario: still works: install referrer after a Play install
- **WHEN** an Android member installs from Google Play with the gym in the install referrer
- **THEN** the app opens the gym once after install, as today

#### Scenario: still works: iPhone code lost after a TestFlight install
- **WHEN** an iPhone member installs from TestFlight and opens the app
- **THEN** "Find your gym" with "Scan the gym's QR again" shows, as today (R-1060 D15)

### Requirement: The store switches wait for the live proof
1a's JOIN_LINK_PLAY "on" (Android Chrome QR to Google Play) and IPHONE_TEST_URL (iPhone QR to TestFlight) SHALL go
live only after this change's live check passes and a real phone opened the app from a gym QR (question 1, pick A).

#### Scenario: switch held before proof
- **WHEN** the live check has not yet passed, or no real phone proof is written in tasks.md
- **THEN** 1a's tasks 4.2 and 4.3 do not deploy, and the reason is written on them

#### Scenario: other side: the desk sees the join as today
- **WHEN** a member joins from the app that a gym link opened
- **THEN** the desk gets today's join request or new member in under 10 s, told by today's bell and push

#### Scenario: other side: the desk sees the check-in as today
- **WHEN** a member checks in from the app that a check-in QR opened
- **THEN** the visit shows in the register with the "App" tag in under 10 s, as today

### Requirement: Owners are told only after the proof
The ADMIN_NEWS line and the help sentence (design D12) SHALL ship only in a panel deploy after the real-phone proof.

#### Scenario: no promise before proof
- **WHEN** the panel deploys this change
- **THEN** ADMIN_NEWS has no line about gym links yet

#### Scenario: the line after proof
- **WHEN** the real-phone proof is written in tasks.md and the next panel deploys
- **THEN** "What's new" shows the D12 line, and the help article shows the D12 sentence
