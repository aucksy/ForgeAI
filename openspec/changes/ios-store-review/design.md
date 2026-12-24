# Design: ios-store-review

Every choice is made here; tasks.md only carries it out. Code read on origin/main cad85052d (21 Dec 2026). Round 2:
rewritten after the critic and promises reviews (review.md); every finding is answered there.

## A. Part 1: "Delete my account" also removes the Apple link (Apple 5.1.1(v))

### A1. Today
- Settings > Your data > Backup and restore > "Delete my account" (AccountCard.tsx `remove`) and Settings > "Erase or
  start over" > "Delete my account" (DataCard.tsx `onChoose('phone-and-account')`, question `eraseBody`, done line
  `eraseDoneLine`) both call `useAccount.getState().deleteAccount()` (store/accountStore.ts:358) -> `deleteAccount()`
  (cloud/account.ts:236): stop the copy and wait (fail -> resume, throw), `apiAccountDelete()` (RPC
  `member_account_delete`, signed in), clear the copy tables, sign out. Answer 'deleted' or 'kept' (gym role login).
- The under-18 delete: `startUnder18Delete` (cloud/under18Run.ts) after "Delete and continue" (cloud/under18Ask.ts),
  retried on every app open and after "Sign in once to delete" (accountStore.ts:182-199 runs `runUnder18Job`).
- Nothing anywhere tells Apple. Apple's user id stays in the iPhone keychain (APPLE_USER_KEY) after sign-out and delete.

### A2. Decision: ask Apple for a one-time code at delete time; the Worker deletes, then revokes; nothing is stored
Chosen over R-1057's stored refresh token (proposal, Mentor view). "Apple account" below = the signed-in user has an
identity with `provider === 'apple'` (read with `getSupabase().auth.getUser()`); when that read fails, it counts as
an Apple account if the stored account's `way` is 'apple' or APPLE_USER_KEY is in the secure store, else not.

