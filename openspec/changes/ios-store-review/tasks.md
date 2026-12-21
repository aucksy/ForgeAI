# Tasks: ios-store-review

Build chat: fresh, effort high (Full lane), given only this folder. Follow these tasks exactly; every choice is in
design.md. Fresh git worktree of origin/main. Nothing heavy on the laptop (at most one small test file). Words in
quotes are exact. "Wait" lines are hard.

## 0. Before any code
- [ ] 0.1 Read the Gate in proposal.md: it must hold 'Owner yes: "<his words>"' and his answers to questions 1 and 2.
  Without them, stop. If question 1 is B or question 2 is B, stop and write it under "Open from build".
- [ ] 0.2 Wait until changes onboarding-signup-fixes (1a), desk-adds-missing-member (1b), gym-links-open-the-app
  (F396) and iphone-gym-alerts (F444) are on origin/main (git log origin/main shows their land commits), because
  WaCheckWaiting.tsx, worker.js and helpArticles.js are shared (design.md "Shared files"). Tasks 1.4, 2.6-2.8 and 4.4
  wait for this; the rest may be built before.
- [ ] 0.3 Check the keys: `powershell -File D:\Brain\tools\keys\key-drop.ps1 -Has APPLE_SIGNIN_KEY`, the same for
  APPLE_SIGNIN_KEY_ID and REVIEW_PHONE_CODE. Each NO goes into the report as "Needs him". The build goes on (the
  Worker parts are off until the keys exist).

## 1. Panel Worker (deploy/panel)
- [ ] 1.1 deploy/panel/appleRevoke.js (new): `handleAppleRevoke(request, env, { supabase, key, fetcher = fetch, now = Date.now() })`
  exactly as design.md A3 (off, body check, sign-in read, client_secret ES256, token swap, same-Apple-ID check, revoke,
  answers and log lines). Export the pure helpers `clientSecret(env, nowSec)`, `pemToDer(pem)`, `idTokenSub(idToken)`
  for the test. Serves the account-delete scenarios "iPhone Apple account, online, Apple reached", "Worker refuses a
  code from another Apple ID", "Worker refuses a caller who is not signed in".
- [ ] 1.2 deploy/panel/appleRevoke.test.mjs (new, node test like crash.test.mjs): with a fake fetcher and a test P-256
  key made in the test (crypto.subtle.generateKey, exported pkcs8, wrapped as PEM): OFF without secrets; 400 bad body;
  401 when /auth/v1/user is not 200 (Apple never called); NO_APPLE; NOT_SAME_APPLE_ID (revoke never called); APPLE_SWAP;
  APPLE_REVOKE; revoked; the JWT header kid, claims iss/aud/sub/exp and a signature that verifies with the public key;
  the refresh token is revoked with token_type_hint refresh_token. Negative: no log line contains the code or a token.
- [ ] 1.3 deploy/panel/phoneInbound.js: design.md B2: `reviewNumber(env)` (the last 10 digits of
  WHATSAPP_INBOUND_NUMBER, null when REVIEW_PHONE_CODE is missing); start(): review mode (skip the per-number limit
  only, keep the IP limit, add `review: true`); new `review(request, env, now)` for POST
  /api/phone-code/inbound/review; the D1 log rows. handleInbound routes the new path. Extend
  deploy/panel/phoneInbound.test.mjs: review start answer; normal start unchanged (no `review` key) and still limited;
  'pin'/'signup'/'join' with the review number get no review mode; right code -> status gives a proof once; wrong code
  -> WRONG_CODE with triesLeft, dead after MAX_WRONG -> 'too_many'; NOT_REVIEW for another number's id; secret missing
  -> no review mode and the review route answers 503 `{ error: 'OFF' }`; log rows never hold the code.
- [ ] 1.4 (after 0.2) deploy/panel/worker.js: import handleAppleRevoke; the route line from design.md A3 after the
  `/api/crash` line; in the daily cron part, beside deleteOldPhoneCodes, `env.WEB.prepare('DELETE FROM
  review_number_uses WHERE at < ?').bind(Date.now() - 365 * 24 * 60 * 60 * 1000).run()` with the same then/catch
  logging style. Add the two new routes to the route list comment at the top (one line each).
