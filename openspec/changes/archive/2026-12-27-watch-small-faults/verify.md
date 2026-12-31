# Verify: watch-small-faults (R-1170)

**Result: 12 scenarios. PASS 12, NOT PROVEN 0, FAIL 0.**
No set lost, doubled or saved with wrong numbers was found, outside the known limits in design.md.

By fresh helpers that did not build it, 24 Dec 2026. Final build: aa0e2a9ed (app 0.86.0; the newer commits hold one repaired test and papers). Nothing was run for this check; every proof was read.

Proofs, with their short names:
- **T** = watch unit tests of wear-build 51519629837, job `build` (1,176 tests, 0 failures). `Class.test`; each name below was found in that report.
- **P** = pictures of the same run, 7 watch sizes, bright and `-ambient` (dim).
- **U** = the three cloud watches of the same run (api34, api35, small): the real app, no phone beside it. 0 FAIL lines.
- **W** = watch-feel 51522465338, the whole round on a large and a small round watch: the real app, no phone. 0 FAIL lines. INFO is no proof.
- **N** = the phone's native unit tests of wear-build 51519629837 (module forge-rest, 136 tests, 0 failures).
- **J** = the phone's tests of ci 51519636382 (`apps/mobile/test`; 9,291 green, 1 red: the faulty watchContract test "Done carries the row of the phone", TF-349, repaired in 4940f1663; no row leans on it).
- **C** = my comparison of all watch pictures of run 51430108458 (053378ab9) with run 51519629837: 2,879 with the same name, 2,711 the same pixel for pixel. The other 168 are only the effort page (L06, L43, L44: 9.5 is new, R-1170) and the first questions (08, 09, 09b: R-1171).
- **Red**: no run id of the tests on the old code (tasks 1.1 and 1.2) was given to me, so that these tests fail on the old app was not proven at that time. It is proven since 25 Dec 2026, see the end of this file.

