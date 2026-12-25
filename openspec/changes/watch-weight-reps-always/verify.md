# Verify: watch-weight-reps-always (R-873, rows F309 and F585)

**Result: 19 scenarios. PASS 19, NOT PROVEN 0, FAIL 0.**
No set lost, doubled or saved with wrong numbers was found. No promise is missing from the code.

By fresh helpers that did not build it, 24 Dec 2026. Final build: aa0e2a9ed (app 0.86.0; the newer commits hold one repaired test and papers). Nothing was run for this check; every proof was read.

Proofs, with their short names:
- **T** = watch unit tests of wear-build 51519629837, job `build` (1,176 tests, 0 failures). `Class.test`; each name below was found in that report.
- **P** = pictures of the same run, 7 watch sizes, bright and `-ambient` (dim).
- **U** = the three cloud watches of the same run (api34, api35, small): the real app, no phone beside it. 0 FAIL lines.
- **W** = watch-feel 51522465338, the whole round on a large and a small round watch: the real app, no phone. 0 FAIL lines. INFO is no proof.
- **N** = the phone's native unit tests of wear-build 51519629837 (module forge-rest, 136 tests, 0 failures).
- **J** = the phone's tests of ci 51519636382 (`apps/mobile/test`; 9,291 green, 1 red: the faulty watchContract test "Done carries the row of the phone", TF-349, repaired in 4940f1663; no row leans on it).
- **C** = my comparison of all watch pictures of run 51430108458 (053378ab9) with run 51519629837: 2,879 with the same name, 2,711 the same pixel for pixel. The other 168 are only the effort page (L06, L43, L44: 9.5 is new, R-1170) and the first questions (08, 09, 09b: R-1171).
- **Red** = wear-build 51406654018 on the old code: exactly 2 tests failed, `theNextExerciseOpensAtItsWeightAndReps` and `setsTickedOnThePhoneLeadToTheNextBoxes`. Both are green in T.

