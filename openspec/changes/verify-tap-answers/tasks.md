# Tasks: verify-tap-answers

Read design.md first. `gymFirstApi.ts` gets only the reader of 1.3 and the test link of 2.1. No task changes the server or any words.

## 1. Code, apps/mobile (critic review done, review.md; start only when group 2 is committed)

- [ ] 1.1 Test first: `test/onboarding/verifyTapAnswers.test.ts`. (a) It lists every file under `src/` that IMPORTS `startCheck`, `startVerify`, `startJoinVerify` or `startBackFind` (by the import line, so an alias or `onPress={startVerify}` cannot hide; without `findGymApi.ts` and `gymFirstApi.ts`). Each page file must import `VerifyTapButton` AND (`useWaCheck` or `useVerifyHere`); InviteScreen and WelcomeScreen draw `JoinQuiet` and must import `useVerifyHere`. (b) `waCheckTrack`: two readers of one id always agree; inactive then active; background; a new id starts new; the start value 'background'. (c) `here` for each case x front / inactive / background / after 4 s. (d) `joinAsksWhatsApp`: kept proof, other number, other gym, old proof. (e) the scroll effect of WelcomeScreen depends on the two verify branches, not on the held join. Show (a) and (e) red on today's code.
- [ ] 1.2 `src/onboarding/waCheckTrack.ts` (new), `src/onboarding/components/WaCheckWaiting.tsx`: design D2.
- [ ] 1.3 `src/onboarding/components/VerifyTapButton.tsx` (new), `joinAsksWhatsApp` in `gymFirstApi.ts`: design D1.
- [ ] 1.4 `src/onboarding/components/JoinQuiet.tsx`: the shared button, prop `here`, busy first, the places of the errors (D1, D4).
- [ ] 1.5 `src/onboarding/components/WelcomeScreen.tsx`: shown step, `here`, the scroll effect (D2, D3).
- [ ] 1.6 `src/shop/InviteScreen.tsx` (`progress` and `shownProgress`), `src/shop/VerifyMembership.tsx`: D2, D1.
- [ ] 1.7 `src/app/find-gym.tsx`, `src/onboarding/components/WelcomePhone.tsx`, `src/components/settings/PhoneBackup.tsx`: the form shows while `form || here`, the card while `waiting && !here`, the button is busy while `busy || here` (D1, D2, D4).
- [ ] 1.8 Tests that read the old source text and must follow in the same commit: `test/onboarding/r917FreshEyes.test.ts` 96-102, `onboardingNight.test.ts` 200, `oneTermsBox.test.ts` 62, `waCheckPhase.test.ts` 92 and 151. Never weaken a check: the same promise on the new text. Run one at a time: verifyTapAnswers, waCheckPhase, joinQuiet, keptProof, r1059JoinVerified, and these four.

## 2. Phone tests

