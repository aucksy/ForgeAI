# Tasks: ios-store-review

Build chat: fresh, effort high (Full lane), given only this folder. Follow these tasks exactly; every choice is in
design.md (round 2). Fresh git worktree of origin/main. Nothing heavy on the laptop (at most one small test file).
Words in quotes are exact. "Wait" lines are hard.

## 0. Before any code
- [ ] 0.1 Read the Gate in proposal.md: it must hold 'Owner yes: "<his words>"' and his answers to questions 1 and 2.
  Without them, stop. If question 1 is B or question 2 is B, stop and write it under "Open from build".
- [ ] 0.2 Wait until changes onboarding-signup-fixes (1a), desk-adds-missing-member (1b), gym-links-open-the-app
  (F396) and iphone-gym-alerts (F444) are on origin/main (git log origin/main shows their land commits). Tasks 1.4,
  2.6-2.9 and 4.4 wait for this; the rest may be built before.
- [ ] 0.3 Keys: `powershell -File D:\Brain\tools\keys\key-drop.ps1 -Has APPLE_SIGNIN_KEY`, the same for
  APPLE_SIGNIN_KEY_ID and REVIEW_PHONE_CODE. Each NO goes into the report as "Needs him". The build goes on; the live
  deploy of the legal and help words (section 4) and the App Store submission wait for task 6.5's self-test "ok".

## 1. Panel Worker (deploy/panel)
- [ ] 1.1 deploy/panel/appleRevoke.js (new): `handleAppleDelete`, `handleAppleRevoke`, `handleAppleSelfTest` exactly
  as design.md A3 (signature `(request, env, { supabase, key, fetcher = fetch, now = Date.now() })`; the self-test
  `(request, env, { fetcher, now })`). Export the pure helpers `clientSecret(env, nowSec)`, `pemToDer(pem)`,
  `idTokenSub(idToken)` for the test.
- [ ] 1.2 deploy/panel/appleRevoke.test.mjs (new, node test like crash.test.mjs), fake fetcher, a test P-256 key made
  in the test (crypto.subtle.generateKey, exported pkcs8, wrapped as PEM). Delete route: OFF without secrets; 400 bad
  body; 401 when /auth/v1/user is not 200 (no Apple call, no delete call); delete RPC fails -> 502 and revoke never
  called (negative); swap fails -> deleted, revoked false; same sub -> deleted then revoked (call order asserted);
  other sub -> the new token revoked, revoked false; 'kept' passed through. Revoke route: no Apple identity ->
  revoked false; revoked. Self-test: invalid_grant -> ok; invalid_client -> bad; no secrets -> off. JWT: header kid;
  claims iss/aud/sub/exp; signature verifies with the public key. No log line contains the code, a token or a sub.
- [ ] 1.3 deploy/panel/phoneInbound.js per design.md B2: `reviewNumber(env)`; start() review mode (per-number limit
  skipped, IP limit kept, the "kills the waiting one" UPDATE skipped, `review: true`); new `review(request, env, now)`
  for POST /api/phone-code/inbound/review (OFF, day lock, purpose 'member' + review number + live, sameText, verified
  like the webhook, WRONG_CODE); the D1 log rows. handleInbound routes the new path. Extend
  deploy/panel/phoneInbound.test.mjs: review start; a second review start keeps the first row live; normal start
  unchanged (no `review` key) and still limited; 'pin'/'signup'/'join' starts with the review number get no review mode
  and their rows answer NOT_REVIEW (negative); right code -> status gives a proof once; wrong code -> WRONG_CODE with
  triesLeft, dead after MAX_WRONG -> 'too_many'; 20 wrong in 24 h -> LOCKED; NOT_REVIEW for another number's row;
  secret missing -> no review mode, review route OFF; log rows never hold the code.
- [ ] 1.4 (after 0.2) deploy/panel/worker.js: import; the three route lines of design.md A3 after the `/api/crash`
  line; the daily cron part, beside deleteOldPhoneCodes: `env.WEB.prepare('DELETE FROM review_number_uses WHERE at < ?')
  .bind(Date.now() - 365 * 24 * 60 * 60 * 1000).run()` in the same then/catch log style. Route list comment at the top:
  one line per new route.
