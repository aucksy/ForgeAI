# Design: iphone-gym-alerts (F444)

## How it works today (code facts, 18 Dec 2026, origin/main 4acda7b9d)

- Address: apps/mobile/src/shop/pushToken.ts loads expo-notifications only on Android (pushToken.ts:33) and returns
  early off Android (pushToken.ts:123). It reads `getDevicePushTokenAsync()` (pushToken.ts:83) and saves through
  `apiSavePushToken(key, token)` (pushToken.ts:97) with no platform, so the server stores 'android'. The call already
  takes a platform (gymApi.ts:493, `platform: 'android' | 'ios' = 'android'`), and the server accepts 'ios' (0038:40,
  114-123). An iPhone address from `getDevicePushTokenAsync()` is 64 hex characters, which passes 0038:122.
- Save points (Android): app start, return to the front, gym join, "Messages from my gym" on (pushToken.ts:125-134),
  only when notifications are allowed, the switch is on and the terms are accepted (pushToken.ts:76-80). 1b adds one
  after the terms tick (1b design E24).
- The ask: `ensureAlertPermission()` runs after the join when "Messages from my gym" is on (GymFirstJoin.tsx:193,
  gymFirstApi.ts:397, InviteScreen.tsx:191) and when the switch turns on (GymSettings.tsx:125,167). It is Android-only
  (`N()` returns null off Android, workoutAlerts.ts:50-55,515-526). The iPhone has its own one ask for rest alerts,
  `ensureRestAlertPermission()` (workoutAlerts.ts:376-397: alerts and sound, no badge, once per app run, only while
  Apple still lets the app ask). `iphoneAlertPermission()` reads the iPhone state without asking.
- Open app: the iPhone handler shows only rest and hold alerts while the app is open (workoutAlerts.ts:275-292);
  Android shows gym notes too (workoutAlerts.ts:440-456).
- Tap: the response listener runs on both phones (workoutAlerts.ts:641-672) and opens `data.route`
  (WorkoutPresenceHost.tsx:70-74,91).
- Sender: the HQ Worker (deploy/hq/push.js) sends every member note and gym notice through Google's message service
  with a service account (`FCM_SERVICE_ACCOUNT`, push.js:10-12,176-189,314-340). Each message is data only: `title`
  (the gym's name), `message` (the line), `tag`, `body` (a JSON string with route, push kind, ids) and Android
  settings (push.js:95-112,127-143). A dead address (404 or UNREGISTERED) is dropped through `hq_push_drop`
  (push.js:217,390). The 0054 sender functions return addresses only, not their platform (0054:202-216).
- iPhone build: expo-notifications is in the app (app.json:150) and writes `aps-environment`; the signed release job
  deletes it (ios-release.yml:104-115, R-900). Apple's cloud signing makes the profile at export (ios-release.yml:
  122-185). Team ID 6LR22K4WZ9; bundle id com.mettleup.app. The App ID has no Push capability
  (docs/ios/APP-STORE-SETUP.md:11). The simulator job (ios.yml) is unsigned and already sends a test notification
  with `xcrun simctl push` (ios.yml:1163-1167).
- Notice: docs/legal/privacy.body.html:95 says iPhones get no gym pop-ups; :184 names Google Firebase for Android
  pop-ups; docs/legal/data-flows.json "member-push-token" says platform "Android".
- Key box: D:/Brain/tools/keys/key-drop.ps1 takes one line (key-drop.ps1:95) and sends to a Cloudflare secret or a
  GitHub secret (key-drop.ps1:50-56); its HQ target folder is the stale D:/Apps/ForgeAI/Codebase/deploy/hq
  (keys.json:11).

## Decisions (every choice made here; tasks only follow them)

- D1 Sender: the HQ Worker sends to Apple directly (question 1, A): `POST https://api.push.apple.com/3/device/<address>`
  over Apple's HTTP/2 service, with a signed token. Task 1.1 proves first that a Cloudflare Worker reaches Apple; if it
  does not, the build stops and asks him about Expo's service (question 1, B). No new app module, no new company.
