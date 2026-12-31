# Tasks: ios-store-review (card R-1283)

Follow these tasks exactly; every choice is in design.md (round 3). Words in quotes are exact. Fresh git worktree of
origin/main (it must hold commit e41d90831). Nothing heavy on the laptop: at most one small test file.
Packages A, B and C have no file in common, so three builders can work at the same time, each on its own branch. D comes
after them. Every task was compared with the code of e41d90831 on 25 Dec 2026.

## 0. Before any code
- [ ] 0.1 Read the Gate in proposal.md (proof: its "Owner yes" line): it holds 'Owner yes: "Yes, 1A, 2A"'. Question 1 = A (R-1062 is its own change),
  question 2 = A (nothing is built for F356).
- [ ] 0.2 Read design.md "Shared files" (proof: it says "None to wait for"). No waiting for other changes: onboarding-signup-fixes, desk-adds-missing-member, gym-links-open-the-app and
  the join journey are in the code; iphone-gym-alerts (F444) shares no file that this change waits for.
- [ ] 0.3 Keys in D:/Brain/tools/keys/keys.json (proof: the yes or no that each call prints, never the key): `powershell -ExecutionPolicy Bypass -File D:\Brain\tools\keys\key-drop.ps1 -Has APPLE_SIGNIN_KEY`, the same for
  APPLE_SIGNIN_KEY_ID, REVIEW_PHONE_CODE and REVIEW_WRONG_PER_DAY. Each NO goes into the report as "Needs him". The build goes on; the held words
  (D3) and the App Store submission wait for task 6.5's self-test "ok".

## A. Share picture (branch <topic>-a; 3 files, about 130 lines; checked on e41d90831)
Files: src/tracker/share/exportSize.ts (new), src/tracker/components/ShareSheet.tsx, test/tracker/exportSize.test.ts (new)
(all under apps/mobile).
- [x] A1 (old 3.1) exportSize.ts: `exportBox(picture, os: 'ios' | 'android', scale)` and `pngSize(base64)` (null when it is
  not a PNG) per design.md C2 (PURE, imports nothing).
  Proof 25 Dec 2026: exportSize.test.ts red before (1 of 17), green after (17 of 17).
- [x] A2 (old 3.2) ShareSheet.tsx: `const box = exportBox(picture, onIphone() ? 'ios' : 'android', PixelRatio.get())`. In
  the place of `<SceneSvg ref={ref} scene={picture} width={previewW} />`: on iPhone the outer View, the inner wrapping View
  with the transform and `<SceneSvg ref={ref} scene={picture} width={box.width} />` (design.md C2); on Android today's
  line. The Skeleton stays. The options of `svg.toDataURL` become `{ width: box.width, height: box.height }` (the same
  numbers as today on Android). Straight after `writeAsStringAsync`: the two log lines of design.md C2. A two-line comment
  with the T155 cause and the native file name.
  Proof 25 Dec 2026: the 3 wiring checks in exportSize.test.ts; r690BoxesAfterTurn 14 of 14. Drawing itself: iPhone trial, open.
- [x] A3 (old 5.5) exportSize.test.ts: exportBox iPhone scale 3 and 2 and Android for 1080x1080, 1080x1350, 1080x1920;
  every iPhone result is a whole number (the native part cuts decimals); pngSize on a real 1x1 PNG base64, a 1080x1350
  header, and text that is no PNG -> null (negative); the reported case (scale 3, 1080x1350 -> 360 x 450 points).
  Proof 25 Dec 2026: with the old size put back 7 of 17 fail. shareFrame and 3 database cases of phase3PhoneReview: cloud.
Tests of A: exportSize; rerun phase3PhoneReview, r690BoxesAfterTurn, shareFrame. iPhone trial: ios-share-r858 (it exists;
it taps "Share picture" and copies the shared PNG out as ios-58z-received-picture.png). Proof: that file is 1080 x 1350
pixels and shows the whole workout edge to edge. A log line alone is no proof: a release build may not print it.

## B. Server (branch <topic>-b; 9 files, about 700 lines, more than half of them tests)
Files: deploy/panel/appleRevoke.js (new), appleRevoke.test.mjs (new), phoneInbound.js, phoneInbound.test.mjs,
limitsAtOnce.test.mjs, whatsappStatus.test.mjs, worker.js, migrations/0021_review_number_uses.sql (new), and
docs/legal/data-flows.json (B8).
- [x] B1 (old 1.1) appleRevoke.js (new): `handleAppleDelete`, `handleAppleRevoke`, `handleAppleSelfTest` exactly as
  design.md A3 (signature `(request, env, { supabase, key, ctx, fetcher = fetch, now = Date.now(), waits = WAITS })`; the self-test
  `(request, env, { fetcher = fetch, now = Date.now(), waits = WAITS, cache = globalThis.caches?.default } = {})`). Export WAITS and the pure helpers
  `clientSecret(env, nowSec)`, `pemToDer(pem)`, `idTokenSub(idToken)`.
  **Done 25 Dec 2026:** appleRevoke.js written; proven by B2.