Files: `WatchLog.kt`, `SetSender.kt`, `LogScreens.kt`, `MainActivity.kt`, `WatchLayout.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear. The old "Exercise done" screen, its arrow and its fields are gone: a search of the whole watch source finds only two comments that say so.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | W1 the first set of the next exercise | WatchLog `LogFlow.screen`, `named`, `newExercise`; LogScreens `NextSetScreen` | Red (51406654018), then T SetSenderTest.theNextExerciseOpensAtItsWeightAndReps; T WatchLogTest.screensFollowTheFlow; W K-new-exercise on both watches, picture d-new-exercise: "Incline Press", "New exercise · Set 1 of 3", two boxes, Done, no tap; crown: T WatchLogTest.crownWithNothingSelectedChangesTheReps, tapThenCrownThenSecondTapKeepsThePick; P L10 on 7 sizes | PASS |
| 2 | W2 the suggested weight is raised | `LogFlow.screen` reads no weight; `SetSender.send` | T SetSenderTest.aRaisedWeightCanBeTurnedBack (25 kg in the box, turned to 22.5, the message has 22.5); theNextExerciseOpensAtItsWeightAndReps with a higher, equal, lower and empty weight; WatchLogTest.aNamedSetIsAlwaysAtItsBoxes (48 cases) | PASS |
| 3 | W3 he logs the next sets on the phone | the same | Red, then T SetSenderTest.setsTickedOnThePhoneLeadToTheNextBoxes; the words only on set 1: WatchLogTest.newExerciseIsSaidOnItsFirstSetOnly | PASS |
| 4 | W4 the end of a rest with a tap | MainActivity `onSkipRest`, `WatchState.skipRest` | T SetSenderTest.aRestEndedByATapLeadsToTheBoxes (Incline Press after Bench Press), RestTapTest.aTapOnTheLineEndsTheRestOneTime; W K-end-rest (a tap opens the next set, there of the same exercise) | PASS |
| 5 | W5 no rest after the final set | `SetSender.doneTapped` (1 s after "Saved"), `NextSetScreen` (`canLog && !sending`) | The tap: T SetSenderTest.aSecondTapOnDoneNeverLogsTheNextSet, aSecondTapOnSkipNeverLogsTheNextSet. The look: T WatchLogSmallRoundTest.doneIsGreyWhileASetIsOnItsWay (and on the 6 other sizes); P small-L67-before-sending (orange Done) and small-L67-sending (grey Done) read | PASS |
| 6 | W6 a superset | `named` keeps the names seen | T WatchLogTest.newExerciseIsSaidOnItsFirstSetOnly (A1, B1, A2, B2: only B1; the test has 2 sets for each, not 3), aNamedSetIsAlwaysAtItsBoxes | PASS |
| 7 | W7 the exercise starts with a warm-up | `newExercise` compares with the first set named; the pill in `NextSetScreen` | T WatchLogTest.aWarmUpIsTheFirstSetOfANewExercise (warm-up 1 yes, warm-up 2 and set 1 no); P L48 on 7 sizes: "New exercise" beside the pill "Warm-up 1 of 2", 40 kg × 10; the test measures that they do not touch | PASS |
| 8 | W8 the first exercise of a workout | `named` starts again with each workout's start time | T WatchLogTest.theFirstExerciseOfAWorkoutIsNotNew (with and without a closed item between two workouts); P L01, L23 have no such words | PASS |
| 9 | W9 the watch app starts in the middle of a workout | the same | T WatchLogTest.aFreshStartOfTheAppSaysNothing, aNamedSetIsAlwaysAtItsBoxes | PASS |
| 10 | W10 the dim screen | `NextSetScreen` (`ambient`), MainActivity `dispatchTouchEvent` | P L10-ambient on 7 sizes, the same in C; U D-touch and D-tap-safe on 3 watches: a tap on the dim screen only wakes it | PASS |
| 11 | W11 "Not saved", and he logs the set on the phone | `LogFlow.movedOn`, MainActivity `onSnapshot` | T SetSenderTest.notSavedGoesWhenHeLogsTheSetOnThePhone, notSavedDoesNotReachTheNextWorkout; W K-not-saved on both watches, d-not-saved-gone: the rest with "Next: set 2 of 3, 22.5 kg × 10" | PASS |
| 12 | still works: a late answer after "Not saved" | `movedOn` leaves it to `confirmed` while a set may still arrive | T SetSenderTest.aLateAnswerStillSaysSaved, WatchLogTest.sentThenConfirmedShowsSavedForTwoSeconds | PASS |
| 13 | still works: the rest after the final set | `WatchCopy.restLine`, `RestScreen` | T WatchNextExerciseTest.restAfterTheLastSetOfANamesExerciseBSetOne, theLoggingFlowFollowsTheNextExercise (rest first, then the boxes); WatchLayoutTest.theOrangeLineNamesTheNextSetWithItsNumbers; W d-not-saved-gone (name of the exercise and "Next: ..." with numbers); P L60 "Next: set 1 of 3" | PASS |
| 14 | still works: "Rest over" | `LogFlow.screen` (5 s) | T WatchLogTest.screensFollowTheFlow (3 s still orange, after 5 s the set); P L09; C: L09 is the same | PASS |
| 15 | still works: the final set is ticked on the phone in the effort question | `SetSender.send` (kept set) | T SetSenderTest.theLastSetTickedOnThePhone: one message, for Bench Press set 4 with 62.5 × 6 and effort 8; Squat not ticked; then the boxes of Squat | PASS |
| 16 | still works: his numbers | `LogFlow.notSaved`, `fromPhone` | T SetSenderTest.notSavedKeepsTheNumbersOfAFirstTimeSet, notSavedKeepsAChangedNumber, aNumberTypedOnThePhoneAfterNotSavedWins; WatchR689Test (7 tests: the box typed on the phone changes, the other keeps his number) | PASS |
| 17 | still works: all sets are done | `RestScreen`, `BetweenRestsScreen` | T WatchNextExerciseTest (last case), RestTapTest.endRestAfterTheLastSet, FirstSetPathTest.thePathToItsEnd; P L61 in the rest, x7 after it: "All sets done. Tap Finish on your phone."; W d-mix-end-rest | PASS |
| 18 | still works: the tip on the first set of an exercise | `LogMath.showsTip`, `tipOn` | P L49 on 7 sizes (tip under "New exercise · Set 1 of 3"); W d-new-exercise shows both lines; T WatchLogTest.theTipShowsOnlyOnTheFirstSetWithANumberAndNothingSelected, theTipRetiresAfterThreeUsesOrTenExercises | PASS |
| 19 | still works: an old phone app | `LogFlow.screen` gives nothing without boxes | T WatchLogTest.oldPhoneAppKeepsTheOldScreens, FirstSetPathTest.anOldPhoneAppStaysAsToday; P x6; C: x6 is the same | PASS |

## Neighbours that still work

| Neighbour | Proof | Result |
|---|---|---|
| The Done button of the set screen (its arrow form went) | C: L01 to L05, L11 to L18, L36, L39, L45 to L47 are the same, bright and dim, 7 sizes | PASS |
| A very long name with "New exercise" | P L22 on 7 sizes, read on small and 198dp: two lines of name, the set line whole | PASS |
| He adds a set, or unticks one of the exercise before | T WatchLogTest.anAddedSetAndATakenBackSet | PASS |
| Another change that names the old screen (`watch-and-phone-agree` D4, `apple-watch-foundation` slice 2) | Both texts now say: the boxes of the next exercise | PASS |
| What's new | whatsNew.ts: "Watch: After your rest, the next exercise opens with its weight and reps ready for you to change." (Android only); true as built | PASS |

## Not proven in the cloud

2 minutes on the owner's own watch, with his phone beside it:
1. Start a workout with two exercises. Log all sets of the first one on the watch.
2. Wait until the rest is over. The watch shows the second exercise, "New exercise · Set 1 of ...", its weight and reps, with no tap. Turn the crown: the reps change. Tap the weight and turn: the weight changes.
3. Tick set 1 on the phone. After the rest the watch shows set 2 with its weight and reps, and no "New exercise".
4. Let the watch dim on a set. Tap where Done is. The screen gets bright, and no set is logged.
5. Set the rest time of an exercise to 0 and tap Done two times quickly on its final set. Done gets grey, and only one set is logged.

## The landing, 25 Dec 2026

On main with commit c095b8d58. ci 51752900248: green (10,244 phone tests passed, 19 skipped, 0 red). wear-build 51750222977: green (1,312 watch tests and 151 tests of the phone's native part, 0 failures; the checks on 3 cloud watches green). watch-feel 51757874884: large watch 36 PASS and 6 INFO, small watch 35 PASS and 7 INFO, no FAIL; an INFO is no proof. Android phone rounds 51752991829 (default) and 51752994415 (the owner's phone profile): green, with the part uf510 passed on its first try in both. K-new-exercise is PASS on both watches: the next exercise is at its boxes with no tap.
