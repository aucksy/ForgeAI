# Verify: watch-and-phone-agree

**62 PASS, 0 WAITS, 5 NOT PROVEN, 0 FAIL** (67 scenarios; N3 closed on 25 Dec 2026). Tested code: commit 8c60fade3. Written 23 Dec 2026, 22:10 IST by a fresh reader; D4, D8, P2 and N6 filled in on 23 Dec 2026, 23:52 IST.
Nothing was run for this file. Runs: 51363116098 (watch build, unit tests, 3 cloud watches: small and large round with Android 14,
large round with Android 15) and 51363127736 (app tests), both green on 8c60fade3. In the UAT of each watch: 50 PASS, 0 FAIL, 19 INFO.

How to read "NOT PROVEN": some words of the scenario were not tested. In 5 rows only a real watch can prove them (L6, R1, R3, D12, P1);
D4, D8, P2 and N6 got their tests on 23 Dec 2026, 22:20 IST (commit ed9a2ce9a, branch lab/watch-first-sets); these are green in
wear-build 51394816602 (3 cloud watches) and ci 51394825169. N4 is proven by the phone run of the night landing (51478889937, 24 Dec 2026). N3 is proven by uf510: 51643897037 and 51643971601 (25 Dec 2026, commit ecffa2706).

Pictures: all 2,186 drawn watch screens of the old run 49168349819 are byte for byte the same in run 51363116098 (compared by the
Watch Apps chat, 23 Dec 2026, 22:05 IST); 56 new ones came (L43 effort-kept-set, L44 effort-phone-reps).

## What had to be decided or done (all four done in ed9a2ce9a, 23 Dec 2026)

1. **FAIL, D4.** The scenario says that the "Exercise done" screen names Bench Press with 4 sets. The app shows "Next exercise" and the next
   name; he had the "4 sets done" line removed on 5 Nov 2026 (R-368). The app is right and the scenario is old. The end of D4 needs new words, for
   example: the "Next exercise" screen names Squat. The test must then check what is drawn.
