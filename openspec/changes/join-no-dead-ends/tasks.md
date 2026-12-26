# Tasks: join-no-dead-ends

Read design.md first. Paths start at the root of the repository. Nothing heavy on the laptop.

## 1. Build
- [x] 1.1 `apps/mobile/src/onboarding/signFirst.ts`, `apps/mobile/src/onboarding/components/SignFirst.tsx`, `apps/mobile/src/onboarding/components/WelcomeScreen.tsx`, `apps/mobile/src/cloud/qaGoogle.ts`: D1. Proof: test apps/mobile/test/onboarding/joinBeforeRelease.test.ts, F370 cases, red on 9d3bb1607.
- [x] 1.2 `apps/mobile/src/onboarding/phoneSignIn.ts`, `apps/mobile/src/onboarding/joinQuiet.ts`, `apps/mobile/src/onboarding/welcomeStart.ts`, `apps/mobile/src/onboarding/gymFirstApi.ts`: D2, D3, D4. Proof: test joinBeforeRelease.test.ts, cases J1, J3, J5.
- [x] 1.3 `apps/mobile/src/shop/offlineLine.ts`, `apps/mobile/src/shop/useBackOnline.ts` and the five pages that use them: D5. Proof: test joinBeforeRelease.test.ts, B13.
- [x] 1.4 `apps/mobile/src/shop/gymApi.ts`, `apps/mobile/src/shop/gym.ts`, `apps/mobile/src/shop/findGymApi.ts`, `apps/mobile/src/shop/checkIn.ts`, `apps/mobile/src/shop/gymActions.ts`: D6. Proof: test apps/mobile/test/shop/joinTrueWords.test.ts.
- [x] 1.5 `apps/mobile/src/app/find-gym.tsx`, `apps/mobile/src/shop/findGymApi.ts`, `apps/mobile/src/shop/findGymCheck.ts`, `apps/mobile/src/backup/backupCoverage.ts`: D7. Proof: tests apps/mobile/test/shop/joinFindGymAgain.test.ts and apps/mobile/test/backup/backupCoverage.test.ts.
- [x] 1.6 `apps/mobile/src/shop/checkEnded.ts`, `apps/mobile/src/onboarding/components/WaCheckWaiting.tsx`, `apps/mobile/src/shop/findGym.ts`, `apps/mobile/src/shop/ScanPosterScreen.tsx`, `apps/mobile/src/shop/PosterScanner.tsx`, `apps/mobile/src/shop/verifiedNote.ts`, `apps/mobile/src/shop/GymIconOffer.tsx`: D8, D9. Proof: tests joinFindGymAgain.test.ts, joinTrueWords.test.ts, apps/mobile/test/shop/verifiedNote.test.ts, apps/mobile/test/shop/gymIconOffer.test.ts.
- [x] 1.7 `apps/mobile/src/cloud/address.ts`, `apps/mobile/src/cloud/client.ts`, `apps/mobile/src/onboarding/components/SignFirst.tsx`, `apps/mobile/src/onboarding/components/WelcomeScreen.tsx`: D1, weak signal. Proof: tests apps/mobile/test/cloud/address.test.ts and apps/mobile/test/onboarding/joinBeforeRelease.test.ts.
- [x] 1.8 `apps/mobile/src/onboarding/gymFirstApi.ts`, `apps/mobile/src/onboarding/components/WelcomePhone.tsx`, `apps/mobile/src/onboarding/components/JoinQuiet.tsx`, `apps/mobile/src/onboarding/components/SignFirst.tsx`, `apps/mobile/src/onboarding/signFirst.ts`, `apps/mobile/src/onboarding/joinAtStart.ts`: D7, the third reader's finds. Proof: tests apps/mobile/test/onboarding/keptProof.test.ts, apps/mobile/test/onboarding/findGymAsk.test.ts and apps/mobile/test/onboarding/joinBeforeRelease.test.ts.

## 2. Phone runs
- [x] 2.1 Write `apps/mobile/qa/uat-join-signin-order.yaml` (part u1140) and `apps/mobile/qa/ios-join-signin-order.yaml` (trial ios-r1140): sign-in with the answer 3 seconds later: new, back, copy failed, "Not your gym?" with "Continue without a gym". Proof: the flow lints.
- [x] 2.2 Run the try-out of the join parts on Android and iPhone through `scripts/ci/qa_dispatch.py`. Proof: run ids and the pictures, read. Done: Android 51901529828, iPhone 51901554318, 51901562641, 51901571647; pictures read.

## 3. Close
- [x] 3.1 A fresh helper reviews the code in `apps/mobile/src/` against this plan; each real finding is repaired. Proof: review.md.
- [x] 3.2 Land with the whole round (land/ branch). Proof: run id and the commit. Done: 66f92b20d, checked by 51920083887, 51920173147, 51920174798.
- [x] 3.3 A fresh helper that built nothing writes `openspec/changes/join-no-dead-ends/verify.md`, one row for each scenario with its exact title, the proof and PASS. Then archive. Proof: verify.md. Done: verify.md.

## Open from build
- 1.4: `apiClaimPhone`, `apiPhoneAccountGyms`, `apiPhoneAccountClaim`, `apiNotOnList` and `apiJoinTicket` still give OFFLINE for a slow server. Answer: leave them; the first three steer retries and show no such words, and the last two keep their own words.
- 1.5: after a failed search one proof can search up to five times, which is the server's own limit. Answer: yes.
- 1.1: a returning member with a gym link on slow internet who taps "Not your gym?" and "Continue without a gym" before her copy came gets the setup questions. Answer: yes; she said that she wants no gym, and her workouts still come back.
- 1.1: the notification question at the start of the first workout stays, because the rest alert needs it. Answer: stays.
