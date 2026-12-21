# Design: ios-store-review

Every choice is made here; tasks.md only carries it out. Code read on origin/main cad85052d (21 Dec 2026).

## A. Part 1: "Delete my account" also removes the Apple link (Apple 5.1.1(v))

### A1. Today
- Settings > Your data > Backup and restore > "Delete my account" (AccountCard.tsx `remove`) and Settings > Erase >
  "Delete my account" (DataCard.tsx `onChoose('phone-and-account')`) both call `useAccount.getState().deleteAccount()`
  (store/accountStore.ts:358) -> `deleteAccount()` (cloud/account.ts:236) -> `apiAccountDelete()` (cloud/copyApi.ts:120,
  RPC `member_account_delete`, Supabase, signed in). Answer 'deleted' or 'kept' (the login is also a gym role).
- The under-18 delete: `startUnder18Delete` (cloud/under18Run.ts) at "Delete and continue", retried on every app open.
- Nothing anywhere tells Apple. `signInWithApple` (cloud/appleSignIn.ts) keeps no Apple code or token on any server.

### A2. Decision: confirm with Apple at delete time, revoke at once, store nothing
Chosen over R-1057's stored refresh token (see proposal, Mentor view). Flow on iPhone, account with an Apple identity:
1. The delete question (existing dialog) shows one more line (W1) when the stored account's `way` is 'apple'.
2. After "Delete account": `cancelAppleLink('delete')` (new, cloud/appleRevoke.ts) reads the signed-in user
   (`getSupabase().auth.getUser()`); if `user.identities` has no `provider === 'apple'` it returns 'none'.
3. Else on iPhone it calls `AppleAuthentication.signInAsync({ requestedScopes: [] })` (no nonce needed: the identity
   token is not used). Closed sheet (code ERR_REQUEST_CANCELED) -> 'closed'. Any other throw -> 'notDone'.
4. It POSTs `{ code: credential.authorizationCode }` to `https://app.mettleup.fit/api/account/apple-revoke` with header
   `Authorization: Bearer <session.access_token>`, 15 s timeout. Answer `{ ok: true, revoked: true }` -> 'done'; anything
   else (no answer, `ok: false`) -> 'notDone'.
5. `deleteAccount()`: 'closed' -> throw `AccountError(ACCOUNT_WORDS.appleClosed, 'delete: Apple sheet closed')` BEFORE
   the copy is halted (nothing changes; the copy goes on). 'done' / 'none' / 'notDone' -> the delete runs exactly as
   today (L2: the delete never waits on Apple). The Apple step runs BEFORE `stopWatchingCloudCopy()`.
6. `deleteAccount()` returns `{ what: 'deleted' | 'kept', appleLeft: boolean }`; appleLeft = 'notDone', or (Android and
   the account has an Apple identity). accountStore maps it: words = base words + (appleLeft ? ' ' + appleLeftLine) where
   appleLeftLine is W3 on iPhone and W4 on Android. 'kept' still revokes (L1).
7. Android, account with an Apple identity (made on iPhone with Apple, later Google on the same email): no Apple sheet
   exists (L6). Step 3 is skipped; the delete runs; the done line adds W4.
8. Under-18 (L3): `startUnder18Delete` calls `cancelAppleLink('under18')` once, before the job's first try, only at the
   tap (never on the app-open retries). On 'closed' or 'notDone' the delete STILL runs (the law needs it); the
   under-18 done line ('deleted') adds W3 (iPhone) or W4 (Android) when the result was 'closed', 'notDone' or Android
   with an Apple identity. The job keeps a flag `appleLeft` in its saved state so the line survives a restart.

### A3. Worker route POST /api/account/apple-revoke (new file deploy/panel/appleRevoke.js)
- Off unless secrets APPLE_SIGNIN_KEY (the .p8 text) and APPLE_SIGNIN_KEY_ID exist: answer 503 `{ ok: false, error: 'OFF' }`.
- Only POST, body <= 2000 bytes, JSON `{ code: string }` of 10-200 chars `[A-Za-z0-9._-]`; else 400 BAD_REQUEST.
- Who asks: GET `${SUPABASE}/auth/v1/user` with headers `apikey: KEY`, `Authorization: <the request's header>`. Not
  200 -> 401 `{ ok: false, error: 'SIGN_IN' }`. The Apple identity: `user.identities.find(i => i.provider === 'apple')`;
  its `identity_data.sub` (fallback `id`). None -> 200 `{ ok: true, revoked: false, reason: 'NO_APPLE' }`.