2. **P2.** Move the count of two checks out of MainActivity into a small function with a test.
3. **D8.** One cloud check: rebuild the screen (for example a change of the watch's language) while the question is open; the set goes once.
4. **N6.** One test: a backup with both switches off is restored, and both values are off and are sent.

## Spec watch-phone-link

| Scenario | Built where | Proof | Result |
|---|---|---|---|
| L0 an Apple Watch app is planned | Paper: docs/ios/PARITY.yaml, row `watch-app` | 51363127736 job check (green); the row points to openspec/specs/watch-phone-link (read) | **PASS** |
| L1 a set logged on the watch is saved by the phone | SetSender.send, LogMath.withLog (watch); restDone.ts decideRestDone (phone) | 51363116098 SetSenderTest: `aNormalSetWithAnEffortAnswer`; 51363116098 WatchLogTest: `doneAddsTheNumbersShownToTheRow`; 51363127736 restDone.test.ts: "L1: a watch clock 15 minutes ahead does not lose the set" | **PASS** |
| L2 the phone gets a set that is already ticked | restDone.ts decideRestDone (answer "already") | 51363127736 restDone.test.ts: "L2, D3: a watch Done for a ticked set saves no numbers and no effort", "review fix: a second Done for a set already ticked says nothing and opens nothing" | **PASS** |
| L20 the workout item | WearSync.workout, workoutLocked, settings, flush | 51363127736 watchContract.test.ts: "by each function that the list names", "the parts are put together: ..." (reads the Kotlin as text) | **PASS** |
| L21 the rest item | WearSync.rest, restGone, flush | 51363127736 watchContract.test.ts: "by each function that the list names" (reads the Kotlin as text) | **PASS** |
| L22 the messages | WatchActions, SetSender (watch); WearSync.askToOpen, WearActionService (phone) | 51363127736 watchContract.test.ts: "both sides use each path of the list, and no other", "Done carries the row of the phone, and "log" with the numbers of the watch"; 51363127736 watchOpen.test.ts: "never when the switch is off" | **PASS** |
| L3 a key is added without the list | test/fixtures/watch-link-contract.json | 51363127736 watchContract.test.ts: "finds a new key in each way that the code can write one, and names it", "finds a new key and another type on the watch" | **PASS** |
| still works: an old watch app with a new phone app (L4) | WearSync (keys only added), WearLink.next | 51363127736 watchContract.test.ts: "still works: an old watch app with a new phone app (L4, L20, L21): ..."; 51363116098 WearLinkTest: `aRestartKeepsTheIdAndTheNumberStillRises`. The old 0.81.0 watch app itself did not run: its behaviour follows from the same keys | **PASS** |
| still works: an old phone app with a new watch app (L5) | WatchLink.accept, WorkoutStarted.Rule.onItem / onMessage, WatchState.onRest | 51363116098 WatchLinkTest: `oldPhoneMessageThenItemOpensOnce`, `oldPhoneItemThenMessageOpensOnce`, `oldPhoneRestWorks`, `oldPhoneSwitchHoldsForARestTheWatchStarted` | **PASS** |
| L6 a switch changes during a workout | WearSync.settingsChanged; WatchState.onWorkout; workoutPresence.ts | 51363116098 WatchLinkTest: `theOpenSwitchTurnedOnDuringAWorkoutOpensNothing`, `theDndSwitchChangesDuringARest`; 51363127736 phase2RestPresence.test.ts: "L6: a change of each switch is sent once, and only that switch". Proven: sent once, kept, opens nothing. Not measured: "2 seconds or less" | **NOT PROVEN (needs a real watch, point 1)** |
| L7 the phone app starts cold with a switch set | workoutPresence.ts (waits for the saved choices); WearSync.settings (`contains`) | 51363127736 phase2RestPresence.test.ts: "L7: before the saved choices are read nothing is sent, so "on" never goes out for a saved "off"", "stopped before the saved choices are read: nothing is sent later" | **PASS** |
| L8 the watch is out of reach when a switch changes | WatchState.onWorkout (null = keep) | 51363116098 WatchLinkTest: `theWatchKeepsItsValuesUntilTheNextItem` | **PASS** |
| L9 the clocks of phone and watch differ by 15 minutes | WorkoutStarted.Rule.onItem, onMessage | 51363116098 WatchLinkTest: `clocksFifteenMinutesApartOpenOnce`; 51363116098 WatchLinkRuleTest: `anItemOpensEachWorkoutOnce` | **PASS** |
| L10 the phone clock moves back and the phone app restarts | WearLink.Counter.next, WearWire.nextSeq; WatchLink.accept | 51363116098 WearLinkTest: `aRestartKeepsTheIdAndTheNumberStillRises`; 51363116098 WearWireTest: `theCounterOnlyRisesWhateverTheClockDoes`; 51363116098 WatchLinkTest: `thePhoneClockGoesBackAndTheWatchFollows` | **PASS** |
| L11 the phone app is installed again after the clock moved back | WearLink (no-backup folder); WatchLink.accept | 51363116098 WatchLinkTest: `thePhoneAppIsInstalledAgainAfterItsClockWentBack`; 51363127736 watchContract.test.ts: "the counter lives in the folder that no backup copies (L10 to L12, L23)" | **PASS** |
| L12 the same item comes twice | WatchLink.accept; WatchState.onRest, onWorkout | 51363116098 WatchLinkTest: `theSameEndedRestTwiceBuzzesOnce`, `theSameWorkoutItemTwiceChangesNothing`, `theSameRestTwiceGivesOneCountdown` | **PASS** |
| L13 a stored item from the old install is read again | WatchLink.accept (fresh = false) | 51363116098 WatchLinkTest: `aStoredItemOfTheOldInstallIsDropped` | **PASS** |
| L23 the watch moves to a new phone | WatchLink.accept | 51363116098 WatchLinkTest: `theWatchMovesToANewPhone` (a second fake phone, not a real move) | **PASS** |
| L14 the watch app is installed in the middle of a workout | WatchSync.refresh; WatchLink.accept (no saved link) | 51363116098 WatchLinkTest: `aNewWatchAppReadsTheStoredItems` | **PASS** |
| L15 an older watch app without a working capability | WearWire.watchMode, openAlso; WearSync.probeWatch, openWatch | 51363116098 WearWireTest: `aWatchFoundByItsVersionOrLogItemHasTheApp`, `onlyConnectedWatchesNotYetAskedAreAskedToOpen`. That a real old watch leaves these items: point 4 below | **PASS** |
| L16 a connected watch without our app | WearWire.watchMode ("plain"), openAlso | 51363116098 WearWireTest: `aConnectedWatchWithNoSignalIsPlain`, `onlyConnectedWatchesNotYetAskedAreAskedToOpen` | **PASS** |
| L17 a watch that is not connected | WearWire.openAlso, openStill | 51363116098 WearWireTest: `aWatchThatIsNotConnectedDoesNotCount`, `onlyConnectedWatchesNotYetAskedAreAskedToOpen`, `theSecondRoundAsksOnlyWhileThatWorkoutIsOpen` | **PASS** |
| L18 the question gets no answer | WearWire.watchMode (null); WearSync.probeWatch | 51363116098 WearWireTest: `noAnswerKeepsTheLastOne` | **PASS** |
| still works: the locked watch (L19) | WearSync.workoutLocked, openWatch (`lock(ctx) != null`); WatchState.onWorkout | 51363116098 WatchLinkTest: `lockedItemWithNewKeysOpensNothing`; 51363116098 WatchLockTest (7 green) | **PASS** |

## Spec watch-workout

| Scenario | Built where | Proof | Result |
|---|---|---|---|
| D1 a normal set with an effort answer | SetSender.doneTapped, send | 51363116098 SetSenderTest: `aNormalSetWithAnEffortAnswer`; 51363116098 WatchLogTest: `sentThenConfirmedShowsSavedForTwoSeconds`; rendered picture large-L08-saved.png | **PASS** |
| D2 the same set is ticked on the phone during the effort question | SetSender.send; LogFlow.hold, startsOwnRest, confirmed | 51363116098 SetSenderTest: `theSetTickedOnThePhoneDuringTheQuestionIsTheOneThatIsSent`, `aRestFromThePhoneAfterDoneIsKept`; 51363127736 restDone.test.ts: "L2, D3: ..."; rendered picture small-L43-effort-kept-set.png (60 kg × 8 stays while the phone names 62.5 kg × 6) | **PASS** |
| D3 the effort answer when the phone was first | restDone.ts decideRestDone | 51363127736 restDone.test.ts: "L2, D3: a watch Done for a ticked set saves no numbers and no effort"; 51363116098 SetSenderTest: `theEffortAnswerIsIgnoredByAPhoneThatTickedTheSet` | **PASS** |
| D4 the last set of an exercise is ticked on the phone during the effort question | SetSender.send, LogFlow.sent; LogScreens.kt ExerciseDoneScreen | 51363116098 SetSenderTest: `theLastSetTickedOnThePhone` proves that no Squat set is sent. But it reads two values (`doneExercise`, `doneSets`) that no screen draws. Rendered picture large-L10-exercise-done.png: "Next exercise", the next name, "Previous workout", "Next"; no finished exercise and no number of sets. Since R-368 (his words, 5 Nov 2026: "remove the 4 sets done line") | **PASS**: `SetSenderTest.theLastSetTickedOnThePhone`, wear-build 51394816602 (9f7754a03) |
| D5 the phone moved on without ticking the kept set | SetSender.send; LogFlow.heldNow | 51363116098 SetSenderTest: `thePhoneNamesAnEarlierSet` | **PASS** |
| D6 the workout is closed during the effort question | LogFlow.sameWorkout, closed | 51363116098 SetSenderTest: `theWorkoutIsClosedDuringTheQuestion` | **PASS** |
| D10 another workout is open when the question closes | LogFlow.sameWorkout, closed | 51363116098 SetSenderTest: `anotherWorkoutIsOpenWhenTheQuestionCloses`, `theStartTimeOrTheRowNamesTheWorkout` | **PASS** |
| D7 "Not saved": the phone is out of reach after Done | SetSender.send, timeUp; MainActivity.notSaved | 51363116098 SetSenderTest: `thePhoneIsAway`, `elevenSecondsAwayWithTheSameRowIsNotSaved`; rendered picture small-L11-not-saved.png | **PASS** |
| D8 the watch screen is rebuilt during the effort question | MainActivity.onStop and onCreate (`keptLogUi`); SetSender.onStop | 51363116098 SetSenderTest: `theKeptSetSurvivesARebuild` runs only the sender: the test itself gives the kept set to the second sender. 51363127736 watchContract.test.ts: "onStop sends the kept set, a rebuild keeps the question, ..." reads the lines of onStop as text. No run rebuilt the real screen with the question open; the hand-over in onCreate is only read | **PASS**: cloud check K-done-rebuild on 3 watches, wear-build 51394816602 (9f7754a03) |
| still works: a number typed on the phone reaches the watch (D9) | LogFlow.fromPhone | 51363116098 WatchR689Test: `aRepsChangeOnThePhoneShowsAndKeepsTheWatchWeight`, `theSetSentCarriesTheMergedNumbers` | **PASS** |
| D11 the watch screen is closed during the effort question | MainActivity.onStop; SetSender.onStop | 51363116098 watch UAT, all 3 watches: K-done-home PASS (HOME 1.7 to 1.9 s after the item: went once, no effort; no phone there, so "sent" = tried); 51363116098 SetSenderTest: `theScreenIsClosedDuringTheQuestion` | **PASS** |
| D12 the wrist goes down during the effort question | MainActivity `doneLock` (6 s); SetSender.doneTapped, onStop | 51363116098 SetSenderTest: `theWatchStaysAwakeUntilTheSetIsSent`; 51363127736 watchContract.test.ts: "... the lock ends after 6 seconds". Proven: the lock is asked for, let go, limited. Not proven: that the set goes with the wrist down, because the cloud watch does not sleep | **NOT PROVEN (needs a real watch, point 6)** |
| D13 other reps are typed on the phone during the effort question | LogFlow.heldNow; EffortScreen | 51363116098 SetSenderTest: `aNumberTypedOnThePhoneDuringTheQuestionWins`, `aBoxEmptiedOnThePhoneChangesNothing`; 51363116098 WatchLogRenderTest: `effortShowsTheRepsTypedOnThePhone`; picture large-L44-effort-phone-reps.png shows 60 kg × 10 | **PASS** |
| S1 a start with the switch on | WorkoutStarted.onRequest, onWorkoutBegan, Rule | 51363116098 WatchLinkTest: `theMessageThenTheItemOpenOnce`, `theItemThenTheMessageOpenOnce`; 51363116098 K-start-on and K-start-same PASS on 3 watches (each time the card, MettleUp itself did not open); K-start-on.png small and large: "Workout started", "Tap to open MettleUp" | **PASS** |
| S2 a start with the switch off | WorkoutStarted.Rule.onItem (NOTE) | 51363116098 WatchLinkTest: `theSwitchOffOpensNothing`; 51363116098 K-start-off PASS on 3 watches; K-start-off.png: watch face with the MettleUp icon, no card | **PASS** |
| S3 a second workout soon after the first | WatchState.onWorkout (`fresher`) | 51363116098 WatchLinkTest: `aSecondWorkoutOpensAgain` (4 cases) | **PASS** |
| S4 a start message that comes late | WorkoutStarted.Rule.onMessage | 51363116098 WatchLinkTest: `aMessageForAFinishedWorkoutDoesNothing`, `aMessageForAnOlderWorkoutDoesNothing` | **PASS** |
| S5 the phone app is updated during a workout | WatchState.onWorkout (`alreadyOpen`) | 51363116098 WatchLinkTest: `thePhoneAppIsUpdatedDuringAWorkout` | **PASS** |
| S6 the watch is unlocked during a workout | WatchState.onWorkout (`began`) | 51363116098 WatchLinkTest: `unlockedDuringAWorkoutOpensOnce` | **PASS** |
| S7 the watch was out of reach at the start | WorkoutStarted.Rule.onItem | 51363116098 WatchLinkTest: `theWatchComesBackThreeMinutesAfterTheStart` | **PASS** |
| S8 the workout is closed before the start card comes | WorkoutStarted.Rule.cardDue, onMessage | 51363116098 WatchLinkTest: `closedBeforeTheCardNoCard`, `theMessageAfterTheClosedItemOpensNothing`, `oldPhoneClosedBeforeTheCardNoCard` | **PASS** |
| R1 the set is ticked on the phone and no rest follows | WatchState.onWorkout, clearOver; RestAlerts.overTapped | 51363116098 WatchLinkTest: `restOverGoesWhenTheSetIsTicked`; 51363116098 K-over-card PASS on 3 watches (card 51002 was there, then gone). Proven: both go when the item arrives. Not measured: "2 seconds or less" from the tick on the phone | **NOT PROVEN (needs a real watch, point 1)** |
| R2 the phone sends the same set again | WatchState.setKey | 51363116098 WatchLinkTest: `restOverStaysWhenOnlyTheWeightChanges` | **PASS** |
| R3 a rest that the watch started | WatchState.startLocalRest (`s_ringThroughDnd`); RestAlerts.buzz | 51363116098 WatchLinkTest: `aRestTheWatchStartedFollowsTheSwitch`. Proven: the buzz is asked for as an alarm. Not proven: that it comes through Do Not Disturb | **NOT PROVEN (needs a real watch, point 2)** |
| R4 the switch is off | WatchState.startLocalRest, onRest; RestAlerts.buzz | 51363116098 WatchLinkTest: `theSwitchOffOrNeverHeardStaysBehindDnd` (asked for as a normal notification buzz) | **PASS** |
| R5 a rest ended 2 seconds before the watch app started again | WatchState.recover, onAlarm | 51363116098 WatchLinkTest: `aRestThatEndedTwoSecondsBeforeTheRestartBuzzesOnce`; 51363116098 R-restart PASS on 3 watches at the first try; R-restart.png (large): "Rest over", -0:06, "Next: Set 3 of 4 · Bench Press" | **PASS** |
| R6 a rest ended a minute before the restart | WatchState.recover | 51363116098 WatchLinkTest: `aRestThatEndedAMinuteBeforeTheRestartIsQuiet` | **PASS** |
| still works: a rest that still runs after a restart (R7) | WatchState.recover | 51363116098 WatchLinkTest: `aRunningRestComesBackAfterARestart` | **PASS** |
| R8 minus 15, plus 15 and skip | WatchState.shiftRest, skipRest | 51363116098 WatchLinkTest: `minusFifteenPlusFifteenAndSkip`, `theRestButtonsWithNoRestChangeNothing` | **PASS** |
| P1 the phone app is removed | MainActivity.checkPhoneApp; PhoneApp.missing | 51363116098 WatchLinkTest: `thePhoneAppIsRemoved`; 51363116098 WatchLayoutTest: `aPhoneAppThatWasDeclaredAndIsGoneIsMissing`. Proven: the rule and the read-back. Not proven: that the real capability goes, the 30 seconds, and the count of two checks (see P2) | **NOT PROVEN (needs a real watch, point 5)** |
| P2 one empty answer | MainActivity.checkPhoneApp (`emptyAppChecks >= 2`, lines 1036 and 1037) | No test runs the count of two checks: WatchLinkTest says "the count itself is MainActivity's". The code is right by reading | **PASS**: `WatchLinkTest.oneEmptyAnswerIsNotARemovedPhoneApp`, wear-build 51394816602 (9f7754a03) |
| P3 an old phone app without the capability | PhoneApp.missing | 51363116098 WatchLayoutTest: `aPhoneAppThatSentItemsButIsNotDeclaredIsNotMissing` | **PASS** |
| P5 the capability is empty but items still arrive | WatchSync.apply, WatchState.clearPhoneAppDeclared | 51363116098 WatchLinkTest: `aNewItemAfterTheCheckKeepsTheScreenAway` | **PASS** |
| P4 the capability is lost during a workout | ScreenSelector.select | 51363116098 WatchLayoutTest: `aLostPhoneAppNeverCoversAWorkout` | **PASS** |
| G1 a line for each decision | Log.i lines in WorkoutStarted, WatchState, RestAlerts, SetSender | 51363116098 WatchLinkTest: `oneLogLineForEachDecision`; 51363127736 watchContract.test.ts: "the watch writes no new kind of line in the screen diary" | **PASS** |
| still works: "Workout saved" after Finish (N1) | WatchState.onWorkout (`justSaved`) | 51363116098 WatchLinkTest: `finishStillShowsWorkoutSaved`; 51363127736 watchWorkoutSaved.test.ts: "Finish clears the live card as saved" | **PASS** |
| still works: the watch keeps MettleUp in front during a workout (N2) | WorkoutLive, WorkoutService, SelfDim | 51363116098 A-service, A-notice, A-front PASS on 3 watches, D-timeout and D-wrist-up PASS; SelfDimTest (28 green) | **PASS** |
| still works: the two numbers and the crown on the next set (N8) | LogFlow.crown, tapWeight, tapReps | 51363116098 WatchLogTest: `crownStepsTheWeightOnTheMembersGrid`, `crownStepsRepsByOneNeverBelowOne`, `aNewRowStartsWithNothingSelected`; 51363116098 WatchR674Test: `aSecondTapOnTheSameBoxKeepsItPicked`; rendered picture small-L01-next-set-round.png | **PASS** |
| still works: a set logged with the phone app closed (N3) | OfflineTick.kt, WorkoutCard.keep; restDoneRun.ts | 51363127736 offlineTick.test.ts: "saves each tick once, in order, with the numbers shown ..." is green, but it reads the Kotlin side only as text. The flow uat-rel-r355-a-last-set.yaml is green in 51478889937 (the phone tells the watch "Lateral Raise, Set 1 of 3", and after the final set "All sets done"), but it logs no set with the app closed. uf510, green in 51643897037 and 51643971601 (the real phone app closed, a script plays the watch): the closed phone starts the rest ("the rest of the closed app runs, 89 s left"), names the next set (item2 to item4), and the app saves sets 1 to 4 one time, opened more than 4 hours after the first one; set 4 was the last set of the workout then. A set that waits has no age limit (`decideQueuedTick`, read); one that the phone could not place waits 3 hours (K4 of `watch-first-sets`) | **PASS** |
| still works: the phone's rest card and its one buzz (N4) | RestCard.kt, WearSync.probeWatch | 51363127736 watchBridge.test.ts is green (text). Phone run 51478889937 (6045a7ddb, whole round, green), parts h and h3 on their first try: the rest card says "Rest 3:15" and "Next: Barbell Bench Press, set 2", then set 3; one card at a time in each look; "Rest is over" comes 0 ms late, one time, with "Next: Barbell Bench Press, set 4", and after the final set "All sets done"; the live card is back after it | **PASS** |
| still works: Install on watch and Update on watch (N5) | WearWire.watchesSeen, watchVersionsJson; settings page | 51363116098 WearWireTest: `eachSignalAloneSaysTheAppIsThere`, `hisCaseCapabilityEmptyDiaryFromTheWatchCountsAsTheApp`; 51363127736 watchInstall.test.ts, watchUpdate.test.ts, watchUpdateCard.test.ts (green) | **PASS** |
| still works: the two switches in Settings and in a backup (N6) | restAlertPrefsStore.ts; backupFormat.ts:137; workoutPresence.ts:336 and 370 | 51363127736 phase2RestPresence.test.ts: "L6: a change of each switch is sent once, and only that switch" proves the change. The backup half has no test with a value: no test restores a backup with a switch off, and `watchOpen` stands in no backup test by name | **PASS**: `watchSwitchesBackup.test.ts`, ci 51394825169 (9f7754a03) |
| still works: the support log (N7) | AmbientDiag.note | 51363127736 watchContract.test.ts: "the watch writes no new kind of line in the screen diary"; 51363116098 AmbientDiagTest (7 green) | **PASS** |

## The neighbours that the design names

| Neighbour | Scenario | Result |
|---|---|---|
| "Workout saved" after Finish | N1 | **PASS** |
| The locked watch | L19 | **PASS** |
| MettleUp in front, the quiet icon, the dim screen | N2 | **PASS** |
| Reboot and update of the watch app: a running rest comes back | R7 | **PASS** |
| The repair of a black screen by a rebuild | D8 | **PASS**: cloud check K-done-rebuild on 3 watches, wear-build 51394816602 (9f7754a03) |
| The rest countdown that the phone starts | L12 | **PASS** |
| The "Workout started" card and its one buzz | S1 | **PASS** |
| A number typed on the phone | D9 | **PASS** |
| The crown and the two numbers | N8 | **PASS** |
| The "Exercise done" screen | D4 | **PASS**: `SetSenderTest.theLastSetTickedOnThePhone`, wear-build 51394816602 (9f7754a03) |
| The "Not saved" screen | D7 | **PASS** |
| An old watch app | L4 | **PASS** |
| An old phone app | L5 | **PASS** |
| A set logged with the phone app closed | N3 | **PASS** |
| The phone's rest card and its one buzz | N4 | **PASS**: parts h and h3, phone run 51478889937 |
| Install on watch, Update on watch | N5 | **PASS** |
| The two switches in Settings and in a backup | N6 | **PASS**: `watchSwitchesBackup.test.ts`, ci 51394825169 (9f7754a03) |
| The support log | N7 | **PASS** |

## Pictures that were read

Watch UAT of run 51363116098:
- small: R-rest-bright (0:35, heart 70, "Next: Set 3 of 4 · Bench Press", "Previous workout 60 kg × 8", "Next 60 kg × 8"), R-tick-1 (dim, 0:31, the
  same lines), K-start-on (the card), K-over-card-up (watch face with the MettleUp icon and the dot of a notification), K-over-card-gone, D-change-same (dim).
- large: R-tick-2 (dim, 0:28), R-end-dim ("Rest over", -0:00), R-restart ("Rest over", -0:06), K-start-on, K-start-off, A-3-after-wake.
- large, Android 15: D-rest-dim (0:06, heart 75), K-start-same (no card), K-done-home (watch face).

Rendered by the unit tests of the same run (artifact watch-screens): small L01-next-set (20 kg × 15, "Set 2 of 4"), small L43-effort-kept-set
(60 kg × 8), small L11-not-saved, large L44-effort-phone-reps (60 kg × 10), large L08-saved (1:23, "Saved"), large L10-exercise-done.

Two limits. K-over-card-gone, A-3-after-wake and D-change-same show "Phone not connected", because a cloud watch has no phone: they prove that MettleUp is
in front, not the set screen. K-over-card-up shows only that a notification is there: that it is "Rest over" comes from the notification list. So the set
screen and the effort question were seen only as rendered pictures, never on a cloud watch.

## Not proven: needs a real watch

A real phone and a real watch cannot be paired in the cloud. These stay unproven until the owner's check:
1. That a real watch gets the two switches, the start time and the link id over Bluetooth, and how fast.
2. That the end buzz really comes through Do Not Disturb on a real watch.
3. That Wear OS really opens MettleUp on the wrist at a start.
4. That a watch app 0.78.0 or older is found by its version or log item, and that Google removes these items when the watch app is
   uninstalled. If Google keeps them, a watch that lost the app would buzz softly at each rest start.
5. That the phone's capability goes away in about 30 seconds after the phone app is removed.
6. That the set really goes 4 seconds after Done with the wrist down: the cloud watch's processor does not sleep. The tests prove the lock and its limit.
7. Battery: not measured at all. The lock lasts 6 seconds at most for each set with an effort question.

### The owner's 2-minute check (after the release, with his watch)

1. On the phone, open Settings, then "Your watch". Turn off "Open MettleUp on my watch". Start a workout. The watch must stay quiet
   and must not open.
2. Turn the switch on again. Throw this workout away and start a new one. The watch must open once.
3. Tap Done on the watch. While it asks "How hard was it?", tick the same set on the phone. Look at the phone: only this set is
   ticked. The next set is open.

## Extra question

"Can a finished set get lost without a word, can the watch open twice for one workout, and can it stay silent at the end of a rest?"
Lines are of commit 8c60fade3. Watch files are in apps/mobile/android/wear/src/main/java/com/forgeai/wear/.

**1. A finished set lost without a word: yes, in 4 rare cases.** The common case (ticked on the phone during the question) is closed.
- He closes MettleUp for good during the question and the phone is out of reach. MainActivity.kt:652 `sender.onStop(isChangingConfigurations)` sends; the
  "no" comes back to SetSender.kt `if (!ok && ui().phase == LogPhase.SENDING && ui().sentAt == t) notSaved("not sent", false)`, but that state
  lives in the closed screen. Known (design section 2).
- The phone named another row because an earlier set was unticked, and the message is then lost. SetSender.kt
  `if (LogMath.confirmed(held.key, snap.row, true))` has already set "Saved", so the check above does not fire. The watch says "Saved". Known.
- The workout is finished or thrown away on the phone during the question. SetSender.kt `if (!LogFlow.sameWorkout(held, snap))` writes only a log line.
  Decided (D6, D10); after Finish the member is not told that this set is not in the workout.
- The app is ended by the system or crashes during the 4 seconds, before onStop. The kept set lives only in memory (`LogUi.held`). The design does not name it as a gap.

**2. Opening twice for one workout: no way found with the new phone app; one small leftover.** WorkoutStarted.kt:78 `start == handled -> Act.IGNORE` and :89
`start <= 0L || start == handled -> Act.IGNORE`; `handled` is saved under a lock before the opening (:122 to :135).
- Leftover: if the phone opens MettleUp and he leaves it inside the 4 seconds of `CHECK_MS`, :173 `if (MainActivity.visible)` is false and the card with its
  buzz still comes (:181 `post(app)`). An opening and a card for one workout. By reading, not reproduced.
- With an old phone app the rule is only 10 minutes long (:76 and :77), so a workout that the watch counts as gone after a long silence can open again.

**3. Silent at the end of a rest: yes, in these cases.**
- By decision: the rest ended more than 5 seconds before a restart or before it arrived (WatchState.kt:202 `if (ends < now - RestText.LATE_MS)` and :298
  `if (RestText.buzzOnLateArrival(now, endsAt)) restOver(ctx, r)`), Skip on the phone (:314), or the workout was closed (:422 and :423).
- An alarm more than 60 seconds late: :94 `val stale = ends > 0L && ends < now - STALE_MS` makes the rest empty, and :479 `if (cur == null || cur.endsAt != expected)`
  stops with a log line. The watch says nothing.
- "Alarms & reminders" off and no workout service: a rest end over 10 seconds late gives only the card while a phone is connected, because the phone's copy
  should have buzzed (RestAlerts.kt:119 to :122 and :138). If that copy did not buzz, the wrist stays quiet. Old, not from this change.
- With Do Not Disturb on and the switch off, the watch is quiet by design (:281).
- The opposite is known too: -15 with 15 seconds or less left can buzz two times (review.md, point 5 of the code review).

## What a second reader should doubt

- L4 is a PASS on the list of keys. The old watch app 0.81.0 was not run with items of the new phone app.
- L20, L21, L22, D12 and the phone half of N3 rest on tests that read the Kotlin as text.
- The watch tests use a fake phone that this change wrote. The wiring in WearSync.kt (probeWatch, openWatch, settingsChanged) was read, not run.
- The check K-done-home had no phone: "went once" means one try to send.

## The landing, 25 Dec 2026

On main with commit c095b8d58. ci 51752900248: green (10,244 phone tests passed, 19 skipped, 0 red). wear-build 51750222977: green (1,312 watch tests and 151 tests of the phone's native part, 0 failures; the checks on 3 cloud watches green). watch-feel 51757874884: large watch 36 PASS and 6 INFO, small watch 35 PASS and 7 INFO, no FAIL; an INFO is no proof. Android phone rounds 51752991829 (default) and 51752994415 (the owner's phone profile): green, with the part uf510 passed on its first try in both. The 5 rows that are NOT PROVEN stay so: only a real watch can show them.
