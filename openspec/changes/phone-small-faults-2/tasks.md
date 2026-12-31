# Tasks: phone-small-faults-2
Card R-1300. Read design.md first ("point 3" = its part 2, number 3). Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/audit-phone-7` on top of build/audit-phone-6. It lands after 0.88.0, with or after R-1277.

## 1. Red first
- [x] 1.1 The tests T1 to T4 with stubs that keep today's behaviour. Files: apps/mobile/test/shop/gymReport.test.ts, apps/mobile/test/backup/remindersAfterRestore.test.ts, apps/mobile/test/tracker/muscleTipLabel.test.ts, apps/mobile/test/lib/noOkButton.test.ts. One run of ci.yml on `red/phone-small-faults-2`. Proof: run 52231507278: 15 red tests, only T1, T2, T2b, T3 and T4, 12190 passed. Two other parts were red too: the card came one commit later, and the help texts were 44 letters too long after the join (repaired)

## 2. The repairs
- [x] 2.1 Point 1 (G1, G1b; still works: the member says no). Files: apps/mobile/src/shop/gymReport.ts, apps/mobile/src/shop/GymReportPanel.tsx. Proof: test T1 green in run 52250782841 (whole ci.yml on ef751466b, main a019daa79 inside) green
- [x] 2.2 Point 2 (G2, G2b, G2c, G2d; still works: nothing to say). Files: apps/mobile/src/backup/remindersAfterRestore.ts, apps/mobile/src/backup/backupSettings.ts, apps/mobile/src/components/settings/BackupFilePanels.tsx, apps/mobile/src/components/settings/BackupCard.tsx, apps/mobile/src/onboarding/components/WelcomeGoogle.tsx. Proof: tests T2 and T2b green in run 52250782841 (whole ci.yml on ef751466b, main a019daa79 inside) green
- [x] 2.3 Points 3 and 4 (G3, G4). Files: apps/mobile/src/tracker/engine/muscleBalance.ts, apps/mobile/src/tracker/components/MuscleTipNote.tsx, apps/mobile/src/shop/leaveFlow.ts, apps/mobile/src/tracker/components/TrackerTabBar.tsx. Proof: tests T3 and T4 green in run 52250782841 (whole ci.yml on ef751466b, main a019daa79 inside) green
- [x] 2.9 After the first check of the scenarios (verify.md, 31 Dec): drawn tests for the open rows; the notice says "notifications", as the other lines of the app (flow of u1300 too)

## 3. Proof and papers
- [x] 3.1 One whole run of ci.yml on the check branch. Proof: green, run 52250782841 (whole ci.yml on ef751466b, main a019daa79 inside) green
- [x] 3.2 A fresh code review: "Does the question name all that the file holds, and can the restore ask two times or at a bad moment?" Proof: code-review.md: 5 finds (1 major), each answered, 4 repaired
- [x] 3.3 The new phone part u1300 (flow apps/mobile/qa/uat-rel-r1300-restore.yaml) (a file with reminders on, the permission refused, the notice), after 0.88.0 with a GO of the main manager. Proof: run id, pictures read DONE: part u1300 on 31 Dec 2026, runs 52911574695 (large text) and 52911629820, both green, pictures read
- [ ] 3.4 The card docs/changes/R-1300.json, docs/system-map/features.json, the member's What's new (draft in PROGRESS.md). Proof: card_check.py says ok
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
