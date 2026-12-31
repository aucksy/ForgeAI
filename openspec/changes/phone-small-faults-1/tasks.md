# Tasks: phone-small-faults-1
Card R-1277. Read design.md first ("point 3" = its part 2, number 3). Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/audit-phone-6` from 8501592cf. It lands after 0.88.0.

## 1. Red first (apps/mobile)
- [x] 1.1 The tests T1 to T9 with stubs that keep today's behaviour. One run of ci.yml on `red/phone-small-faults-1`. One run of wear-build.yml on the same branch for GymTapTest (:forge-phone does not run in ci.yml). Proof: red exactly at T1 to T9 (run ids) DONE: run 52168283448 (33 red tests, all in the 9 files of T1 to T9, 12126 passed) and 52164494182 (GymTapTest, 3 red)

## 2. The repairs (apps/mobile)
- [x] 2.1 Point 1, sharing (F1, F1b, F1c, F1d, F1e; still works: a gym with a leaderboard). Files: src/shop/gymSeesParts.ts, leaderboardSync.ts, useBoardLive.ts; src/app/settings/gym-sees.tsx; src/components/settings/GymSettings.tsx. Proof: test T1 DONE: green in run 52178991017
- [x] 2.2 Point 2, the photo copy (F2, F2b; still works: one backup). Files: src/app/settings/backup.tsx. Proof: test T2 DONE: green in run 52178991017
- [x] 2.3 Point 3, the demo (F3, F3b; still works: no demo). Files: src/tracker/services/historyExport.ts, aiSummaryService.ts. Proof: test T3; importExportPhase8.test.ts and gymReport.test.ts unchanged and green DONE: green in run 52178991017
- [x] 2.4 Point 4, the widget (F4, F4b; still works: a fresh reading on the gym widget). Files: modules/forge-phone: Widgets.kt, GymTap.kt, forge_widget_gym.xml. Proof: test T4 DONE: green in run 52178991017 and 52178994975
- [x] 2.5 Point 5, taps and words (F5, F5b, F5c). Files: src/onboarding/components/StraightInNoteCard.tsx; src/tracker/services/restAlertAccess.ts; src/tracker/components/ShareRoutineSheet.tsx. Proof: test T5 DONE: green in run 52178991017
- [x] 2.6 Point 6, the plan name (F6, F6b, F6c, F6d). Files: src/tracker/db/folderRepo.ts; src/tracker/lib/gymPlanSteps.ts; src/tracker/services/gymPlansSync.ts, routineMerge.ts. Proof: test T6; slowGymStop.test.ts unchanged and green DONE: green in run 52178991017
- [x] 2.7 Point 7, the watch update (F7, F7b; still works: a watch that is up to date). Files: src/tracker/services/watchInstall.ts, watchUpdateCard.ts; src/app/settings/index.tsx, watch.tsx. Proof: test T7 DONE: green in run 52178991017
- [x] 2.8 Points 8 and 9 (F8, F9). Files: src/tracker/services/plansService.ts; src/tracker/store/planBuilderStore.ts; src/app/plan/build.tsx. Proof: test T8, T9 DONE: green in run 52178991017
- [x] 2.9 After the first check of the scenarios (verify.md, 31 Dec): drawn tests for the open rows (seesAlwaysThere, watchPage, settingsWatchLine, makePlanDrawn, demoOnlyPages, drawnSmallTruths), apps/mobile/modules/forge-phone/android/src/test/java/com/forgeai/phone/GymWidgetTest.kt for the gym widget (the module's build file reads the app's own layouts in tests; .github/workflows/wear-build.yml also starts for Widgets.kt and the widget's layout), the flow uat-rel-r1300-b-share-and-battery.yaml in part u1300; the share sheet's line about the two pages is out of the subtitle (it stopped after 3 lines). Proof: each test red when the page is broken

## 3. Proof and papers
- [x] 3.1 One whole run of ci.yml on the check branch, and one of wear-build.yml. Proof: green (run ids) DONE: ci.yml 52178991017 and wear-build.yml 52178994975, both green on 0278b7edd
- [x] 3.2 A fresh code review at high effort: "Can something still leave this phone that the member cannot stop?" Proof: code-review.md, each find answered DONE: code-review.md, two looks of the same reader; each find has its answer
- [x] 3.2b The repairs of the code read, points 1, 2, 3 and 5 (F1c, F1d, F1f, F7c). Files: apps/mobile/src/shop/gymSeesParts.ts, apps/mobile/src/app/settings/gym-sees.tsx, apps/mobile/src/app/settings/watch.tsx. Proof: gymSeesParts.test.ts, gymSeesPage.test.ts and watchPage.test.ts red on e58efdb05, green after (run ids) DONE: red run 52187915404 (7 red tests in those 3 files, 12163 passed); green: quick check 52188207854 and the whole ci.yml run 52189199101 on 4a5ea7c45
- [x] 3.2c The join with R-1302 and R-1303 (task 2.5 of openspec/changes/small-true-parts): the page is R-1302's, the row's line and the line under the trainers switch are from here, and "Make my plan" leaves out hidden exercises too. Proof: apps/mobile/test/shop/seesAlwaysThere.test.ts, apps/mobile/test/tracker/makePlanDrawn.test.ts
- [x] 3.3 The phone parts uatr551, uatr910, the plan parts and the new parts uatr1277 and uatr1277b (apps/mobile/qa: no internet, F1b, F1d, F2, F2b), after 0.88.0 with a GO of the main manager. Proof: run id, pictures read DONE: 31 Dec 2026, Android on two sizes: runs 52861868741 and 52861941697 (gym chain), 52861898698 and 52861970745, repaired parts 52883676101 and 52883702962, part u1300 52911574695 and 52911629820; iPhone 52861987871. All green at the end, pictures read
- [ ] 3.4 The card docs/changes/R-1277.json, docs/system-map/features.json, the help article about "What my gym can see" (deploy/panel/helpArticles.js), the member's What's new (draft in PROGRESS.md). Proof: card_check.py says ok
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