- [ ] 1.5 deploy/panel/migrations/0021_review_number_uses.sql (new; the next free number if 0021 is taken):
  `CREATE TABLE IF NOT EXISTS review_number_uses (at INTEGER NOT NULL, what TEXT NOT NULL, ok INTEGER NOT NULL, ip_key
  TEXT); CREATE INDEX IF NOT EXISTS review_number_uses_at ON review_number_uses(at);` Header: owner yes needed before
  it is applied live; holds no number and no code; undo `DROP TABLE review_number_uses;`.
- [ ] 1.6 D:\Brain\tools\keys\keys.json: APPLE_SIGNIN_KEY (input "file"), APPLE_SIGNIN_KEY_ID, REVIEW_PHONE_CODE, each
  with the cloudflare target worker "forgeai-panel", in the style of the existing F444 entries. Proof: `key-drop.ps1
  -Has <NAME>` runs without an error for each name.

## 2. Member app, both phones (apps/mobile)
- [ ] 2.1 src/cloud/appleSignIn.ts: export `hasAppleUserKey()` (secure store read, false on error) and
  `forgetAppleUserKey()` (deleteItemAsync, never throws). src/cloud/appleRevoke.ts (new): `isAppleAccount()` per
  design.md A2 (identities, fallback way or key); `appleCode()` -> { code } | 'closed' | 'error' (iPhone only;
  signInAsync with requestedScopes []); `workerDelete(code)` and `workerRevoke(code)` (fetch with the session token,
  timeouts 25 s and 15 s, answers as A2 step 6 and A3).
- [ ] 2.2 src/cloud/account.ts deleteAccount(): the order of design.md A2 steps 1-7; returns `{ what, appleLeft }`;
  closed -> resume the copy and throw `AccountError(ACCOUNT_WORDS.appleClosed, 'delete: Apple sheet closed')`; Worker
  failure -> resume the copy and throw `AccountError(copyFailureWords(failure), ...)`. signOutAccount() calls
  forgetAppleUserKey(). Header comment: Apple 5.1.1(v), delete first then revoke.
- [ ] 2.3 src/cloud/accountWords.ts: W1-W4 exactly as design.md A4; `deleteAccountBody(appleSubscription, appleAccount
  = false)`; `deletedKeptSignIn` with "Your sign-in stays because your gym uses it.".
- [ ] 2.4 src/store/accountStore.ts: deleteAccount uses the new return, sets `lastDeleteAppleLeft` (reset to false at
  the start), words = base + (appleLeft ? ' ' + (iPhone ? W3 : W4) : ''). AccountCard.tsx remove(): `appleAccount =
  onIphone() && (account?.way === 'apple' || await hasAppleUserKey())`. DataCard.tsx: the erase question body gets
  ' ' + W1 under the same condition; an AccountError with message W2 shows W2; the done line appends the Apple line when
  `useAccount.getState().lastDeleteAppleLeft`; line 229 `said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)`.
- [ ] 2.5 Under-18: cloud/under18Ask.ts question body + ' ' + W1 under the same condition; cloud/under18Run.ts
  startUnder18Delete (NEW job only) per design.md A2 "Under-18 delete"; cloud/under18Job.ts additive `appleLeft?:
  boolean` kept by parseJob; cloud/ageRule.ts `under18DeleteWords(s, os, appleLeft = false)` and the new signInNeeded
  line (both phones); callers pass the job's appleLeft. components/settings/Under18Status.tsx: the iPhone buttons of
  design.md A4 (stop and ask under "Open from build" if accountStore.signIn has no `way` option).
- [ ] 2.6 (after 0.2) src/shop/findGym.ts: CheckStart `review?: boolean`, checkStartFrom keeps `review: raw.review ===
  true`; `REVIEW_WORDS` R1-R8 exactly as design.md B3. src/shop/findGymApi.ts: `sendReviewCode(id, code)` per B3.
- [ ] 2.7 (after 0.2) src/onboarding/components/ReviewCodeBox.tsx (new) and WaCheckWaiting.tsx: prop `reviewGym`, the
  pure exported `waitingMode(start, reviewGym, signedIn)`, the review card of design.md B3 (phase ignored in review
  modes). Use existing ui parts (PrimaryButton, InlineError, the mobileInput style).