- [ ] 1.5 deploy/panel/migrations/0021_review_number_uses.sql (new; if 0021 is taken at build time, the next free
  number): `CREATE TABLE IF NOT EXISTS review_number_uses (at INTEGER NOT NULL, what TEXT NOT NULL, ok INTEGER NOT NULL,
  ip_key TEXT); CREATE INDEX IF NOT EXISTS review_number_uses_at ON review_number_uses(at);` Header comment: owner yes
  needed before it is applied live, what it holds (no number, no code), undo `DROP TABLE review_number_uses;`.
- [ ] 1.6 D:\Brain\tools\keys\keys.json: add APPLE_SIGNIN_KEY (input "file"), APPLE_SIGNIN_KEY_ID and REVIEW_PHONE_CODE,
  each with the cloudflare target worker "forgeai-panel", in the style of the existing F444 entries.

## 2. Member app, both phones (apps/mobile)
- [ ] 2.1 src/cloud/appleRevoke.ts (new): `cancelAppleLink(why: 'delete' | 'under18'): Promise<'done' | 'none' |
  'closed' | 'notDone' | 'androidLeft'>` per design.md A2 steps 2-4 and 7 (Android with an Apple identity ->
  'androidLeft'; no identity -> 'none'; getUser error or offline -> 'notDone'). Platform.OS read inside. Lazy imports
  as in appleSignIn.ts. Also export the pure `appleLeftAfter(result, why)` -> boolean (true for 'notDone' and
  'androidLeft'; true for 'closed' only when why is 'under18').
- [ ] 2.2 src/cloud/account.ts deleteAccount(): call `cancelAppleLink('delete')` first (before stopWatchingCloudCopy);
  'closed' -> throw `new AccountError(ACCOUNT_WORDS.appleClosed, 'delete: Apple sheet closed')`; return
  `{ what, appleLeft }`. Update the header comment (Apple 5.1.1(v), design.md A2).
- [ ] 2.3 src/cloud/accountWords.ts: add W1-W4 exactly as design.md A4 (`deleteAppleConfirm`, `appleClosed`,
  `appleLeftIphone`, `appleLeftAndroid`); `deleteAccountBody(appleSubscription, appleAccount = false)` per A4.
- [ ] 2.4 src/store/accountStore.ts deleteAccount: use the new return; words = base + (appleLeft ? ' ' + (iPhone ?
  appleLeftIphone : appleLeftAndroid) : ''). src/components/settings/AccountCard.tsx remove(): pass `appleAccount =
  onIphone() && account?.way === 'apple'` (account from useAccount). src/components/settings/DataCard.tsx:229:
  `said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)`.
- [ ] 2.5 src/cloud/under18Run.ts startUnder18Delete: before the first try of a NEW job only, `const r = await
  cancelAppleLink('under18')`; save `appleLeft: appleLeftAfter(r, 'under18')` into the job (under18Job.ts: additive
  optional field `appleLeft?: boolean`, parseJob keeps it). The 'deleted' words get the Apple line when appleLeft:
  `under18DeleteWords(s, os, appleLeft = false)` in src/cloud/ageRule.ts appends ' ' + appleLeftIphone (ios) or
  appleLeftAndroid (android); its callers pass the job's appleLeft. Same file: `signInNeeded` returns 'Sign in once to
  delete your saved copy.' on both phones (design.md F).
- [ ] 2.6 (after 0.2) src/shop/findGym.ts checkStartFrom keeps `review: raw.review === true` (type CheckStart gets
  `review?: boolean`). src/shop/findGymApi.ts: `sendReviewCode(id, code)` -> POST `${CHECK_BASE}/review`, answers per
  design.md B2.
- [ ] 2.7 (after 0.2) src/onboarding/components/ReviewCodeBox.tsx (new) and WaCheckWaiting.tsx prop `reviewAllowed`
  per design.md B2, words R1-R6 in a `REVIEW_WORDS` const in src/shop/findGym.ts. PhoneBackup.tsx and WelcomePhone.tsx
  pass `reviewAllowed={false}`. Use existing ui parts (PrimaryButton, InlineError, the mobileInput style); the box keeps
  digits only, max 6. Export the pure `waitingMode(start, reviewAllowed)` -> 'whatsapp' | 'reviewCode' | 'reviewRefused'.