Delete my account (both entry points), in this order inside `deleteAccount()`:
1. Stop the copy and wait, exactly as today (a running copy that does not finish -> resume, throw, nothing changed).
2. Read "Apple account" (above).
3. Not an Apple account -> today's direct `apiAccountDelete()`. appleLeft = false.
4. Apple account on Android -> today's direct delete. appleLeft = true (W4).
5. Apple account on iPhone -> `AppleAuthentication.signInAsync({ requestedScopes: [] })` (Apple's sheet; no nonce).
   Closed (ERR_REQUEST_CANCELED) -> resume the copy, throw `AccountError(ACCOUNT_WORDS.appleClosed)`: nothing changed.
   Any other error -> today's direct delete, appleLeft = true (W3).
6. With Apple's `authorizationCode`: POST `https://app.mettleup.fit/api/account/delete-apple` `{ code }`, header
   `Authorization: Bearer <session.access_token>`, 25 s timeout. The Worker (A3) deletes the account and THEN revokes,
   so Apple is never told about an account that stays. Answers:
   - `{ ok: true, account: 'deleted'|'kept', revoked: true }` -> done, appleLeft = false.
   - `{ ok: true, account, revoked: false }` -> done, appleLeft = true.
   - 503 `{ error: 'OFF' }` (the Apple key is not set) -> today's direct delete, appleLeft = true.
   - `{ ok: false, failure: 'offline'|'server'|'sign-in' }`, a timeout or no answer -> resume the copy, throw the
     existing `copyFailureWords(failure)` words: nothing was deleted (the Worker deletes before it revokes and never
     revokes after a failed delete). A retry asks Apple again.
7. After a done delete: clear the copy tables, LAST_USER_KEY, MERGE_PENDING_KEY as today, delete APPLE_USER_KEY from
   the secure store, sign out. Return `{ what: 'deleted'|'kept', appleLeft }`.
Also: `signOutAccount()` deletes APPLE_USER_KEY (the keychain keeps nothing after sign-out; data-flows line 379).

Known edge (accepted, written in review.md): the Worker deleted but its answer was lost (25 s timeout) -> the app says
"not deleted"; a retry then finds no signed-in user and the existing failure words show; the account IS deleted.

Under-18 delete (L3):
- At "Delete and continue" (startUnder18Delete, a NEW job only), signed in, Apple account on iPhone: Apple's sheet
  first. Code -> POST `https://app.mettleup.fit/api/account/apple-revoke` `{ code }` (revoke only; the under-18 job
  always deletes the account itself, on this or a later try, so revoking first is safe here). Closed sheet, error, or
  answer not `revoked: true` -> the job goes on; appleLeft = true.
- Signed out at the tap, or Android: no sheet; appleLeft = true when "Apple account" is known offline (way 'apple' or
  APPLE_USER_KEY), else false.
- The job saves `appleLeft` (additive field in under18Job.ts) so the 'deleted' line keeps the Apple line after a
  restart. The app-open retries and "Sign in once to delete" never show Apple's sheet.

### A3. Worker (new file deploy/panel/appleRevoke.js, three routes)
Shared steps:
- Off unless secrets APPLE_SIGNIN_KEY (the .p8 text) and APPLE_SIGNIN_KEY_ID exist: 503 `{ ok: false, error: 'OFF' }`.
- Only POST, body <= 2000 bytes, `{ code }` 10-200 chars of `[A-Za-z0-9._-]`; else 400 BAD_REQUEST.
- Who asks: GET `${SUPABASE}/auth/v1/user`, headers `apikey: KEY`, `Authorization: <the request's header>`. Not 200 ->
  401 `{ ok: false, failure: 'sign-in' }`, Apple never called. The Apple sub = the identity with provider 'apple':
  `identity_data.sub`, fallback `id`. None -> see each route.
- client_secret: ES256 JWT, header `{ alg: 'ES256', kid: APPLE_SIGNIN_KEY_ID }`, claims `{ iss: '6LR22K4WZ9', iat,
  exp: iat + 300, aud: 'https://appleid.apple.com', sub: 'com.mettleup.app' }`, signed with
  `crypto.subtle.importKey('pkcs8', <DER of the PEM body>, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])`,
  `crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, ...)` (raw r||s, as JWT needs).
- Swap: POST `https://appleid.apple.com/auth/token` form `client_id=com.mettleup.app, client_secret, code,
  grant_type=authorization_code`, 10 s. The token to revoke = `refresh_token`, else `access_token`. The `id_token`
  payload's `sub` (base64url JSON, no signature check: straight from Apple over TLS) = the code's Apple ID.
- Revoke: POST `https://appleid.apple.com/auth/revoke` form `client_id, client_secret, token, token_type_hint`
  (refresh_token | access_token), 10 s. 200 = revoked.
- Logs: one line per call `[apple-revoke] <route> <outcome>`; never the code, a token, a sub or an email.

POST /api/account/delete-apple (the delete):
1. Sign-in read (401 on failure). 2. Swap (failure -> swapped = null). 3. Delete: POST
   `${SUPABASE}/rest/v1/rpc/member_account_delete` with headers `apikey: KEY`, the request's Authorization,
   `Content-Type: application/json`, body `{}`. Not 200 -> 502 `{ ok: false, failure: 'server' }` and STOP (no
   revoke). 4. account = 'kept' when the answer's `account === 'kept'`, else 'deleted'. 5. If swapped and the code's
   sub equals the account's Apple sub -> revoke. If swapped but the subs differ (another Apple ID on this iPhone made a
   new link just now) -> revoke that token anyway (it removes the link the sheet just made) and count revoked = false
   for the account. 6. Answer `{ ok: true, account, revoked }`.
