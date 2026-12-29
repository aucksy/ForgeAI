# Tasks: gym-choices-stay
Card R-1278. Read design.md first. Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/gym-choices-stay` from 4bb3b509b.

## 1. Red first
- [x] 1.1 The tests apps/mobile/test/onboarding/gymChoicesStay.test.ts and apps/mobile/test/cloud/slowGymStop.test.ts (four new) with today's code, on `red/gym-choices-stay`. Proof: red exactly at C1, C2, C3 and C4 (52213988302: those four; a fifth red was the stand-ins of this new test file, TF-532, repaired in 622a0c01c)

## 2. The repair
- [x] 2.1 Design part 2, points 1 to 4 (C1 to C4; still works: the next person joins no gym, the phone's own settings, the demo stays on the phone, an erase). Files: apps/mobile/src/tracker/phone/gymChoicesKept.ts, apps/mobile/src/tracker/phone/phonePrefs.ts, apps/mobile/src/tracker/phone/phoneSync.ts, apps/mobile/src/onboarding/store/onboardingStore.ts. Proof: gymChoicesStay.test.ts green; onboardingStore.test.ts, boardNameChoice.test.ts and noticeAlertsSetting.test.ts unchanged and green (52218117799, job mobile: 12,124 tests)

## 3. Proof and papers
- [x] 3.1 One whole run of ci.yml on the check branch. Proof: green (52218117799 on 357a72c56; quick check 52217300833)
- [x] 3.2 The phone test apps/mobile/qa/uat-rel-r1278-choices.yaml in part u1023 of apps/mobile/qa/run-device-qa.sh (C1). Proof: green (52257286184, 0.88.0), picture rel-r1278-01-trainers-still-on read
- [x] 3.3 The card docs/changes/R-1278.json, docs/system-map/features.json, the member's What's new (draft in PROGRESS.md). Proof: the check job (card_check.py) is green in 52448584662
- [x] 3.4 `land/`, then verify.md with one row for each scenario, by its exact title. Proof: on main with 0.88.0 (209495562, 29 Dec 2026); verify.md: 8 PASS

## Open from build
none