- [x] 2.1 Test-build switch for a slow answer. None exists today: `qa-plan?find=` answers at once and opens no WhatsApp; `qa-signin` waits only for the phone sign-in, also at once. Add `mettleup://qa-plan?slow=<ms>` (0 to 15000, `slow=off`): `setQaSlow` in `src/shop/findGymApi.ts`, awaited at the start of `startCheck`, only when `isQaJoinProofBuild()`; the welcome takes the link in `gymFirstApi.applyQaFindLink`, the set-up app in `src/app/qa-plan.tsx`, both as they take `find=`. This one line in `applyQaFindLink` is the only touch of `gymFirstApi.ts`. Unit case: a store build ignores it.
- [x] 2.2 `qa/uat-verify-tap-answers.yaml`, part u580 (Android). Start as `uat-1a-signup.yaml` steps 1 and 4 (its number `P1A`, never a fixed number), then `slow=6000`, scroll to `join-quiet-go`, picture 00, tap with `waitToSettleTimeoutMs: 0` and `retryTapIfNoChange: false` (a retry would hide a dead tap), pictures at once, about 0.5, 1, 2 and 4 s, after the browser (the stand-in for WhatsApp) opened, and after Home plus `launchApp stopApp: false`. No judgement in it. Pictures `rel-r1134-NN-*.png`.
- [x] 2.3 `qa/ios-verify-tap-answers.yaml`, trial ios-f580: the same on iPhone, start as `ios-r1023-join.yaml`. Pictures `ios-r1134-NN-*.png`. `joinProof` is in every iPhone test build, so no line in TRIAL_SWITCHES and it need not run alone.
- [x] 2.4 The red check, `qa/sub-verify-tap-judged.yaml`, called only with `JUDGE=1` (set in the part and the trial after group 1): right after the tap `join-quiet-go` is in view, "Opening WhatsApp…" is in view, `wa-check-opening` and `wa-check-waiting-open` are not.
- [ ] 2.5 Wire both as commit c34813cd9 did (`git show c34813cd9 --stat`): qa-device.yml text, run-device-qa.sh (GATE_PARTS, part_uat, part_u580, qa_runs), qa_shards.py, ios.yml (11 places), flows_to_check.py, test_ios_switches.py, test_r874_test_guards.py, test_tryout_ios.py (24 names become 25), whole-run-allowlist.json. Not land.py and not tryout_plan.py (it need not run alone).
- [ ] 2.6 Try-out round on this code: read the pictures, write the real times into design.md.
- [ ] 2.7 Old steps that change: `uat-1a-signup.yaml` 161-177 looks for `wa-check-opening` before WhatsApp and is optional, so it would pass and prove nothing: after group 1 it calls `sub-verify-tap-judged.yaml` in that place. Read `ios-r1023-join.yaml`, `ios-r917-join.yaml`, `uat-join-start-killed.yaml`, `uat-r658-wa-check.yaml` for the same.
- [x] 2.8 The return on Android is part of the pictures of 2.2 (at once after `launchApp stopApp: false`, 0.3 s, 1 s): "Verifying your number…", never the join page or an empty page first.

## 3. Close

- [ ] 3.1 Fresh review, pictures of every door at his phone settings, `docs/system-map/features.json` row F-phone-934, What's new line, PROGRESS.md.

## State, group 2 written, wiring left

Done: 2.1, 2.2, 2.3, 2.4, 2.8 (the flows are written; no cloud run yet). Nothing starts the flows until 2.5 is done.
Do not push before 2.5: `whole_run_flows.py` refuses a flow that no part runs.

Next, 2.5, with `git show c34813cd9` open beside it:
- Android, `part_u580` in run-device-qa.sh, as `part_u1131g`. Number `P1A` made as in `part_u1023`. Four calls of
  `uat-verify-tap-answers.yaml`, each with TCODE, TGYM, P1A, JUDGE=0 and one STEP: `main`, `tap`, then airplane mode ON at
  once (the three adb lines of `part_u1023`, no sleep: the app waits only 15 s), `offline`, airplane mode OFF and `sleep 5`,
  `online`. Airplane mode goes OFF also when a call failed. Copy `rel-r1134*.png` into uat-release.
- iPhone, step id `f580` in ios.yml, trial `ios-f580`, group "join", trial only. Take the step of `r1023` but only its SMALL
  iPhone (made, booted, app installed, opened once for 30 s, wait_trust); `NUM` made as in the `r866` step with the word
  `f580`; `-e CODE -e NUM -e JUDGE=0`; pictures `ios-r1134-*.png`; log `maestro-f580.log`. No TRIAL_SWITCHES line and no
  "runs alone" line.
- The lists and the counts (24 trial names become 25) as 2.5 says; `sub-verify-tap-judged.yaml` is called by both flows.
Then 2.6. JUDGE stays 0 in both places until group 1 is built.

No picture with no internet on the iPhone: no flow or step here switches a simulator's internet off.