- [x] B2 (old 1.2) appleRevoke.test.mjs (new, node test like crash.test.mjs), fake fetcher, a made-up P-256 key made in the
  test (crypto.subtle.generateKey, exported pkcs8, wrapped as PEM). No real key is needed.
  Delete route: OFF without each secret (no call at all); 400 for GET, no JSON, a code of 9 characters, a code with a space;
  no Authorization header, 401 and 403 of /auth/v1/user -> 401; 500 of it -> 502 (in all of these no Apple call and no delete
  call); the delete answers 400 -> 502, 401 -> 401, 500 -> 504 NOT_KNOWN with no `ok` and no `failure` key, and revoke is
  never called (negative); swap refused -> deleted, revoked false; **a key text that is no key -> still deleted, revoked
  false**; same sub -> deleted then revoked (call order asserted); revoke refused -> revoked false; other sub, an
  id_token that cannot be read, and no Apple identity -> Apple's revoke is never called, revoked false (negative); 'kept' passed
  through.
  Time limits: the sum of WAITS is under 45,000; with `waits` of 20 ms and a fake that never answers at one step: sign-in ->
  502, no delete; swap -> deleted, revoked false; delete -> 504 NOT_KNOWN, no revoke (negative); revoke -> deleted, revoked
  false; the self-test -> 'unknown' with 'no answer'. A fake that waits for an abort holds a `setInterval` until it settles
  (hangFake.test.mjs reads every test file for this).
  Revoke route: revoked; other sub -> not called, revoked false; swap refused -> 502; the delete is never called (negative). Self-test:
  invalid_grant -> ok; invalid_client -> bad; a key text that is no key -> bad; no secrets -> off; two reads make one call to Apple, after 5 minutes
  a second one, and 'off' is not kept. The phone leaves: the job is handed to `ctx.waitUntil`, and the revoke is still called. JWT: header kid; claims
  iss/aud/sub/exp; the signature verifies with the public key; a PEM with backslash-n line ends gives the same DER. No log
  line contains the code, a token or a sub.
  **Done 25 Dec 2026:** 18 of 18 pass; red first (no file). Four breaks on purpose (no waitUntil, other Apple ID, no cache, 504 as 502) all caught.
- [x] B3 (old 1.3) phoneInbound.js exactly as design.md B2: `reviewNumber`, `reviewOn`, the four changes in `start()`, the
  new route function `review()` with its line in `handleInbound`, `deleteOldReviewUses`. In the head comment: the new route
  line under the status route, and one line under LIMITS ("The app-review number (R-1283): ...").
  **Done 25 Dec 2026:** done; `rowKey` also keeps markRobot for our test robots. Proven by B4.
- [x] B4 Tests. `setup({ REVIEW_PHONE_CODE: '<6 made-up digits>', REVIEW_WRONG_PER_DAY: '<made-up number>' })`; the review number of the tests is the made-up BIZ
  number without its 91.
  phoneInbound.test.mjs:
  1. review start: `review: true`, phone_key starts with 'robot-', one 'start' row in review_number_uses;
  2. several review starts one after the other all pass, and the first row still verifies;
  3. still works: a normal start has no `review` key and keeps 1 a minute; without REVIEW_PHONE_CODE, or with one that is not
     6 digits, the review number is a normal number and the review route answers OFF;
  4. 'pin', 'signup' and 'join' starts with the review number: no `review` key, and the review route answers NOT_REVIEW and
     leaves the row as it was (negative); the same for a row of another number and for an unknown id;
  5. right code -> `{ ok: true }`, then status gives a 'member' proof for the review number once; `verified_at` is NULL; the
     slot row has ok = 1; a second send of the code on that row -> `{ ok: true }` and no new row;
  6. (phoneInbound.test.mjs) wrong codes: triesLeft counts down to 0, then status says 'too_many', never 'wrong_number'; the next code -> NOT_REVIEW;
  7. at the daily limit the review code pauses, also for the right code, and the row stays 'waiting'; after the time of the
     limit it is open again; right codes never count;
  8. (phoneInbound.test.mjs) the database gives an error at the slot (table dropped; and `WEB.prepare` that throws for review_number_uses) with the
     RIGHT code -> 503 TRY_AGAIN, the row stays 'waiting', no proof (negative); a normal member start still works;
  9. (phoneInbound.test.mjs) no log line holds the code or the number; review_number_uses holds only at, what, ok, ip_key;
  10. (phoneInbound.test.mjs) deleteOldReviewUses: a row of 366 days goes, a row of 364 days stays.
  limitsAtOnce.test.mjs: many wrong review codes at the same moment: never more are compared than the daily limit.
  whatsappStatus.test.mjs: with one waiting person fewer than SILENT_PEOPLE, a review start without an answer does not make
  the alarm ring (a normal start in its place does, negative); a review code that verifies does not change "the last message"
  (`heardAt`).
  **Done 25 Dec 2026:** phoneInbound 48 of 48 (14 red first), limitsAtOnce 41 of 41 (Claude package stubbed on the laptop), whatsappStatus 25 of 25 (1 red first). Five breaks on purpose caught (purpose, start purpose, limit, verified_at, alarm mark).
- [x] B5 (old 1.5) migrations/0021_review_number_uses.sql (0021 is free in every working copy on 25 Dec; look again): `CREATE
  TABLE IF NOT EXISTS review_number_uses (at INTEGER NOT NULL, what TEXT NOT NULL, ok INTEGER NOT NULL, ip_key TEXT);
  CREATE INDEX IF NOT EXISTS review_number_uses_at ON review_number_uses (at);` Header in the style of 0020: not applied live,
  needs his yes; apply before the panel deploy; holds no number and no code; `DROP TABLE review_number_uses;` undoes it.
  **Done 25 Dec 2026:** 0021 was free on 25 Dec; every sqliteD1 test runs it. Not applied live.