Files: `WatchLog.kt`, `LogScreens.kt`, `WatchState.kt`, `RestText.kt`, `SetSender.kt`, `WatchSync.kt`, `MainActivity.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear; the phone: `restDoneRun.ts`.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | X1 he picks 9.5 | WatchLog `LogMath.RPE`; `SetSender.send`; phone: `WearWire.watchLog`, restDone.ts (both take 1 to 10, no rounding) | T SetSenderTest.nineAndAHalfIsSavedOnThePhone (one message, 9.5, kg and lb); J restDone "X1 ... with the phone app open" and "X1 ... from the queue, after the phone app was closed": the real phone code saves 9.5; N WearWireTest.aDoneLoggedOnTheWatchCarriesItsNumbers; J watchContract (g): the lists of both sides are the same. Older phone apps: my comparison, the reader of the effort takes 1 to 10 with no rounding in v0.81.0 and v0.86.0 too | PASS |
| 2 | X2 the page on each watch | LogScreens `LogLayout.effortPill`, `EffortScreen` (`if (ambient) Modifier`), MainActivity `dispatchTouchEvent` | T WatchLayoutTest.theEffortGrid (4 and 5 buttons, gaps 6 and 8, 6 px or more to the ring, 7 sizes; the first line as before); P L06 read: small bright and dim, 233dp and large bright: nothing cut or touching. The dim tap: U D-touch, D-tap-safe on 3 watches (the first touch only wakes, for every page) | PASS |
| 3 | X8 a timed or distance set | WatchLog `LogFlow.done` | T WatchLogTest.effortIsNotAskedForATimedSetBecauseItCannotTravel (reps only and weight only still ask) | PASS |
| 4 | still works: the effort question | `LogFlow.done`, MainActivity (4 s), `EffortScreen` (Skip) | T WatchLogTest.effortAskedOnlyWhenTrackedAndNotForWarmUps, effortRingEmptiesInFourSeconds, SetSenderTest.aWarmUpGoesAtOnce, RestTapTest.theEffortScreenKeepsItsSkip; U K-done-rebuild on 3 watches: untouched, the set went once, about 4.5 s after the item; pictures L43 and L44 read | PASS |
| 5 | X3 minus 15 near the end | `RestText.sameEnd`, `WatchState.onRest`, `restOver` (`overStart`) | T WatchLinkTest.minusFifteenNearTheEndBuzzesOnce: the phone's end 0.8 s later, 0.3 s before and 7 s later, then "ended": one buzz, "Rest over" stays. Bright or dim is the same saved state | PASS |
| 6 | X4 plus 15 right after the end | the same; `clearOver` | T WatchLinkTest.plusFifteenOrTheNextRestRunsAfterTheEnd, anEndedRestThatThePhoneMadeLongerRuns | PASS |
| 7 | still works: the rest buttons | `WatchState.shiftRest`, `skipRest` | T WatchLinkTest.minusFifteenPlusFifteenAndSkip, theRestButtonsWithNoRestChangeNothing, oldPhoneRestWorks; RestTapTest.aTapOnTheLineEndsTheRestOneTime; W K-end-rest with no phone, K-ask-buzz: one buzz | PASS |
| 8 | X5 the app is ended during the question | `HeldStore`, `SetSender.doneTapped` (keep), `resume`, MainActivity `resumeHeld` | T SetSenderTest.theAppIsEndedDuringTheQuestion (kg, lb, an empty box; one message, no effort, the time of Done), theAppIsEndedAndThePhoneIsAway, aFailureKeepsTheSet; U K-done-killed on 3 watches: the app was really ended in the question, and at its next start the set went once; picture K-done-killed read: "Not saved", because the cloud watch has no phone | PASS |
| 9 | X6 nothing is sent twice or in the wrong workout | `HeldStore.read` (10 minutes), `LogFlow.sameWorkout`, `stillAsked`; `resumeHeld` after `WatchSync.refresh` | T SetSenderTest.nothingGoesTooLateOrIntoAnotherWorkout, nothingGoesTwice, aKeptSetIsLetGoWhenThePhoneWentOn, aKeptSetNeverTouchesANewerRest, aLateAnswerLeavesTheNextSetKept, aClockThatWentBackALittleLosesNothing, whatTheStorageKeeps; J watchContract (f) | PASS |
| 10 | still works: the screen closes or is built again during the question | `SetSender.onStop`, `keptLogUi` | T SetSenderTest.theKeptSetSurvivesARebuild, theScreenIsClosedDuringTheQuestion, theScreenIsClosedWithNoQuestion, theWatchStaysAwakeUntilTheSetIsSent; U K-done-home and K-done-rebuild on 3 watches: the set went once | PASS |
| 11 | X7 a new workout after a set that came too late | restDoneRun.ts `letOldGo`, `offStore`; native `RestCard.takePending` | J restDone "X7: a new workout starts while a watch set of an older one waits": let go at once, no set ticked; N RestCardNoteTest.theOldSetIsLetGoItsNoteLeavesAndTheCardOfTheNewWorkoutShows: the real card code on Android 14: the note goes, the card of the new workout shows | PASS |
| 12 | still works: a waiting set of the open workout | the same: only another start time, never an edit or a past log | J restDone "X7, still works: an edit, a past workout, or a pause of its own workout lets no waiting watch set go", and the cases K1, K7, K9: saved once in its own workout | PASS |

## Neighbours that still work

| Neighbour | Proof | Result |
|---|---|---|
| "Skip", "6 easy · 10 max" and the set line keep their place | T WatchLayoutTest.effortGridSitsUnderTheTitleAndSkipStaysOnTheGlass; P L06 read | PASS |
| Other watch screens | C: only the effort page and the first questions differ | PASS |
| The workout service on the cloud watch | U A-service, B-service on 3 watches (K-restore is INFO, no proof) | PASS |
| A rest from an old phone app | T WatchLinkTest.oldPhoneRestWorks | PASS |
| Each new screen looks for a kept set again after MettleUp was swiped away | Read as text only (J watchContract (f)) | NOT PROVEN on a running watch |

Seen beside the scenarios (small, the rule for the place of the title is older than this plan): with the watch's text one step larger (1.1), the lower edge of "How hard was it?" touches the buttons under it. Pictures K-done-rebuild of U, small and api35. Repaired on 24 Dec 2026 (`LogLayout.effortGridTop`); its test, `effortTitleKeepsClearOfTheButtons`, is green on all 7 watch sizes in wear-build 51643623620 (25 Dec 2026, commit ecffa2706). Its pictures L06 and L68 (text 1.0 and 1.1) were read: 11:13, 132, "20 kg × 15", 6 to 10 with 9.5, Skip; the title stands clear of the buttons, nothing is cut.

## Not proven in the cloud

The real Bluetooth way between watch and phone. 2 minutes on the owner's own watch, with his phone beside it, after the release:
1. In a rest with 10 seconds left, tap "-15". Good: one buzz.
2. Log a set and pick 9.5. Good: the phone shows 9.5 for that set.
3. Log a set, and swipe MettleUp away on the watch while it asks "How hard was it?". Open it again within a minute. Good: the phone has the set one time.

## The landing, 25 Dec 2026

On main with commit c095b8d58. ci 51752900248: green (10,244 phone tests passed, 19 skipped, 0 red). wear-build 51750222977: green (1,312 watch tests and 151 tests of the phone's native part, 0 failures; the checks on 3 cloud watches green). watch-feel 51757874884: large watch 36 PASS and 6 INFO, small watch 35 PASS and 7 INFO, no FAIL; an INFO is no proof. Android phone rounds 51752991829 (default) and 51752994415 (the owner's phone profile): green, with the part uf510 passed on its first try in both. effortTitleKeepsClearOfTheButtons is green on all 7 sizes.

**The tests see the fault (25 Dec 2026, 20:32), after the build and not before it:** ci 51802657344 on branch red/watch-old-faults (0ade21a47, never lands) has the landed code with two fixes of this change taken out (the set kept in the effort question; the end of a rest). Red: 6 cases of SetSenderTest and WatchLinkTest.minusFifteenNearTheEndBuzzesOnce. All other tests of those jobs were green but for the tests of the two other cards that were tried in the same run.
