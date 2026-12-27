# Tasks: phone-small-faults-1
Card R-1277. Read design.md first ("point 3" = its part 2, number 3). Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/audit-phone-6` from 8501592cf. It lands after 0.88.0.

## 1. Red first (apps/mobile)
- [ ] 1.1 The tests T1 to T9 with stubs that keep today's behaviour. One run of ci.yml on `red/phone-small-faults-1`. One run of wear-build.yml on the same branch for GymTapTest (:forge-phone does not run in ci.yml). Proof: red exactly at T1 to T9 (run ids)

## 2. The repairs (apps/mobile)
- [ ] 2.1 Point 1, sharing (F1, F1b, F1c, F1d, F1e; still works: a gym with a leaderboard). Files: src/shop/gymSeesParts.ts, leaderboardSync.ts, useBoardLive.ts; src/app/settings/gym-sees.tsx; src/components/settings/GymSettings.tsx. Proof: test T1
- [ ] 2.2 Point 2, the photo copy (F2, F2b; still works: one backup). Files: src/app/settings/backup.tsx. Proof: test T2
- [ ] 2.3 Point 3, the demo (F3, F3b; still works: no demo). Files: src/tracker/services/historyExport.ts, aiSummaryService.ts. Proof: test T3; importExportPhase8.test.ts and gymReport.test.ts unchanged and green
- [ ] 2.4 Point 4, the widget (F4, F4b; still works: a fresh reading on the gym widget). Files: modules/forge-phone: Widgets.kt, GymTap.kt, forge_widget_gym.xml. Proof: test T4
- [ ] 2.5 Point 5, taps and words (F5, F5b, F5c). Files: src/onboarding/components/StraightInNoteCard.tsx; src/tracker/services/restAlertAccess.ts; src/tracker/components/ShareRoutineSheet.tsx. Proof: test T5
- [ ] 2.6 Point 6, the plan name (F6, F6b, F6c, F6d). Files: src/tracker/db/folderRepo.ts; src/tracker/lib/gymPlanSteps.ts; src/tracker/services/gymPlansSync.ts, routineMerge.ts. Proof: test T6; slowGymStop.test.ts unchanged and green
- [ ] 2.7 Point 7, the watch update (F7, F7b; still works: a watch that is up to date). Files: src/tracker/services/watchInstall.ts, watchUpdateCard.ts; src/app/settings/index.tsx, watch.tsx. Proof: test T7
- [ ] 2.8 Points 8 and 9 (F8, F9). Files: src/tracker/services/plansService.ts; src/tracker/store/planBuilderStore.ts; src/app/plan/build.tsx. Proof: test T8, T9

## 3. Proof and papers
- [ ] 3.1 One whole run of ci.yml on the check branch, and one of wear-build.yml. Proof: green (run ids)
- [ ] 3.2 A fresh code review at high effort: "Can something still leave this phone that the member cannot stop?" Proof: code-review.md, each find answered
- [ ] 3.3 The phone parts uatr551, uatr910, the plan parts and the new parts uatr1277 and uatr1277b (apps/mobile/qa: no internet, F1b, F1d, F2, F2b), after 0.88.0 with a GO of the main manager. Proof: run id, pictures read
- [ ] 3.4 The card docs/changes/R-1277.json, docs/system-map/features.json, the help article about "What my gym can see" (deploy/panel/helpArticles.js), the member's What's new (draft in PROGRESS.md). Proof: card_check.py says ok
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