- [x] B6 (old 1.4) worker.js: import from './appleRevoke.js' and `deleteOldReviewUses`; the three route lines of design.md
  A3 straight after `if (url.pathname === '/api/crash') return handleCrash(request, env);`; in `scheduled`, after the part of
  `deleteOldInbound(env.WEB)`, the same `ctx.waitUntil(... .then(ok, failed))` with `deleteOldReviewUses(env.WEB)` and the log
  words '[review-number] clean-up'. The route list at the top gets one line for each new route. The review route needs no line
  in the `fetch` part: `/api/phone-code/` goes to `handlePhoneCode` already.
  **Done 25 Dec 2026:** three routes with ctx, nightly clean-up, route list; read by appleRevoke.test and phoneInbound.test.
- [x] B7 (old 1.6; not in git) D:\Brain\tools\keys\keys.json holds APPLE_SIGNIN_KEY, APPLE_SIGNIN_KEY_ID and
  REVIEW_PHONE_CODE already, each for the worker "forgeai-panel" (read 25 Dec 2026). Nothing to do.
- [x] B8 (was D1.1; round 3, find 2) docs/legal/data-flows.json: the two changed cells and the two new rows of design.md A5,
  exact. The legal test reads the code beside it, so it lands with B. Proof: apps/dashboard/test/legal/dataFlows.test.ts in CI.
  **Done 25 Dec 2026:** 2 cells and 2 rows (90 -> 92 rows, ids unique); the scanner of the legal test finds the address and the table. The test itself: CI.
- [x] B9 (round 4, finds R1 and R4) appleRevoke.js `linkGone`: compare the Apple IDs before the call. phoneInbound.js: `reviewLimit(env)`
  reads the Worker setting REVIEW_WRONG_PER_DAY (1 to 100); missing or wrong -> the review code is off. keys.json lists the name.
  **Done 25 Dec 2026:** red first (2 and 4 tests); then appleRevoke 18 of 18, phoneInbound 49 of 49, whatsappStatus 25 of 25,
  limitsAtOnce 41 of 41 (Claude package stubbed on the laptop).
Tests of B: the four test files above; CI runs all of deploy/panel.

## C. The app (branch <topic>-c; about 21 source files and 12 test files, about 900 lines)
Files under apps/mobile. Part 1, Apple delete: src/cloud/appleSignIn.ts, appleRevoke.ts (new), account.ts,
accountWords.ts, under18Ask.ts, under18Run.ts, under18Job.ts, ageRule.ts, src/store/accountStore.ts,
src/components/settings/AccountCard.tsx, DataCard.tsx, Under18Status.tsx. Part 2, review code box: src/shop/findGym.ts,
findGymApi.ts, VerifyMembership.tsx, src/onboarding/gymFirstApi.ts, src/onboarding/components/WaCheckWaiting.tsx,
ReviewCodeBox.tsx (new), WelcomePhone.tsx, src/app/find-gym.tsx, src/components/settings/PhoneBackup.tsx. For the trial flow
(C13): src/app/qa-backup.tsx, qa/ios-r1283-review-delete.yaml (new).

### C part 1: Apple delete (checked on e41d90831)
- [x] C1 (old 2.1) cloud/appleSignIn.ts: export
  `forgetAppleUserKey()` (deleteItemAsync; never throws; does nothing on Android, because signOutEndsHere.test.ts counts
  the deletes there). `signInWithApple`: the block that writes APPLE_USER_KEY moves behind `adoptSignIn`: `const adopted =
  await adoptSignIn(...)`, then the write, then `return adopted`. `checkAppleSignInAtStart`: after the check of `way`, `if
  ((await (await import('./under18Run')).readUnder18Job())?.account === 'todo') return false;` with a comment (design.md A2). After "revoked": `apiAccountState(userId, 8000)` first; 'gone' or 'reset'
  -> `return lookForDeadAccount()`; 'here' -> sign out as today; no clear answer -> return false (find 1).
  cloud/appleRevoke.ts (new): `isAppleAccount()` per design.md A2 (8 s limit); `appleCode()` -> { code } | 'closed' |
  'error' (iPhone only; signInAsync with requestedScopes []; no authorizationCode -> 'error'); `workerDelete(code, token)`
  (45 s) -> `{ kind: 'done', what, revoked }` | `{ kind: 'off' }` (503 OFF, 404) | `{ kind: 'failed', failure: 'signed-out'
  | 'offline' }` | `{ kind: 'unknown' }` (also for 504 NOT_KNOWN); `workerRevoke(code, token)` (15 s) -> boolean. Neither throws; no log line holds the
  code or the token.
  Proof (25 Dec): appleRevoke.test.ts 34 of 34 (written before the code, but not run before it; only accountDeleteApple was seen red).
- [x] C2 (old 2.2) cloud/account.ts deleteAccount(): the order of design.md A2 steps 1-7; returns `{ what, appleLeft }`.
  Keep one `await apiAccountDelete()` after the first `await haltCopyAndWait()` and one `await forgetAccountHere()`
  (phoneAccount.test.ts and deadAccount.test.ts read this source). Every throw resumes the copy first. Closed ->
  `AccountError(ACCOUNT_WORDS.appleClosed, 'delete: Apple sheet closed')`. 'unknown' and
  'signed-out' (Worker or direct delete), and any failure of the direct call without a session -> `apiAccountState(userId,
  8000)`; 'gone' or 'reset' -> done (find 1).
  signOutAccount(): `await forgetAppleUserKey()` as the last line of the `forgetSession` callback. Header comment: Apple
  5.1.1(v), delete first then revoke.
  Proof (25 Dec): accountDeleteApple.test.ts 24 of 24; before the code 3 of 24. Also for a Google or phone account: a refused delete asks the account state.