- [ ] 2.8 (after 0.2) Callers pass reviewGym as design.md B3: the gym join step (gymFirst screens: the join code they
  join), VerifyMembership.tsx (the linked gym's join code), find-gym.tsx ('find'), PhoneBackup.tsx and WelcomePhone.tsx
  (null). Find each caller with `git grep -n "<WaCheckWaiting" -- apps/mobile/src`; a caller not named here goes to
  "Open from build".
- [ ] 2.9 (after 0.2) Every automatic WhatsApp open after a start: `git grep -n "whatsAppLink\|Linking.openURL" --
  apps/mobile/src/onboarding apps/mobile/src/shop apps/mobile/src/app/find-gym.tsx
  apps/mobile/src/components/settings/PhoneBackup.tsx`; each one returns early when `start.review`.

## 3. iPhone (apps/mobile)
- [ ] 3.1 src/tracker/share/exportSize.ts (new): `exportBox` and `pngSize` per design.md C2 (PURE).
- [ ] 3.2 src/tracker/components/ShareSheet.tsx: the iPhone render (outer View, inner wrapping View with the transform,
  SceneSvg at box.width) and toDataURL per design.md C2; the preparing Skeleton and the Android path unchanged; the two
  log lines after the write; a two-line comment with the T155 cause and the native file name.

## 4. Words, legal, help, listing, map (docs and pages)
- [ ] 4.1 docs/legal/privacy.body.html and privacy-hi.body.html: every item of design.md A5 (sections 4A, 5, 6, 7 and
  "What changed"); run `python scripts/legal_pages.py`; commit the regenerated apps/dashboard/public/privacy*.html.
- [ ] 4.2 apps/dashboard/public/delete-account.html per design.md A5.
- [ ] 4.3 docs/legal/data-flows.json per design.md A5 (lines 379, 380 and the two new entries).
- [ ] 4.4 (after 0.2) deploy/panel/helpArticles.js: the new member article 'delete-your-account' per design.md A5.
- [ ] 4.5 docs/ios/APP-STORE-LISTING.md: notes item 4 and the delete line per design.md B5; section 6 first bullet
  removed (design.md F); blockers items 1 and 3: "Built in ios-store-review; live after its deploy and his TestFlight
  check"; item 2 exactly as his answer to question 1.
- [ ] 4.6 PROGRESS.md "What's new draft" (the next phone release section): "On iPhone, shared workout pictures now come
  out at the size you pick." and "On iPhone, deleting your account also removes MettleUp from Sign in with Apple, after
  you confirm with Apple."
- [ ] 4.7 docs/system-map/features.json: name appleRevoke.ts, ReviewCodeBox.tsx, exportSize.ts, appleRevoke.js,
  ageRule.ts, Under18Status.tsx and WaCheckWaiting.tsx in the entry lists of F-phone-1523 (delete), F-phone-117 (find
  my gym), F-phone-807 (share picture) and F-server-134 (verify with WhatsApp).

## 5. Tests (apps/mobile/test, mirror src)
- [ ] 5.1 test/cloud/appleRevoke.test.ts: isAppleAccount (identity; read fails + way apple; read fails + key; read
  fails + neither -> false, the reviewer's case 8 negative); appleCode closed / error / code; workerDelete answers.
- [ ] 5.2 test/cloud/accountDeleteApple.test.ts (new): the A2 order (copy halted before the sheet; Worker delete
  before revoke is the Worker's job, so here: closed -> nothing deleted, copy resumed, W2); Worker failure -> copy
  resumed, failure words, no sign-out (negative); revoked -> no Apple line; revoked false -> W3; OFF -> direct delete +
  W3; Android + Apple identity -> no sheet, W4; Google account on iPhone -> the sheet is never called (negative);
  APPLE_USER_KEY removed after delete and after signOutAccount. Extend test/onboarding/eraseQuietRetry.test.ts: the erase
  path shows W2 on a closed sheet, the Apple line after the done line, and "This phone is cleared." for kept + Apple line.
- [ ] 5.3 test/cloud/under18Job.test.ts, ageRule.test.ts: appleLeft kept across parseJob; the app-open retry never asks
  Apple (negative); the new signInNeeded line on 'ios' and 'android'; 'deleted' + Apple line per os. Run `git grep -n
  "phone you used before\|Sign in once to delete your saved copy" -- apps/mobile/test` and update each hit in the same
  commit. test/cloud/accountWords.test.ts: the new kept words.
- [ ] 5.4 test/shop/findGym.test.ts: review start parses `review: true`; a start without it has `review` false
  (negative). New test/onboarding/reviewCode.test.ts: waitingMode for every input (not review; review signed out; review
  at '3A9DE2'; at 'find'; at another code; at null); words R1-R8 exact.
- [ ] 5.5 test/tracker/exportSize.test.ts: exportBox iPhone scale 3 and 2 and Android for 1080x1080, 1080x1350,
  1080x1920; pngSize on a real 1x1 PNG base64 and a 1080x1350 header; the reported case (scale 3, 1080x1350 -> 360 x 450
  points).
- [ ] 5.6 Words: test/words/r910Words.test.ts runs in CI; the words guard hook passes on every new line.

## 6. Cloud, deploy, live proof, UAT (in this order; no push to land/, lab/ or preview/ before the testing chat's GO)
- [ ] 6.1 Run `python scripts/ci/card_check.py --base origin/main` and `python -m unittest scripts/ci/test_test_faults.py`
  (never `test_faults.py check` alone: it reads main's copy, not this worktree); fix what they say. Then send the chat "Faulty tests: root cause and a framework to end them" ONE message: "SLOT <branch> <head
  sha> | Full | files: <git diff --stat origin/main...HEAD last line + top folders> | runs: CI + Android parts
  uat-rel-r632-erase, uat-rel-r704-b-erase, uat-r658-wa-check / iPhone flows ios-share-r858, ios-first-screens | sits
  on: main | deploy: panel + D1 0021". Wait for "GO <branch>"; rebase on a batch branch if the GO names one.
- [ ] 6.2 Push to the land/ branch the GO names; read the GitHub Actions result; a red goes to "Open from build" with
  its run id unless its cause is a plain mistake in this change's own code.
- [ ] 6.3 Ask him in one message, naming it: "Yes to apply D1 migration 0021_review_number_uses (a log table, no member
  data) on forgeai-web?" After his yes: apply it (`wrangler d1 migrations apply forgeai-web --remote` from deploy/panel),
  then the panel deploy the GO allows, as the release playbook says. ADMIN_NEWS: none (gyms see no change).
- [ ] 6.4 Crispy Curves (his personal Chrome, panel app.mettleup.fit as the gym's owner): add member first name
  "Review", last name "Apple", mobile 8690560741, and a membership of the longest plan the gym sells, starting today,
  with the end date edited to 10 years later. Picture of the member page.
- [ ] 6.5 Live reads (dated, with what came back): GET /api/account/apple-revoke/selftest -> `{ key: 'ok' }` (if not
  'ok', the legal and help words are not deployed and the report says "Apple key: <answer>"); POST
  /api/phone-code/inbound/start with 8690560741 purpose 'member' -> `review: true` (only when REVIEW_PHONE_CODE is set);
  POST /api/account/delete-apple with no sign-in -> 401; the D1 count of review_number_uses rises by one after the start.
- [ ] 6.6 iPhone simulator (ios-share-r858 in the GO'd run): the simulator log artifact holds "[share] picture
  1080x1350" (or the picked size) and no "[ForgeErr] share picture size"; read the share sheet picture.
- [ ] 6.7 Android UAT (GO'd run): uat-rel-r632-erase and uat-rel-r704-b-erase pass; uat-r658-wa-check passes (normal
  number). Pictures read.
- [ ] 6.8 A fresh agent (high) runs openspec-verify-change and writes verify.md: one row per scenario of the three spec
  files, exact titles, built, proof (run id, picture, dated live read or test name), PASS. Live-server scenarios only by
  a dated live read. Rows only a real iPhone proves say "his TestFlight check".
- [ ] 6.9 His 2-minute TestFlight check, one message: (a) sign in with a spare Apple ID, Settings > Your data > Backup
  and restore > Delete my account, confirm with Apple, then iPhone Settings > your name > Sign-In & Security > Sign in
  with Apple: MettleUp is gone; (b) share one workout picture to Photos and open it: the full picture, not in a corner;
  (c) sign in again, Gym tab, join 3A9DE2 as Review Apple with 8690560741 and the review code: verified, the gym shows.
  His answers go into verify.md. The App Store submission waits for 6.5 'ok' and 6.9 (a)-(c) PASS (L9).
- [ ] 6.10 Tracker: F464 parts 1 and 3 -> Done after 6.9; T155 -> Done after 6.6 and 6.9(b); F356 per his answer to
  question 2; a new row "Google Play App access: instructions for the review number" (Idea).

## Open from build
