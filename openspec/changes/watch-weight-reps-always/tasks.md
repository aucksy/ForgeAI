# Tasks: watch-weight-reps-always

Card R-873 (rows F309 and F585). Branch `lab/f378-watch-rest-screen`, after its code. Read design.md first. No build tool and no test run on the laptop; the cloud run `wear-build.yml` proves the Kotlin.

## 1. The watch app

- [x] 1.1 Red test S1 and S2 (design.md 5) in `apps/mobile/android/wear/src/test/java/com/forgeai/wear/SetSenderTest.kt`, first in the folder wt-watch-first-old (branch `lab/watch-first-old-fault`), then the same text here. Proof: the two tests are red there (wear-build 51406654018, `theNextExerciseOpensAtItsWeightAndReps` with a higher, an equal, a lower and an empty weight, and `setsTickedOnThePhoneLeadToTheNextBoxes`) and green here (wear-build 51424040344)
- [x] 1.2 `apps/mobile/android/wear/src/main/java/com/forgeai/wear/WatchLog.kt`, `SetSender.kt`: design.md 2, points 1 to 4, 8, 9 and 10. Proof: tests S3 and N1 to N6 in `WatchLogTest.kt`, S4 to S7 in `SetSenderTest.kt`
- [x] 1.3 `LogScreens.kt`, `MainActivity.kt`, `WatchLayout.kt` in the same folder: design.md 2, points 1, 5, 6, 7 and 8. Proof: pictures L10, L22, L48, L49 in `WatchLogRenderTest.kt`
- [x] 1.4 Old tests that name the old screen: `FirstSetPathTest.kt` (lines of item4), `SetSenderTest.kt` (`theLastSetTickedOnThePhone` and the two lines about "Exercise done"), `WatchLogTest.kt`, `WatchNextExerciseTest.kt`, `RestTapTest.kt` (it passes `onGo`), `WatchLogRenderTest.kt` (L10, L22). Proof: green test run in `wear-build.yml` (done: run 51430108458, all watch tests green)
- [x] 1.5 `apps/mobile/src/lib/whatsNew.ts`: one watch line, "Watch: After your rest, the next exercise opens with its weight and reps ready for you to change." (member-words, 23 Dec 2026) Proof: test `apps/mobile/test/lib/whatsNew.test.ts` in `ci.yml`
- [x] 1.6 `openspec/changes/apple-watch-foundation/proposal.md`, the row of slice 2: no "exercise done" screen; a named set always opens at its boxes. Proof: review of the text

- [x] 1.7 The neighbour specs: `openspec/changes/f378-watch-rest-screen/specs/watch-rest-screen/spec.md` and its design.md name the "exercise done" screen as a neighbour: take it out. `openspec/changes/watch-and-phone-agree/specs/watch-workout/spec.md`, D4: the watch shows the boxes of Squat (edit it where that change stands when this one lands: in its folder, or in `openspec/specs` when it is archived). Proof: review of the text

## 2. Proof and papers

- [x] 2.1 Run `wear-build.yml` and `ci.yml` on `lab/f378-watch-rest-screen`; read the pictures L10, L22, L48 and L49 on the smallest, the usual and the largest round watch. Proof: run ids and pictures in `verify.md` (done: wear-build 51430108458 and ci 51430116050 on 053378ab9, branch try/f378-watch-rest-screen; L48, L49 and the new L10 read; L22 is the long name now)
- [x] 2.2 Fresh-eyes review of the diff together with `f378-watch-rest-screen`. Proof: findings and answers in `openspec/changes/watch-weight-reps-always/review.md` (done: review.md, and the fresh-eyes table in the review of f378-watch-rest-screen)
- [x] 2.3 A fresh helper checks each scenario. Proof: `verify.md` with a test name, a run id or a picture for each (done: verify.md, 24 Dec 2026: 17 PASS, 1 not proven, 1 waits for the round of the joined branch)
- [x] 2.4 Papers: `docs/changes/R-873.json`, `docs/OWNER-INBOX.md` rows F309 and F585, `docs/system-map/FIX-QUEUE.md` item 55, `docs/designs/R-873.md`. Proof: review with card_check.py, 0 problems (done 24 Dec 2026: card_problems of scripts/ci/card_check.py gives 0 for R-873. FIX-QUEUE.md is written by scripts/audit/fix_queue.py from the cards: item 55 reads "in progress" from this card at its next run)

## Open from build
