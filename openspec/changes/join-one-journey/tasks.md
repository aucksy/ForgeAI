# Tasks: join-one-journey

Read design.md and design-answers.md first. Tests first: each new test is red on main, then green. Words come only from the design. Nothing heavy on the laptop: at most one small test file locally; all else in GitHub Actions. Each group lands alone, in order A, B, C, D, on fresh origin/main.

## 1. Group A, the phone side (apps/mobile)
- [ ] 1.1 `modules/forge-phone/android/src/main/java/com/forgeai/phone/InstallReferrer.kt`, `ForgePhoneModule.kt`, `src/tracker/phone/native.ts`: design A1. The mapping from Play's code to the kind is a pure function `answerKind(code: Int): String`. Proof: new `modules/forge-phone/android/src/test/java/com/forgeai/phone/InstallReferrerTest.kt`, one case for each row of the A1 table.
- [ ] 1.2 `src/shop/installReferrer.ts`: `referrerTap`, `referrerStep`, `REFERRER_DONE_KEY`, waits, `closeReferrer`, and the runner of design A2. Proof: new test/shop/joinReferrerStep.test.ts with one case for each row of the step table and each kind; red on main: "error is not marked", "empty is not marked", "answer after 6 s is kept", "no tap time on a new install is kept", "a refused save is not marked". test/shop/r782KeepReferrer.test.ts, installReferrerR917.test.ts and r966ReferrerFresh.test.ts: change only the cases that pin the old mark name, and the one runner case "unknown time is ignored" (design A2 changes it; write this reason in the test). The pure `referrerFresh` cases stay.
- [ ] 1.3 `src/shop/pendingInvite.ts` `pendingSaved()`; `src/app/_layout.tsx` `readPlayReferrer` with the table "what happens" of A2, the ask when the app comes to the front, the spinner limit; `closeReferrer()` in `joinFromInvite` and `forgetGymFirst`; `WelcomeScreen.tsx` playCode effect `!started`. The table is a pure function `referrerPlace(i)` in installReferrer.ts. Proof: joinReferrerStep.test.ts for `referrerPlace`, each row; r917EraseForgetsGym.test.ts gets "an old Play answer after an erase".
- [ ] 1.4 The QA stand-in of A2 (`answer`, `tap`, `fails`, `hold`), QA builds only. Proof: joinReferrerStep.test.ts: a store build ignores each of them.

## 2. Group A, iPhone and the closed app (apps/mobile)
- [ ] 2.1 `src/onboarding/connectGym.ts` `findGymAskDue`; remove `markIphoneCodeLost` and `takeIphoneCodeLost` and their calls; `_layout.tsx` as A3; `find-gym.tsx`: clear the saved ask, "Skip" and Back to the Workout tab with from=iphonecode; words in `findGym.ts`. Proof: new test/onboarding/findGymAsk.test.ts, one case for each scenario of "iPhone asks for the gym one time"; onboardingNight.test.ts:137-147 and r1060GymDoor.test.ts:140 follow the new rule and words.
- [ ] 2.2 `src/cloud/qaGoogle.ts` and `SignFirst.tsx`: `&profile=nogym` (A3). Proof: r1057SignIn.test.ts, new case; a store build ignores it.
- [ ] 2.3 `gymFirstApi.ts` `appHeldWaiting`, `resumeHeldApp`; `_layout.tsx`; `InviteScreen.tsx`: A4. Proof: new test/onboarding/heldAppResume.test.ts: open, remember, switch dropped, joined, another gym; red on main.

## 3. Group A, the start table, the lint, the flows
- [ ] 3.1 `docs/system-map/join-starts.json` (22 rows, design A5) and the rule `inside-start` in `scripts/ci/flow_fault_lint.py`. Proof: `scripts/ci/test_flow_fault_lint.py`: the old proofs of S06 and S02 are refused by name; a row with no proof fails; the real table passes. `python -m unittest` of this one file may run locally.
- [ ] 3.2 New flows in apps/mobile/qa: `uat-join-start-play.yaml` (S01, S02: stand-in with hold=1, fails=2, kill, open from the icon with no link, sign in, Join {gym}; then answer=error at the first start and ok at the second; then an old tap = plain welcome); `uat-join-start-killed.yaml` (S16: join in the set-up app, waiting card, kill, open from the icon, waiting card again); `ios-join-start-signin.yaml` (S06, S07: clean install, Apple button with the qa-google answer, no gym code, new account; clean install again with profile=nogym; kill on "Find your gym" and open again; Skip opens the Workout tab). Add them to apps/mobile/qa/run-device-qa.sh and .github/workflows/ios.yml as the other flows. The `S08`, `S10`, `S17` rows name the flows of today that walk them; where none passes the lint, add the walk to `uat-join-start-play.yaml`. Proof: first on `lab/join-start` (scripts/ci/qa_dispatch.py), then 2 clean runs in a row; run ids and pictures written here.
- [ ] 3.3 Regression: uat-rel-r966-referrer, uat-rel-r1060-door, uat-rel-r1023-a-join, ios-gate-qr, ios-r1060-door-light (with the waiver of A5), ios-r917-join. Proof: run ids.
- [ ] 3.4 READY-FOR-MY-YES.md in the handoff folder: one 2-minute check for each phone (Android from Play by the QR, opened from the icon; Oppo by its own scanner; iPhone from TestFlight, scan, install, sign in). docs/system-map/features.json: installReferrer.ts, connectGym.ts and join-starts.json get their feature rows. Check: grep.
- [ ] 3.5 Push `land/join-start` (native code changes, so the whole phone set runs: ask for a slot in CLOUD-SLOTS.md first). Proof: CI and phone run ids. A fresh helper reviews code and pictures; fix; then main.

