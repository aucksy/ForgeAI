# Tasks: saved-data-safe

Read design.md first. Tests first: each new test is red on main, then green. Nothing heavy on the laptop. Area: apps/mobile (Android and iPhone share the code).

## 1. Plus (F462), apps/mobile
- [ ] 1.1 `src/plan/plusServer.ts`, `src/plan/playBilling.ts`, `src/plan/planSync.ts`: D1. Proof: new test/plan/f462PlusStays.test.ts, one case for each scenario of "Plus stays when the sign-in is not known", for Android and iPhone (store 'play' and 'apple'), plus: server says none while the sign-in is not known; a refund on this phone's own store purchase (record with no account) still clears; after 'unknown' the next return after 61 s asks, after 30 s does not. Red on main: "app start before the data is ready", "expired sign-in, offline".

## 2. The online copy, apps/mobile
- [ ] 2.1 `src/cloud/pack.ts`, `src/cloud/copyPlan.ts`, `src/cloud/accountMeta.ts`, `src/cloud/copySync.ts`, `src/cloud/accountWords.ts`: D2. Proof: test/cloud/copyPlan.test.ts (600 sets go; a too-long one is counted at the second scan too; a copied one that grew too long deletes nothing), test/cloud/cloudCopy.test.ts (server refuses with TOO_BIG: the rest is saved), test/cloud/accountWords.test.ts (1 and 2 workouts, 1 item; never "are saved" alone).
- [ ] 2.2 `src/cloud/copyLocal.ts`: D3. Proof: test/cloud/cloudCopy.test.ts or its real-database neighbour: a server workout with one more place in a set array than this version reads -> bring back -> scan -> 0 ops; then an edit -> 1 op; then a second bring-back -> no doubles, no change. Red on main: "0 ops".

## 3. Deletes and repairs, apps/mobile
- [ ] 3.1 `src/db/queuedWrites.ts`, `src/tracker/services/workoutDelete.ts`, `src/tracker/services/prRebuild.ts`, `src/cloud/copySync.ts`: D4. Proof: new test/db/allOrNothingReal.test.ts on the real test database: the second delete throws -> workout and records stay; the rebuild throws after the clear -> old records stay and the mark is not set, for all 3 fixes; a failed reconcile after a delete waits in the outbox. Regression: queuedWrites, deleteGuard, editPast, phase3ReviewFixes, restoreRepairs.
- [ ] 3.2 `src/tracker/services/importClockRepair.ts`, `src/tracker/services/linkFolderRepair.ts`, `src/tracker/db/importKeys.ts`, `src/tracker/services/hevyImport.ts`, `src/onboarding/store/onboardingStore.ts`, `src/store/backupStore.ts`: D5. Proof: new test/tracker/failedReadChangesNothing.test.ts, one case for each scenario and each file; importsPacketCReal and phase4ReviewRound2Real green.

## 4. Own workouts only, apps/mobile
- [ ] 4.1 `src/tracker/services/historyExport.ts`, `src/components/settings/BackupCard.tsx`, `src/tracker/services/aiSummaryService.ts`, `src/onboarding/demoRemoval.ts`: D6. Proof: new test/db/ownWorkoutsOnlyReal.test.ts: demo plus one own workout: CSV, gym report and AI text hold 1; demo only: "written: false"; no demo: the same bytes as before. Check that qa/uat-d.yaml saves its history after the Replace import, when the sample is gone; when it is not gone, log it in "Open from build".

## 5. Phone proof, apps/mobile/qa
- [ ] 5.1 Regression only, no new flow: Android `uat-rel-r1054-restore`, `uat-d`, `uat-rel-f61-ask-ai`, `uat-rel-r942-backup-stopped`, the part that deletes a workout; iPhone `ios-full-workout` and the iPhone restore flow. Database and copy are shared parts, so the whole set runs in the shared round (CLOUD-SLOTS.md). In the app log of each part: 0 lines "could not tell whether this phone has an account" (today 36 to 44). Proof: run ids and that count.

## 6. The stage fix, scripts
- [ ] 6.1 New rule in the app's own test set, test/unreadAsEmpty.test.ts (a source check like test/r874HiddenNames.test.ts): a `getMeta(...)`, `getStoredAccount()` or `getItem(...)` whose failure is turned into null, false or an empty list in src/plan, src/cloud, src/tracker/db and src/tracker/services needs `// unread-ok: <reason>` on the line or the line above. Today's other hits go in a counted list that may only go down. Proof: the test holds the 4 old lines as text and refuses each of them.
- [ ] 6.2 D:/Brain/Dev-Framework/gap-register.md row for F462 (type UNREAD-AS-EMPTY, second time) names this change; closed with the run id of 6.1. Check: grep.

## 7. Close
- [ ] 7.1 docs/system-map/features.json: plusServer.ts (F-phone-1703), pack.ts (F-phone-1521) named in their entry lists; What's new draft: "Very long workouts are now saved to your account too." Check: the map test in CI.
- [ ] 7.2 READY-FOR-MY-YES.md: one line for migration 0141 when a schema check shows it is not live. Proof: the line, or the dated read, copied into verify.md.
- [ ] 7.3 Push `land/saved-data-safe`; CI; the shared phone round; a fresh helper reviews the code (member data, money); fix; main. Proof: run ids.
- [ ] 7.4 A fresh helper writes verify.md, one row for each scenario with its exact title and PASS. Then archive. No version, no tag.

## Open from build