- [x] C3 (old 2.3) cloud/accountWords.ts: W1-W4 and `deleteAppleConfirmErase` exactly as design.md A4;
  `deleteAccountBody(appleSubscription, appleAccount = false)`; `deletedKeptSignIn` with "Your sign-in stays because your
  gym uses it.".
  Proof (25 Dec): accountWords.test.ts 12 of 12, r910Words 16 of 16.
- [x] C4 (old 2.4) store/accountStore.ts: deleteAccount uses the new return, sets `lastDeleteAppleLeft` (reset to false at
  the start), words = base + (appleLeft ? ' ' + (onIphone() ? W3 : W4) : ''). AccountCard.tsx remove(): `appleAccount =
  onIphone() && account?.way === 'apple'` (find 5). DataCard.tsx per design.md A4:
  1. DataCard.tsx (proof: accountDeleteApple.test.ts) `onChoose`: for 'phone-and-account' under the same condition the body gets ' ' + `deleteAppleConfirmErase`;
  2. DataCard.tsx (proof: accountDeleteApple.test.ts) `runErase`, account still there: `said === ACCOUNT_WORDS.appleClosed` -> `setProblem(said)` and no `setRetry`; else as today;
  3. DataCard.tsx (proof: accountDeleteApple.test.ts) `said.startsWith(ACCOUNT_WORDS.deletedKeptSignIn)`;
  4. DataCard.tsx (proof: accountDeleteApple.test.ts) a ref `appleLine` (string or null): null at the start of a run that is not `lastTry`; after a done account delete W3, W4
     or null. It stays over "Try again", because the account is not deleted a second time;
  5. DataCard.tsx (proof: accountDeleteApple.test.ts) `beforeWelcome`: `success()` and `setDone(eraseDoneLine(doneScope))` as today when nothing was kept; then, when
     `appleLine.current` is set (also when something was kept), `await tell(eraseDoneLine(doneScope), appleLine.current)`;
     else today's wait. `doneLine: eraseDoneLine(doneScope)` stays as it is.
  Proof (25 Dec): accountDeleteApple.test.ts (store words and the five DataCard points in the source), eraseQuietRetry 35 of 35.
- [x] C5 (old 2.5) Under 18: cloud/under18Ask.ts question body + ' ' + `deleteAppleConfirmUnder18` under the same condition:
  'When you tap "Delete and continue", Apple asks you to confirm, so we can also remove MettleUp from "Sign in with Apple".'
  (new in accountWords.ts; W1 names another button). cloud/under18Job.ts: additive `appleLeft?: boolean`, kept by parseJob
  only when true (the tests compare whole jobs). cloud/under18Run.ts: startUnder18Delete per design.md A2 "Under-18
  delete" (keep the line `const job = had && jobRunning(had) ? had : newJob(`: a test reads it), and
  `noteUnder18AppleLeft()`. cloud/ageRule.ts: `under18DeleteWords(s, os, appleLeft = false)` and the new signInNeeded line
  (both phones). accountStore.ts signIn, under-18 part: `noteUnder18AppleLeft()` for way 'apple' before `runUnder18Job`,
  and the words with the appleLeft of `await readUnder18Job()`. Under18Status.tsx: `useUnder18State()` keeps its two
  answers; `Under18Status` reads appleLeft from the job in an effect on `state`; the iPhone buttons of design.md A4.
  Proof (25 Dec): under18Apple.test.ts 9 of 9 (written after the code, not seen red), ageRule.test.ts 12 of 12, r715Iphone 15 of 15.
- [x] C6 (old 5.1) test/cloud/appleRevoke.test.ts: isAppleAccount (identity; read fails + way apple; read fails + way google
  with an old Apple ID on the phone -> false, negative; a read that never ends -> the fallback after 8 s); appleCode closed / error / no code /
  code; every answer of workerDelete, also a body that is no JSON -> 'unknown'. An Apple sign-in that adoptSignIn refuses
  leaves no APPLE_USER_KEY (negative). checkAppleSignInAtStart with "revoked": 'here' signs out; 'gone' and 'reset' forget the account and its owner mark;
  no clear answer changes nothing (negative); with an under-18 job whose
  account is 'todo' it does not (negative). A fake that never answers holds a timer (hangFake rule).
  Proof (25 Dec): 34 of 34.
- [x] C7 (old 5.2) test/cloud/accountDeleteApple.test.ts (new): copy halted before the sheet and once more after it; closed ->
  nothing deleted, copy resumed, W2; no session -> no sheet; the sitting changed behind the sheet -> nothing sent, copy
  resumed (negative); Worker failure 'server' -> copy resumed, failure words, no sign-out, `apiAccountState` not asked (negative);
  Worker 'sign-in' and the direct call without a session: 'gone' and 'reset' -> done, 'here' -> "Sign in again", still signed in;
  no answer + 'gone' or 'reset' -> done with W3; no answer + 'here' -> failure words, still signed in; revoked -> no Apple line;
  revoked false -> W3; OFF and 404 -> direct delete + W3; Android + Apple identity -> no sheet, W4; Google account on iPhone
  -> the sheet is never called (negative); APPLE_USER_KEY removed after delete and after signOutAccount, before the server
  is told. In the source of DataCard.tsx: the five points of C4.
  Proof (25 Dec): 24 of 24.
