# Tasks: verify-tap-answers

Read design.md first. `gymFirstApi.ts` gets only the reader of 1.3 and the test link of 2.1. No task changes the server or any words.

## 1. Code, apps/mobile (critic review done, review.md; start only when group 2 is committed)

- [x] 1.1 Test first: `test/onboarding/verifyTapAnswers.test.ts`. (a) It lists every file under `src/` that IMPORTS `startCheck`, `startVerify`, `startJoinVerify` or `startBackFind` (by the import line, so an alias or `onPress={startVerify}` cannot hide; without `findGymApi.ts` and `gymFirstApi.ts`). Each page file must import `VerifyTapButton` AND (`useWaCheck` or `useVerifyHere`); InviteScreen and WelcomeScreen draw `JoinQuiet` and must import `useVerifyHere`. (b) `waCheckTrack`: two readers of one id always agree; inactive then active; background; a new id starts new; the start value 'background'. (c) `here` for each case x front / inactive / background / after 4 s. (d) `joinAsksWhatsApp`: kept proof, other number, other gym, old proof. (e) the scroll effect of WelcomeScreen depends on the two verify branches, not on the held join. Show (a) and (e) red on today's code.
- [x] 1.2 `src/onboarding/waCheckTrack.ts` (new), `src/onboarding/components/WaCheckWaiting.tsx`: design D2. Proof: test `verifyTapPages.test.ts` (one record for each id) and `waCheckPhase.test.ts`.
- [x] 1.3 `src/onboarding/components/VerifyTapButton.tsx` (new), `joinAsksWhatsApp` in `gymFirstApi.ts`: design D1.
- [x] 1.4 `src/onboarding/components/JoinQuiet.tsx`: the shared button, prop `here`, busy first, the places of the errors (D1, D4).
- [x] 1.5 `src/onboarding/components/WelcomeScreen.tsx`: shown step, `here`, the scroll effect (D2, D3). Proof: test `verifyTapPages.test.ts` case (e) and the pictures of `qa/uat-verify-tap-answers.yaml`.
- [x] 1.6 `src/shop/InviteScreen.tsx` (`progress` and `shownProgress`), `src/shop/VerifyMembership.tsx`: D2, D1. Proof: test `verifyTapPages.test.ts` case (a) and `onboardingNight.test.ts` 200.
- [x] 1.7 `src/app/find-gym.tsx`, `src/onboarding/components/WelcomePhone.tsx`, `src/components/settings/PhoneBackup.tsx`: the form shows while `form || here`, the card while `waiting && !here`, the button is busy while `busy || here` (D1, D2, D4). Proof: test `verifyTapPages.test.ts` case (a) and its case for the number box.
- [x] 1.8 Tests that read the old source text and must follow in the same commit: `test/onboarding/r917FreshEyes.test.ts` 96-102, `onboardingNight.test.ts` 200, `oneTermsBox.test.ts` 62, `waCheckPhase.test.ts` 92 and 151. Never weaken a check: the same promise on the new text. Run one at a time: verifyTapAnswers, waCheckPhase, joinQuiet, keptProof, r1059JoinVerified, and these four.

## 2. Phone tests

- [x] 2.1 Test-build switch for a slow answer. None exists today: `qa-plan?find=` answers at once and opens no WhatsApp; `qa-signin` waits only for the phone sign-in, also at once. Add `mettleup://qa-plan?slow=<ms>` (0 to 15000, `slow=off`): `setQaSlow` in `src/shop/findGymApi.ts`, awaited at the start of `startCheck`, only when `isQaJoinProofBuild()`; the welcome takes the link in `gymFirstApi.applyQaFindLink`, the set-up app in `src/app/qa-plan.tsx`, both as they take `find=`. This one line in `applyQaFindLink` is the only touch of `gymFirstApi.ts`. Unit case: a store build ignores it.
- [x] 2.2 `qa/uat-verify-tap-answers.yaml`, part u580 (Android). Start as `uat-1a-signup.yaml` steps 1 and 4 (its number `P1A`, never a fixed number), then `slow=6000`, scroll to `join-quiet-go`, picture 00, tap with `waitToSettleTimeoutMs: 0` and `retryTapIfNoChange: false` (a retry would hide a dead tap), pictures at once, about 0.5, 1, 2 and 4 s, after the browser (the stand-in for WhatsApp) opened, and after Home plus `launchApp stopApp: false`. No judgement in it. Pictures `rel-r1134-NN-*.png`.
- [x] 2.3 `qa/ios-verify-tap-answers.yaml`, trial ios-f580: the same on iPhone, start as `ios-r1023-join.yaml`. Pictures `ios-r1134-NN-*.png`. `joinProof` is in every iPhone test build, so no line in TRIAL_SWITCHES and it need not run alone.
- [x] 2.4 The red check, `qa/sub-verify-tap-judged.yaml`, called only with `JUDGE=1` (set in the part and the trial after group 1): right after the tap `join-quiet-go` is in view, "Opening WhatsApp…" is in view, `wa-check-opening` and `wa-check-waiting-open` are not.
- [x] 2.5 Wire both as commit c34813cd9 did (`git show c34813cd9 --stat`): qa-device.yml text, run-device-qa.sh (GATE_PARTS, part_uat, part_u580, qa_runs), qa_shards.py, ios.yml (11 places), flows_to_check.py, test_ios_switches.py, test_r874_test_guards.py, test_tryout_ios.py (24 names become 25), whole-run-allowlist.json. Not land.py and not tryout_plan.py (it need not run alone).
- [ ] 2.6 Try-out round on this code: read the pictures, write the real times into design.md. Proof: the pictures `rel-r1134-*.png` and `ios-r1134-*.png`, times in `design.md`.
- [x] 2.7 Old steps that change: `uat-1a-signup.yaml` 161-177 looks for `wa-check-opening` before WhatsApp and is optional, so it would pass and prove nothing: after group 1 it calls `sub-verify-tap-judged.yaml` in that place. Read `ios-r1023-join.yaml`, `ios-r917-join.yaml`, `uat-join-start-killed.yaml`, `uat-r658-wa-check.yaml` for the same.
- [x] 2.8 The return on Android is part of the pictures of 2.2 (at once after `launchApp stopApp: false`, 0.3 s, 1 s): "Verifying your number…", never the join page or an empty page first.

