# Verify: watch-first-sets (R-1164, R-1163)

By fresh helpers that did not build it, 24 Dec 2026. Build checked: 053378ab9. Nothing was run for this check; every proof was read.

**Result: 50 scenarios. PASS 48 (14 of them for the rule only), WAITS 2, NOT PROVEN 0, FAIL 0.** No set lost, doubled or saved with wrong numbers was found. No promise is missing from the code.
This is not the final result: F13 and N17 wait for the phone part uf510.

Proofs, with their short names:
- **T** = watch unit tests of wear-build 51430108458 (1,100 tests, 0 failures). `Class.test`.
- **P** = pictures of the same run (`f378run3/screens`), 7 watch sizes.
- **U** = cloud watch checks of wear-build 51394816602 on commit 9f7754a03, the build of this plan alone (`f510run/watch-uat-api34`, `-api34-small`, `-api35-ext15`; 0 FAIL lines on 3 watches). The phone app's workout code (src/tracker), its native part (modules) and their tests are the same in 053378ab9. The watch app has changed since, so U proves this plan's build, not the joined one.
- **N** = phone native unit tests of wear-build 51430108458 (module forge-rest). `N FirstSetPathTest` is the phone's class of that name, `T FirstSetPathTest` the watch's.
- **J** = phone app unit tests of run 51430116050 (`apps/mobile/test`). File, then the case. Some of them read the Kotlin code as text; the row says so.
- **uf510** = the phone part that closes the real phone app and plays the watch. It has not run yet.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| L24 | L24 the item of a set with no numbers | WearWire `watchRow`, WorkoutCard `keep` | N WearWireTest.theWatchGetsTheRowOfASetThatItCanFill (open row sent; known set `open` false; hold with no time: empty), N FirstSetPathTest.theCardOfASetWithNoNumbersGoesToTheWatchWithItsRow (item1: `eW` empty, `eR` -1); J firstSetNative L24 | PASS for the rule; uf510 adds: the item read from the real phone app |
| L25 | still works: an old watch app with a new phone app (L25) | No change on the watch; WearSync `restDone` keeps `if (t.open) return ""` | T FirstSetPathTest.theWatchAppOfTodayLogsAnOpenRow (Done lights up, message1 goes, no "Saved" for the same set). My own comparison: `canLog`, `withLog` and `confirmed` are the same text in v0.81.0, v0.86.0 and 229aa636d, the old code on which the test was first run (51406654018, as tasks.md 3.1 records; I did not open that run). J firstSetPath F1 (saved), firstSetNative N12 (no button) | PASS |
| L26 | still works: an old phone app with a new watch app (L26) | WatchLog `LogMath.canLog`, `onPhone` | T FirstSetPathTest.anOldPhoneAppStaysAsToday (Done not possible, nothing sent, no new line), WatchLogRenderTest.aHoldWithNoTimeIsLoggedOnThePhone; P L43-hold-no-time | PASS |
| L27 | still works: a set with nothing to save is refused (L27) | WearWire `parseDone`; WearActionService answers nack | N WearWireTest.aRowThatCannotBeLoggedIsRefused, aSetWithNoNumbersIsReadOnlyWithTheNumbersOfTheWatch (no `log`, `log` null, an effort alone: refused); T SetSenderTest.notSavedKeepsTheNumbersOfAFirstTimeSet (refused case: "Not saved"); P L11-not-saved | PASS |
| L28 | L28 the workout is sent again while a first-time set shows | WearSync `settingsChanged`, `resendWorkout`; WatchLog `confirmed` | T FirstSetPathTest.aSwitchChangesWhileAFirstTimeSetShows (60 × 8 stay, Done lit, no "Saved" while sending); J firstSetNative L28 (both senders give the row; read as text) | PASS for the rule; uf510 adds: the same item after the real phone app started again. The opened Plus lock is proven only by the text check |
| L29 | L29 a number is missing in the message | OfflinePlan `canSave`, `find`; RestActionReceiver | N OfflinePlanTest.aSetThatNeedsAWeightIsNotTakenWithRepsAlone, N FirstSetPathTest.aSetThatNeedsAWeightIsNotPlacedWithoutIt; J firstSetPath "a Done without a weight" (nothing ticked, the set opens with "weight" missing). Not placed = kept with its note (RestActionReceiver lines 57 to 61, read) | PASS |
| F1 | F1 the first set of a brand-new member | restDoneRun `tick`, liveCard `watchEntry` | J firstSetPath "F1, tap1" (60 kg, 8, effort 8, rest from the time of Done, set 2 shows 60 and 8, not ticked); T FirstSetPathTest.thePathToItsEnd; N aDoneWithTheAppOpenGoesToTheApp; U K-first-set (crown to 60 and 8, one send, 3 watches) | PASS. A real watch and phone together: see "Not proven in the cloud" |
| F2 | F2 Done before the numbers are set | WatchLog `LogMath.missing`, `canLog` | T WatchLogRenderTest.emptyBoxesSayWhatIsMissing (exact words, no tap), FirstSetPathTest.thePathToItsEnd (a tap sends nothing); P L44 empty, no-weight: grey Done; U K-first-set-1-empty | PASS |
| F3 | F3 a new exercise for a returning member | livePlan, liveCard | J firstSetPath F3 (`knownThenNew`: 70 × 10, then empty boxes, app open and closed); T aKnownExerciseThenANewOne; N theOtherUserStatesGoTheirWay. The 500 workouts are given as the numbers they lead to, not as a full history | PASS |
| F4 | F4 a warm-up with no numbers | livePlan `fromAbove`; WatchLog effort rule | J firstSetPath F4 (20 kg × 10 saved, effort none, next set empty), offlineTick "a warm-up gives its numbers to no working set"; T aWarmUpWithNoNumbers (no question) | PASS |
| F5 | F5 reps only, added weight and assisted sets | WatchLog `canLog` (`wNeed`), restDone `watchPatch` | J firstSetPath F5 (reps only, added weight, assisted: saved with no weight); T aSetWithOnlyReps, anAddedWeightThatStaysEmpty; N OfflinePlanTest.addedWeightLeftEmptyStaysEmpty; P L45 reps-only, added-weight: Done lit | PASS |
| F6 | F6 a member who uses pounds | restDone `watchPatch`, units | J firstSetPath F6 (61.235 kg kept, "135 lb × 5" shown on the card and in the boxes); T aMemberWhoUsesPounds (the message says lb) | PASS |
| F7 | F7 a timed or distance set with no numbers | WatchLog `onPhone`, LogScreens `need` line | T WatchLogRenderTest.aHoldWithNoTimeIsLoggedOnThePhone (exact words, no tap; with a time one tap), aHoldWithItsOwnTime; J firstSetPath F7 (60 s saved); P L43-hold-no-time, L43-hold-with-time | PASS |
| F8 | F8 a superset or a drop set of a new exercise | livePlan; `fillForSet` for a drop set | App closed: J offlineTick "a superset of two new exercises" (A1 B1 A2 B2, rest only at the end of a round), "a drop set takes no numbers from above" (no rest before it); N inASupersetTheNumbersComeFromTheSameExercise. App open: J r638DropSet, watchNextExercise (superset), auditC1LiveWorkout C1-7 (after 100 kg the drop has no weight) | PASS. No device run logs a superset or a drop set of a new exercise; uf510 does not either |
| F9 | F9 "Not saved" keeps his numbers | WatchLog `LogFlow.notSaved` (`sentSet`), `confirmed` | T SetSenderTest.notSavedKeepsTheNumbersOfAFirstTimeSet (no answer and refused: 60 × 8 back, a second Done sends them), aLateAnswerShowsTheNextSetsNumbers (62.5 × 6 of set 2, before and after OK) | PASS |
| F10 | F10 two first sets with the phone app closed | OfflineTick `enqueue`, restDoneRun queue | J firstSetPath F10 (60 × 8 and 62.5 × 8, own times, set 3 open, no rest) and queueAll (a second read changes nothing); N eachDoneIsKeptAndNamesTheNextSetWithTheNumbersOfTheSetAbove | PASS for the rule; uf510 adds: the real closed app, opened again with its sets ticked |
| F11 | F11 what shows next with the phone app closed | OfflinePlan `nextRow`, `words` | N OfflinePlanTest.theNextSetTakesTheNumbersOfTheSetAbove ("Set 2 of 3 · 60 kg × 8"), N FirstSetPathTest (item2 to item5); T thePathToItsEnd ("Next: set 2 of 3, 60 kg × 8", then Push-up with empty boxes, then "All sets done") | PASS for the rule; uf510 adds: the item and the card of the real closed app |
| F12 | F12 the phone cannot name the next set | OfflineTick `run`, OfflinePlan `find`, `PLAN_MAX_MS`; RestCard `postNote` | N OfflinePlanTest.aDoneForAnotherWorkoutOrRowIsNeverPlaced (the last row of a list, so the 40th set and an old list, is not placed); J offlineTick (never more than 40), firstSetNative F12 (3 hours; note 10 minutes); T SetSenderTest.elevenSecondsAwayWithTheSameRowIsNotSaved, notSavedKeepsTheNumbersOfAFirstTimeSet; T anOldPhoneAppStaysAsToday (grey after an update); K1 saves it | PASS for the rule; uf510 adds: a card older than 3 hours on the phone's own clock, and the note on the screen |
| F13 | F13 a set more than an hour after the one before | OfflineTick `run` (`keptWithin(PLAN_MAX_MS)`) | The limit is 3 hours (J firstSetNative F12) and `run` uses it (read). No test logs a set 2 hours later: `run` needs the phone's store | WAITS: phone part uf510 (its clock goes 62 minutes on) |
| F14 | F14 two Dones for a set that the phone cannot place | OfflinePlan `place`, `fixLog`, `FIX_MS`; RestCard `keepPending` | N OfflinePlanTest.aSecondDoneSoonAfterCorrectsTheOneThatWaits (65 × 5, first time), theFirstCompleteDoneStays (90 s, 70 kg: 65 × 6 stays); T SetSenderTest.aSecondDoneWithNoAnswerKeepsItsOwnNumbers (70 × 5 back, Done lit); P L11 "Not saved / Log this set on your phone"; J firstSetNative F14, F9/F13 (that one is written, note 10 minutes) | PASS for the rule; uf510 adds: the note naming set 4 and the numbers that the app saves |
| F15 | F15 a set that he unticked on the phone | OfflinePlan `forgetTaken`, ForgeRestModule | N OfflinePlanTest.aTakenSetThatTheNewPlanNamesMayBeLoggedAgain; J firstSetNative F15 (both posts call it, after the card gave its lock back). An open set takes the watch's numbers: J watchLogging "saves the numbers chosen on the watch" | PASS for the rule. uf510 does not log an unticked set again, so no run on a device shows it |
| F16 | F16 a corrected number while the phone app is closed | OfflinePlan `corrected`, `fixLog`; OfflineTick `Queued.FIXED`; WearSync `sendNextAgain` | N OfflinePlanTest.aSecondDoneCorrectsTheSetThatWaits (one set, 62.5 × 8, first time; next set 62.5 × 8), aSecondDoneCorrectsForFortyFiveSeconds, newNumbersKeepTheTimeOfTheFirstDone (effort stays); J firstSetNative F16 (no second rest, sent again); T SetSenderTest.aCorrectedNumberIsSaved ("Saved") | PASS for the rule; uf510 adds: the correction in the real closed app |
| F17 | still works: a Done for a ticked set changes nothing (F17) | restDone `decideRestDone` (`already`) | J firstSetPath F17 (nothing changes, no second rest, item2 still 60 × 8), restDone L2; T thePathToItsEnd ("Saved" and "Next: set 2 of 3, 60 kg × 8" on item2) | PASS |
| F18 | F18 a Done without a needed number does not hold the place | OfflinePlan `place`, `entryOf` | N OfflinePlanTest.aDoneThatCouldNotBeSavedGivesWayToACompleteOne (3 minutes later, with its own time), theFirstCompleteDoneStays (one without numbers never takes the place), theBoxesOfASetComeFromTheCardAndElseFromThePlan | PASS |
| K1 | K1 the phone app opens 20 minutes after the watch set | restDone `decideRestDone` (`late`), restDoneRun `tick` | J restDone K1, 2 cases (82.5 × 7, effort 8, time of Done, no rest, no note, next set open; a second copy changes nothing; exactly 3 hours counts) | PASS for the rule; uf510 adds: a set read 10 minutes late by the real app |
| K2 | K2 another workout is open now | the same | J restDone K2 (another workout, an edit, a past workout, a removed set: nothing saved, nothing shown) | PASS |
| K3 | K3 the set was ticked in the meantime | the same | J restDone K3 and "K2, K3" (80 × 8 and no effort stay, nothing shown) | PASS |
| K4 | K4 the set is older than 3 hours | restDone `LATE_MAX_AGE_MS` | J restDone K4 (3 hours and 1 ms: `ignore`), R-764 (older than 3 hours stays silent) | PASS |
| K5 | K5 a number is missing in a late watch set | restDone `decideRestDone` (`open`, `missing`) | J restDone K5, 2 cases (opens with "weight" missing, not ticked, no weight taken from the set above) | PASS |
| K6 | still works: a late Done that carries no numbers opens its set (K6) | restDone (`late` step), `LATE_DONE_TEXT` | J restDone R-764, 3 cases (exact sentence, not ticked, shown when the app comes to the front) | PASS |
| K7 | still works: a late watch set leaves the app's own pause alone (K7) | restDoneRun `tick` | J restDone K7, 2 cases (pause keeps its start and `pausedAuto`; a set from after its start ends it); r919PausedWords B4 | PASS. "Count it" follows from the kept pause; no picture |
| K8 | K8 a timed set is read late | restDone (`values` of the watch) | J restDone K8 (65 s, not 60, time of Done, nothing shown; the same with the Target back) | PASS |
| K9 | K9 the workout is not read back yet | restDoneRun guard, RestCard `peekPending` | J restDone K9, 3 cases, and "K10: a watch set still waits when a second workout is open" (let go, nothing saved or opened); firstSetNative K9 (looking clears nothing) | PASS |
| K10 | still works: the workout is finished on the phone while a watch Done is on its way (K10) | restDoneRun `handle` | J restDone K10 (exact words of the note once; the second workout opens, shows and saves nothing) | PASS |
| T1 | T1 a bright rest of 60 seconds | SelfDim `restWait`, MainActivity rest loop | T RestTickTest.aRestOfOneMinuteShowsEachSecondOnce (at most 63 wakes, none skipped, 84 cases), theScreenUsesTheseWaits. Note: U T-draws counted 21 pictures in 10 s, so about two a second and not "about one a second" as its line says; it counts every redraw, not only the clock's | PASS for the clock's wakes |
| T2 | T2 the rest is made longer in the middle | the same | T RestTickTest.aLongerRestKeepsTheDigitsMoving (+15, an end not in step, -15; no digit for 2 s) | PASS |
| T3 | T3 the count-up after a rest | SelfDim `toNextCountUpSecond` | T RestTickTest.theCountUpDrawsOnceASecond (30 or 31 wakes in 30 s; the next set at most 5.02 s after the end) | PASS |
| T4 | still works: the dim rest counts down (T4) | MainActivity dim loop, SelfDim `restWait` | U R-tick (0:31, then 0:29 after 2 s; pictures seen), R-end and N-wakelock, Always-on on; D-timeout, D-rest-end, Always-on off (3 watches). T RestTickTest covers the wait for Always-on off. The lines that wait and buzz are the same in 053378ab9 (compared) | PASS. With Always-on off the moving digits are proven by the rule and one picture (0:06), not by two pictures |
| T5 | still works: the end buzz comes on time without exact alarms (T5) | MainActivity (`onAlarm` at end + 300 ms), RestOnTime | T RestTickTest.theWaitsAtTheirEdges (300 ms at the end, 1 ms at 299), aRestOfOneMinuteShowsEachSecondOnce, theScreenUsesTheseWaits; RestOnTimeTest.noExactAlarmsDuringAWorkoutTheServiceTimesTheRest; WatchLinkTest.theSameEndedRestTwiceBuzzesOnce | PASS for the rule. No watch run had exact alarms off, and uf510 does not touch it |
| T6 | still works: the effort ring moves smoothly (T6) | MainActivity effort loop (100 ms), WatchLog `effortLeft` | T WatchLogTest.effortRingEmptiesInFourSeconds, RestTickTest.theScreenUsesTheseWaits (the question keeps 100 ms, also in a rest or "Rest over"; read as text); P L06-effort; U K-first-set-3-question | PASS for the rule. Smoothness itself was not measured |
| N10 | still works: the phone's live workout card has no button (N10) | WorkoutCard `show` (adds no button), liveCard | J liveCard "nothing to save" ("Set 1 of 1 · add reps in the app"); WorkoutCard.kt has no `addAction` (read) | PASS for the rule; uf510 adds: the real card with the app closed; part h3 (app open) did not run on this build, task 4.3 |
| N11 | still works: a normal set with the phone app closed (N11) | OfflinePlan `find`, livePlan | N FirstSetPathTest.aSetWithNumbersGoesItsWayAsBefore, theOtherUserStatesGoTheirWay (`knownThenNew`); J offlineTick "saves each tick once, in order", watchLogging "a tick queued with the app closed" | PASS |
| N12 | still works: "Complete set" on the watch's running rest card (N12) | WearSync `restDone`; watch RestAlerts | J firstSetNative N12 (no row for an open set); RestAlerts.kt line 236 adds "Complete set" only with a row, and the "Rest over" card adds no button (read); the files are not changed by the joined build | PASS for the rule, by text and code. No picture of the card |
| N13 | still works: a closed-app set ends a pause of the workout clock (N13) | OfflineTick `run`, `nextIdle` | N WorkoutClockTest "B1" and "a tick with the app closed resumes..." (20 minutes trained stay, the clock runs from the moment of the set) | PASS for the rule. Phone part u731 adds the card; it did not run on this build, task 4.3 |
| N14 | still works: the locked watch (N14) | WearSync `workout` (lock first), WearWire `lockedItem` | N WearWireTest.theLockedItemSaysItIsLocked (no row, no boxes); T WatchLockTest, 7 cases (lock screen first, no workout, no notice) | PASS |
| N15 | still works: no rest before a drop set (N15) | livePlan `rest`; `afterSetCompleted` | J r638DropSet (app open: no rest, the card and the watch name the drop), offlineTick "a drop set ... has no rest before it" (rest 0, the drop is next) | PASS |
| N16 | still works: the line that says which number is missing (N16) | `LogMath.missing` | T WatchLogRenderTest.emptyBoxesSayWhatIsMissing; P L44-first-time-no-weight | PASS |
| N17 | still works: the rest card on the phone after a set with the phone app closed (N17) | OfflineTick `run`, RestCard `show` | J offlineTick (rest from the time of Done, next set named; read as text); N WearWireTest.theClosedAppRestStartsAtTheDoneTimeByTheSameRuleAsTheApp | WAITS: phone part uf510. It reads the rest card and the next set, but not "rings once at the end": that stays NOT PROVEN also after uf510 |
| N18 | still works: the next exercise shown on the watch (N18) | liveCard, WearWire `watchTitle` | J watchNextExercise (the last set of A names B, set 1; superset; removed; reordered), watchNextSet; N WearWireTest.theWatchGetsTheExerciseOfTheNextSet; T thePathToItsEnd (Push-up after Bench Press) | PASS |
| N19 | still works: "Rest over" stays until the set is done (N19) | WatchState (only the set key counts) | T FirstSetPathTest.typedNumbersKeepRestOver, WatchLogTest.screensFollowTheFlow (5 s) | PASS |

