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
- D2 Which sender: push.js picks by the address's shape. `/^[0-9a-f]{64}$/i` is an Apple address; anything else is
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
  sites (GymFirstJoin.tsx:193, gymFirstApi.ts:397, InviteScreen.tsx:191, GymSettings.tsx:125,167) call it instead of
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
  "What changed" adds "Pop-ups from your gym now reach iPhones too, if you turn on "Messages from my gym" and allow
  notifications. Apple's push service makes a code for your iPhone and carries the gym's name and message to it, as
  Google Firebase does on Android."; the Hindi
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
- D13 Order of going live (L5), all after his "release": (1) the HQ Worker with the Apple sender and its 2 secrets
  (harmless: no iPhone addresses yet); (2) the TestFlight build; (3) live reads; (4) the App Store build with his
  usual release. The owner "What's new" line rides the next panel deploy after step 3.

## Words (member-words; final)

| Who | Where | Words |
|---|---|---|
| Member | Apple's pop-up | Apple's own words ("MettleUp Would Like to Send You Notifications"); no app text |
| Member | a gym pop-up | the same title and line Android shows (push.js builders, unchanged) |
| Member | What's new (app release) | Messages from your gym now pop up on iPhones too, as they do on Android. To get them, keep "Messages from my gym" on when you join a gym, and allow notifications if the app asks. |
| Owner | What's new (ADMIN_NEWS) | Your replies, offers and other messages now pop up on members' iPhones too, as they do on Android. You do not need to do anything new; members get them if they allow notifications. |
| Owner | help article on replies | Your reply pops up on the member's Android phone or iPhone with your gym's name and message, if they turned on "Messages from my gym" and allowed notifications. You do not need to do anything extra. |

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