- [ ] 2.8 (after 0.2) Every place that opens WhatsApp by itself after a start: `git grep -n "whatsAppLink\|Linking.openURL"
  -- apps/mobile/src/onboarding apps/mobile/src/shop apps/mobile/src/app/find-gym.tsx apps/mobile/src/components/settings/PhoneBackup.tsx`;
  each automatic open is skipped when `start.review`.

## 3. iPhone (apps/mobile)
- [ ] 3.1 src/tracker/share/exportSize.ts (new): `exportBox` and `pngSize` per design.md C2 (PURE).
- [ ] 3.2 src/tracker/components/ShareSheet.tsx: iPhone render and toDataURL per design.md C2; Android path byte-for-byte
  the same; the two log lines after the write. Comment: the T155 cause in two lines with the native file name.

## 4. Words, legal, help, tracker (docs and pages)
- [ ] 4.1 docs/legal/privacy.body.html and privacy-hi.body.html per design.md A5; run `python scripts/legal_pages.py`;
  commit the regenerated apps/dashboard/public/privacy*.html.
- [ ] 4.2 apps/dashboard/public/delete-account.html per A5; its "Last updated" line becomes the build day with "What
  changed: deleting your account in the app on iPhone also removes MettleUp from Sign in with Apple." (older lines kept).
- [ ] 4.3 docs/legal/data-flows.json: the flow in A5.
- [ ] 4.4 (after 0.2) deploy/panel/helpArticles.js: the delete-account article gets the A5 sentences.
- [ ] 4.5 docs/ios/APP-STORE-LISTING.md: section 2 item 4 of the notes as design.md B2; blockers items 1 and 3 marked
  "Built in ios-store-review (live after its deploy)"; item 2 "R-1062: its own change (owner pick 1A)".
- [ ] 4.6 PROGRESS.md "What's new draft" (the next phone release section): "On iPhone, shared workout pictures now come
  out at the size you pick." and "On iPhone, deleting your account also removes MettleUp from Sign in with Apple."
- [ ] 4.7 docs/system-map/features.json: name appleRevoke.ts, ReviewCodeBox.tsx, exportSize.ts, appleRevoke.js, ageRule.ts
  and WaCheckWaiting.tsx in the entry lists of F-phone-1523 (delete), F-phone-117 (find my gym), F-phone-807 (share
  picture) and F-server-134 (verify with WhatsApp).

## 5. Tests (apps/mobile/test, mirror src)
- [ ] 5.1 test/cloud/appleRevoke.test.ts: cancelAppleLink for 'none', 'closed', 'done', 'notDone' (Worker 502, no answer,
  getUser error) and Android 'androidLeft' (Platform mocked both ways); appleLeftAfter table.
- [ ] 5.2 New test/cloud/accountDeleteApple.test.ts: closed -> nothing deleted and the copy resumes (negative); done ->
  no Apple line; notDone -> W3 appended; kept + done; Android + Apple identity -> W4; Google account on iPhone with no
  Apple identity -> the Apple sheet is never called (negative). Extend test/onboarding/eraseQuietRetry.test.ts: the
  DataCard kept-compare with an Apple line still ends in "This phone is cleared.".
- [ ] 5.3 test/cloud/under18Job.test.ts and test/cloud/ageRule.test.ts: appleLeft kept across parseJob; the app-open
  retry never calls cancelAppleLink (negative); 'We cannot delete your saved copy while you are signed out. Sign in so we can delete it.' on 'ios' and 'android'. Run
  `git grep -n "phone you used before" -- apps/mobile/test` and update each hit in the same commit.
- [ ] 5.4 test/shop/findGym.test.ts: a review start parses `review: true`; a start without it has `review` false
  (negative). New test/onboarding/reviewCode.test.ts: waitingMode (review + allowed -> 'reviewCode'; review + not
  allowed -> 'reviewRefused'; normal -> 'whatsapp'); words R1-R6 exact.