- [x] C8 (old 5.3) test/cloud/under18Job.test.ts, ageRule.test.ts: appleLeft kept across parseJob, and no key when it is not
  true; the job is saved before Apple's sheet opens; the app-open retry never asks Apple (negative); a revoke answer never
  puts back an older job; way 'apple' on the under-18 card sets appleLeft; the new signInNeeded line on both phones;
  'deleted' + Apple line per os. test/cloud/accountWords.test.ts: the new kept words.
  Four tests go red with the old words or form and are changed in the same commit: r910Words.test.ts ("Your Google sign-in
  stays"); r704-erase-later-fixes.test.ts line 80 (its pattern refuses the bracket of `startsWith(...)`; lines 77 and 79
  stay green); r715Iphone.test.ts (the old under-18 words of both phones); ageRule.test.ts line 87 ('Sign in once' becomes
  'Sign in so we can delete it'). keptProof.test.ts: its made-up `deleteAccount` returns `{ what: 'deleted', appleLeft:
  false }`. Rerun without a change: signOutEndsHere, slowJobsStop, deadAccount, phoneAccount, f462PlusStays, restoreChoice,
  eraseQuietRetry, r1057SignIn, accountWait.
  Proof (25 Dec): under18Job 18 of 18, ageRule 12 of 12, accountWords 12 of 12. The runtime cases are in a new file, test/cloud/under18Apple.test.ts (9 of 9), because under18Job.test.ts is pure. Two more tests had to change: r1057SignIn (it pinned "return adoptSignIn("), f462PlusStays (its fake server now answers the account state) and one fake line in deadAccount. Cloud must still run: signOutEndsHere, f462PlusStays, restoreChoice, accountWait (the small runner cannot).

- [x] C8b (round 4, finds R2, R3, R5) account.ts `endOfLostDelete` (design.md A2 step 6); AccountCard.tsx: the delete button says
  "Working…" and is off while the delete works; under18Run.ts: the job is saved before the sign-in is read.
  Proof (25 Dec): accountDeleteApple.test.ts 31 of 31 (5 red first), under18Apple.test.ts 11 of 11 (1 red first).

### C part 2: the review code box (checked on e41d90831)
- [x] C9 (old 2.6) shop/findGym.ts and shop/findGymApi.ts exactly as design.md B3 (`review?: true` only when true,
  `REVIEW_GYM`, `REVIEW_WORDS`, `waitingMode`; `reviewMobile`, the guard in `keepLooseProof`, `sendReviewCode`).
  Proof (25 Dec): findGym.test.ts 20 of 20 (12 of 20 before the code). Two pure helpers more: `reviewAnswerShows`, `reviewPollEnds`.
- [x] C10 (old 2.7) onboarding/components/ReviewCodeBox.tsx (new) and WaCheckWaiting.tsx (prop `reviewGym`) as design.md B3.
  Proof (25 Dec): source checks in reviewCode.test.ts; syntax of the 7 .tsx files is right. The look: only by C13's pictures.
- [x] C11 (old 2.8, 2.9) The four callers and the four places that open WhatsApp by themselves, as design.md B3. Then look
  for a fifth: `git grep -n "<WaCheckWaiting\|await startCheck(" -- apps/mobile/src` must give 4 cards (find-gym, PhoneBackup,
  WelcomePhone, VerifyMembership) and 4 starts (find-gym, PhoneBackup, WelcomePhone, gymFirstApi). One more goes to "Open
  from build".
  Proof (25 Dec): 4 cards, 4 starts, no fifth.
- [x] C12 (old 5.4) Tests.
  test/shop/findGym.test.ts: `review: true` is kept; `toEqual(s)` for a start without it stays as it is (no key, negative);
  `waitingMode` for every input (not review; at null signed in and signed out; signed out at '<demo gym code>'; signed in at '<demo gym code>',
  '3a9de2', 'find', another code); R1 to R8 exact.
  test/onboarding/reviewCode.test.ts (new): sendReviewCode for every answer, no answer and an odd answer; after a review
  start `keepLooseProof` keeps nothing and a join of another code asks WhatsApp, and with a normal number it still keeps the
  proof (negative); `parseCheck` keeps `review: true` over a closed app; in the source, `goOnce` of the three screens has `if
  (!r.start.review) openWa(r.start);` and `startChecked` returns for a review start before `if (!saved)`.
  test/onboarding/waCheckPhase.test.ts pins the old `openedAt: Date.now()` line of `startChecked` (its `toContain("...start:
  r.start, noAnswer: false, openedAt: Date.now() });")`): change it to the new line in the same commit.
  Rerun without a change: r974OneCheckPerTap, verifyTapPages, verifyTapAnswers, keptProof, numberPadDone, phoneBox,
  gymFirstApi.desk, r917GymFirst, askDeskAfterFind.
  Proof (25 Dec): reviewCode.test.ts 14 of 14 (3 of 14 before the code; 4 broken copies of the code each caught), waCheckPhase 30
  of 30. phoneBox.test.ts had to change: it counts the "Done" bars, and the code box adds one (13 of 13). Reruns green:
  verifyTapPages 42, verifyTapAnswers 4, keptProof 87, desk 50, r917GymFirst 26, askDeskAfterFind 32. Cloud must run:
  numberPadDone (TSX) and one r974 case that the small runner cannot do (its other 10 are green).