- D2 Which sender: push.js picks by the address's shape. `/^(?:[0-9a-f]{2}){32,100}$/i` (64 to 200 hex, R18) is an Apple address; anything else is
  Google's (Google addresses are long and contain ':'). No database change: the sender functions stay as they are.
- D3 Same words (L2): a new `toApns(message)` in `deploy/hq/apns.js` turns the Google message push.js already builds
  into Apple's: `aps.alert.title` = `data.title`, `aps.alert.body` = `data.message`, `aps.sound` = 'default',
  `aps['thread-id']` = `data.gymId` (or 'mettleup'), and a top-level `body` dictionary = `JSON.parse(data.body)` plus
  `noticeId`, `gymId`, `push` (expo-notifications on iPhone gives the app this `body` dictionary as `data`). Headers:
  `apns-topic: com.mettleup.app`, `apns-push-type: alert`, `apns-priority: 10`, `apns-expiration` = now + the same TTL
  as Android, `apns-collapse-id` = `data.tag` cut to 64 bytes.
- D4 Apple's signed token: ES256 (WebCrypto `importKey('pkcs8', …, {name:'ECDSA', namedCurve:'P-256'})`, `sign`
  with SHA-256: WebCrypto gives the raw r||s form JWT needs). Header `{alg:'ES256', kid: APNS_KEY_ID}`, claims
  `{iss:'6LR22K4WZ9', iat: <now s>}`. Kept 40 minutes in the Worker, made again after. Secrets on forgeai-hq:
  `APNS_KEY_P8` (the key file as it is) and `APNS_KEY_ID`. Host: `APNS_HOST` (default api.push.apple.com, production,
  for TestFlight and App Store builds; api.sandbox.push.apple.com only for the probe).
- D5 Apple's answers: 200 = sent. 410, or 400 with reason BadDeviceToken or Unregistered or DeviceTokenNotForTopic =
  dead, dropped through the existing `hq_push_drop`. 403 ExpiredProviderToken or InvalidProviderToken = make the token
  again and retry once; a second 403 = failed, logged `[push] apple <status> <reason>`. 429 or 5xx = failed this run,
  as Google's failures are today. Missing secrets: Apple addresses are skipped with one log line per run, the note is
  left for the next run (not closed), and Android sends as before.
- D6 The ask (L1): a new `ensureGymNoticePermission()` in workoutAlerts.ts. Android: calls `ensureAlertPermission()`
  (unchanged). iPhone: the same ask as `ensureRestAlertPermission()`'s iPhone branch (alerts and sound, no badge),
  sharing its once-per-run flag, so one app run never asks twice. After the ask, it calls the push save. The 5 call
  sites (19 Dec 2026, 1b F450: `askGymMessages()` in gymMessagesAsk.ts and GymSettings.tsx:125,167; the 3 join asks are gone) call it instead of
  `ensureAlertPermission()`. A member who allowed rest alerts before is not asked again; their address is saved.