- client_secret: ES256 JWT, header `{ alg: 'ES256', kid: APPLE_SIGNIN_KEY_ID }`, claims `{ iss: '6LR22K4WZ9',
  iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: 'com.mettleup.app' }`, signed with
  `crypto.subtle.importKey('pkcs8', <DER from the PEM body>, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])`
  and `crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ...)` (WebCrypto's raw r||s is what JWT needs).
- Swap: POST `https://appleid.apple.com/auth/token`, form `client_id=com.mettleup.app, client_secret, code,
  grant_type=authorization_code`. Not 200 or no `refresh_token` and no `access_token` -> 502 `{ ok: false, error:
  'APPLE_SWAP' }`. Decode the `id_token` payload (base64url JSON; no signature check: it came straight from Apple over
  TLS); its `sub` must equal the identity sub, else 403 `{ ok: false, error: 'NOT_SAME_APPLE_ID' }` and no revoke.
- Revoke: POST `https://appleid.apple.com/auth/revoke`, form `client_id, client_secret, token=<refresh_token, else
  access_token>, token_type_hint=<refresh_token|access_token>`. 200 -> `{ ok: true, revoked: true }`; else 502
  `{ ok: false, error: 'APPLE_REVOKE' }`. Each Apple call has a 10 s timeout.
- Logs: one line per call: `[apple-revoke] <outcome>`; never the code, a token, the sub or an email.
- worker.js: one line `if (url.pathname === '/api/account/apple-revoke') return handleAppleRevoke(request, env, { supabase: SUPABASE, key: KEY });`
  placed right after the `/api/crash` line, plus the import.

### A4. Words (final: member-words skill with the Gemini style pass, 21 Dec 2026; facts checked after it)
- W1 `ACCOUNT_WORDS.deleteAppleConfirm`: "When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple"."
- W2 `ACCOUNT_WORDS.appleClosed`: "We did not delete your account because you closed Apple's screen. To delete it, tap "Delete my account" again and confirm with Apple."
- W3 `ACCOUNT_WORDS.appleLeftIphone`: "We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple"."
- W4 `ACCOUNT_WORDS.appleLeftAndroid`: "Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple"."
- `deleteAccountBody(appleSubscription, appleAccount)`: body, then W1 when appleAccount, then the existing Apple
  subscription line when appleSubscription. AccountCard passes `appleAccount = onIphone() && account?.way === 'apple'`.
- DataCard.tsx:229 compares `said === ACCOUNT_WORDS.deletedKeptSignIn`; it becomes
  `said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)` (the Apple line may follow).

### A5. Legal and help words (English and Hindi)
- docs/legal/privacy.body.html line 62 ("With Apple (iPhone only)"), append: "When you delete your account in the app,
  we also ask Apple to remove MettleUp from Sign in with Apple. Apple asks you to confirm first. We do not keep any Apple
  key or token for this." Hindi file docs/legal/privacy-hi.body.html, the same item, append: "जब आप ऐप में अपना खाता डिलीट
  करते हैं, तो हम Apple से भी MettleUp को Sign in with Apple से हटाने के लिए कहते हैं। पहले Apple आपसे पुष्टि करवाता है।
  इसके लिए हम Apple की कोई key या token नहीं रखते।" Add a change-log line at the top of the existing "What changed"
  list, dated the build day: "Deleting your account in the app now also removes MettleUp from Sign in with Apple." Then
  regenerate with `python scripts/legal_pages.py` (it writes apps/dashboard/public/privacy*.html).
- apps/dashboard/public/delete-account.html, after the Apple sentence of the email path (line 30), add: "We cannot
  remove Sign in with Apple for you by email. To remove it yourself: on iPhone, open Settings, tap your name, then
  Sign-In & Security, then Sign in with Apple; or sign in at account.apple.com." And in the in-app steps list, after
  "Tap Delete my account.", add an item: "On iPhone, if you signed in with Apple, confirm with Apple. This also removes
  MettleUp from Sign in with Apple."
- docs/legal/data-flows.json: add the flow "Apple sign-in servers: account delete" (data: a one-time Apple code; kept:
  nothing). deploy/panel/helpArticles.js: in the delete-account article, the same two sentences as the delete page
  in-app item.

## B. Part 3: the review number with a fixed code (Apple 2.1, Google Play's reviewer too)

### B1. Today
Every app verify (Find my gym, join verify, VerifyMembership, phone sign-in) calls `startCheck` (shop/findGymApi.ts)
-> Worker POST /api/phone-code/inbound/start {purpose 'member'} -> the member sends WhatsApp "MettleUp code 123456" to
our business number 8690560741 -> Meta's webhook marks the row verified -> `checkStatus` polls GET .../status every 3 s
-> 'verified' + a 15-minute proof. Then the join (gymFirstApi) hands the proof to `member_claim_phone`, which links the
gym's list member whose number AND first name match, with a running plan (0133 rule). Change 1a makes the join tap open
WhatsApp at once (no "Open WhatsApp" step first).

### B2. Decision
- The review number = the 10 digits of `WHATSAPP_INBOUND_NUMBER` (8690560741, MettleUp's own WhatsApp business number):
  nobody else holds it, and the webhook can never verify it (it would have to message itself). No new var.
- On when the secret REVIEW_PHONE_CODE (6 digits) exists; off otherwise (the number then behaves like any number).
- start: when the typed number is the review number, purpose is 'member', and REVIEW_PHONE_CODE exists: the per-number
  limit is skipped (reviewers and our tests use it many times a day); the per-network-address limit (10 an hour) stays;
  the row is made as today; the answer adds `review: true`. Every other answer is unchanged.
- NEW POST /api/phone-code/inbound/review `{ id, code }`: finds the row by id (as status does); the row's phone_key must
  equal the review number's key, state live, not expired, else 400 `{ error: 'NOT_REVIEW' }`. Code compared with
  `sameText` to REVIEW_PHONE_CODE. Right: the row becomes 'verified' exactly as a WhatsApp message does
  (`sealPhone` + the same UPDATE as the webhook, phoneInbound.js:348-349), answer `{ ok: true }`; the app's next status
  poll gets the proof as usual. Wrong: wrong_msgs + 1 (dead at MAX_WRONG, then status says 'too_many'), answer 400
  `{ error: 'WRONG_CODE', triesLeft }`.
- Log: every start and every review answer writes one D1 row into the new table `review_number_uses (at INTEGER,
  what TEXT, ok INTEGER, ip_key TEXT)` (what: 'start' | 'code'), D1 migration deploy/panel/migrations/0021_review_number_uses.sql,
  kept 1 year (the daily cron deletes older rows, beside deleteOldPhoneCodes in worker.js's daily part), plus a log line
  `[review-number] <what> ok=<0|1>` (never the code).
- Demo gym only (L4): the code proves only this one number, and the number sits only on Crispy Curves' list (list member
  "Review Apple", a 10-year plan, added by the build chat in the panel as the gym's owner). Find my gym and the claim
  therefore find and link only Crispy Curves. A review proof at another gym gets that gym's "not on the list" card.
  Phone sign-in with the review number is refused in the app (below), so no phone account can ever hold it (which
  would make every later reviewer see "This number is on another account", 0164).
- App: `checkStartFrom` (shop/findGym.ts) keeps `review: raw.review === true` on CheckStart. New `sendReviewCode(id, code)`
  in shop/findGymApi.ts -> POST .../inbound/review, answers 'ok' | 'wrong' (with triesLeft) | 'offline' | 'refused'.
- WaCheckWaiting.tsx gets prop `reviewAllowed?: boolean` (default true). When `start.review`:
  - reviewAllowed true: instead of the "To <number>: MettleUp code …" line and the Open WhatsApp button it renders the new
    `ReviewCodeBox` (onboarding/components/ReviewCodeBox.tsx): line R1, a 6-digit number box (label R2,
    textContentType oneTimeCode, testID review-code-input), button R3 (testID review-code-verify, loading while sending).
    'ok' -> nothing more (the screen's 3-second status poll finishes the verify as today). 'wrong' -> R4 under the box.
    'offline' -> the existing offline words of that screen. 'refused' -> R5.
  - reviewAllowed false (PhoneBackup.tsx and WelcomePhone.tsx, the two phone SIGN-IN screens): R6 instead of the
    button, and no code box.
  - Every place that opens WhatsApp by itself after a start (today `onOpen`; after 1a also the automatic open in the
    join step) first checks `start.review` and does not open WhatsApp.
- Words (reviewer only, English only, no Hinglish: R1-R6):
  R1 "This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp."
  R2 "6-digit review code"; R3 "Verify"; R4 "That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again."
  R5 "We turned off the review code. Write to us at contact@mettleup.fit."
  R6 "You cannot sign in with the app review phone number. Enter your own mobile number to sign in."
- Review notes (docs/ios/APP-STORE-LISTING.md section 2 item 4) become: "To see the gym features, open the Gym tab and
  join the demo gym with the code 3A9DE2. On the join screen, type the first name Review and the last name Apple. For
  the mobile number, type REVIEW_NUMBER. Instead of a WhatsApp message, the app then asks for a review code: type
  REVIEW_CODE." REVIEW_NUMBER = 8690560741 may be written in the file; REVIEW_CODE never (L4).

## C. Part 4: the iPhone share picture at the right size (T155)

### C1. Cause (proven by reading react-native-svg 15.15.4, apple/Elements/RNSVGSvgView.mm)
`toDataURL(cb, { width, height })` on iPhone makes a canvas of width x height POINTS at the screen scale (3 on most
iPhones, so 3 times the pixels) but draws the view at its ON-SCREEN size (`drawToContext:withRect:[self bounds]`), the
small preview (about 330 points wide). Result: a 3240-pixel-wide picture with the workout in its top-left corner.
Android draws into the asked size, so Android is right. Same call for every share picture (finish, saved workout,
monthly report, Profile feed, before/after photos: all use ShareSheet.tsx).

### C2. Decision (pure JS, iPhone only, no native patch)
- New pure helper in tracker/share/exportSize.ts: `exportBox(picture: {width,height}, os, scale)` -> Android:
  `{ width: picture.width, height: picture.height, draw: picture.width }`; iPhone: `{ width: picture.width / scale,
  height: picture.height / scale, draw: picture.width / scale }` (points; the canvas then has exactly picture.width x
  picture.height pixels). scale = `PixelRatio.get()`.
- ShareSheet.tsx, iPhone only: the SceneSvg is laid out at `draw` points wide (so its bounds equal the export size)
  inside a `View` of `previewW` x preview height with `overflow: 'hidden'`, and shown small with
  `transform: [{ scale: previewW / draw }]` and `transformOrigin: 'top left'`. The transform changes what the eye sees,
  not the view's bounds, so the export draws the full picture. toDataURL gets `{ width: box.width, height: box.height }`.
  Android keeps today's render and call, unchanged.
- After the PNG is written, a log line reads the PNG header (bytes 16-23, pure helper `pngSize(base64)` in
  exportSize.ts): `console.log('[share] picture ' + w + 'x' + h)`; when w,h differ from the picture size:
  `console.warn('[ForgeErr] share picture size ' + w + 'x' + h + ' wanted ' + pw + 'x' + ph)`. This line is the device
  proof (the simulator log the iPhone run already keeps).

## D. Part 2: R-1062 (decision waits for question 1)
If he picks 1A: nothing here; the next change "account-recovery-by-phone" is planned right after (R-808 slice 1 app
side, design pictures, his "yes, R-808 live"). If he picks 1B: this change stops and is re-planned with D added.

## E. Part 5: F356 (decision waits for question 2)
If 2A: nothing built; tracker row F356 says "Waiting for your iPhone check". If 2B: one task (photos/index.tsx: on
AppState 'background' the open viewer swaps the full-size image for its thumbnail; on 'active' it swaps back) and the
proof is two nightly ios-save-to-gallery steps saying "MettleUp is still running after Save to phone gallery".

## F. Stale fixes
- cloud/ageRule.ts:73-75: `signInNeeded` returns "We cannot delete your saved copy while you are signed out. Sign in so we can delete it." on both phones (the iPhone
  branch and its R-715 comment go). Test apps/mobile/test/cloud/ageRule.test.ts and test/lib/r715Iphone.test.ts and
  test/words/r910Words.test.ts are searched for the old words and updated in the same commit.
- docs/OWNER-INBOX.md: T55 -> Done ("Built: Settings > Your data > Backup and restore > Delete my account, and the
  under-18 delete (R-630, R-680). Closed 21 Dec 2026 by ios-store-review planning."); T155 drops "Fixed with T150" and
  links this change.

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| iPhone member, Apple account, online | delete question with W1; Apple's confirm sheet; done line | delete; or close Apple's sheet and keep the account (W2) |
| iPhone member, Apple account, Apple not reachable / key not set | done line + W3 | remove the link in iPhone Settings |
| iPhone member, Google or phone account | today's delete, no Apple sheet | delete as today |
| Android member, account with an Apple link | today's delete + W4 | remove the link at account.apple.com |
| Android member, no Apple link | today's delete | as today |
| Reviewer (any phone) typing the review number at verify | R1, code box, Verify | verify with the review code, join the demo gym |
| Anyone typing the review number at phone sign-in | R6 | use another number |
| iPhone member sharing a picture | the preview as today; the shared file at the picked size | share |

## Other side

| Action | Who must know | What they see | How told, how fast |
|---|---|---|---|
| Member deletes (Apple account) | Apple | MettleUp leaves her Apple ID's Sign in with Apple list | our server tells Apple within 15 s of the tap |
| Member deletes | her gym | as today (no change) | as today |
| Reviewer verifies with the review code | Crispy Curves desk | the list member "Review Apple" shows as using the app, as for any member | as today (panel refresh) |
| Review code used | MettleUp | a D1 log row | at once |

## Source of truth and refresh
Apple identity: Supabase auth user identities (read at the moment of delete). Review mode: the Worker (the number +
the secret), told to the app in the start answer. Share size: the picture's own size (framedScene). Nothing polls new.

## Android and iPhone differences
Part 1: Apple sheet and revoke only on iPhone; Android adds W4 when the account has an Apple link. Part 3: same on both.
Part 4: iPhone only; Android code path untouched. Under-18 words: now the same on both.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| cloud/account.ts deleteAccount | AccountCard, DataCard (Erase "phone-and-account"), accountStore | still works: delete for a Google account | test/cloud/accountWords.test.ts, test/onboarding/eraseQuietRetry.test.ts (existing, rerun) + new test/cloud/appleRevoke.test.ts |
| accountStore deleteAccount words | DataCard kept-sign-in compare | still works: erase with a kept gym login says "This phone is cleared." | test/onboarding/eraseQuietRetry.test.ts (existing) + new case with the Apple line |
| under18Run.ts | app open retries, ProfileCard age | still works: under-18 delete retries on app open without an Apple sheet | test/cloud/under18Job.test.ts (existing) + new case |
| WaCheckWaiting.tsx | find-gym, PhoneBackup, WelcomePhone, VerifyMembership | still works: a normal number shows the WhatsApp step | test/onboarding/waCheckPhase.test.ts + new reviewCode.test.ts; flow uat-r658-wa-check (existing, Android) |
| findGym.ts checkStartFrom | every verify | still works: a start answer without `review` parses as today | test/shop/findGym.test.ts (existing) + new case |
| phoneInbound.js start/status + new review | panel Forgot PIN, new-gym check, join web page (/m/), member app | still works: a normal number's start, limits and webhook verify | deploy/panel/phoneInbound.test.mjs (existing) + new cases |
| worker.js route list | every /api route | still works: /api/crash and /api/help answer as before | deploy/panel worker tests (existing) |
| ShareSheet.tsx | finish, saved workout, monthly report, Profile feed, before/after | still works: Android share picture unchanged; preview looks the same on iPhone | test/tracker/phase3PhoneReview.test.ts, r690BoxesAfterTurn.test.ts, shareFrame.test.ts (existing) + new test/tracker/exportSize.test.ts; iPhone flow ios-share-r858 |
| ageRule.ts under18DeleteWords | ProfileCard, BackupReminderCard, WelcomeScreen | still works: the other under-18 lines (pending, offline, failed, deleted) unchanged on both phones | test/cloud/ageRule.test.ts |
| privacy, delete page, help, data-flows | website, Play Data Safety, App Store privacy | still works: legal pages build | scripts/legal_pages.py check in CI |

## Shared files (other chats building now)
- WaCheckWaiting.tsx, worker.js: change 1a (onboarding-signup-fixes) changes them. worker.js: also F396
  (gym-links-open-the-app). helpArticles.js: 1a, 1b, F444, F396. This change's tasks for these three files start only
  after 1a, F396 (and for helpArticles.js 1b and F444) are on origin/main; the builder rebases first.
- Not shared: account.ts, appleSignIn.ts, appleRevoke.ts (new), accountStore.ts, AccountCard.tsx, DataCard.tsx,
  under18Run.ts, ageRule.ts, findGym.ts, findGymApi.ts, ShareSheet.tsx, exportSize.ts (new), phoneInbound.js,
  appleRevoke.js (new), D1 migration 0021 (new), legal pages. Frozen CI files (ci.yml, ios.yml, qa-device.yml, ...): not
  touched.

## Test parts this change needs (for the cloud slot)
CI (unit tests, type check, panel Worker tests). iPhone flows: ios-share-r858 (share picture), ios-first-screens (sign
in screen still works). Android parts: uat-rel-r632-erase, uat-rel-r704-b-erase and
uat-r658-wa-check. No new phone flow file (ios.yml is frozen; the share proof is the log line in an existing flow).
Deploy: panel Worker (two routes) + D1 migration 0021. No Supabase change.
