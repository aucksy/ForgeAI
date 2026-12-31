# Tasks: phone-true-words
Card R-1301. Read design.md first ("point 3" = its part 1, number 3). Folder `D:/Apps/ForgeAI/wt-watch-red`, branch `build/audit-phone-8`. It lands after 0.89.0, when the main manager writes that the audit batch may land.

## 1. Red first
- [x] 1.1 The tests T1 to T6, with stubs that keep today's behaviour. Files: apps/mobile/test/shop/renewPay.test.ts, apps/mobile/test/words/namesThatExist.test.ts, apps/mobile/test/words/wordsMatchState.test.ts, apps/mobile/test/plan/r899-words.test.ts, apps/mobile/test/cloud/backupWords.test.ts, apps/mobile/test/tracker/auditC3Routines.test.ts, apps/mobile/test/tracker/saveFirstRoutine.test.ts, apps/mobile/test/lib/feedback.test.ts, apps/mobile/test/onboarding/welcomeUat.test.ts, apps/mobile/test/components/screenErrorBoundary.test.ts. One run of ci.yml on `red/phone-true-words`. Proof: run id, only these tests red (52627110172: 10 files red, 809 green)

## 2. The repairs
- [x] 2.1 Point 1. Files: apps/mobile/src/shop/planRequest.ts, apps/mobile/src/shop/PlanRequestPanel.tsx. Proof: test T1 green
- [x] 2.2 Points 2 to 6. Files: apps/mobile/src/backup/backupText.ts, apps/mobile/src/cloud/backupWords.ts, apps/mobile/src/cloud/snapshot.ts, apps/mobile/src/backup/backupFormat.ts, apps/mobile/src/backup/backupOpen.ts, apps/mobile/src/store/backupStore.ts, apps/mobile/src/tracker/services/workoutSounds.ts, apps/mobile/src/onboarding/components/WelcomeScreen.tsx, apps/mobile/src/tracker/components/WorkoutPrefsCard.tsx, apps/mobile/src/tracker/phone/reminders.ts, apps/mobile/qa/uat-bk.yaml, apps/mobile/qa/uat-rel-f438b-routine.yaml. Proof: tests T2, T3 and T4 green
- [x] 2.3 Point 7. Files: apps/mobile/src/tracker/services/folderChoice.ts, apps/mobile/src/tracker/lib/useWorkoutActions.ts, apps/mobile/src/tracker/services/saveFirstRoutine.ts, apps/mobile/src/tracker/components/RoutineSaveCard.tsx, apps/mobile/test/tracker/r1141ProfileMenu.test.ts. Proof: test T5 green
- [x] 2.4 Points 8 and 9. Files: apps/mobile/src/lib/feedback.ts, apps/mobile/src/shop/gym.ts, apps/mobile/src/shop/GymNotFoundCard.tsx, apps/mobile/src/components/ScreenErrorBoundary.tsx, apps/mobile/src/plan/planWords.ts. Proof: test T6 green
- [x] 2.5 Point 10 and the two flows with the price. Files: deploy/panel/helpArticles.js, apps/mobile/qa/uat-r1014-declined.yaml, apps/mobile/qa/ios-r1014-declined.yaml. Proof: the help tests green, the flow lints of scripts/ci say 0 problems
- [x] 2.9 After the first check of the scenarios (verify.md, 31 Dec): drawn tests for the open rows, and src/backup/backupOpen.ts says "damaged" for a backup file whose end is missing. Proof: drawnDamagedBackup.test.ts, red before

## 3. Proof and papers
- [x] 3.1 One whole run of ci.yml on `check/phone-true-words`. Proof: green, run id (52629432803, quick check 52628579160)
- [x] 3.2 A fresh code review: "Can any member read a price that is not the gym's, or a word that is not true?" Proof: code-review.md, each find answered
- [x] 3.3 The phone parts that read a changed word (bk, uf438b, u1014 with the price, and the iPhone twin of u1014) and a picture of the "no gym" card, with a GO of the main manager. Files: apps/mobile/qa/uat-bk.yaml, apps/mobile/qa/uat-rel-f438b-routine.yaml, apps/mobile/qa/uat-r1014-declined.yaml, apps/mobile/qa/ios-r1014-declined.yaml, apps/mobile/qa/xc-2g-no-gym.yaml. Proof: run id, pictures read DONE: 31 Dec 2026, runs 52861898698 and 52861970745 (bk, uf438b, u1014), iPhone 52861987871, all green, pictures read. The "no gym" card is drawn in test/shop/drawnGymNotFound.test.ts and has no phone picture
- [x] 3.4 The card docs/changes/R-1301.json, docs/system-map/features.json, the What's new line of design point 10 in PROGRESS.md. Proof: card_check.py says ok
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
