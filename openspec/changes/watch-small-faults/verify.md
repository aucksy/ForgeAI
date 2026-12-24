# Verify: watch-small-faults (R-1170)

By a fresh helper that did not build it, 24 Dec 2026. Code read: e36e17283. Nothing was run for this check. The cloud runs of this tip are not finished, so "WAITS" names the run and the line or picture that decides the row.

**Result now: 12 scenarios. PASS 0, WAITS 10, NOT PROVEN 2 (one part each), FAIL 0.** In the code no set is lost, doubled or saved with wrong numbers, outside the known limits in design.md.

Proofs, with their short names:
- **T** = watch unit tests, job `build` of **[WEAR RUN]**. `Class.test`. SetSenderTest runs the real sender, sync, state and storage with a pretend phone (FakePhone).
- **P** = pictures of the same run, all watch sizes, bright and `-ambient` (dim).
- **W** = the three cloud watches of **[WEAR RUN]** (`watch_keep_screen_uat.sh`, `watch_dim_aod_off_uat.sh`): the real app, no phone beside it. INFO is no proof.
- **V** = the phone's tests in **[CI RUN]** (`restDone.test.ts`, `watchContract.test.ts`).
- **Red** = the tests on the old code (tasks 1.1 and 1.2): **[RED RUN ids]**. Expected red: K-done-killed; T1 (the list), `minusFifteenNearTheEndBuzzesOnce`, "X7: a new workout starts ...".