## 3. Close

- [ ] 3.1 Fresh review, pictures of every door at his phone settings, `docs/system-map/features.json` row F-phone-934, What's new line, PROGRESS.md.

## State, group 2 wired

Done: 2.1 to 2.5 and 2.8. No cloud run yet; the branch is not pushed. Next: 2.6, the try-out round.

- Android: `gh workflow run qa-device.yml --ref <branch> -f only=u580 -f profile=owner` (his phone; the default is a
  bigger screen). Pictures `rel-r1134-*.png` in uat-release.
- iPhone: `gh workflow run ios.yml --ref <branch> -f only=ios-f580`. Pictures `ios-r1134-*.png`, log `maestro-f580.log`.
- JUDGE=1 stands in all five places since the button is built: `part_u580` (four calls), the step `f580` of ios.yml (one call).
- 2.7: `uat-1a-signup.yaml` calls `sub-verify-tap-judged.yaml` with a slow answer (`slow=6000`), and turns it off again. Read and
  right as they are: `ios-r1023-join`, `ios-r917-join`, `uat-join-start-killed`, `uat-join-start-play`, `uat-r658-wa-check`. Found on
  the way: `ios-r866-verify` waited only until "Verify with WhatsApp" was gone, which is now at the tap, so it would have left
  while the server was still asked; `uat-rel-r917-found` and `uat-rel-night-g-found-join` took "Opening WhatsApp…" for the gym's
  own opening. All three follow.
- To read in 2.6 on the iPhone: Maestro may wait up to 3 s after the tap; the judged look then has about 3 s left of the 6.
- To read in 2.6: the runner rests 10 s before every flow (`free_maestro`), so picture 21 comes more than 10 s after
  airplane mode went on, near the end of the app's 15 s wait. Pictures 21 to 23 may show only the end of that wait. The
  6 minutes for `u580` in qa_shards.py are a first guess; write the real minutes there after the first run.
- No picture with no internet on the iPhone: no flow or step here switches a simulator's internet off.

## State, group 1: built (24 Dec 2026)

Pages, one line each (what is done, what is left):
- JoinQuiet (1.4, repair c): done. Its two hosts pass `here`; they still draw the card from the store's step. `tapped` is a
  state, not a ref (it is read while drawing). `opensWhatsApp={opens || here}`: a page drawn afresh in the wait says it too.
- VerifyMembership (1.6, its part): done. `noWhatsApp` stays as it was: /verify-gym never says that no WhatsApp is needed.
- WelcomeScreen (1.5): done, with the two checks of 1.8 that read its text (`r917FreshEyes`, and `r917Build`).
- WelcomePhone (1.7, its part): done, with `oneTermsBox` and `r998Returning` of 1.8. The iPhone link to a backup file stays
  with the form for the moment that WhatsApp opens (else the page gets shorter under her finger).
- InviteScreen (1.6, its part): done. `shownProgress` only chooses between the join page and the verify page; a switch and a
  member who is in the gym already stay on the verify page, which holds its own form.
- find-gym (1.7, its part): done. The iPhone's scan, code and Skip buttons stay with the form; the made-up answer of a test
  build never says "Opening WhatsApp…" (it opens none).
- PhoneBackup (1.7, its part): done. `accountBusy` is the account's own work: the usual label with the spinner. New: the tap
  also stops when the page closed while the 18+ tick was read. `verifyTapPages.test.ts` is green (41): all seven pages follow.
- After each page also run `python scripts/ci/busy_reset_ratchet.py` (seconds): it found the spinner of "Switch to {gym}" left on.
- 1.8: done. Every test that reads the text of a changed file was run on a copy with Unix line ends (128 files); the red cases
  left are only those that the laptop's stand-in cannot run. No test looks any more for a line that this change took away.
- Left: 2.6, the try-out round in the cloud. One pattern on every page: `const wait = busy || here;`, on the number box
  `editable={!wait}` and `if (wait) return;` first in its `onChangeText`, `opensWhatsApp={opens || here}`; a page with a check
  of its own also `formShown` and the card with `&& !here` (`formOrCard` in `verifyTapPages.test.ts` proves both).