- D7 The address on iPhone: pushToken.ts loads expo-notifications on iPhone too (as `NI()` does), drops the 2 Android
  gates, keeps Android's channel setup Android-only, and saves with `apiSavePushToken(key, token, Platform.OS === 'ios'
  ? 'ios' : 'android')`. The save conditions (pushToken.ts:76-80) are the same on both phones; on iPhone "allowed"
  reads `iphoneAlertPermission().granted === true`.
- D8 Open app (iPhone): the iPhone handler (workoutAlerts.ts:275-292) also shows gym notes (banner and sound, no
  badge) when `data.kind` or `data.push` marks a gym note, the same test Android uses at workoutAlerts.ts:440-456.
- D9 Tap: the route reader accepts `data.route` from the `body` dictionary (iPhone) and from the parsed `body` string
  (Android). The iPhone simulator flow proves which shape arrives (task 4.3); the reader handles both.
- D10 Notice (L4; legal words are mine, styled with member-words): privacy.body.html:95 becomes "Pop-ups from your
  gym: a code lets these reach this phone if you join a gym with "Messages from my gym" on and allow notifications.
  Google Firebase makes this code on Android, and Apple's push service makes it on iPhone."; the processors row for
  Apple adds "Apple's push service carries pop-ups from your gym to iPhones, showing the gym's name and the message.";
  "What changed" adds "After 12 January 2027, gym pop-ups can reach iPhones, if you allow notifications and
  "Messages from my gym". Apple's push service makes a code for your iPhone and carries the gym's name and message to it, as
  Google Firebase does on Android." (the app's terms sheet, REASK_WORDS.changed, carries a 40-word copy under its
  per-line cap: "...carries the gym's name and message, as Google does on Android."; build, 21 Dec 2026); the Hindi
  notice gets the same lines in its own style; data-flows.json "member-push-token": platform "Android and iPhone",
  `to` "gym server (member_push_tokens); Google Firebase (Android) or Apple (iPhone) makes the code", and a source
  link to Apple's push privacy page. When F444 ships in the same app release as 1b, these lines join 1b's notice
  update (1b task 3.7): one "Last updated" date, one re-ask. If 1b has shipped already, F444 moves "Last updated" and
  TERMS_AGREED_VERSION (apps/mobile/src/shop/joinTerms.ts) to its own deploy day, with the termsReask test kept green.
- D11 iPhone build: remove the "Drop the unused push entitlement (R-900)" step (ios-release.yml:104-115); set the
  expo-notifications plugin option `"mode": "production"` in app.json so TestFlight builds carry
  `aps-environment = production`. His step: Push Notifications on the App ID before the first signed build (else the
  export fails). Proof: the export log shows `aps-environment` production.
- D12 Key box (question 2, A): key-drop.ps1 gets a "Pick a file" button for multi-line keys; the file's text goes
  unchanged to `wrangler secret put APNS_KEY_P8` for forgeai-hq; `APNS_KEY_ID` is a normal one-line entry. keys.json
  gets the 2 entries, and its HQ folder moves from the stale Codebase folder to a fresh worktree path rule the box
  already uses for the panel (or the repo's deploy/hq in the newest worktree). A change to his tool: built only with
  his yes on question 2.
- D13 Order of going live (L5), all after his "release" (changed 24 Dec 2026, review find 1): (1) the panel deploy, on or
  before 5 Jan 2027, with the advance news line, the data agreement, the notice and the help pages: all four say "after
  12 January 2027"; (2) the HQ Worker with the Apple sender and its 2 secrets (harmless: no iPhone addresses yet);
  (3) an internal TestFlight build, only for him and his test gym, and the live reads; (4) after 12 January 2027, never
  before: the public TestFlight build and the App Store build; (5) the next panel deploy after step 4: the owner line that
  says "now", and the date comes out of the help pages.

## Words (member-words; final)

| Who | Where | Words |
|---|---|---|
| Member | Apple's pop-up | Apple's own words ("MettleUp Would Like to Send You Notifications"); no app text |
| Member | a gym pop-up | the same title and line Android shows (push.js builders, unchanged) |
| Member | What's new (app release) | Messages from your gym now pop up on iPhones too, as they do on Android. To get them, keep "Messages from my gym" on when you join a gym, and allow notifications if the app asks. |
| Owner | What's new, beforehand (ADMIN_NEWS, D13 step 1) | After 12 January 2027, Apple will carry your messages, offers and replies to members who use Apple phones, as Google does for Android phones today. Your data agreement names Apple too. You do not need to do anything. |
| Owner | What's new, once it is out (ADMIN_NEWS, D13 step 5) | Your replies, offers and other messages now pop up on members' iPhones too, as they do on Android. You do not need to do anything new; members get them if they allow notifications. |
| Owner | help article on replies | Your reply pops up on the member's Android phone, and on iPhones after 12 January 2027, with your gym's name, if they turned on "Messages from my gym" and allowed notifications. |

Styled by Gemini (member-words, 18 Dec 2026); every line changed from the draft; facts checked against the code.
| Notice | see D10 | see D10 |

## Impact map

| Area | Connected journeys | Still works | Proof |
|---|---|---|---|
| push.js sender | every member note and gym notice to Android | still works: Android reply, offer, joined | push.test.mjs Android cases unchanged and green |
| pushToken.ts | Android address save, terms pause, switch off, leave gym | still works: Android saves 'android' | pushToken tests |
| The ask (5 call sites) | join from QR, invite, gym-first, Gym settings switch | still works: Android asks once | ask tests; Android UAT u1023 regression |
| iPhone open-app handler | rest and hold alerts | still works: rest alert banner | ios-rest-alert flows |
| Tap route | rest alert tap, Android note tap | still works: Android tap opens the route | WorkoutPresenceHost tests |
| ios-release.yml | TestFlight upload | still works: TestFlight upload | ios-release run id |
| Privacy notice | terms re-ask (1b), Hindi notice | still works: termsReask test | test/shop/termsReask.test.ts |
| Key box | every other key target | still works: one-line keys | key-drop dry run |

## User states the spec covers

User states covered: iPhone member who allows, says no, allowed rest alerts before, turns "Messages from my gym" on
later, switches it off, leaves the gym, app open, app closed, address gone; Android member (unchanged); gym owner,
staff and trainer (the panel's view); key missing on the server.

## Who sees what

| Person | Sees | Can do |
|---|---|---|
| iPhone member, alerts allowed | gym pop-ups with the gym's name and the line; a banner when the app is open | tap opens the right screen |
| iPhone member, said no | nothing pops up; the message in the app at the next open | allow later in iPhone Settings |
| Android member | as today | as today |
| Owner, staff, trainer | as today; one "What's new" line | replies now reach iPhones |

## Other side

| Panel act | iPhone member sees | How told | Time |
|---|---|---|---|
| Owner replies to a member's message | the reply | pop-up (new) | within 2 minutes (HQ run every minute) |
| Gym sends an offer or notice | the offer | pop-up (new) | within 2 minutes |
| Desk adds or declines (1b) | the membership or the declined card | pop-up (new) | within 2 minutes |

## Sources of truth and refresh

The server's notes table (member_push_notes) and addresses (member_push_tokens); the app reads fresh data when it
opens; Apple delivers the pop-up.

## Android and iPhone differences

Android: Google's service, data message built into a pop-up by the app, background catch-up job. iPhone: Apple's
service, Apple shows the pop-up from `aps.alert`, no background job. Same moments for the ask, same words.

## Decisions added or changed after review (18 Dec 2026; these win over D1-D13 where they differ)

- R1 The switch on iPhone (both critics, SERIOUS): today iPhone hides "Messages from my gym" and saves it OFF
  (termsReask.ts:173 `shownFeatures`, 181-187 `choiceToSave`; all 3 join paths and app/terms-changed.tsx:43,95 use
  it), and Settings hides the "Reminders" row on iPhone (settingsLines.ts:101). Change: `shownFeatures` drops the
  iPhone filter for 'messages', so the join boxes show it ON at start on both phones (as the notice promises, privacy
  line 103). The terms-changed sheet starts each shown switch at the member's saved value, so an iPhone member already
  in a gym starts OFF and turns it on only by choice (never on silently). Settings shows the "Reminders" row on iPhone;
  on iPhone that page shows only `GymMessagesSwitch` and the existing `NOT_ON_IPHONE_YET` line (gym and workout
  reminders stay Android-only: shop/gymReminders.ts:80). Help and in-app pointers to Settings, then Reminders, stay
  true on both phones.
  Build (iPhone try-out 1, 21 Dec 2026): the row's line under "Reminders" on iPhone reads "Gym messages on" or
  "Gym messages off" (settingsLines.ts gymMessagesLine), never Android's "Reminders off".
- R2 Address clean-up on iPhone (critic A1): `startPushTokenSync` runs on iPhone too (noticeTaskSync.ts:52-56 split:
  the background task stays Android-only; the token sync, which removes the address when the switch turns off, runs
  on both). `getReady` (pushToken.ts:54-61) registers the background push task on Android only.
- R3 Lost, not left (critic A2): the sender marks a note done before it sends (0054:214; 0038:219-224). With no Apple
  key, a 429 or a 5xx, that iPhone pop-up is lost and logged `[push] apple <status> <reason>`; the member sees the
  message in the app at the next open. Android is never held back. This replaces D5's "left for the next run".
- R4 Never send an Apple address to Google (critic A3, promises A2): every send path routes by address shape: member
  notes and gym notices (push.js) and help replies (deploy/hq/api.js:413 `sendOne`). The Google path skips a 64-hex
  address and never drops it on Google's 400 (push.js:220). The HQ Worker with this change goes live before any app
  build that saves 'ios' addresses, and never rolls back past it.
- R5 Reminders are not pop-ups (critic A4): GymSettings.tsx:167 is the "Reminders from my gym" switch: it keeps
  `ensureAlertPermission()`. Only GymSettings.tsx:125 (messages) moves to `ensureGymNoticePermission()`. L2 means every
  pop-up the gym server sends.
- R6 Said no (critic A5): the "Notifications are off" hint under the switch (GymSettings.tsx:113,134) reads
  `iphoneAlertPermission()` on iPhone. After a member allows notifications later in iPhone Settings, the address is
  saved at the next return to the app (existing front save).
- R7 1b (critic A6): this change updates 1b's test `pushTokenAfterTerms` case "iPhone -> no save" to "iPhone -> one
  save". "1b has shipped" (D10, task 3.2) means: 1b's terms version is in an app build released to members.
- R8 A bad key never starves Android (critic A7): each Apple retry counts in the run's call budget (push.js:363,441);
  after a second token 403 in a run, Apple sends stop for that run.
- R9 Quiet during a workout (critic B): as Android (shop/gymPopup.ts:53), a gym banner during a live workout has no
  sound. Paths: WorkoutPresenceHost is in tracker/components/; the tap route reader is workoutAlerts.ts:645-648.
- R10 Probe (critic B): pass needs Apple's JSON `reason` and an `apns-id` header; a wrangler sign-in or permission
  error means "the probe could not run" (report it), not "Apple failed". Question 1 B (Expo) would also need a
  database change (Expo addresses fail 0038:122).
- R11 Apple token: `iat` is aligned to 40-minute windows (floor(now / 2400) * 2400), so every Worker copy uses the same
  window and Apple sees at most one new token per 40 minutes. A `TooManyProviderTokenUpdates` answer is logged and
  shown in the live journey.
- R12 Proofs (critic B): the HQ Worker is deployed by hand (deploy/hq/wrangler.jsonc:3); proof is the `wrangler
  deploy` version id. The entitlement proof prints the EXPORTED app's entitlements (`codesign -d --entitlements :-`
  on the app inside the exported .ipa), a new step after export in ios-release.yml. The key tool sets secrets with
  `wrangler secret put <NAME> --name forgeai-hq` (no folder; replaces D12's folder choice).
- R13 Owners' data agreement (promises S2): docs/legal/data-agreement.body.html:14 names only Google Firebase as a
  carrier, and :21 promises "We tell you in the admin app before we add a new company that sees your records."
  Question 3 (his): A re-accept (Version, TERMS_VERSION and `updatedTermsWords` in apps/dashboard/src/crm/auth/
  terms.ts:25,70, a `_terms_versions` migration, as R-861 did; a live database change he names) or B tell first (an
  ADMIN_NEWS line and a dated line in the agreement's carrier list at least 7 days before the App Store build with
  this change; no re-accept, no database change). My pick: B, because it keeps the promise as written with no owner
  friction. DECIDED 18 Dec 2026 (his words "F444: all my picks"): B. No re-accept, no migration.
  Changed 24 Dec 2026 (review find 1): real members also install from the public TestFlight link, so the 7 days count
  for the public TestFlight build too, not only for the App Store build. The date is "after 12 January 2027": the panel
  deploy goes out on or before 5 Jan 2027. A later deploy moves the date in every place named in tasks.md 5.7.
- R14 Notice and promises (promises A1-A6, B1-B4): data-flows.json row `gym-popups-fcm` (668-687) adds
  api.push.apple.com and api.sandbox.push.apple.com, `deploy/hq/apns.js` in `in`, platform "server, Android, iPhone",
  Apple's hold (up to 6 hours if the phone is off) and the `APNS_*` secrets; row `member-push-token` "what" becomes
  "The code that lets the gym's pop-ups reach this phone". privacy.body.html:302 drops "(Android)"; the Apple row
  (:185, Hindi :185) "What it gets" adds "the code for this iPhone; the pop-up text"; line 103's "Notifications"
  becomes "Reminders". The re-ask sheet's "What changed" list (termsReask.ts:137-149) gets the "What changed" line of
  D10. Run `scripts/legal_pages.py` to rebuild apps/dashboard/public/privacy.html and data-agreement.html. Help ids:
  `answer-member-messages` and `answer-member-questions` (helpArticles.js:356,371). App Store docs:
  docs/ios/APP-STORE-LISTING.md:143 (review notes: gym messages), :180 (Device ID: push address for gym pop-ups);
  docs/ios/APP-STORE-SETUP.md:11 (Push capability); docs/ios/PARITY.yaml:209-213 (gym push done on iPhone).
- R15 Consent words name offers (promises A5, Apple App Review 4.5.4; member-words with Gemini, facts fixed by hand):
  joinSharing.ts:92 becomes "Messages: news and offers from your gym, like new opening hours, a holiday or a discount,
  and the gym's replies to you pop up on your phone."; termsReask.ts:125 becomes "When "Messages" is on and your phone
  allows notifications, your gym's news and offers, like new opening hours, a holiday or a discount, and its replies
  to you pop up on your phone." Same words on Android and iPhone. The off switch is R1.

## Decisions after the code review (24 Dec 2026; these win over D1-D13 and R1-R15 where they differ)

- R16 Never asked (changes R6): on an iPhone that was never asked, the row under "Messages from my gym" shows, with the
  words 'Messages from your gym do not pop up yet' and 'Tap here, then tap "Allow". Your iPhone then shows them.'; the
  tap asks Apple's question. After "Continue" on the terms sheet with "Get news from your gym" on, the iPhone asks too
  (`askAfterTerms`, termsTickRun.ts), at most once in an app run. Android keeps its moments (L3, F450).
- R17 One token (changes R11 and D5): the signing promise is kept, so phones sent to at the same time share one token;
  another Worker copy can still sign its own. After a token 403 the new token carries the time now. The run stops for
  Apple only when the NEW token is refused; phones refused together with the first one lose that pop-up, with no stop.
- R18 The address shape is 64 to 200 hex characters, whole bytes (Apple says that the length can change).
- R19 Google refuses (changes the "nothing is claimed" rule, only when Apple's key is on the server): a missing or
  refused Google key (400, 401, 403) skips only the Google addresses; messages and member notes go on to iPhones. An old
  kept pass is asked for again once in the run. When Google only does not answer (time limit, 429, 5xx), nothing is
  claimed and the next minute tries again: a claimed Android pop-up would be lost, and a member note has no second way.
- R20 Switch off (changes R2): the iPhone stops taking pop-ups at once (`unregisterForNotificationsAsync`), also without
  internet; the server forgets the address when it is reached. The open-app banner shows a gym pop-up only from the
  member's gym and with the switch on; the MettleUp team's reply always shows. With the switch off a help question sends
  no address, so its reply does not pop up; with it on, the iPhone registers again when a question is sent. The same when
  the member leaves the gym and the gym cannot be told yet (`leaveGym`): the iPhone stops at once, the next join starts it.
- R21 After one failed read of Apple's address, the app asks the iPhone's own module: the library repeats the failure
  until the app restarts.
- **R22. The switch (25 Dec 2026).** This change lands with the other night work, but gym owners were told that iPhones get
  pop-ups after 12 January 2027, and he has not tried them on his iPhone yet. So the iPhone part is in the code and
  switched off in every normal build: `apps/mobile/src/shop/iphoneGymAlerts.ts`, `iphoneGymAlertsOn()`. While off, an
  iPhone works as before this change: no question for gym messages, no address read or saved, no banner, no "Reminders"
  row, no "messages" choice in the joins and the terms sheet. A choice that is not shown is saved off, as before, so
  opening the switch later turns nothing on for a member who chose nothing there. The checks stand in the shared
  functions, not in their callers. Android never asks the switch. The trial ios-f444 opens it in its own test build with
  the stand-in 'iphoneGymAlerts' (ios.yml, TRIAL_SWITCHES). To open it for members: `OPEN = true` (task 5.10).
  ios-release.yml writes no stand-in, so the TestFlight build of his preview needs a way to open the switch: task 5.10.