Files: `WatchLog.kt`, `LogScreens.kt`, `WatchState.kt`, `RestText.kt`, `SetSender.kt`, `WatchSync.kt`, `MainActivity.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear; the phone: `restDoneRun.ts`.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | X1 he picks 9.5 | WatchLog `LogMath.RPE`; `SetSender.send`; phone: `WearWire.watchLog`, restDone.ts (both take 1 to 10, no rounding) | V watchContract (g): the watch's list is `RPE_CHOICES`, and a list without 9.5 is found; T SetSenderTest.nineAndAHalfIsSavedOnThePhone: one message, 9.5, kg and lb | NOT PROVEN for one part: that the real phone code saves 9.5, app open or closed. FakePhone is not that code, and the phone's own tests of a watch set use whole efforts (8, 9, 10). By reading it is right. The rest WAITS: [CI RUN] (g) and [WEAR RUN] this test |
| 2 | X2 the page on each watch | LogScreens `LogLayout.effortPill`, `EffortScreen` (`if (ambient) Modifier`), MainActivity `dispatchTouchEvent` | T WatchLayoutTest.theEffortGrid: 4 and 5 buttons, the first line at its old places, gaps 6 and 8, 6 px or more to the ring on 7 sizes; P L06-effort bright and dim. The tap: by code no button takes one in the dim look; W D-tap-safe shows the eaten first touch on the rest page | WAITS: [WEAR RUN] theEffortGrid, picture L06 (384, 466 and 480 px, bright and dim, read), D-tap-safe |
| 3 | X8 a timed or distance set | WatchLog `LogFlow.done` | T WatchLogTest.effortIsNotAskedForATimedSetBecauseItCannotTravel; negative: reps only and weight only still ask | WAITS: [WEAR RUN] this test |
| 4 | still works: the effort question | `LogFlow.done`, MainActivity (4 s), `EffortScreen` (Skip) | T WatchLogTest.effortAskedOnlyWhenTrackedAndNotForWarmUps (switch off, warm-up), effortRingEmptiesInFourSeconds, SetSenderTest.aWarmUpGoesAtOnce, RestTapTest.theEffortScreenKeepsItsSkip; W K-done-rebuild: untouched, the set goes one time, 4.3 s or more after the item | WAITS: [WEAR RUN] these tests, K-done-rebuild, pictures L06, L43, L44 |
| 5 | X3 minus 15 near the end | `RestText.sameEnd`, `WatchState.onRest`, `restOver` (`overStart`) | T WatchLinkTest.minusFifteenNearTheEndBuzzesOnce: the phone's end 0.8 s later, 0.3 s before and 7 s later, then "ended": one buzz, no countdown, "Rest over" and its card stay. Bright or dim is the same saved state | WAITS: [RED RUN ids], then [WEAR RUN] this test |
| 6 | X4 plus 15 right after the end | the same; `clearOver` | T WatchLinkTest.plusFifteenOrTheNextRestRunsAfterTheEnd: the same start 8 s and 15 s later, and a new start: the rest runs and buzzes | WAITS: [WEAR RUN] this test |
| 7 | still works: the rest buttons | `WatchState.shiftRest`, `skipRest` | T WatchLinkTest.minusFifteenPlusFifteenAndSkip, theRestButtonsWithNoRestChangeNothing, oldPhoneRestWorks; RestTapTest.aTapOnTheLineEndsTheRestOneTime. Phone away: by code the watch changes its own rest first and needs no answer | WAITS: [WEAR RUN] these tests; [FEEL RUN rest] K-end-rest |
| 8 | X5 the app is ended during the question | `HeldStore`, `SetSender.doneTapped` (keep), `resume`, MainActivity `resumeHeld` | T SetSenderTest.theAppIsEndedDuringTheQuestion (kg, lb, a box that is empty on the phone; one message, no effort, the rest from Done), theAppIsEndedAndThePhoneIsAway ("Not saved", his numbers, kept until OK), aFailureKeepsTheSet; W K-done-killed: the app is really ended in the question, and the set goes one time | WAITS: [RED RUN ids] K-done-killed FAIL on the old app; [WEAR RUN] these tests, K-done-killed PASS on 3 watches and its picture |
| 9 | X6 nothing is sent twice or in the wrong workout | `HeldStore.read` (10 minutes), `LogFlow.sameWorkout`, `stillAsked`; `resumeHeld` after `WatchSync.refresh` | All negative cases: T SetSenderTest.nothingGoesTooLateOrIntoAnotherWorkout, nothingGoesTwice, aKeptSetIsLetGoWhenThePhoneWentOn (no "Saved"), aKeptSetNeverTouchesANewerRest, aLateAnswerLeavesTheNextSetKept, aClockThatWentBackALittleLosesNothing, whatTheStorageKeeps; V watchContract (f): the set goes only after the phone's items were read, or after 2 seconds | WAITS: [WEAR RUN] these tests; [CI RUN] (f) |
| 10 | still works: the screen closes or is built again during the question | `SetSender.onStop`, `keptLogUi` | T SetSenderTest.theKeptSetSurvivesARebuild, theScreenIsClosedDuringTheQuestion, theScreenIsClosedWithNoQuestion, theWatchStaysAwakeUntilTheSetIsSent; W K-done-home, K-done-rebuild | WAITS: [WEAR RUN] these tests, K-done-home, K-done-rebuild |
| 11 | X7 a new workout after a set that came too late | restDoneRun.ts `letOldGo`, `offStore`; native `RestCard.takePending` | V restDone.test.ts "X7: a new workout starts while a watch set of an older one waits": the set is let go at once, nothing opens, no set is ticked | NOT PROVEN for one part: that the note leaves the shade and the new workout's card shows. The test has a pretend phone part; `takePending` cancels the note and calls `WorkoutCard.restore` (read, old code, no test of it). The rest WAITS: [RED RUN ids], then [CI RUN] this test |
| 12 | still works: a waiting set of the open workout | the same: only another start time, never an edit or a past log | V restDone.test.ts "X7, still works: an edit, a past workout, or a pause of its own workout ...", and the cases K1 to K10 | WAITS: [CI RUN] these cases |

## Neighbours that still work

| Neighbour | Proof | Result |
|---|---|---|
| "Skip", "6 easy · 10 max" and the set line keep their place | T WatchLayoutTest.effortGridSitsUnderTheTitleAndSkipStaysOnTheGlass; P L06 before and after | WAITS: [WEAR RUN] |
| Checks A-service and K-restore read the service in a new way | The words "fg" and "bg" did not change | WAITS: [WEAR RUN] A-service, B-service, K-restore |
| A rest from an old phone app | T WatchLinkTest.oldPhoneRestWorks | WAITS: [WEAR RUN] |
| Each new screen looks for a kept set again after MettleUp was swiped away | Read as text only (watchContract (f)). No test and no cloud check swipes the app away and opens it with the process alive | NOT PROVEN on a running watch |

## Smallest tests for what is not proven
1. X1: one case in `restDone.test.ts`, a watch set with `"rpe":9.5`, app open and as a queued tick: the row has 9.5. One line in `WearWireTest`: 9.5 comes out of `watchLog` as 9.5.
2. X7: one Robolectric test in `modules/forge-rest`: a note is up, `takePending` runs, the note is gone and `restUp` is false.

## What the cloud cannot test
The real Bluetooth way between watch and phone. 1 minute on the owner's own watch, after the release (design.md):
1. In a rest with 10 seconds left, tap "-15". Good: one buzz.
2. Log a set and pick 9.5. Good: the phone shows 9.5 for that set.
