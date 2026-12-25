# Tasks: welcome-back-true (R-1291)

Moved here from join-one-journey (R-1148) on 25 Dec 2026, word for word, with their old numbers. Nothing here is built.

- [ ] 0.1 Read design.md against the newest main, repair the plan, and let a fresh critic read it. Proof: review.md in this folder.

- [ ] 7.1 Before any fix: walk D6 rows 8 to 15 on an iPhone simulator and rows 1 to 15 on Android on `lab/join-back`, and both causes of F474 (0.84.0 updated; old data put back by phone backup), as design-answers.md. Write each end here, seen or different. A row that differs from the table: write it in "Open from build" and stop that row. Proof: run ids and one picture for each row, here.
- [ ] 7.2 `src/onboarding/restoreGate.ts` `goneStep`; `restoreGateRun.ts`; `RestoreSignIn.tsx`: D3, with each erase inside `keepLinksOver` (S23). Proof: test/onboarding/restoreGate.test.ts, red first; negative: offline, timeout, error, old server and `gone` never erase; a newer workout never erases; an erase that throws shows "Welcome back"; a busy sign-in stops the erase.
- [ ] 7.3 The faults 1, 4, 5, 6, 7 of D6: `WelcomeScreen.tsx`, `JoinQuiet.tsx` `otherWaysLabel`, `gymFirstApi.ts`, `welcomeBack.ts`, `welcomeBackMark.ts` `markStep`. Proof: r1061WelcomeBack.test.ts, r1061BackNoCode.test.ts, one case for each fault, red first.
- [ ] 7.4 Flows `uat-restore-reset.yaml`, `uat-welcome-back.yaml`, `ios-welcome-back.yaml` with `qa-backup?state=reset|gone|here`. Proof: run ids, pictures. The real server delete is read live after migration 0175 is live.

## Open from build