- [ ] C13 One iPhone trial flow, apps/mobile/qa/ios-r1283-review-delete.yaml, for the box and the delete question. Needed: no other flow opens them, and the live server
  says `review: true` only when the key is set. Apple's own sheet cannot run on a cloud iPhone (no Apple ID): his TestFlight
  check 6.8 (a) proves it. Two made-up answers, in test builds only; every iPhone test build has both switches
  ('backupStopped', 'joinProof'), so the test build does not change:
  1. src/app/qa-backup.tsx (proof: picture ios-r1283-01 of the flow below): with `lost=1` and `way=apple` the made-up account is `{ userId: QA_USER, email: null, name: null,
     since: Date.now(), way: 'apple' }` in place of the one with phoneEnd '43'. Nothing else changes; `lost=0` clears it.
  2. src/shop/findGymApi.ts: `setQaFind` with `find=review` sets `qaReview = isQaJoinProofBuild()` and `qaFind = null`; any
     other `find` sets it to false. `startCheck` with qaReview, after the `qaSlowMs` line, returns `{ ok: true, start: { id:
     'qa-review', code: '000000', waNumber: '910000000000', waText: '', expiresAt: Date.now() + 900000, review: true } }`.
     For the id 'qa-review', `checkStatus` returns `{ state: 'waiting' }` and `sendReviewCode` `{ kind: 'ok' }` for 123456, else
     `{ kind: 'wrong', triesLeft: 4 }`. None of them calls a server. reviewCode.test.ts: outside a test build `find=review`
     changes nothing (negative).
  Flow apps/mobile/qa/ios-r1283-review-delete.yaml (after each openLink: tap "^Open$", optional, as ios-r942-backup.yaml):
  a. `launchApp`; the welcome as in ios-r942-backup.yaml (ios-sub-welcome.yaml) until "^Profile$";
  b. openLink mettleup://qa-backup?lost=1&way=apple; tap id backup-stopped-sign-in; "Backup and restore" shows; sub-find.yaml
     "^Delete my account$", tap it; the question holds '.*Apple asks you to confirm.*'; picture ios-r1283-01; tap "^Cancel$".
     Never tap "Delete account";
  c. openLink mettleup://qa-plan?find=review; openLink mettleup://find-gym; type 9876500101 in id find-gym-phone; close the
     keyboard with its Done bar; tap id find-gym-go; id review-code-input shows and WhatsApp did not open; picture 02;
  d. type 111111, Done, tap id review-code-verify; '^That review code is wrong.*' shows; picture 03;
  e. clear the box, type 123456, Done, tap review-code-verify; id review-code-sent shows; picture 04;
  f. openLink mettleup://qa-plan?find=off and mettleup://qa-backup?lost=0.
  Run it first in a try-out round on lab/<topic>, then read the four pictures of each size (big and small iPhone). Its
  trial name in ios.yml is ios-r1283 (trial only): the flow map check refuses an iPhone flow with no trial name.
  Built (25 Dec): both switches and the flow; the flow lints find nothing. OPEN: the try-out round and its 4 pictures.
- [x] C14 (old 5.6) test/words/r910Words.test.ts runs in CI; the words guard hook passes on every new line.
  Proof (25 Dec): r910Words 16 of 16; the guard's own patterns find nothing in the new lines.

- [x] C15 Join of main 254cd0f79 into `build/ios-store-review` on 31 Dec 2026. The join brings the ready files of other chats in .github, .maestro,
  apps/dashboard, apps/hq, apps/mobile, deploy/hq, deploy/mail, deploy/panel, package-lock.json, packages, scripts and supabase; each has its own change,
  and this change edits none of them beyond the 28 files both sides had changed. By hand: those 28 files keep both sides. Three repairs that the join
  needed: (1) deploy/panel/phoneInbound.js `emptyGivenProofs` and the keep rule read `verified_at ?? expires_at` (R-1329 of main took the number off a
  proof after the answer; a review proof has no verified_at, so it lost its number at once); (2) `deleteAccountBody(store, life, appleAccount)` says both
  the line for a lifetime card (R-1131) and the Apple line; (3) docs/legal/no-tick-needed.json, entry of 2026-12-31, has the reason for both changes of
  the notice. Proof: phoneInbound.test.mjs with a new test for (1), accountWords.test.ts for (2), `legal_pages.py --check` for (3), green on the laptop;
  the types and the whole set run in the cloud on `check/`.

- [ ] C16 The App Store pictures s1 to s6 of a gym member (F672; order in the hand-over folder ios-store-page, SCREENS-FOR-MOBILE.md). Trial
  `ios-store-gym` in .github/workflows/ios.yml, alone, on its own build: flow apps/mobile/qa/ios-store-gym.yaml, one stage for each picture. The gym is made up:
  scripts/ci/store_gym_server.mjs answers on the cloud Mac itself, and scripts/ci/store_gym_app.py gives only this build that address, so no picture can
  show a real gym or a real person. The Mac goes to 9:41 in India on a day after the 8th, so the pictures can be made on any day. s7 and s8 come from
  the trial `ios-store-shots` that exists. Proof: storeGymServer.test.ts (the app's own readers take each answer), test_ios_switches.py (no other build
  gets the address), then the run id and the eight pictures, each read. No text of the app changes.

- [ ] C17 The iPhone app on an iPad (order of 31 Dec 2026: Apple's reviewer opened the app on an iPad). Part of the trial `ios-store-gym`: after the store
  pictures the member's data goes from the iPhone to an iPad Air simulator, and each page is opened by its link. No app text and no app file changes.
  Why not a phone flow: Maestro reads no element of an iPhone app's window on an iPad (run 52926111191: the welcome stood on the screen, the tool saw only
  the status bar). So the pictures show each page, and no step taps on the iPad. The keyboard over a box is not shown by them.
  Proof: the run id and the eight pictures ios-pad-*.png read: no cut word, no part outside the window, each page has its content.

