# Tasks: small-true-parts
Card R-1303. Read design.md first ("point 2" = its part 1, number 2). Folder `D:/Apps/ForgeAI/wt-watch-red`, branch `build/audit-phone-10`, on top of `build/audit-phone-9`. It lands after 0.89.0, when the main manager writes that the audit batch may land.

## 1. Red first
- [x] 1.1 The tests S1 to S6. Files: apps/mobile/test/tracker/sharedRanges.test.ts, apps/mobile/test/onboarding/straightInNoteCard.test.ts, apps/mobile/test/tracker/r320Widgets.test.ts, apps/mobile/test/tracker/monthGrid.test.ts, apps/mobile/test/words/resultsSpoken.test.ts, apps/mobile/test/onboarding/drawnJoinMore.test.ts, apps/mobile/test/cloud/unitsAndGymComeBack.test.ts, apps/mobile/test/shop/renewPay.test.ts. One run of ci.yml on `red/small-true-parts`. Proof: run id, only these tests red (52638972099)

## 2. The repairs
- [x] 2.1 Point 1. Files: apps/mobile/src/tracker/services/plansService.ts, apps/mobile/src/tracker/services/routineShare.ts. Proof: test S1 green
- [x] 2.2 Points 2, 3 and 5. Files: apps/mobile/src/onboarding/components/StraightInNoteCard.tsx, apps/mobile/src/onboarding/phoneSignInApi.ts, apps/mobile/modules/forge-phone/android/src/main/java/com/forgeai/phone/Widgets.kt. Proof: tests S2, S2b and S3 green
- [x] 2.3 Point 4. Files: apps/mobile/src/components/settings/BackupCard.tsx, apps/mobile/src/onboarding/components/BootErrorScreen.tsx, apps/mobile/src/onboarding/components/WelcomePhone.tsx, apps/mobile/src/onboarding/phoneSignIn.ts, apps/mobile/src/tracker/components/MonthGrid.tsx. Proof: tests S4 and S5 green
- [x] 2.4 Point 6. Files: apps/mobile/src/shop/planRequest.ts, apps/mobile/src/shop/PlanRequestPanel.tsx, apps/mobile/src/shop/MembershipCard.tsx. Proof: test S6 green

## 3. Proof and papers
- [ ] 3.1 One whole run of ci.yml on `check/small-true-parts`, started by hand (`gh workflow run ci.yml`; a push to check/ starts none). Proof: green, run id
- [x] 3.2 A fresh code review: "Can a member read a line that is not true, above all about money?" Proof: code-review.md, each find answered
- [x] 3.3 The card docs/changes/R-1303.json and docs/system-map/features.json. Proof: card_check.py says ok
- [ ] 3.4 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
