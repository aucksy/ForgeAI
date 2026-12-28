# Tasks: phone-small-faults-2
Card R-1300. Read design.md first ("point 3" = its part 2, number 3). Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/audit-phone-7` on top of build/audit-phone-6. It lands after 0.88.0, with or after R-1277.

## 1. Red first
- [ ] 1.1 The tests T1 to T6 with stubs that keep today's behaviour, files apps/mobile/test/shop/gymReport.test.ts, apps/mobile/test/backup/remindersAfterRestore.test.ts, apps/mobile/test/tracker/muscleTipLabel.test.ts, apps/mobile/test/lib/helpReplyPopups.test.ts, apps/mobile/test/tracker/r1136Alerts.test.ts, apps/mobile/test/lib/noOkButton.test.ts. One run of ci.yml on `red/phone-small-faults-2`. Proof: red exactly at G1 to G6 (run id)

## 2. The repairs
- [ ] 2.1 Point 1 (G1; still works: the member says no). Files: apps/mobile/src/shop/gymReport.ts. Proof: test T1
- [ ] 2.2 Point 2 (G2, G2b; still works: reminders off, or pop-ups allowed). Files: apps/mobile/src/backup/remindersAfterRestore.ts, apps/mobile/src/backup/backupText.ts, apps/mobile/src/components/settings/BackupFilePanels.tsx. Proof: test T2
- [ ] 2.3 Points 3 and 6 (G3, G6). Files: apps/mobile/src/tracker/components/MuscleTipNote.tsx, apps/mobile/src/shop/leaveFlow.ts, apps/mobile/src/tracker/components/TrackerTabBar.tsx. Proof: tests T3 and T6
- [ ] 2.4 Points 4 and 5 (G4, G5; still works: another reply is unread). Files: apps/mobile/src/lib/helpReplyAlert.ts, apps/mobile/src/lib/helpHistoryStore.ts, apps/mobile/src/tracker/services/restAlertAccess.ts. Proof: tests T4 and T5

## 3. Proof and papers
- [ ] 3.1 One whole run of ci.yml on the check branch. Proof: green (run id)
- [ ] 3.2 A fresh code review: "Does the question name all that the file holds, and can the restore ever ask twice?" Proof: code-review.md, each find answered
- [ ] 3.3 Phone parts with the report's question and a restore, after 0.88.0 with a GO of the main manager (apps/mobile/qa). Proof: run id, pictures read
- [ ] 3.4 The card docs/changes/R-1300.json, docs/system-map/features.json, the help article about the report (deploy/panel/helpArticles.js), the member's What's new (draft in PROGRESS.md). Proof: card_check.py says ok
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