POST /api/account/apple-revoke (under-18 only): sign-in read; no Apple identity -> `{ ok: true, revoked: false }`;
swap; sub match test (mismatch: revoke the new token, revoked = false); revoke; `{ ok: true, revoked }`. Failures:
502 `{ ok: false, failure: 'server' }`.
GET /api/account/apple-revoke/selftest (live proof of the key; no member data, no input): builds the client_secret and
swaps the fixed code 'selftest.invalid'; Apple's `error` 'invalid_grant' -> `{ key: 'ok' }`; 'invalid_client' ->
`{ key: 'bad' }`; secrets missing -> `{ key: 'off' }`; anything else -> `{ key: 'unknown', apple: <error string> }`.
worker.js: import; three route lines after the `/api/crash` line:
`if (url.pathname === '/api/account/delete-apple') return handleAppleDelete(request, env, { supabase: SUPABASE, key: KEY });`
`if (url.pathname === '/api/account/apple-revoke') return handleAppleRevoke(request, env, { supabase: SUPABASE, key: KEY });`
`if (url.pathname === '/api/account/apple-revoke/selftest') return handleAppleSelfTest(request, env);`

### A4. Member words (final: member-words skill with the Gemini style pass, 21 Dec 2026; facts read after it)
- W1 `ACCOUNT_WORDS.deleteAppleConfirm`: 'When you tap "Delete account", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".'
- W2 `ACCOUNT_WORDS.appleClosed`: 'We did not delete your account because you closed Apple\'s screen. To delete it, tap "Delete my account" again and confirm with Apple.'
- W3 `ACCOUNT_WORDS.appleLeftIphone`: 'We could not remove MettleUp from "Sign in with Apple". To remove it yourself, open iPhone Settings, tap your name, then "Sign-In & Security", then "Sign in with Apple", then MettleUp, and stop using it.'
- W4 `ACCOUNT_WORDS.appleLeftAndroid`: 'Your account also uses "Sign in with Apple". To remove MettleUp from it, sign in at account.apple.com, open "Sign-In and Security", then "Sign in with Apple", then MettleUp, and stop using it.'
- `deleteAccountBody(appleSubscription, appleAccount = false)`: body, then W1 when appleAccount, then the existing
  subscription line. appleAccount (shown before any network read) = `onIphone() && (account?.way === 'apple' ||
  await hasAppleUserKey())`; `hasAppleUserKey()` is a new export of cloud/appleSignIn.ts (secure store read, false on
  error).
- Erase screen (DataCard.tsx): its question body (eraseBody, around line 309) gets ' ' + W1 under the same condition;
  an `AccountError` whose message is W2 shows W2 instead of `ERASE_WORDS.accountNotDeleted`; the done line becomes
  `eraseDoneLine(...) + (appleLeft ? ' ' + appleLine : '')` where `appleLeft` is the new accountStore field
  `lastDeleteAppleLeft` (set by deleteAccount, reset to false at its start) and appleLine is W3 (iPhone) or W4
  (Android). DataCard.tsx:229 becomes `said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)`.
- `deletedKeptSignIn`: "Your Google sign-in stays because your gym uses it." becomes "Your sign-in stays because your
  gym uses it." (true for Google, Apple and phone logins).
- Under-18: the "Delete and continue" question body (cloud/under18Ask.ts) gets ' ' + W1 under the same condition.
  `under18DeleteWords(s, os, appleLeft = false)`: 'deleted' + (appleLeft ? ' ' + (os === 'ios' ? W3 : W4) : '');
  'signInNeeded' on both phones: 'We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback.'
- Under18Status.tsx: the R-715 rule goes. On Android, today's button. On iPhone, two buttons: 'Sign in with Apple'
  (`useAccount.getState().signIn({ way: 'apple' })`) and 'Sign in with Google' (`signIn({ way: 'google' })`), each
  'Signing in…' while busy. If accountStore.signIn has no `way` option on origin/main at build time, stop and write it
  under "Open from build".

