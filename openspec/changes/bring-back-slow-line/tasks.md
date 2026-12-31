# Tasks: bring-back-slow-line

Plan only until 0.88.0 has started its phone round and `small-true-repairs` is in the main code. Read design.md first. Paths start at the root of the repository. Nothing heavy on the laptop: one small test file at a time. "Red on the old code" = red on the main code of the day before the first change of this list.

## 1. Before the build
- [ ] 1.0 A fresh goldfish-critic reads the parts that were decided after the first review (design D1 to D4). Proof: its points and the answers in `openspec/changes/bring-back-slow-line/review.md`.
- [ ] 1.1 The two new sentences of design D1 through the member-words skill, with a cold read by a fresh reader. Proof: test: the final words stand in design.md and in the spec, word for word, before 2.2.

## 2. Member app: true words (L4)
- [ ] 2.1 New `apps/mobile/test/cloud/signedInButNotBack.test.ts` on the real database (`apps/mobile/test/helpers/realDb.ts`, as `apps/mobile/test/cloud/cloudCopy.test.ts`), with a fake Google answer and a fake server copy of 3 workouts and a profile with no gym name. Cases: the second bring-back throws; the write of `LAST_ACCOUNT_LOOK_KEY` after `setStoredAccount` throws; an older stored account and a Google answer that throws; the workouts came in by themselves (the next `copyNow`, then `note` is null), and a newer line that stays. Proof: test, the first, second and fourth case red on the old code; negative test: the third, with "Could not sign in with Google. Check your internet and try again." and `signedIn` false.
- [ ] 2.2 `apps/mobile/src/cloud/accountWords.ts` (`notBackYet`), `apps/mobile/src/cloud/phoneAccount.ts` (`comeLater`), `apps/mobile/src/store/accountStore.ts` and `apps/mobile/src/cloud/copySync.ts` (`copyOnce`): design D1, `tapAt`, `young`, `known`, `waitingNote` and `savedWorkoutsCameIn`. Proof: test of 2.1 green, and test `apps/mobile/test/onboarding/accountWait.test.ts`, test `apps/mobile/test/onboarding/drawnSignIn.test.ts`, test `apps/mobile/test/onboarding/joinBeforeRelease.test.ts` and test `apps/mobile/test/cloud/deadAccount.test.ts` with the same counts as before.
- [ ] 2.3 `apps/mobile/src/onboarding/components/WelcomePhone.tsx` and `apps/mobile/src/onboarding/components/WelcomeGoogle.tsx`: design D1, the words of these two places. Proof: test `apps/mobile/test/onboarding/drawnJoinMore.test.ts` with one new case for "the same with her phone number" (the new sentence, and no "Your backup is not on yet"), red on the old code; negative test: an error with no `signedIn` still says "Your backup is not on yet".
- [ ] 2.4 `apps/mobile/src/onboarding/gymFirst.ts` and `apps/mobile/src/onboarding/gymFirstApi.ts`: design D1, `onFail(signedIn)`, `backupLater` and `showBackupNoteOnce`; the source text that `apps/mobile/test/onboarding/backupNote.test.ts` reads changes in the same commit. Proof: test backupNote.test.ts with one new case for "the same after she verified her gym membership", red on the old code; negative test: a sign-in that itself fails gives `onFail(false)` and `backupOff`.

## 3. Member app: the slow line (L5)
- [ ] 3.1 `apps/mobile/test/cloud/cloudCopy.test.ts`: cases for `pullCopy` with a fake `get` that holds 1,200 items: one part lost one time (sizes 500, 500, 50, 50, 50, 500, 500; all 1,200 come, each one time, the first 500 asked for one time); two parts lost with good parts between them; the same part lost two times in a row (ends, 'offline', nothing written); no internet at all (two calls); a 'signed-out' answer (one call); good internet (three calls of 500). Proof: test, the first two cases red on the old code; negative test: the last four.
- [ ] 3.2 `apps/mobile/src/cloud/copySync.ts`, `pullCopy`: design D2. Proof: test of 3.1 green, and test `apps/mobile/test/cloud/restoreChoice.test.ts`, test `apps/mobile/test/cloud/slowReadsStop.test.ts` ("signed out while it reads"), test `apps/mobile/test/cloud/comeByThemselves.test.ts` and test `apps/mobile/test/cloud/unitsAndGymComeBack.test.ts` with the same counts as before.
- [ ] 3.3 `apps/mobile/src/cloud/copySync.ts` (`bringBackCopy`), `apps/mobile/src/cloud/accountWords.ts` (`copyFailureWords`) and `apps/mobile/src/store/accountStore.ts`: design D3. Proof: test in `apps/mobile/test/cloud/slowJobsStop.test.ts` on the real database: the read ends while a workout is open (no new row, `MERGE_PENDING_KEY` is '1'), the workout ends, the next copy brings all in; the same for the second bring-back of a sign-in and of a restore after a restart; red on the old code; negative test: with no workout open the rows come in at once.
- [ ] 3.4 `apps/mobile/src/cloud/copySync.ts`, `halted`: design D4. Proof: test in `apps/mobile/test/cloud/copyHaltWait.test.ts`: a read of ten parts, the halt after the second one, no fourth question, nothing written, `haltCopyAndWait` gives true; red on the old code; negative test: after `setCopyPaused(false)` the next read gets all parts.

## 4. Papers
- [ ] 4.1 `docs/system-map/features.json`: the new behaviour in F-phone-1520, F-phone-1521 and F-phone-1623. Proof: test: the map check in CI.
- [ ] 4.2 `apps/mobile/src/lib/whatsNew.ts` draft of the version of that day, through member-words: "On a new phone, your saved workouts now come in on slow internet too." Also the waiting list in `PROGRESS.md`. Proof: read back.

## 5. Close
- [ ] 5.1 A fresh helper reviews the code against this plan; each real finding is repaired. Proof: `openspec/changes/bring-back-slow-line/review.md`.
- [ ] 5.2 Push to `preview/bring-back-slow-line`; send the link with a "what to try" list; write his "Preview yes" line here. Proof: his words with date and time.
  Preview skipped: owner order, 28 Dec 2026, 22:56:54 IST (chat d9120985-f3e5-4682-b7d8-0f0617e270ad): "we will put the app on internal as soon as possible so I can test the whole thing". He tries this on Google's internal test track; nothing goes to members before his next yes.
- [ ] 5.3 Push to a `land/` branch; the neighbours on the phones: part `u1011` and part `u942` on Android at the owner's phone size, and the trial `ios-r942` on iPhone. Proof: run ids, the commit, and the pictures, read.
- [ ] 5.4 A fresh helper that built nothing writes `openspec/changes/bring-back-slow-line/verify.md`, one row for each scenario with its exact title, the proof and PASS. Then archive. Proof: verify.md.

## Open from build
