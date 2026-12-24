# Tasks: first-day-fixes

Read design.md first: every choice is made there. Paths under apps/mobile are written from `apps/mobile/`.
Nothing heavy on the laptop: tests and the type check run in GitHub Actions; locally at most one small test file.
CLOUD RULE: no push to land/, lab/ or preview/ and no workflow run before the testing chat ("Faulty tests: root cause
and a framework to end them") answers "GO <branch>". Before asking: `python scripts/ci/card_check.py --base origin/main`
and `python scripts/ci/test_faults.py check`, then one SLOT message (format in section 6). Frozen until the launch
release: ci.yml, ios.yml, qa-device.yml, qa-tryout.yml, run-device-qa.sh, run-journeys.sh, land.py, robot scripts,
prepush_fast.py.
Every new or changed button: run `python scripts/ci/button_names.py` (R-874 lint); each new testID is used by a test.

## 0. Before Wave 1
- [x] 0.1 Owner yes is in the proposal Gate. Fresh worktree of origin/main; branch `build/first-day-w1`.

## 1. Wave 1, server: F465 (deploy/panel)
- [x] 1.1 Test first, `deploy/panel/phoneCode.test.mjs` (pure `limitFor`): (a) 10 address times in the hour,
  `{ members: true, busyCode: true }` -> null (fails today: TOO_MANY); (b) 60 times -> `error: 'BUSY_HERE'`;
  (c) negative: 10 times, no opts -> `error: 'TOO_MANY'`; (d) negative: 3 number times in the hour with
  `{ members: true }` -> TOO_MANY; (e) `{ members: true }` without busyCode at 60 -> TOO_MANY. Keep the line-141
  assert `LIMITS.perIpHour === 10`; add `LIMITS.perIpHourMembers === 60`.
- [x] 1.2 Test first, `deploy/panel/phoneInbound.test.mjs` (route, the file's existing fake D1): "The 11th member on
  gym Wi-Fi": 10 'member' starts from one CF-Connecting-IP with 10 numbers, the 11th answers 200 (fails today: 429);
  "The 61st on one network": 429 `{ error: 'BUSY_HERE' }`; 'join' 11th -> 200, 61st -> 429 TOO_MANY; lines 234-235
  ('signup' 11th refused) stay unchanged and green; add the same for 'pin' ("still works: owner PIN reset and gym
  sign-up keep 10 an hour per address"). "A busy address is logged": the 31st member start logs a line containing
  "busy address" and not the number.
- [x] 1.3 `deploy/panel/phoneCode.js`: `LIMITS = { perMinute: 1, perHour: 3, perDay: 5, perIpHour: 10, perIpHourMembers: 60 }`;
  `limitFor` as design F465 step 1. Header comment (lines 14-15): "per network address 10 an hour (60 an hour for
  members verifying with WhatsApp and the Become a member page)".
- [x] 1.4 `deploy/panel/phoneInbound.js` start route (~192-197): as design F465 step 2, with the loud log; refusal:
  TOO_SOON as today, else `{ error: over.error }`. Comment lines 26-27 updated the same way.
- [x] 1.5 `deploy/panel/selfJoin.js`: `PER_DAY = 100` (design step 2b); test first in `deploy/panel/selfJoin.test.mjs`:
  the 11th send from one address in a day is accepted (fails today), the 101st is refused TOO_MANY ("Web join on
  gym Wi-Fi").
- [x] 1.6 `git grep -n "limitFor(" deploy`: every other caller keeps no opts (owner and paid paths). List them in the
  commit message.

## 2. Wave 1, member app words: F465 (apps/mobile)
- [x] 2.1 Test first in the existing findGym test (grep `checkProblemWords` under test/shop): `checkProblemFrom(429,
  { error: 'BUSY_HERE' })` -> 'BUSY_HERE' (fails today: 'TRY_AGAIN'); words exactly "Too many people tried to
  verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes." (6.1); negative: TOO_MANY words
  unchanged ("This number was tried too many times today. Try again tomorrow.").
- [x] 2.2 `src/shop/findGym.ts`: add 'BUSY_HERE' to `CheckProblem` (line 35), to `checkProblemFrom` (after TOO_MANY),
  and a `case 'BUSY_HERE':` in `checkProblemWords` with the words above. TypeScript will name every `switch` on
  CheckProblem that needs the case; each one shows the same words.

## 3. Wave 1, panel: R-850 slice 1 (apps/dashboard)
- [x] 3.1 Test first, `apps/dashboard/test/crm/feedback.test.ts`, with fake Storage objects and a passed scope:
  "Two people on one desk computer" (scope `g1:owner` writes; `g1:s1` reads []), "Two staff of one gym" (`g1:s1`
  vs `g1:s2`), "Another gym on the same browser" (`g2:owner`), "Browser-only gym" ('local' keeps its list across a
  new read), "Branch switch" (`g1:owner` vs `g3:owner`, then `g1:owner` again shows it), "Old browser-wide list"
  (the exact old keys are removed on the first read and not returned), "Sign out" (`forgetHelpCopy` empties every
  `mettleup_help_questions*` and `mettleup_feedback_sender*` key in both fake stores). Fails today.
- [x] 3.2 `apps/dashboard/src/crm/logic/feedback.ts`: as design R-850 step 1 (`person?.staffId`). `readHistory`,
  `saveHistory`, `senderId` keep their store parameter first and gain an optional `scope` parameter after it
  (default `helpScope()`); every existing caller compiles unchanged. Export `helpScope()` and `forgetHelpCopy()`.
- [x] 3.3 New `apps/dashboard/src/crm/logic/signOutClean.ts` (`cleanOnSignOut()`, design R-850 step 2) with a test
  that it empties the help keys. `apps/dashboard/src/crm/auth/AuthProvider.tsx`: `cleanOnSignOut()` after
  `forgetOfflineCopy()` in `signOut` and in `lost`; every other `clearCloudGym()` caller in apps/dashboard/src gets
  it too. Source-text test in `apps/dashboard/test/crm/signOutClean.test.ts` (the pattern of the test at
  pushKeepAlive.test.ts:197): each function in AuthProvider.tsx that calls `clearCloudGym()` also calls
  `cleanOnSignOut()`. Scenarios "Sign out", "Dead key or removed person".
- [x] 3.4 "still works: own question and reply after reload": a feedback test saves under one scope and reads it back
  under the same scope after a fresh read. "still works: other tabs follow sign-out": the storage listener is
  unchanged (the source-text test asserts `e.key === CLOUD_GYM_KEY` is still in AuthProvider.tsx). Feedback.tsx needs
  no change (it reads only `readHistory()`).
- [x] 3.5 `apps/dashboard/src/crm/logic/whatsNew.ts`: an `ADMIN_NEWS_PENDING` entry with id `pending-help-per-person`
  (member-words skill): "Help and feedback: on a shared computer, each person now sees only their own questions in
  “Your questions”, and signing out clears them." (6.1) It moves to ADMIN_NEWS with the live date at the panel deploy.

## 4. Wave 1, member app: F420 (apps/mobile)
- [x] 4.1 Test first, new `test/tracker/routineNew.test.ts`: `looksNew({ name: 'New routine', exercises: [] })` true;
  negative: name 'Push day' -> false; 'New routine' with 1 exercise -> false; mark/forget/isNew round trip.
- [x] 4.2 New `src/tracker/lib/routineNew.ts` as design F420 step 1.
- [x] 4.3 `src/app/routines/[id].tsx`: as design F420 steps 2-6. The new routine block: PrimaryButton "Save routine",
  icon "check", testID `routines-save-routine`; GhostButton "Start routine", icon "dumbbell", testID
  `routines-start-routine` (same testID as today, so existing flows still find it). Move the note onBlur body into
  `commitNote(peId)`. `pending` set and `lastSaveFailed` ref inside `save()`. `forgetNewRoutine(id)` in the unmount
  cleanup of the effect at line ~223 ("Swipe back clears the new mark").
- [x] 4.4 In `src/tracker/lib/routineNew.ts` add
  `export async function saveNewRoutine(d: { commitNotes: () => void; commitName: () => void; pending: () => Promise<unknown>[]; failed: () => boolean; leave: () => void }): Promise<'left' | 'stayed'>`
  (the steps of design F420 step 5 in order). Tests: "Save a new routine" (order of calls, returns 'left'); "Save
  fails" (failed() true after the pending settle -> 'stayed', leave not called); "A typed note is kept by Save"
  (commitNotes runs before pending is read). The editor's Save button calls it.
- [x] 4.5 Check every Maestro flow and test that taps `routines-start-routine` right after "New routine"
  (`git grep -n "routines-start-routine" apps/mobile/.maestro apps/mobile/qa apps/mobile/test`): it still finds the
  button (now a GhostButton); note each one in the commit.

## 5. Wave 2 (only after 1a AND 1b are on origin/main; check in design "Build order")
- [ ] 5.0 [proof: the git ls-tree check in design "Build order"] New worktree of the NEW origin/main, branch `build/first-day-w2` (or the testing chat's batch branch).
  Re-read the lines named below; if 1a or 1b moved them, follow the design by name, not line number.
- [ ] 5.1 F394 test first, new `test/onboarding/accountWait.test.ts`: `accountWaitStuck({ ready: false, failed: true,
  waitedMs: 0 })` true ("The read fails"); `{ ready: false, failed: false, waitedMs: 15000 }` true ("The read never
  answers"); negative: `{ ready: false, failed: false, waitedMs: 14999 }` false; `{ ready: true, failed: true,
  waitedMs: 99999 }` false. And an accountStore test: `init()` with `getStoredAccount` throwing sets `failed: true`,
  `ready: false`; a second `init()` that succeeds sets `ready: true`, `failed: false` ("Try again reads again").
- [ ] 5.2 [proof: the 5.1 accountStore test] `src/store/accountStore.ts` init: as design F394 step 1 (additive field `failed`).
- [ ] 5.3 [proof: the 5.1 accountWait test] New `src/onboarding/accountWait.ts` with the exact words of design F394 step 2 (member-words checked).
- [ ] 5.4 New `src/onboarding/components/AccountStuck.tsx` and its render test (`test/onboarding/accountStuck.test.tsx`,
  the pattern of 1a's JoinQuiet render test): shows the 4 strings; pressing each button calls its prop.
  `src/onboarding/components/WelcomeScreen.tsx`: as design F394 step 3; `firstScreen` input
  `accountReady: accountReady || accountGaveUp`. The accountStore test adds "A late answer does not undo a sign-in"
  (a sign-in bumps the generation; the older read's success is ignored).
- [ ] 5.5 [proof: the walk test of design I22 step 3] I22: new `src/components/NumberPadDone.tsx` (design I22 step 1); the 7 screens of design I22 step 2; the
  walk test of design I22 step 3 (fails before on the 7 files). Scenario "A new phone box without a Done bar is caught".
- [ ] 5.6 [file: src/onboarding/components/WelcomeScreen.tsx] G27: design G27 steps 1-3 (pure `skipForNowAction` test first; then `verifyLater` uses `finishOnGymTab`;
  the source-text negative test "Skip for now shows no wrong note"). Write the result on this line.
- [x] 5.6b (24 Dec 2026, with the limit 200; the words are the app's words) [proof: phoneInbound.test.mjs 201st case; selfjoin-uat "F465 page"] F465 web words: `apps/dashboard/public/join-online.html`: add `BUSY_HERE` EN + HI (exact words in design
  F465 step 2) next to `V_TOO_MANY`, mapped where V_TOO_MANY is; then `deploy/panel/phoneInbound.js` sets `busyCode`
  for 'join' too, and its test's 'join' 61st case expects BUSY_HERE.
- [ ] 5.7 [proof: the help_coverage CI check] Help: `git grep -n "Skip for now" deploy/panel/helpArticles.js`; if an article says Skip for now opens the
  setup questions or the Gym tab, change it to "the app opens on the Workout tab".

## 6. Docs, words and the cloud run
- [ ] 6.1 [file: design.md; proof: the Gemini answer] Member words: run the member-words skill on every new line (F394 title, line, buttons; "Save routine";
  BUSY_HERE line; ADMIN_NEWS line) before the first push; record any change in design.md and here.
- [ ] 6.2 [proof: features.json parses in CI] `docs/system-map/features.json`: rows for F394, I22, F420, G27, F465, R-850 slice 1 with `sources`
  ["openspec/changes/first-day-fixes"]. What's new draft lines (member): "If the app cannot open your account, you
  can now try again or sign in again." / "New routines have a Save routine button." / "On iPhone, a Done bar closes
  the number pad."
- [ ] 6.3 [proof: git grep the sha] `docs/OWNER-INBOX.md`: rows F394, F420, F465, T169 get "Built in first-day-fixes (<sha>)". I22 and G27 are
  marked in docs/audit/ONBOARDING-RECHECK-2026-12-14.md.
- [ ] 6.4 [file: scripts/ci/card_check.py; proof: the GO reply] SLOT message to the testing chat: "SLOT <branch> <head sha> | Full | files: <git diff --stat
  origin/main...HEAD last line + top folders> | runs: CI; Android parts for the welcome, verify and routine editor
  (names from scripts/ci/qa_dispatch.py --affected or the testing chat); iPhone flows for the welcome phone box |
  sits on: main | deploy: panel". Wait for "GO <branch>".
- [ ] 6.5 [proof: his Preview yes line] Preview: push to preview/first-day-fixes after GO; send the owner the link with a "what to try" list: make
  a new routine and tap Save routine; on iPhone tap a phone box and Done; (test build) the stuck account view via
  the QA hook if one exists, else skip it from his list. After his "looks good", a NEW commit writes
  'Preview yes: "<his words>" (<date time>)' here.

## 7. Proof
- [ ] 7.1 [proof: the CI run id] Push to land/ after GO and the Preview yes line; read the GitHub Actions result.
- [ ] 7.2 [file: openspec/changes/first-day-fixes/verify.md] Deploy the panel (F465 server, R-850) only with the testing chat's GO naming "deploy: panel". Live proof
  (the inbound path sends nothing to anyone): from one address, 11 POSTs to the member start route
  (`https://app.mettleup.fit/api/phone-code/inbound`, purpose 'member', the body the app sends, see
  src/shop/findGymApi.ts) with 11 made-up valid numbers 9000000101 to 9000000111; the 11th answers 200. Write the
  date, time and status codes in verify.md. The pin/signup 10-an-hour case is proven by the unit test only.
- [ ] 7.3 UAT, Full lane (every UAT type in D:/Brain/Playbooks/quality.md), Android and iPhone at his phone settings (360 dp, his font scale): happy path, negative
  and regression for F420 (new routine Save; existing routine unchanged), I22 (iPhone Done bar on the welcome and
  verify screens: add a tap on `done-bar-welcome-phone-done` to the existing iPhone flow that types in
  `welcome-phone-number` (git grep it under apps/mobile/qa); try-out round first; flows live in qa/ files, never the
  frozen runner files; when they run is the testing chat's call), G27 (Skip for now lands on Workout tab), F465 words (unit proof; live proof 7.2), R-850 (panel:
  two people on one browser, sign out), F394 (unit proof; on-device only if a QA hook exists). Pictures read.
- [ ] 7.4 Fresh-eyes review of the changed screens' pictures (fresh-eyes-screens helper); fix real finds.
- [ ] 7.5 A fresh agent runs openspec-verify-change and writes verify.md, one row per scenario title, PASS rows only.

## Build log (Wave 1, build chat 9b9bdb96, 21 Dec 2026)
- 6.1 words (member-words + Gemini gemini-4-argon, 21 Dec 2026): "Save routine" kept. BUSY_HERE line changed to
  "Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a
  few minutes." (Gemini put the fastest fix first; "network" kept, not Gemini's "Wi-Fi", because a member on mobile
  data can share one address too). ADMIN_NEWS line now names the page. Help articles: routines step 4, find gym
  (busy Wi-Fi), replies (per person, sign-out clears). Wave 2 lines (F394, web join) are checked when Wave 2 builds.
- GhostButton gained an optional `disabled` (src/components/ui is open; additive, default unchanged) so the new
  "Start routine" can be greyed with 0 exercises, as the design asks.
- Wave 1 note: the gym server's own self_join_send limit (30 a day per gym, supabase 0077) still caps web joins per
  gym; out of scope here (a database change), listed for the owner.
- 4.5: no phone flow taps the editor's "Start routine" right after "New routine" (git grep: qa flows tap
  "Start routine <name>" on the Workout tab cards, unchanged).
- Gate tags: the commit guard reads only the first line of each open task; tags in [ ] on 5.0-7.2 repeat the proof or
  file already named in that task (wording only, no new decision). Impact-map rows gained their "still works"
  journeys the same way (gap logged in D:/Brain/Dev-Framework/misses-log.md).
- Split (testing chat, 21 Dec 2026): the panel part (deploy/panel, apps/dashboard, plan, card, F465 and R-850 map
  rows) lands first on its own branch (build/first-day-w1-panel), so the admin parts are live before any test app
  link. The app part (F420, F465 app words, the routines help line, the F420 map row) sits on top of it
  (build/first-day-w1) and lands after 1a and F438. GhostButton stays unchanged: the editor draws its own quiet
  "Start routine" button, so the shared ui part does not run the whole Android set.

- TF-210 (22 Dec 2026, order of the testing and managing chats): the panel branch now changes the member app too.
  Phone run 50858034600 found an app bug on main: "Verify later" saved the gym outside the write queue, beside setup's
  transaction; the phone log says "database is locked" and setup's questions opened. savePendingGym and clearPendingGym
  now go through enqueueWrite. Proof is pendingGymQueue.test.ts (red on the old code, green on the new): a green phone
  run alone does not prove a timing bug is gone. That this save was the clashing write comes from the code.

## Open from build