### A5. Legal, help and data map (English and Hindi; published with the panel deploy only after the self-test says key ok)
- docs/legal/privacy.body.html, section 4A item "With Apple (iPhone only)" (line 62), append: "When you delete your
  account in the app on iPhone and confirm with Apple, we also ask Apple to remove MettleUp from "Sign in with Apple".
  The one-time code Apple gives us for this is used once and not kept." Hindi (privacy-hi.body.html, the same item):
  "जब आप iPhone पर ऐप में अपना खाता डिलीट करते हैं और Apple के साथ पुष्टि करते हैं, तो हम Apple से MettleUp को "Sign in with
  Apple" से हटाने के लिए भी कहते हैं। इसके लिए Apple जो एक बार का कोड देता है, उसे हम एक बार इस्तेमाल करते हैं और रखते नहीं हैं।"
- Section 5, the Apple row (line 186), purpose cell, append: "Removes MettleUp from Sign in with Apple when you delete
  your account on iPhone." Hindi row: "जब आप iPhone पर अपना खाता डिलीट करते हैं, तो MettleUp को Sign in with Apple से हटाता है।"
- Section 6 (retention table), new row: "Log of uses of the app-review phone number | 1 year. It holds the time, the
  step, whether it worked and a coded form of the internet address. It is not linked to any member." Hindi: "ऐप-रिव्यू
  फोन नंबर के इस्तेमाल का लॉग | 1 साल। इसमें समय, चरण, सफल हुआ या नहीं, और इंटरनेट पते का कोड किया हुआ रूप होता है। यह किसी
  सदस्य से जुड़ा नहीं है।"
- Section 7, the "Your saved copy and MettleUp account" item (line 267), append: "On iPhone, if you signed in with
  Apple, Apple asks you to confirm, and we also ask Apple to remove MettleUp from "Sign in with Apple". If that does not
  work, the app tells you how to remove it yourself." Hindi: "iPhone पर, अगर आपने Apple से साइन इन किया था, तो Apple आपसे
  पुष्टि करवाता है, और हम Apple से MettleUp को "Sign in with Apple" से हटाने के लिए भी कहते हैं। अगर यह नहीं हो पाता, तो ऐप
  आपको बताता है कि आप इसे खुद कैसे हटाएं।" Its email route sentence (section 7, around line 254) gets the delete page's
  Apple email route (below), same words.
- "What changed" list, a new first line dated the deploy day: "On iPhone, deleting your account in the app now also
  asks Apple to remove MettleUp from "Sign in with Apple". We added the app-review number log to section 6." Hindi:
  "iPhone पर, ऐप में अपना खाता डिलीट करने पर अब हम Apple से MettleUp को "Sign in with Apple" से हटाने के लिए भी कहते हैं।
  हमने सेक्शन 6 में ऐप-रिव्यू नंबर का लॉग जोड़ा है।" Then `python scripts/legal_pages.py`.
- apps/dashboard/public/delete-account.html: line 30's Apple path becomes the iOS 18 path: "your iPhone shows it in
  Settings: tap your name, then Sign-In &amp; Security, then Sign in with Apple, then MettleUp". After that paragraph:
  "We cannot remove Sign in with Apple for you from an email. To remove it yourself, open iPhone Settings, tap your
  name, then Sign-In &amp; Security, then Sign in with Apple, then MettleUp, and stop using it. You can also do this
  at account.apple.com." In-app steps, after "Tap Delete my account.": "On iPhone, if you signed in with Apple, confirm
  with Apple. We then also ask Apple to remove MettleUp from Sign in with Apple." "Last updated" line: the deploy day,
  "What changed: on iPhone, deleting your account also asks Apple to remove MettleUp from Sign in with Apple." (older
  lines kept).
