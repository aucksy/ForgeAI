# Tasks: server-fault-words
Card R-1302. Read design.md first ("point 2" = its part 1, number 2). Folder `D:/Apps/ForgeAI/wt-watch-red`, branch `build/audit-phone-9`, on top of `build/audit-phone-8`. It lands after 0.89.0, when the main manager writes that the audit batch may land.

## 1. Red first
- [x] 1.1 The tests T1 to T5. Files: apps/mobile/test/cloud/copyPlan.test.ts, apps/mobile/test/cloud/cloudCopy.test.ts, apps/mobile/test/cloud/accountWords.test.ts, apps/mobile/test/shop/gymReport.test.ts, apps/mobile/test/cloud/copyApi.test.ts, apps/mobile/test/lib/d46Outbox.test.ts, apps/mobile/test/shop/boardWords.test.ts, apps/mobile/test/shop/seesAlwaysThere.test.ts, apps/mobile/test/shop/leaderboardSync.test.ts, apps/mobile/test/cloud/stalledLine.test.ts. One run of ci.yml on `red/server-fault-words`. Proof: run id, only these tests red (52633714404: the first 8 files red. leaderboardSync and stalledLine got their new tests after it, with the repairs of the code review)

## 2. The repairs
- [x] 2.1 Point 1. Files: apps/mobile/src/cloud/copyPlan.ts, apps/mobile/src/cloud/copyApi.ts, apps/mobile/src/cloud/copyLocal.ts, apps/mobile/src/cloud/copySync.ts, apps/mobile/src/cloud/accountWords.ts, apps/mobile/src/cloud/client.ts, apps/mobile/src/cloud/renewal.ts. Proof: tests T1, T2 and T3 green
- [x] 2.2 Point 2. Files: apps/mobile/src/shop/gymReport.ts. Proof: test T4 green
- [x] 2.3 Point 3. Files: apps/mobile/src/components/settings/GymSettings.tsx, apps/mobile/src/app/settings/gym-sees.tsx, apps/mobile/src/shop/boardWords.ts, apps/mobile/src/shop/useBoardLive.ts, apps/mobile/src/shop/useMatesLive.ts, apps/mobile/src/shop/leaderboardSync.ts, apps/mobile/src/lib/newDotsStore.ts. Proof: test T5 green

## 3. Proof and papers
- [x] 3.1 The quick check on `check/server-fault-words` (52637118247, green), and one whole run of ci.yml on `check/phone-repairs-all`, which stands on this change and holds all of it. Proof: green, run id 52677545878 (da0d9cd10)
- [x] 3.2 A fresh code review: "Can a change of a member wait longer than before, or a line be untrue?" Proof: code-review.md, each find answered
- [x] 3.3 The card docs/changes/R-1302.json and docs/system-map/features.json. Proof: card_check.py says ok
- [x] 3.4 A phone picture of "What my gym can see" (part u1023) and the gym chain that opens this page (uatr551, uatr872, uatr910s), with a GO of the main manager. Files: apps/mobile/qa/uat-rel-r1278-choices.yaml, apps/mobile/qa/uat-rel-r551-gym-sees.yaml, apps/mobile/qa/uat-rel-r872-strip.yaml, apps/mobile/qa/uat-rel-r910-sees-switches.yaml. Proof: run id, picture read DONE: 31 Dec 2026, part u1023 in 52861898698 and 52861970745; the gym chain in 52861868741, 52861941697 and, repaired, 52883676101 and 52883702962. Pictures read
- [ ] 3.5 `land/`, then verify.md with one row for each scenario, by its exact title

## Open from build
none