## D. Words, legal, help, listing, map (built 25 Dec 2026 in the work folder)
D1 and D2 land with the code. D3 (the Apple lines) is held: every panel deploy from main publishes these files, also a deploy
for another change. helpArticles.js belongs to the Admin chat: tell it before D3 lands.
### D1 Listing, progress, map
- D1.1 (old 4.3) moved to B8 (round 3, find 2).
- [x] D1.2 (old 4.5) docs/ios/APP-STORE-LISTING.md, section 2:
  - blocker 1: "(Apple rule 5.1.1(v); its own card)." -> "(Apple rule 5.1.1(v)). Built in ios-store-review; live after its
    deploy and his TestFlight check.";
  - blocker 2: "can get her account back." -> "can get her account back. No blocker any more: its own change, after this one (his
    answer 1A, 21 Dec 2026).";
  - blocker 3: "Without it the reviewer cannot finish the gym verify step (rule 2.1, full access). Not built yet." -> "The
    review number is 8690560741. Built in ios-store-review; live after its deploy and his TestFlight check.";
  - "send only when the three blockers are done" -> "send only when blockers 1 and 3 are live";
  - notes item 4 (the whole line "4. To see the gym features, open the Gym tab ...") -> "4. " and the item 4 words of design.md B5;
    the line "To delete an account, go to Settings > Your data > Backup and restore > Delete my account." -> the delete line of
    design.md B5;
  - "REVIEW_NUMBER and REVIEW_CODE are filled in only at submission, from the review-number blocker above; never write the code
    into this file." (two lines) -> "REVIEW_CODE is filled in only at submission; never write the code into this file."
  Section 6: the first bullet ("The privacy notice still says ...", two lines) goes. docs/ios/PARITY.yaml, feature apple-sign-in,
  `reason`: from "BLOCKERS of" to the end -> "Apple token cancel at account delete and the review number are built in
  ios-store-review; live after its deploy and his TestFlight check. R-1062 account recovery is its own change." (`ios: todo`
  stays.) Proof: `grep -c REVIEW_NUMBER docs/ios/APP-STORE-LISTING.md` gives 0.
  **Done 25 Dec 2026:** also new notes for today's app (round 3 words of design.md B5), the age form, the F444 line, and two
  stale gaps of section 6 taken out. Neither code is in the file; both placeholders are filled in App Store Connect only.
- [x] D1.3 (old 4.6) PROGRESS.md, first section "### Next phone release after ..." (on e41d90831 "after 0.85.0"), a new item at
  its end: "- R-1283 ios-store-review (openspec/changes/ios-store-review; iPhone, the review code box on both phones)." and "What's
  new draft: "On iPhone, shared workout pictures now come out at the size you pick."" and "Only when the Apple key self-test says
  ok: "On iPhone, deleting your account also removes MettleUp from Sign in with Apple, after you confirm with Apple.""
- [x] D1.4 (old 4.7) docs/system-map/features.json, added to the `entry` lists (paths without a line number):
  F-phone-1523: apps/mobile/src/cloud/appleRevoke.ts, apps/mobile/src/cloud/ageRule.ts,
  apps/mobile/src/components/settings/Under18Status.tsx, deploy/panel/appleRevoke.js;
  F-phone-117: apps/mobile/src/onboarding/components/WaCheckWaiting.tsx,
  apps/mobile/src/onboarding/components/ReviewCodeBox.tsx;
  F-phone-807: apps/mobile/src/tracker/share/exportSize.ts;
  F-server-134: deploy/panel/migrations/0021_review_number_uses.sql.
  docs/system-map/entities.json, one line after E-phone-inbound: `{"kind":"entity","id":"E-review-number-uses","name":"Log of
  each use of the app-review phone number","stored":["d1 table review_number_uses"],"fields":["at","what","ok","ip_key"],
  "visible_to":["server"],"personal":"yes","retention":"1 year (daily clean-up)","evidence":["deploy/panel/migrations/0021_review_number_uses.sql"],"wi":"R-1283"},`
  **Done 25 Dec 2026:** D1.3 and D1.4; both map files are valid JSON, no new double id (F-server-623 was double before).
### D2 The review-number log in the notice: goes live with the panel deploy (round 3, find 3)
- [x] D2.1 docs/legal/privacy.body.html and privacy-hi.body.html: the section 6 row and its own "Added after that" sentence
  (design.md A5). **The date of the notice and TERMS_AGREED_VERSION do not move.** data-flows.json: `review-number-uses` names
  "keep" and "hi-keep"; `apple-sign-in-end` says under 18 = "delete". `python scripts/legal_pages.py`, then `--check`.
  **Done 25 Dec 2026:** `--check` says "same" 8 of 8; apps/dashboard/public/privacy.html made. dataFlows.test.ts: CI.
### D3 The Apple lines: HELD, not in the folder
- [x] D3.1 (old 4.1, 4.2, 4.4) Finished files wait in the main chat's hand-over folder (held-words, 6 files, with NOTE.md): the
  notice in English and Hindi (sections 4A, 5, 7, 13), the made page, data-flows.json (`apple-sign-in-end` cells), the delete
  page, and the one help line.
  **Done 25 Dec 2026:** `legal_pages.py --check` on the held set says "same"; the help file loads.
- [ ] D3.2 Held files, by held-words/NOTE.md (proof: CI run id and a dated live read of the notice and the delete page). When 6.5 says `{ key: 'ok' }` AND an iPhone build that holds package C is on TestFlight (after his "release"): follow
  NOTE.md (new branch from origin/main, the deploy day in the delete page only, CI, land, deploy the panel, dated live read).

