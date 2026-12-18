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
app signing key fingerprint, and no other package (the old com.forgeai.app was retired on 5 Dec 2026). The iPhone
file names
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

#### Scenario: the old ForgeAI app is left out
- **WHEN** wellKnown.test.mjs reads the Android file
- **THEN** it names exactly one package, com.mettleup.app (the old com.forgeai.app opened no gym links before either,
  because the file was not live)

### Requirement: The live files are checked every night
scripts/ci/live_links_check.py SHALL read both files on app.mettleup.fit and forgeai.aakashpahuja.in, Google's
statements:check for every com.mettleup.app fingerprint in each host's live Android file, and Apple's copy for both
hosts, and fail with one plain line per problem. It runs in nightly.yml (job live-links).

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
- **WHEN** an iPhone whose TestFlight app was installed or updated after Apple's copy has the file scans the gym's
  join QR with the camera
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

#### Scenario: iPhone, app installed before Apple's copy had the file
- **WHEN** an iPhone had the app before Apple's copy had the file, and has not updated the app since
- **THEN** until the iPhone re-reads Apple's copy (next app update, or within about a week) the gym link opens Safari:
  before 1a's TestFlight link is on, today's "coming soon" page; after it, the TestFlight page, whose "Open" opens the
  app without the gym, and the member scans the poster with the app's own scanner (Gym tab). Few phones: only iPhones
  that had the TestFlight app before task 6.4 (today the owner's test group)

#### Scenario: still works: "Become a member" for a member not on the list
- **WHEN** a member with the app opens a gym link, is not on the gym's list, and reaches the app's not-on-list screen
- **THEN** the app's "Become a member" still shows there, as today (the web page's copy of it is skipped, owner yes
  R-1013, 6 Dec 2026)

#### Scenario: in-app browser keeps the page
- **WHEN** Instagram's own browser opens /j/{code}
- **THEN** the web page shows, as today (Instagram blocks app links), with its button

#### Scenario: still works: no app installed
- **WHEN** a phone without the app opens /j/{code}
- **THEN** the answer is exactly today's (or 1a's store redirect once 1a's switch is on)

#### Scenario: still works: install referrer after a Play install
- **WHEN** an Android member installs from Google Play with the gym in the install referrer
- **THEN** the app opens the gym once after install, as today

#### Scenario: still works: iPhone code lost after a TestFlight install
- **WHEN** an iPhone member installs from TestFlight and opens the app
- **THEN** "Find your gym" with "Scan the gym's QR again" shows, as today (R-1060 D15)

### Requirement: The Android store switch waits for the live proof
1a's Android switch (deploy/panel/wrangler.jsonc JOIN_LINK_PLAY, the gym QR in Android Chrome goes to Google Play)
SHALL stay "off" until all 3 hold: (a) the full live check passes; (b) the first Android version that reached Google
Play on or after this change's panel deploy day has been on production for 7 days, or Play Console shows at least 90%
of active Android phones on it or later (whichever comes first), and a real Android phone that got it as a normal
update opened the app from the gym QR; (c) a live read of a gym's /j/ page still shows today's web page with its
"Join" button. Decided by Claude on 18 Dec 2026 under the owner's standing instruction ("So you don't have to ask me
when it does go on. It is the priority."): option A, because B would send members who have the app but have not
updated to the Play page, where "Open" loses the gym. 1a's iPhone TestFlight link waits only for Apple's copy on both hosts (task 6.4).

#### Scenario: switch held before proof
- **WHEN** any of (a), (b) or (c) is not yet written as PASS in this change's tasks.md (task 6.7)
- **THEN** JOIN_LINK_PLAY stays "off" on main, and the reason is written next to it in wrangler.jsonc

#### Scenario: 1a's own release re-checks the phones
- **WHEN** this change's panel deploy is live before 1a's Android release reaches Google Play
- **THEN** every phone that installs 1a's release as an update re-checks the links against the live files, and the
  7-day count of (b) starts at that release's production day (no extra release cycle)

#### Scenario: iPhone TestFlight link waits for Apple's copy
- **WHEN** Apple's copy is not yet live for both hosts
- **THEN** 1a's IPHONE_TEST_URL stays "" (1a build note 16); when task 6.4 passes, its go line is written under 1a's
  build note 16, so every iPhone that installs from TestFlight after that day reads the file at install

#### Scenario: still works: a new iPhone member scans the QR again inside the app
- **WHEN** a new iPhone member taps "Scan the gym's QR again" on "Find your gym" (R-1060 D15)
- **THEN** the app's own scanner opens and finds the gym, with or without the link files

#### Scenario: Android, app installed, not re-verified, switch off
- **WHEN** an Android phone installed the app before the files went live, has not updated, and opens a gym link in
  Chrome while the switch is off
- **THEN** today's web page shows with its working "Join" button (no store page, no lost gym)

#### Scenario: Android, app installed, not re-verified, switch on (why it waits)
- **WHEN** the same phone opens the gym link after the switch is on
- **THEN** Chrome goes to Google Play, and Play's "Open" opens the app WITHOUT the gym; (b) makes this rare by
  waiting until most phones have updated

#### Scenario: other side: the desk sees the join as today
- **WHEN** a member joins from the app that a gym link opened
- **THEN** the desk gets today's join request or new member in under 10 s, told by today's bell and push

#### Scenario: other side: the desk sees the check-in as today
- **WHEN** a member checks in from the app that a check-in QR opened
- **THEN** the visit shows in the register with the "App" tag in under 10 s, as today

### Requirement: Owners are told only after the proof
The ADMIN_NEWS line and the 2 help sentences (design D12) SHALL ship only in the panel deploy of design D11 step 7,
after (a), (b) and (c) above.

#### Scenario: no promise before proof
- **WHEN** the panel deploys this change
- **THEN** ADMIN_NEWS has no line about gym links yet

#### Scenario: the line after proof
- **WHEN** (a), (b) and (c) are written as PASS in tasks.md and the D11 step 7 panel deploy goes out
- **THEN** "What's new" shows the D12 line, the join poster help article and the check-in help article each show
  their D12 sentence
