# Verify: watch-no-set-number (R-1177, row F604)

**Result: 22 scenarios. All WAIT: no cloud run of this change was started yet.** (24 Dec 2026, by the builder. The watch chat starts the runs of tasks 1.3 and 3.3 and writes their ids here; a fresh agent fills in the results.)

Runs: red run (task 1.3), red ON PURPOSE: wear-build 51686080342 on 6d0c8135c, 374 of 1,207 watch tests red, exactly the planned ones (the pictures of WatchLogRenderTest with a named set, FirstSetPathTest, RestTapTest 2, RestTextTest, WatchLayoutTest 2, WatchR674Test, WatchWordPicksTest; the other red ones, HeartReadingTest and SelfDimTest, belong to R-1178). The effort pages stayed green. ci (task 3.3): 51690110048 on cf8f33cbf, green. wear-build 51690106591 on cf8f33cbf: the build job with all watch tests is green, its 3 cloud watches still run. watch-feel: not started.

Short names: **T** = watch unit tests of wear-build, `Class.test`. **P** = pictures of the same run, 7 watch sizes, bright and `-ambient` (dim). **W** = watch-feel, part rest. **N/J** = the phone's tests, not changed here.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | today | The state before; no code | The pictures L01, L07, L09 of wear-build 51519629837 (before the change) | WAITS: next run |
| 2 | N1 a normal set | LogScreens `NextSetScreen`, `LogLayout.nextSetGap` | T WatchLogRenderTest.nextSetScreen, theBoxesKeepTheirPlace; WatchLayoutTest.theSpaceOverTheBoxes; P L01, L68-place-normal | WAITS: next run |
| 3 | N2 a warm-up | `KindLine`, WatchLayout `kindOfSet` | T WatchLogRenderTest.warmUp, WatchLayoutTest.theKindOfASet; P L02 | WAITS: next run |
| 4 | N3 a drop set | `KindLine`, `kindOfSet` | T WatchLogRenderTest.dropSet, WatchLayoutTest.theKindOfASet; P L47 | WAITS: next run |
| 5 | N4 a new exercise | `KindLine`, WatchLog `newExercise` (unchanged) | T WatchLogRenderTest.newExercise, newExerciseWarmUp, newExerciseDropSet; P L10, L48, L69; W K-new-exercise | WAITS: next run |
| 6 | N5 the rest screen | WatchLayout `restNext` | T WatchLayoutTest.theOrangeLineNamesTheNextSetWithItsNumbers, WatchWordPicksTest.theRestScreenSaysWhichSetIsNext, RestTapTest.aScreenReaderHearsTheNextSetOneTime, WatchLogRenderTest.restDropSet; P L07, L50, L70 | WAITS: next run |
| 7 | N6 the next set has no numbers | WatchLayout `restLine` | T WatchLayoutTest.theOrangeLineNamesTheNextSetWithoutNumbers, WatchLogRenderTest.restNextSetWithoutNumbers; P L60 | WAITS: next run |
| 8 | N7 rest over | LogScreens `RestOverScreen` | T WatchLogRenderTest.restOver, restOverNewExercise; P L09, L72 | WAITS: next run |
| 9 | N8 Done with no rest | `SavedChip` in `NextSetScreen`, WatchLog `showSaved` (unchanged) | T WatchLogRenderTest.savedWithNoRest, WatchLogRenderTest.savedThenTheTip, WatchLogTest.savedNeverShowsAfterNotSaved, SetSenderTest.aLateAnswerShowsTheNextSetsNumbers (a late answer after OK), aRefusedSetNeverSaysSaved, aLateAnswerLeavesTheNextQuestionOpen, SetSenderTest (the late second tap, unchanged); P L71 | WAITS: next run |
| 10 | N9 the alert of the watch | RestText `nextLine`, `withoutNumber` | T RestTextTest.nextLine | WAITS: next run |
| 11 | N10 the pictures | Task 4.1 | The 11 pictures of run 51690106591 (`site-pictures/`, 7 for the website; `branding/mettleup/store/wear/`, 4 for the store), read by eye on 25 Dec 2026: no set number in any, nothing cut | PASS |
| 12 | N11 the dim screen | The same functions, `ambient` | T WatchLogRenderTest, each `-ambient` picture; W D-dim-heart of wear-build | WAITS: next run |
| 13 | still works: the phone's card | No phone code changed | J liveCard.test.ts, notifAudit.test.ts, r638DropSet.test.ts | WAITS: next run |
| 14 | still works: the tip | `showsTip` unchanged | T WatchLogTest (the tip), WatchLogRenderTest.dialTip, dialTipNotOnSetTwo, newExerciseTip; P L23, L27, L49 | WAITS: next run |
| 15 | still works: what a grey Done says | The same words over the boxes | T WatchLogRenderTest.emptyBoxesSayWhatIsMissing, aHoldWithNoTimeIsLoggedOnThePhone, adjustWeight, adjustReps; P L43, L44, L03, L04 | WAITS: next run |
| 16 | still works: a long name | `NextSetScreen` | T WatchLogRenderTest.longName, longNameNewExercise, theBoxesKeepTheirPlace; P L05, L22 (with a new exercise the boxes stand 2 to 5 px of 456 lower, as today) | WAITS: next run |
| 17 | still works: a tap on the bottom line | `restLine`, `EndRestArea` (unchanged) | T RestTapTest.aTapOnTheLineEndsTheRestOneTime, WatchLayoutTest.theOrangeLineWaitsThreeSecondsForThePhone; W K-end-rest | WAITS: next run |
| 18 | still works: "Saved" on the rest page | `SavedChip`, height 34 | T WatchLogRenderTest.saved, restSavedChip; P L08, L58 | WAITS: next run |
| 19 | still works: "Rest over" | `RestOverScreen` | T WatchLogRenderTest.restOver; R-end of wear-build | WAITS: next run |
| 20 | still works: no set is left | `statusLine` unchanged | T WatchLogRenderTest.restAllSetsDone, WatchLayoutTest.theOrangeLineSaysEndRestWhenNoSetIsLeft; P L61 | WAITS: next run |
| 21 | still works: the alert | RestAlerts unchanged | T RestTextTest, WatchLinkTest | WAITS: next run |
| 22 | still works: the cloud checks | `d_is` and the alert text in 5 scripts | W K-new-exercise, K-not-saved, K-end-rest; D-rest-end, D-dim-heart, R-tick, R-end of wear-build | WAITS: next run |