## Neighbours that still work

The rows of the impact map in design.md.

| Touched part | Neighbour | Row | State |
|---|---|---|---|
| livePlan | A normal set with the phone app closed | N11 | PASS |
| livePlan | No rest before a drop set | N15 | PASS |
| livePlan | The next exercise shown on the watch | N18 | PASS |
| WorkoutCard.keep | The live workout card without a button | N10 | PASS for the rule; h3 and uf510 open |
| WearWire.parseDone | A set with nothing to save is refused | L27 | PASS |
| `done` in the workout item | An old watch app | L25 | PASS |
| `done` in the workout item | "Complete set" on the running rest card | N12 | PASS for the rule |
| WearSync.workout | The locked watch | N14 | PASS |
| Next set screen | An old phone app | L26 | PASS |
| Next set screen | The line that says which number is missing | N16 | PASS |
| `done` in the workout item | "Rest over" waits for its set | N19 | PASS |
| OfflineTick | The rest card on the phone, app closed | N17 | WAITS: uf510 |
| OfflineTick | The workout clock after a pause | N13 | PASS for the rule; u731 open |
| decideRestDone | A late Done that carries no numbers | K6 | PASS |
| decideRestDone | A second Done for a ticked set | F17 | PASS |
| restDoneRun `handle` | Finish while a watch Done is on its way | K10 | PASS |
| restDoneRun `tick` | The app's own pause after an idle hour | K7 | PASS |
| MainActivity rest loop | The dim rest countdown | T4 | PASS |
| MainActivity rest loop | The end buzz without exact alarms | T5 | PASS for the rule |
| MainActivity rest loop | The effort ring | T6 | PASS for the rule |
| Shared code on iPhone | None: nothing there reads the plan or a watch Done | - | Nothing to prove |

## Not proven in the cloud

1. A real watch and a real phone together. The cloud watch has no phone; there each side is tested with the same file of messages (`first-set-path.json`). The times "2 seconds or less" and "3 seconds or less" of design.md are not measured.
2. The real phone app closed: waits for uf510 (F13, N17; it also adds to L24, L28, F10, F11, F12, F14, F16, K1, N10).
3. No part covers these on a device, also not uf510: the ring at the end of a rest that started with the app closed (N17), a set logged again after an untick (F15), the opened Plus lock (L28), a superset or a drop set of a new exercise (F8), the end buzz with exact alarms off (T5).
4. Phone parts h, h3 and u731 for the neighbours have not run on this build (task 4.3).
5. Battery: not measured at all.

## The owner's 2-minute check (after the release, with his watch)

1. On the phone, start a blank workout and add an exercise that you never did. Look at the watch: the boxes are empty.
2. Turn the crown to a weight and to some reps. Done lights up. Tap it. The phone ticks set 1 with these numbers, and the watch shows set 2 with the same numbers.
3. Swipe MettleUp away on the phone. Log set 2 on the watch. Open MettleUp on the phone: set 2 is ticked.