- deploy/panel/helpArticles.js: NEW member article after the last member article: id 'delete-your-account', who
  'member', title 'Delete your MettleUp account', text: 'Open Settings, then "Your data", then "Backup and restore",
  and tap "Delete my account". We delete your MettleUp account. We keep a hidden copy of your saved data for 7 days,
  so you can ask for it back at contact@mettleup.fit. Your workouts stay on your phone. On iPhone, if you signed in
  with Apple, Apple asks you to confirm. We then also ask Apple to remove MettleUp from "Sign in with Apple". If that
  does not work, the app tells you how to remove it yourself. To clear the phone too, use Settings, then "Erase or
  start over".', screens ['apps/mobile/src/components/settings/AccountCard.tsx',
  'apps/mobile/src/components/settings/DataCard.tsx'] (field names and order as the existing member articles).
- docs/legal/data-flows.json: line 379 (Apple user id "until sign-out"): now true (sign-out and delete remove it);
  line 380 ("token cancel on account delete is a later card"): replaced by "At account delete on iPhone, a one-time
  Apple code goes to our panel server, which asks Apple to end MettleUp's Sign in with Apple link; nothing is kept."
  New entries (in the file's existing shape): the server call to appleid.apple.com (data: a one-time code; kept:
  nothing), and D1 review_number_uses (fields at, what, ok, ip_key = coded internet address; kept 1 year; not linked to
  a member). apps/dashboard/test/legal/dataFlows.test.ts runs in CI (it scans `ip_key`).

## B. Part 3: the review number with a fixed code (Apple 2.1)

### B1. Today
Every app verify calls `startCheck` (shop/findGymApi.ts) -> Worker POST /api/phone-code/inbound/start {purpose
'member'} -> the member sends "MettleUp code 123456" by WhatsApp to our business number 8690560741 -> Meta's webhook
marks the row verified -> the app polls every 3 s -> 'verified' + a 15-minute proof. The join then hands the proof to
`member_claim_phone` (number AND first name AND a running plan, 0133), and, when signed out, `signInWithProof`
(gymFirstApi.ts:658) signs in to a phone account. Each new start kills the waiting row of the same number and purpose
(phoneInbound.js:200-201). Change 1a makes the join open WhatsApp by itself with a 4-second "Opening WhatsApp…".

### B2. Server (deploy/panel/phoneInbound.js)
- The review number = the last 10 digits of `WHATSAPP_INBOUND_NUMBER` (8690560741, MettleUp's own WhatsApp business
  number; nobody else holds it; the webhook can never verify it). Review mode is ON only when the secret
  REVIEW_PHONE_CODE (6 digits) exists, the typed number is the review number, and purpose is 'member'.
- start, review mode: the per-number limit is skipped; the per-network-address limit (10 an hour) stays; the "new tap
  kills the waiting one" step is SKIPPED (two reviewers never cancel each other); the row is made as today; the answer
  adds `review: true`. Every other start is unchanged (no `review` key).
- NEW POST /api/phone-code/inbound/review `{ id, code }`:
  1. Off (no REVIEW_PHONE_CODE) -> 503 `{ error: 'OFF' }`.
  2. Day lock: when D1 review_number_uses has 20 or more rows with what = 'code' and ok = 0 in the last 24 hours ->
     429 `{ error: 'LOCKED' }` (at most 20 guesses a day from all addresses together).
  3. The row (found by id as status does) must have purpose 'member', phone_key = the review number's key, a live
     state and not be expired; else 400 `{ error: 'NOT_REVIEW' }` (a 'pin', 'signup' or 'join' row can never be
     verified this way).
  4. `sameText(code, REVIEW_PHONE_CODE)`: right -> the row becomes verified exactly as the webhook does it
     (`sealPhone` + the UPDATE at phoneInbound.js:348-349), answer `{ ok: true }`. Wrong -> wrong_msgs + 1 (dead at
     MAX_WRONG), 400 `{ error: 'WRONG_CODE', triesLeft }`.
- Log: every review start and every review answer adds one D1 row `review_number_uses (at, what 'start'|'code', ok,
  ip_key)` (ip_key = the existing `ipKey` code), new D1 migration deploy/panel/migrations/0021_review_number_uses.sql;
  the daily cron deletes rows older than 1 year; a log line `[review-number] <what> ok=<0|1>` (never the code).