- The laptop's files have Windows line ends and the cloud's do not: a test that cuts source text at a line end can pass here and
  fail there (one did, in `r1059JoinVerified`). Run the stand-in on a copy with Unix line ends.
- Stand-in runner of the laptop: it has no `toHaveBeenCalled`, `resetModules`, `toBeCloseTo`, `rejects`; the tests that use them
  ran in no place yet for this change: they need the cloud.

Built first: 1.1, 1.3, and 1.2 but for its last step.
Then 1.4 to 1.8, the repairs a to d (below), JUDGE=1 and 2.7: all done.

Where the build differs from the plan, and why:
- The tests of group 1 are in `test/onboarding/verifyTapPages.test.ts`; `verifyTapAnswers.test.ts` holds those of 2.1 with
  its own made-up phone. 1.1 (d) is in `keptProof.test.ts`, where the joins run for real: the reader must agree with the join.
- `waCheckTrack.ts` keeps one record for each id, not one in all: two open pages with a check of their own (a join page, Settings
  above it) would take one record from each other at every draw, without end. A check that ends drops its record (`dropTrack`),
  because the made-up check of a test build has the same id each time.
- `gone` also turns true when the waiting card was shown (`cardShown`). Without it, "Open WhatsApp" on the card after 4 s would
  bring the join page back for 4 s (spec: the card shows and stays).
- `useWaCheckPhase` is gone. `waCheckPhase.test.ts` looks for the return tracker in `waCheckTrack.ts` now, and that the shared
  view reads it.

Decisions for the pages:
- **Every page, the number.** The form now stays during the wait, and Find my gym, WelcomePhone and PhoneBackup read the number
  box again when the proof arrives. So the number box takes no change while `busy || here`; else a proof could go with
  another number than the one that WhatsApp verified. The join store is safe (`triedNumber`).
- **JoinQuiet.** `here: boolean` is a required prop (the test looks for it), `here={here}` on all five `<JoinQuiet>`. A ref stops
  a second tap in one frame (today its `finally` clears the spinner of the first). Order: name, number, then busy, then the 18+ tick,
  `beforeJoin`, then `opens`. `opens` = `!verified && !keep?.joined && (!code || joinAsksWhatsApp(code, number))` with a complete
  number: `code` null there means welcome back with no gym code, which always asks, and must NOT reach the reader as null.
  At a tap clear the store's error too, or the old line jumps from the number box to the button. The name words get their own state.
- **Repair c.** `noWhatsApp` = `!verified && !!code && !joinAsksWhatsApp(code, number)` for both hosts; keep `keptNumberFill` for the
  app only. The reader is no React state: draw the page again when the proof ends (`keptProofEnds`, as InviteScreen does).
- **VerifyMembership.** `opensWhatsApp` = a complete number and `joinAsksWhatsApp(null, number)`: a kept proof opens no WhatsApp.
  Draw `verifyShows` and `verifySaysWhatsApp` from `here ? 'form' : step`; the same ref against a second tap.
- **WelcomeScreen.** Names that the test expects: `here`, `shownStep`, `shownJoinView`, `joinVerifyShown`, `backVerifyShown`,
  `verifyPage`. The effect moves down, after `otherView` and before the first early `return`. `joinBack` and `stepsNow` keep `joinView`
  (the store's step). For the back branch the reader hears `backWords(back, true).title`.
- **InviteScreen.** Only the branch that draws `VerifyMembership` uses `shownProgress`; `onboardingNight.test.ts` 200 then stays green.
- **find-gym.** The scan, code and Skip buttons of the iPhone's own ask stay with the form too (`step.kind === 'form' || here`).
- **PhoneBackup.** `opens` turns true only after `before()` (the 18+ tick), not from `starting` alone.

Repairs of the fresh review (own commits, title `R-1131: `, a unit test that is red before):
- [x] a. `src/shop/InviteScreen.tsx`: InviteScreen closes with `held.joined` and step `notOnList`: `clearJoined()`; never in step `checking`, and not when the app draws all its pages again (gym colours, dark at sunset: `epoch` of `theme/gymTheme.ts`): the same page comes back then. Rule `listCardLeft`. Proof: a new test case in `test/onboarding/keptProof.test.ts`.
- [x] b. `askDeskAfterFind.ts` `linkNow`: on `checkMembership` read the membership once, as `onProof` does. Proof: a new case in the unit test of that file.
- [x] c. As above.
- [x] d. `src/onboarding/tapQuestions.ts` (new), `src/onboarding/components/JoinQuiet.tsx`, `src/shop/InviteScreen.tsx`, with a unit test: the stops after each wait (`closed`): one pure function that runs the questions of a tap in order and stops when the page has
  closed; JoinQuiet `join`, InviteScreen `joinVerified` and `onJoin` use it. `keptProof.test.ts` 510-522 reads the old source text. Proof: a unit test of the function, red before.

## Open from build

No open question. A builder writes a new one here as a line that starts with "- ", and stops.