- [ ] 5.5 test/tracker/exportSize.test.ts: exportBox iPhone scale 3 and 2 and Android for 1080x1080, 1080x1350,
  1080x1920; pngSize on a real 1x1 PNG base64 and on a 1080x1350 header; the reported case (scale 3, 1080x1350 ->
  360 x 450 points).
- [ ] 5.6 Words: test/words/r910Words.test.ts runs in CI unchanged; the words guard hook passes on every new line (the
  WhatsApp step says "verify").

## 6. Cloud, deploy, UAT (in this order; no push to land/, lab/ or preview/ before the testing chat's GO)
- [ ] 6.1 Run `python scripts/ci/card_check.py --base origin/main` and `python scripts/ci/test_faults.py check`; fix what
  they say. Then send the chat "Faulty tests: root cause and a framework to end them" ONE message: "SLOT <branch> <head
  sha> | Full | files: <git diff --stat origin/main...HEAD last line + top folders> | runs: CI + Android parts
  uat-rel-r632-erase, uat-rel-r704-b-erase, uat-r658-wa-check / iPhone flows ios-share-r858, ios-first-screens | sits
  on: main | deploy: panel + D1 0021". Wait for "GO <branch>"; rebase on a batch branch if the GO names one.
- [ ] 6.2 Push to the land/ branch the GO names; read the GitHub Actions result; a red goes to "Open from build" with
  its run id unless its cause is a plain mistake in this change's own code.
- [ ] 6.3 Ask him in one message, naming it: "Yes to apply D1 migration 0021_review_number_uses (a log table, no member
  data) on forgeai-web?" After his yes: apply it (wrangler d1 migrations apply forgeai-web --remote, from deploy/panel),
  then the panel deploy the GO allows, as the release playbook says. ADMIN_NEWS: none (gyms see no change); say so in
  the report.
- [ ] 6.4 Crispy Curves (his personal Chrome, panel app.mettleup.fit as the gym's owner): add member first name
  "Review", last name "Apple", mobile 8690560741, and a membership of the longest plan the gym sells, starting today,
  with the end date edited to 10 years later. Picture of the member page.
- [ ] 6.5 Live reads (dated, with what came back): POST /api/phone-code/inbound/start with 8690560741 purpose 'member'
  -> `review: true` (only if REVIEW_PHONE_CODE is set; else note "off"); POST /api/account/apple-revoke with no sign-in
  -> 401 SIGN_IN; a D1 count of review_number_uses after the start (one more row).
- [ ] 6.6 iPhone simulator (ios-share-r858 in the GO'd run): the simulator log artifact holds "[share] picture
  1080x1350" (or the picked size) and no "[ForgeErr] share picture size"; read the share sheet picture.
- [ ] 6.7 Android UAT (GO'd run): uat-rel-r632-erase and uat-rel-r704-b-erase pass with today's words; uat-r658-wa-check
  passes (normal number). Pictures read.
- [ ] 6.8 A fresh agent (high) runs openspec-verify-change and writes verify.md: one row per scenario of the three spec
  files, exact titles, built, proof (run id, picture, dated live read or test name), PASS. Live-server scenarios only by
  a dated live read. Scenarios only a real iPhone proves are listed "his TestFlight check".
- [ ] 6.9 Then his 2-minute TestFlight check, sent as one message: (a) sign in with a spare Apple ID, Settings > Your
  data > Backup and restore > Delete my account, confirm with Apple, then iPhone Settings > your name > Sign-In &
  Security > Sign in with Apple: MettleUp is gone; (b) share one workout picture to Photos and open it: the full
  picture, not in a corner; (c) Gym tab, join 3A9DE2 as Review Apple with 8690560741 and the review code: verified.
  His answers go into verify.md for the rows marked "his TestFlight check".
- [ ] 6.10 Tracker: F464 parts 1 and 3 -> "Built, live; waits for his TestFlight check" then Done after 6.9; T155 ->
  Done after 6.6 and 6.9(b); F356 per his answer to question 2.

## Open from build
