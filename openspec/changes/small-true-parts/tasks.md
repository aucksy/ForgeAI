# Tasks: small-true-parts
Card R-1303. Read design.md first ("point 2" = its part 1, number 2). Folder `D:/Apps/ForgeAI/wt-watch-red`, branch `build/audit-phone-10`, on top of `build/audit-phone-9`. It lands after 0.89.0, when the main manager writes that the audit batch may land.

## 1. Red first
- [x] 1.1 The tests S1 to S6. Files: apps/mobile/test/tracker/sharedRanges.test.ts, apps/mobile/test/onboarding/straightInNoteCard.test.ts, apps/mobile/test/tracker/r320Widgets.test.ts, apps/mobile/test/tracker/monthGrid.test.ts, apps/mobile/test/words/resultsSpoken.test.ts, apps/mobile/test/onboarding/drawnJoinMore.test.ts, apps/mobile/test/cloud/unitsAndGymComeBack.test.ts, apps/mobile/test/shop/renewPay.test.ts. One run of ci.yml on `red/small-true-parts`. Proof: run id, only these tests red (52638972099)

## 2. The repairs
- [x] 2.1 Point 1. Files: apps/mobile/src/tracker/services/plansService.ts, apps/mobile/src/tracker/services/routineShare.ts. Proof: test S1 green
- [x] 2.2 Points 2, 3 and 5. Files: apps/mobile/src/onboarding/components/StraightInNoteCard.tsx, apps/mobile/src/onboarding/phoneSignInApi.ts, apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt. Proof: tests S2, S2b and S3 green
- [x] 2.3 Point 4. Files: apps/mobile/src/components/settings/BackupCard.tsx, apps/mobile/src/onboarding/components/BootErrorScreen.tsx, apps/mobile/src/onboarding/components/WelcomePhone.tsx, apps/mobile/src/onboarding/phoneSignIn.ts, apps/mobile/src/tracker/components/MonthGrid.tsx. Proof: tests S4 and S5 green
- [x] 2.4 Point 6. Files: apps/mobile/src/shop/planRequest.ts, apps/mobile/src/shop/PlanRequestPanel.tsx, apps/mobile/src/shop/MembershipCard.tsx. Proof: test S6 green
- [x] 2.5 The join with the waiting repairs of R-1277 and R-1300, which land with this change (build/audit-phone-11). Files: apps/mobile/src/components/settings/GymSettings.tsx, apps/mobile/src/shop/gymSeesParts.ts, apps/mobile/src/shop/boardWords.ts, apps/mobile/src/shop/gymReport.ts, apps/mobile/src/app/settings/gym-sees.tsx, apps/mobile/src/tracker/services/plansService.ts, apps/mobile/src/tracker/store/planBuilderStore.ts, apps/mobile/src/app/plan/build.tsx, apps/mobile/src/app/plan/make.tsx, apps/mobile/qa/run-device-qa.sh, apps/mobile/qa/uat-rel-r1277-offline.yaml, apps/mobile/test/shop/seesAlwaysThere.test.ts, apps/mobile/test/shop/gymReport.test.ts, apps/mobile/test/db/sharedRangeReal.test.ts, apps/mobile/test/tracker/makePlanDrawn.test.ts, apps/mobile/test/tracker/makePlanPage.test.ts. Proof: those tests green in the quick check of `check/phone-repairs-all`
- [x] 2.6 The join with main of 31 December (TF-624). The three new tests that read our code as text call the code or draw the page. Files: apps/mobile/test/shop/renewPay.test.ts, apps/mobile/test/words/resultsSpoken.test.ts, apps/mobile/test/words/namesThatExist.test.ts. Proof: these tests green, and the text-test part of scripts/ci/changed_words_guard.py names none of them
- [x] 2.7 The quick check asks this rule at home before it pushes, and the three older tests (28 December) stand in the rule's own list. Files: scripts/ci/quick_check.py, scripts/ci/test_quick_check.py, scripts/ci/changed_words_guard.py. Proof: test_quick_check.py and test_changed_words_guard.py green
- [x] 2.8 The repairs after the phone round of 31 December (TF-629, TF-630). Files: apps/mobile/qa/uat-rel-f61-ask-ai.yaml, apps/mobile/qa/uat-rel-r1277-offline.yaml, apps/mobile/qa/uat-rel-r1277-online.yaml, apps/mobile/qa/run-device-qa.sh (part u61 starts with one own workout; the made no-internet of uatr1277 is an expected error). Proof: parts ugym and u61 green on both phones (owed: task 3.3 of phone-small-faults-1)
- [x] 2.9 A check for the whole kind: a step on a switch after a look that stopped at the title of its row. Files: scripts/ci/flow_direction_lint.py, scripts/ci/test_flow_direction_lint.py, scripts/ci/flow-switch-baseline.json. Proof: test_flow_direction_lint.py green, and the check finds the 6 steps in the tests of 67d728536

## 3. Proof and papers
- [x] 3.1 One whole run of ci.yml on `check/phone-repairs-all` (it proves R-1277, R-1300, R-1301, R-1302 and R-1303 together), started by hand (`gh workflow run ci.yml`; a push to check/ starts none). Proof: green, run id 52677545878 (da0d9cd10)
- [x] 3.2 A fresh code review: "Can a member read a line that is not true, above all about money?" Proof: code-review.md, each find answered
- [x] 3.3 The card docs/changes/R-1303.json and docs/system-map/features.json. Proof: card_check.py says ok
- [ ] 3.4 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