## 6. Cloud, deploy, live proof, UAT (in this order)
- [ ] 6.1 For each branch: `python scripts/ci/card_check.py --base origin/main` and `python -m unittest
  scripts/ci/test_test_faults.py`; fix what they say. Then the cloud check: `python scripts/ci/quick_check.py <topic> --to
  build`, then `gh workflow run ci.yml --ref check/build/<topic>`. Write the run id down and stop; the main chat watches it.
  A red goes to "Open from build" with its run id, unless its cause is a plain mistake in this change's own code.
  (The main chat runs this step; a builder does not push and does not stop here.)
- [ ] 6.2 Phone parts, by exact name (all exist on e41d90831). Android parts: u632 (uat-rel-r632-erase.yaml), u704
  (uat-rel-r704-b-erase.yaml), u203 (uat-r658-wa-check.yaml runs inside it). iPhone trials: ios-share-r858, ios-first-screens;
  and the C13 flow ios-r1283-review-delete.yaml in a try-out round. Then land A, B, C and D1.
- [ ] 6.3 Live database, deploy/panel/migrations/0021_review_number_uses.sql (proof: his yes with date and time, and the table read back, in verify.md). Ask him in one message, two questions, each naming the change:
  1. "Yes to apply D1 migration 0021_review_number_uses (a log table, no member data) on forgeai-web?" (file: deploy/panel/migrations/0021_review_number_uses.sql; proof: as in 6.3)
  2. "While Apple reviews the app: if the review code is paused because of wrong codes, may I clear the wrong-code rows of
     the previous 24 hours from the table review_number_uses on forgeai-web, so that Apple's reviewer can go on? No member data."
  BEFORE the deploy: the Worker setting REVIEW_WRONG_PER_DAY is set on forgeai-panel (key-drop.ps1; proof: `-Has` says yes).
  Without it the review code is off. After yes 1: apply 0021 FIRST, then deploy the panel as the release playbook says. ADMIN_NEWS: none (gyms see no change).
  After yes 2, only when the review code is paused during the review, in the D1 console of forgeai-web, first the count, then
  the delete (the table holds only the review number; starts and right codes stay):
  `SELECT COUNT(*) FROM review_number_uses WHERE what = 'code' AND ok = 0 AND at > (CAST(strftime('%s','now') AS INTEGER) - 86400) * 1000;`
  `DELETE FROM review_number_uses WHERE what = 'code' AND ok = 0 AND at > (CAST(strftime('%s','now') AS INTEGER) - 86400) * 1000;`
  (Run on a made-up table 25 Dec 2026: only the wrong codes of the previous 24 hours went.) Write each use into verify.md.
- [ ] 6.4 Crispy Curves (his personal Chrome, panel app.mettleup.fit as the gym's owner): add member first name "Review",
  last name "Apple", mobile 8690560741, and a membership of the longest plan the gym sells, starting today, with the end
  date edited to 10 years later. Picture of the member page.
- [ ] 6.5 Live reads (proof: each answer with its date and time in verify.md): GET /api/account/apple-revoke/selftest -> `{ key: 'ok' }` (if not 'ok', D3
  stays held and the report says "Apple key: <answer>"); POST /api/phone-code/inbound/start with 8690560741 purpose
  'member' -> `review: true` (only when REVIEW_PHONE_CODE and REVIEW_WRONG_PER_DAY are set); POST /api/account/delete-apple with body
  `{"code":"selftest.invalid"}` and no sign-in -> 401 (503 OFF while the Apple key is missing); the
  D1 count of review_number_uses rises by one after the start.
- [ ] 6.6 "ok" in 6.5 (proof: that row in verify.md) and the iPhone build on TestFlight (proof: its build number in verify.md) -> D3.2.
- [ ] 6.7 Proof list, in verify.md. ios-share-r858 (apps/mobile/qa/ios-share-r858-b.yaml): open the shared file
  ios-58z-received-picture.png; it is 1080 x 1350 pixels and the workout fills it. The log has no "[ForgeErr] share picture
  size" (a log line alone is no proof); read the share sheet picture too. The three Android parts pass; pictures read. A fresh agent
  (high) runs openspec-verify-change and writes verify.md: one row per scenario of the three spec files, exact titles,
  built, proof (run id, picture, dated live read or test name), PASS. Live-server scenarios only by a dated live read. Rows
  that only a real iPhone proves say "his TestFlight check".
- [ ] 6.8 His 2-minute TestFlight check (proof: his answers to (a), (b) and (c), with the date, in verify.md), one message: (a) sign in with a spare Apple ID, Settings > Your data > Backup and
  restore > Delete my account, confirm with Apple, then iPhone Settings > your name > Sign-In & Security > Sign in with
  Apple: MettleUp is gone; (b) share one workout picture to Photos and open it: the full picture, not in a corner; (c) sign
  in again, Gym tab, join <demo gym code> as Review Apple with 8690560741 and the review code: verified, the gym shows. His answers go
  into verify.md. The App Store submission waits for 6.5 'ok' and 6.8 (a)-(c) PASS (L9).
- [ ] 6.9 Tracker, docs/OWNER-INBOX.md (proof: each row read back after the push): F464 parts 1 and 3 -> Done after 6.8; T155 -> Done after 6.7 and 6.8(b); F356 per his answer to question
  2; a new row "Google Play App access: instructions for the review number" (Idea).

## Open from build
