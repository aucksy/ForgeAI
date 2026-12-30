# Tasks: watch-rest-offers
Card R-1412. Read design.md first. Folder `D:/Apps/ForgeAI/wt-watch-small`, branch `build/watch-steps` from 7afa33df5. It lands after 0.89.0.

## 1. Red first
- [x] 1.1 Tests T1, T2, T3 and T5 with the new names as stubs that keep the behaviour of today (`restOffer` gives null, `onRestOffer` is not used). Files: apps/mobile/android/wear/src/test/java/com/forgeai/wear/WatchAsksTest.kt, apps/mobile/android/wear/src/test/java/com/forgeai/wear/RestTapTest.kt, apps/mobile/android/wear/src/test/java/com/forgeai/wear/RestTickTest.kt, apps/mobile/android/wear/src/test/java/com/forgeai/wear/WatchLogRenderTest.kt. Proof: a red run of wear-build.yml, red exactly in the new cases Done: wear-build 52560059433 red on purpose, only the new cases

## 2. The change
- [x] 2.1 Design part 2, point 1 (O1, O3, O4). File: apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchAsks.kt. Proof: test T1 green Done: 52573531266
- [x] 2.2 Design part 2, points 3 to 6 (O1, O2, O5; still works: the orange line ends the rest; the places of heart rate and steps). Files: apps/mobile/android/wear/src/main/java/com/forgeai/wear/LogScreens.kt, apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchScreens.kt, apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLayout.kt. Proof: tests T2 and T3 green, and each old case of RestTapTest green and unchanged Done: 52573531266
- [x] 2.3 Design part 2, point 2 (O2, O3, O6, O8, O9; still works: a workout closes the Allow box; the calm page and its questions). File: apps/mobile/android/wear/src/main/java/com/forgeai/wear/MainActivity.kt. Proof: test T5 green, test T4 passes on a cloud watch Done: 52573531266 and watch-feel 52593566902

## 3. Proof and papers
- [x] 3.1 Test T4. File: scripts/ci/watch_feel.sh. Proof: K-rest-offer, K-rest-offer-no, K-rest-offer-heart and K-rest-offer-end PASS on the cloud watches (run id), pictures read Done: watch-feel 52593566902, both watches; pictures read
- [x] 3.2 One whole run of ci.yml and wear-build.yml. Proof: green (run ids) Done: ci 52772413472, wear-build 52745210419
- [x] 3.3 A fresh code review: "Can the box open without a tap on the button, and can a tap on Done open it?" Proof: code-review.md, each find answered Done: code-review.md, 7 finds repaired
- [x] 3.4 The card docs/changes/R-1412.json, docs/system-map/features.json (F-watch-101, F-watch-110, F-watch-124), docs/ios/PARITY.yaml, docs/OWNER-INBOX.md, one line in the watch article of deploy/panel/helpArticles.js, the What's new draft in PROGRESS.md. Proof: card_check.py says ok Done: done in the commits of 29 and 30 Dec
- [ ] 3.5 `land/` after 0.89.0 and after the owner saw the pictures, then verify.md with one row for each scenario, by its exact title. Proof: the land run is green Done: 52772413472, on main as 63d8809d9; verify.md: 43 of 44 rows PASS on 30 Dec; row 9 (O8) needs K-rest-offer-quick of scripts/ci/watch_feel.sh

## Open from build
none
