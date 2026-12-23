# Tasks: verify-tap-answers

Read design.md first. No task changes `gymFirstApi.ts`, the server, or any words.

## 1. Code, apps/mobile (after the critic review)

- [ ] 1.1 Test first: `test/onboarding/verifyTapAnswers.test.ts`. (a) It lists every file under `src/` that calls `startCheck(`, `startVerify(`, `startJoinVerify(` or `startBackFind(` (whole words: `restartVerify(` is not one; without `findGymApi.ts` and `gymFirstApi.ts`), and each page file must draw `VerifyTapButton` (InviteScreen: it draws `JoinQuiet`). (b) `openingHere` and the shown step for each step x front / inactive / background / after 4 s. (c) the scroll effect of WelcomeScreen depends on the verify page, not on the held join. Show it red on today's code.
- [ ] 1.2 `src/onboarding/waCheckPhase.ts` (`openingHere`), `src/onboarding/components/WaCheckWaiting.tsx` (`useWaCheck`), `src/onboarding/shownStep.ts` (new): design D2.
- [ ] 1.3 `src/onboarding/components/VerifyTapButton.tsx` (new): design D1.
- [ ] 1.4 `src/onboarding/components/JoinQuiet.tsx`: prop `opening?: boolean`, the shared button, busy first, one error line (D1, D4).
- [ ] 1.5 `src/onboarding/components/WelcomeScreen.tsx`: shown step, `opening`, the scroll effect (D2, D3).
- [ ] 1.6 `src/shop/InviteScreen.tsx`, `src/shop/VerifyMembership.tsx`: D2, D1.
- [ ] 1.7 `src/app/find-gym.tsx`, `src/onboarding/components/WelcomePhone.tsx`, `src/components/settings/PhoneBackup.tsx`: D2, D1, D4.
- [ ] 1.8 Small tests, one at a time: verifyTapAnswers, waCheckPhase, joinQuiet, keptProof, r1059JoinVerified.

## 2. Phone tests

- [ ] 2.1 Test-build switch for a slow answer. None exists today: `qa-plan?find=` answers at once and opens no WhatsApp; `qa-signin` waits only for the phone sign-in, also at once. Add `mettleup://qa-plan?slow=<ms>` (0 to 15000, `slow=off`): `setQaSlow` in `src/shop/findGymApi.ts`, awaited at the start of `startCheck`, only when `isQaJoinProofBuild()`; the welcome takes the link in `gymFirstApi.applyQaFindLink`, the set-up app in `src/app/qa-plan.tsx`, both as they take `find=`. This one line in `applyQaFindLink` is the only touch of `gymFirstApi.ts`. Unit case: a store build ignores it.
- [ ] 2.2 `qa/uat-verify-tap-answers.yaml`, part u580 (Android). Start as `uat-1a-signup.yaml` steps 1 and 4 (its number `P1A`, never a fixed number), then `slow=6000`, scroll to `join-quiet-go`, picture 00, tap with `waitToSettleTimeoutMs: 0` and `retryTapIfNoChange: false` (a retry would hide a dead tap), pictures at once, about 0.5, 1, 2 and 4 s, after the browser (the stand-in for WhatsApp) opened, and after Home plus `launchApp stopApp: false`. No judgement in it. Pictures `rel-r1134-NN-*.png`.
- [ ] 2.3 `qa/ios-verify-tap-answers.yaml`, trial ios-f580: the same on iPhone, start as `ios-r1023-join.yaml`. Pictures `ios-r1134-NN-*.png`. `joinProof` is in every iPhone test build, so no line in TRIAL_SWITCHES and it need not run alone.
- [ ] 2.4 The red check, `qa/sub-verify-tap-judged.yaml`, called only with `JUDGE=1` (set in the part and the trial after group 1): right after the tap `join-quiet-go` is in view, "Opening WhatsApp…" is in view, `wa-check-opening` and `wa-check-waiting-open` are not.
- [ ] 2.5 Wire both as commit c34813cd9 did (`git show c34813cd9 --stat`): qa-device.yml text, run-device-qa.sh (GATE_PARTS, part_uat, part_u580, qa_runs), qa_shards.py, ios.yml (11 places), flows_to_check.py, test_ios_switches.py, test_r874_test_guards.py, test_tryout_ios.py (24 names become 25), whole-run-allowlist.json. Not land.py and not tryout_plan.py (it need not run alone).
- [ ] 2.6 Try-out round on this code: read the pictures, write the real times into design.md.
- [ ] 2.7 Old steps that change: `uat-1a-signup.yaml` step 4 looks for `wa-check-opening` before WhatsApp; after group 1 the words are in the button. Read `ios-r1023-join.yaml`, `ios-r917-join.yaml`, `uat-join-start-killed.yaml`, `uat-r658-wa-check.yaml` for the same.

## 3. Close

- [ ] 3.1 Fresh review, pictures of every door at his phone settings, `docs/system-map/features.json` row F-phone-934, What's new line, PROGRESS.md.

## State, 23 Dec 2026

Cause found by reading the code and its history; plan written. No app code changed. Group 2 not started. Next step: 2.1.