## 4. Group B, one engine (apps/mobile)
- [ ] 4.1 `src/shop/findGymApi.ts` `keepLooseProof`, `looseProof`, `takeProofFor`, `noteFoundFor`; `src/onboarding/gymFirstApi.ts` `startJoinVerify`, `onFound`, `onBackProof`: design B2, B3. Proof: new test/onboarding/keptProof.test.ts: same number skips WhatsApp; another number does not; 16 minutes does not; a found gym's proof for another code does not; a proof is claimed one time only; not on the list gives the newest cards; a found gym opens MettleUp Plus with its end date.
- [ ] 4.2 `src/shop/InviteScreen.tsx` (quietVerified through startJoinVerify), `src/onboarding/components/JoinQuiet.tsx` (number filled in, the small line, the button): design B2, B3. Proof: keptProof.test.ts and joinQuiet.test.ts; f445Landing.test.ts still green.
- [ ] 4.3 `src/app/find-gym.tsx`, `src/shop/findGym.ts`, `src/shop/scanPoster.ts` `peekCodeBoxAsk`, `src/shop/ShopScreen.tsx`: design B1. Proof: r1060GymDoor.test.ts:154 follows the new words; new case "the code box opens over a remembered gym"; onboardingNight.test.ts item 10.
- [ ] 4.4 `src/shop/membership.ts`, `src/shop/MembershipCard.tsx`: design B5. Proof: membership.test.ts: a way on for each problem; no button on a waiting request.
- [ ] 4.5 `src/shop/findGym.ts` BUSY_HERE; `apps/dashboard/public/join-online.html`; `deploy/panel/phoneInbound.js`: design B4. Proof: findGym.test.ts; phoneInbound.test.mjs join 61st case expects BUSY_HERE, pin and signup stay at 10.

## 5. Group B, prove and land
- [ ] 5.1 QA: `mettleup://qa-plan?find=none` keeps a made-up loose proof so that the join after it needs no WhatsApp (QA builds only; `noteQaProof`). Flows: `uat-gym-tab-join.yaml` and `ios-gym-tab-join.yaml`: Gym tab, number on no list, type the code, Join {gym} with no WhatsApp, "Become a member" and "Ask the desk to add me", Skip, Gym tab card with its button; then the same with a remembered gym on the tab. Update the words in uat-rel-r1060-door, uat-rel-r461-plus, ios-r1060-door-light. Proof: lab round, then 2 clean runs, pictures.
- [ ] 5.2 Help articles in deploy/panel/helpArticles.js: "join your gym" names the new card. Check: grep "not on MettleUp yet" finds no user text.
- [ ] 5.3 Desk side: the Admin chat builds S1. Check: read its text on the test panel against design S1, one join from each of S01, S11, S12.
- [ ] 5.4 Push `land/join-one-engine`; CI; fresh-eyes review of the pictures; fix; main. Proof: run ids.