### B3. App (both phones; shared code)
- `checkStartFrom` (shop/findGym.ts) keeps `review: raw.review === true`. New `sendReviewCode(id, code)`
  (shop/findGymApi.ts) -> POST `${CHECK_BASE}/review`; answers 'ok' | { wrong: triesLeft } | 'locked' | 'off' |
  'notReview' | 'offline'.
- WaCheckWaiting.tsx gets prop `reviewGym?: string | null` (default null). Pure `waitingMode(start, reviewGym,
  signedIn)` exported from it:
  - not `start.review` -> 'whatsapp' (today's card; every phase as today).
  - review, not signed in -> 'reviewSignIn' (R7, no box).
  - review, signed in, reviewGym is '3A9DE2' or 'find' -> 'reviewCode'.
  - review otherwise -> 'reviewRefused' (R6, no box).
- In any review mode the card ignores the phase ('checking', 'slow', 1a's 'opening'): it shows only the mode's lines,
  the status poll keeps running, and nothing opens WhatsApp: before every automatic WhatsApp open the app reads
  `start.review` (task 2.8).
- 'reviewCode': R1, then the new `ReviewCodeBox` (onboarding/components/ReviewCodeBox.tsx): a box labelled R2 (digits
  only, max 6, textContentType oneTimeCode, testID review-code-input) and the button R3 (testID review-code-verify,
  loading while sending). 'ok' -> the line "Verifying your number…" (1a's word) until the poll says verified (within
  3 s). wrong -> R4. 'locked' -> R5b. 'off' -> R5. 'notReview' -> R8 with the card's existing start-again button.
  'offline' -> the card's existing offline line; the box keeps the code. Status 'too_many' -> R8.
- Callers pass reviewGym: the gym join and verify screens (gymFirst join step, VerifyMembership.tsx) pass the gym's
  join code they are joining or verifying; find-gym.tsx passes 'find'; PhoneBackup.tsx and WelcomePhone.tsx pass null
  (phone sign-in: R6). Because the box needs a signed-in member, `signInWithProof` never runs on a review proof
  (signInAfterVerify returns early when signed in), so no phone account can ever hold the review number.
- Words (reviewers only, English only; member-words + Gemini, 21 Dec 2026):
  R1 'This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.'
  R2 '6-digit review code'; R3 'Verify'
  R4 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.'
  R5 'We turned off the review code. Write to us at contact@mettleup.fit.'
  R5b 'Review codes are paused for today. Write to us at contact@mettleup.fit.'
  R6 'You can use the app review phone number only at the demo gym. Enter your own mobile number.'
  R7 'Sign in with Apple or Google first. Then join the demo gym.'
  R8 'This review attempt has ended. Tap "Start again" and enter the code once more.'

### B4. Demo gym data and what is left open
- Crispy Curves gets list member "Review Apple", 8690560741, a running plan ending 10 years later (task 6.4).
  member_find_gyms and member_claim_phone then find and link only Crispy Curves.
- Not enforced on the server (needs a database change; out of scope, written in review.md): someone who has the secret
  code and changes the app could use the proof at another gym's "not on the list" card. The code exists only in
  Apple's private review notes; the day lock limits guessing to 20 tries a day.
- When 0151 (reinstall joins up) goes live, a new reviewer's link may merge an older reviewer's demo entry. Test gym
  only; accepted.
- Google Play's reviewer: Android shows the same box (shared code), but Play Console's "App access" instructions are
  not part of this change (follow-up row).

### B5. Review notes (docs/ios/APP-STORE-LISTING.md section 2)
Item 4 of the notes: "To see the gym features, stay signed in, open the Gym tab and join the demo gym with the code
3A9DE2. On the join screen, type the first name Review and the last name Apple. For the mobile number, type
8690560741. Instead of a WhatsApp message, the app then asks for a review code: type REVIEW_CODE." The delete line
becomes: "To delete an account, go to Settings > Your data > Backup and restore > Delete my account. If you signed in
with Apple, Apple asks you to confirm, and MettleUp is then removed from Sign in with Apple." REVIEW_CODE is never
written in the file (L4). The blockers list is edited only as his answer to question 1 says.

## C. Part 4: the iPhone share picture at the right size (T155)

### C1. Cause (react-native-svg 15.15.4, apple/Elements/RNSVGSvgView.mm:331 and :379)
`toDataURL(cb, { width, height })` on iPhone makes a canvas of width x height POINTS at the screen scale (3 on most
iPhones) but draws the view at its on-screen size (`drawToContext:withRect:[self bounds]`), the small preview. Result:
a 3240-pixel-wide picture with the workout in its top-left corner. Android draws into the asked size. All share
pictures use ShareSheet.tsx (finish, saved workout, monthly report and year in review, Profile feed, before/after).

### C2. Decision (pure JS, iPhone only)
- tracker/share/exportSize.ts (new, PURE): `exportBox(picture, os, scale)` -> Android `{ width: picture.width, height:
  picture.height }`; iPhone `{ width: picture.width / scale, height: picture.height / scale }` (points). `pngSize(base64)`
  reads width and height from the PNG header (bytes 16-23).
- ShareSheet.tsx, iPhone, the non-preparing branch only: an outer `View` of `previewW` x `previewW * picture.height /
  picture.width` with `overflow: 'hidden'`, holding an inner wrapping `View` of `box.width` x `box.height` with
  `transform: [{ scale: previewW / box.width }]` and `transformOrigin: 'top left'`; the SceneSvg inside the inner View
  with `width={box.width}`. The transform sits on the wrapping View, never on the Svg (an Svg transform prop is an SVG
  transform). The preparing Skeleton stays exactly as today. toDataURL gets `{ width: box.width, height: box.height }`.
  Android: today's render and call, unchanged.
- After the PNG is written: `console.log('[share] picture ' + w + 'x' + h)`; when they differ from the picture size,
  `console.warn('[ForgeErr] share picture size ' + w + 'x' + h + ' wanted ' + pw + 'x' + ph)`.

## D. Part 2: R-1062 (question 1). 1A: nothing here; "account-recovery-by-phone" is planned next. 1B: stop and re-plan.

## E. Part 5: F356 (question 2). 2A: nothing built; the F356 row says "Waiting for your iPhone check". 2B:
photos/index.tsx swaps the open viewer's full-size image for its thumbnail on AppState 'background' and back on
'active'; proof = two nightly ios-save-to-gallery steps saying "MettleUp is still running after Save to phone gallery".

## F. Stale fixes
- cloud/ageRule.ts signInNeeded (A4 words, both phones); tests holding the old words updated in the same commit.
- docs/ios/APP-STORE-LISTING.md section 6 first bullet ("The privacy notice still says Android…") removed: the notice
  already names iPhone (privacy.body.html:32).
- Tracker (done in planning, 21 Dec 2026): T55 -> Done; T155, F464, F356 notes.

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| iPhone member, Apple account, online | delete question with W1 (both entry points); Apple's sheet; done line | delete; or close Apple's sheet: W2, nothing changed |
| iPhone member, Apple account, Apple key not set or Apple sheet error | done line + W3 | remove the link in iPhone Settings |
| iPhone member, Google or phone account | today's delete, no Apple sheet | as today |
| Android member, account with an Apple link | today's delete + W4 | remove the link at account.apple.com |
| Under-18 member, iPhone, signed out | new line + "Sign in with Apple" and "Sign in with Google" buttons | sign in, or write to us |
| Reviewer, signed in, demo gym or Find my gym, review number | R1, code box, Verify | verify with the review code |
| Review number at another gym or at phone sign-in | R6 | use another number |
| iPhone member sharing a picture | the preview as today; the file at the picked size | share |

## Other side

| Action | Who must know | What they see | How told, how fast |
|---|---|---|---|
| Member deletes (Apple account) | Apple | MettleUp leaves her Apple ID's Sign in with Apple list | our server tells Apple within 25 s of the tap, after the delete |
| Member deletes | her gym | as today | as today |
| Reviewer verifies | Crispy Curves desk | "Review Apple" using the app, as for any member | as today (panel refresh) |
| Review code used or guessed | MettleUp | a D1 log row; after 20 wrong a day, review codes pause | at once |

## Source of truth and refresh
Apple account: Supabase auth identities at the moment of delete (fallback: stored way, secure store). Review mode: the
Worker, told to the app in the start answer. Share size: the picture's own size. Nothing new polls.

## Android and iPhone differences
Part 1: Apple sheet and Worker delete only on iPhone; Android adds W4 when the account has an Apple link. Under-18:
iPhone gets Apple and Google sign-in buttons, Android keeps its button. Part 3: the same on both. Part 4: iPhone only.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| cloud/account.ts deleteAccount, signOutAccount | AccountCard, DataCard erase, accountStore, every sign-out | still works: delete for a Google account; still works: delete offline | test/cloud/accountWords.test.ts, test/onboarding/eraseQuietRetry.test.ts (rerun) + new test/cloud/accountDeleteApple.test.ts |
| DataCard erase words and done line | Erase or start over | still works: erase with a kept gym login | eraseQuietRetry.test.ts + new case; flows uat-rel-r632-erase, uat-rel-r704-b-erase |
| under18Run / under18Job / under18Ask / Under18Status / ageRule | app-open retries, ProfileCard, BackupReminderCard, WelcomeScreen | still works: under-18 retries on app open | test/cloud/under18Job.test.ts, ageRule.test.ts + new cases |
| WaCheckWaiting.tsx + callers | find-gym, PhoneBackup, WelcomePhone, VerifyMembership, gym join | still works: a normal number | test/onboarding/waCheckPhase.test.ts + new reviewCode.test.ts; flow uat-r658-wa-check |
| findGym.ts checkStartFrom | every verify | still works: a normal number | test/shop/findGym.test.ts + new case |
| phoneInbound.js | panel Forgot PIN, new-gym page, join web page, member app | still works: the panel's Forgot PIN, new-gym check and the join web page | deploy/panel/phoneInbound.test.mjs + new cases |
| worker.js routes | every /api route | still works: /api/crash answers | deploy/panel/crash.test.mjs (rerun) |
| ShareSheet.tsx | finish, saved workout, report, Profile feed, before/after | still works: Android share picture; still works: preview on iPhone | test/tracker/phase3PhoneReview.test.ts, r690BoxesAfterTurn.test.ts, shareFrame.test.ts + new exportSize.test.ts; flow ios-share-r858 |
| privacy, delete page, help, data-flows, listing | website, Play Data Safety, App Store privacy | legal pages build; data-flows scan | scripts/legal_pages.py, apps/dashboard/test/legal/dataFlows.test.ts in CI |

## Shared files (other chats building now)
WaCheckWaiting.tsx and gymFirstApi.ts: change 1a (1b reads gymFirstApi.ts). worker.js: 1a and F396. helpArticles.js:
1a, 1b, F444, F396. These tasks start only after those changes are on origin/main (task 0.2). Frozen CI files (ci.yml,
ios.yml, qa-device.yml, qa-tryout.yml, run-device-qa.sh, run-journeys.sh, land.py, robot scripts, prepush_fast.py):
not touched.

## Test parts this change needs (for the cloud slot)
CI (unit tests, type check, panel Worker tests, dashboard legal tests). iPhone flows: ios-share-r858, ios-first-screens.
Android parts: uat-rel-r632-erase, uat-rel-r704-b-erase, uat-r658-wa-check. No new phone flow (ios.yml is frozen).
Deploy: panel Worker (three account routes, one review route) + D1 migration 0021. No Supabase change.
