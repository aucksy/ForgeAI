# Tasks: welcome-back-true (R-1291)

Moved here from join-one-journey (R-1148) on 25 Dec 2026, word for word, with their old numbers. Nothing here is built.

- [ ] 0.1 Read design.md against the newest main, repair the plan, and let a fresh critic read it. Proof: review.md in this folder.

- [ ] 7.1 Walk on the phones BEFORE the build, on branch lab/join-back: Android rows 1 to 15 of D6 and both causes of F474; iPhone rows 8 to 15. Write each end in design-answers.md, seen or different. A row that differs goes in "Open from build" and stops that row. Proof: run ids and one picture for each row.
- [ ] 7.2 `apps/mobile/src/onboarding/restoreGate.ts` `goneStep`; `apps/mobile/src/onboarding/restoreGateRun.ts` `settleGone` and its call in `askRestoreGate` (design D0 A). Proof: apps/mobile/test/onboarding/restoreGate.test.ts, red first; negative: offline, timeout, error, old server, `here` and `gone` never erase; a newer workout never erases; a count that fails never erases; an erase that throws shows "Welcome back"; a busy sign-in stops the erase.
- [ ] 7.2b `apps/mobile/src/onboarding/components/RestoreSignIn.tsx`: one more question when the internet comes back (D0 B). Proof: the same test file, a case for once only and a case for a running phone sign-in.
- [ ] 7.3 Faults 1, 4, 5, 6 and 7 (D0 C): `apps/mobile/src/onboarding/components/WelcomeScreen.tsx`, `apps/mobile/src/onboarding/components/JoinQuiet.tsx`, `apps/mobile/src/onboarding/gymFirstApi.ts`, `apps/mobile/src/onboarding/welcomeBack.ts`, `apps/mobile/src/onboarding/welcomeBackMark.ts`. Proof: apps/mobile/test/onboarding/r1061WelcomeBack.test.ts and r1061BackNoCode.test.ts, one case for each fault, red first.
- [ ] 7.4 Phone flows `uat-restore-reset.yaml`, `uat-welcome-back.yaml` and `ios-welcome-back.yaml` with the QA link `qa-backup?state=reset|gone|here`. Proof: run ids and pictures. The real server answer is read at the test gym after 0175 is live.

## Open from build