## 6. Group C, true answers and landing (apps/mobile): F475, F477
- [ ] 6.1 Reproduce first, as design-answers.md D2: new test/shop/inviteLanding.test.ts for causes a, b, c, d; red on main. Write here which are red.
- [ ] 6.2 `src/shop/membership.ts`, `src/shop/gymApi.ts` (`apiDeskRead`, `apiRelinkRead`, `apiRelink`, `apiAskDesk`), `src/shop/frontDesk.ts`: D1. Proof: test/shop/gymApi.test.ts, red first: BAD_KEY at the relink gives `gone` and one call; BAD_KEY at the membership gives `gone`; a 500 gives `noAnswer`; "canceling statement due to statement timeout" gives `noAnswer`; the app's own limit gives `noAnswer`; no signal gives `offline`.
- [ ] 6.3 `src/shop/comeBack.ts`, `src/shop/deskAskCard.ts`: the words and views of D1. Proof: test/shop/r1055ComeBack.test.ts, test/shop/deskAskCard.test.ts.
- [ ] 6.4 `src/shop/gymActions.ts` `gymLetGo(key)`; `src/cloud/copyApi.ts` `apiAccountState`; `src/cloud/account.ts` `forgetAccountHere`, `forgetDeadAccount`; `gymFirstApi.ts` `readComeBack`, `askDesk`, `joinAgain`: D1, D3. Proof: test/onboarding/gymFirstApi.desk.test.ts, one case for each scenario, with "join again after a reset" and "a late answer of the old gym".
- [ ] 6.5 `src/shop/VerifyMembership.tsx` view `gone`, `src/app/verify-gym.tsx`, `src/shop/MembershipCard.tsx`, `src/shop/deskAskFront.ts`: D1. Proof: test/shop/deskAskFront.test.ts.
- [ ] 6.6 `src/shop/pendingInvite.ts` `finishInvite`; new `src/shop/inviteLanding.ts`; `readSavedHeld`; `InviteScreen.tsx`; `verifiedShown` in verifiedNote.ts: D2. Proof: inviteLanding.test.ts green, each row; f445Landing.test.ts source lines follow.
- [ ] 6.7 QA stand-ins `desk=in|gone|noanswer|offline` (`src/shop/membershipQa.ts`); flows `uat-join-answer.yaml`, `ios-join-answer.yaml`: each F475 and F477 scenario, also with the app closed and opened from its icon. Regression: uat-lab-1b-desk, invite-a to invite-e. Push `land/join-answers`. Proof: run ids, pictures, fresh review.

## 7. Group D, welcome back (apps/mobile): F474 and D6
- [ ] 7.1 Before any fix: walk D6 rows 8 to 15 on an iPhone simulator and rows 1 to 15 on Android on `lab/join-back`, and both causes of F474 (0.84.0 updated; old data put back by phone backup), as design-answers.md. Write each end here, seen or different. A row that differs from the table: write it in "Open from build" and stop that row.
- [ ] 7.2 `src/onboarding/restoreGate.ts` `goneStep`; `restoreGateRun.ts`; `RestoreSignIn.tsx`: D3. Proof: test/onboarding/restoreGate.test.ts, red first; negative: offline, timeout, error, old server and `gone` never erase; a newer workout never erases; an erase that throws shows "Welcome back"; a busy sign-in stops the erase.
- [ ] 7.3 The faults 1, 4, 5, 6, 7 of D6: `WelcomeScreen.tsx`, `JoinQuiet.tsx` `otherWaysLabel`, `gymFirstApi.ts`, `welcomeBack.ts`, `welcomeBackMark.ts` `markStep`. Proof: r1061WelcomeBack.test.ts, r1061BackNoCode.test.ts, one case for each fault, red first.
- [ ] 7.4 Flows `uat-restore-reset.yaml`, `uat-welcome-back.yaml`, `ios-welcome-back.yaml` with `qa-backup?state=reset|gone|here`. Proof: run ids, pictures. The real server delete is read live after migration 0175 is live.

## 8. Group D, first-day wave 2 (apps/mobile)
- [ ] 8.1 F394: tasks 5.1 to 5.4 of openspec/changes/first-day-fixes, exactly as written there. Proof: test/onboarding/accountWait.test.ts, accountStuck.test.tsx.
- [ ] 8.2 I22: task 5.5 there (`src/components/NumberPadDone.tsx`). Proof: the walk test over every phone box.
- [ ] 8.3 G27: task 5.6 there. Proof: test/onboarding/g27SkipForNow.test.ts and the source-text negative test.
- [ ] 8.4 Push `land/join-back`; regression uat-rel-r1054-restore, uat-rel-night-d-comeback, uat-rel-r1011-a-gym. Proof: CI, run ids, fresh review of pictures.

## 9. Close
- [ ] 9.1 `src` What's new draft, member-words pass: "The app now remembers your gym when you install it from the gym's QR code, also when you open it later.", "Gym tab: if your number is not on a list, tell us your gym, and ask the desk to add you.", "When your gym adds you, the app opens on your Workout tab and tells you." Check: PROGRESS.md waiting list has the same lines.
- [ ] 9.2 docs/system-map/features.json rows F-phone-115, 117, 301, 310, 313, 332, 938 to 941, and join-starts.json. Check: the map test in CI.
- [ ] 9.3 A fresh helper writes verify.md: one row for each scenario, with its exact title, the proof and PASS. Then archive. No version, no tag.

## Open from build
