# Verify: watch-questions-wait (R-1171)

By a fresh helper that did not build it, 24 Dec 2026. Code read: e36e17283. Nothing was run for this check. The cloud runs of this tip are not finished, so "WAITS" names the run and the line or picture that decides the row.

**Result now: 55 scenarios. PASS 0, WAITS 51, NOT PROVEN 4, FAIL 0.** In the code no question can stand over an open workout, and the hold of the screen ends when the workout ends.

Proofs, with their short names:
- **T** = watch unit tests, job `build` of **[WEAR RUN]**. `Class.test`. No unit test can start MainActivity.
- **Text** = a test that reads the source of MainActivity. It is red when the line goes, but it does not run the screen. In StepsPrivateTest, SelfDimTest and RestTickTest (T), and in watchBridge.test.ts and watchContract.test.ts (V).
- **V** = the phone's tests in **[CI RUN]**.
- **P** = pictures of WatchScreensRenderTest and WatchLogRenderTest in **[WEAR RUN]**, bright and dim.
- **U** = `watch_first_open_uat.sh`, and **W** = `watch_keep_screen_uat.sh`, `watch_dim_uat.sh`, `watch_dim_aod_off_uat.sh`: the 3 cloud watches of **[WEAR RUN]**.
- **K** = `watch_feel.sh`. The checks `K-ask-*`, `K-hold-*` and `K-front-no-alerts` are part E, **[FEEL RUN first]**. `K-steps-*` and the older pictures are parts A to D, **[FEEL RUN rest]**.
- **Red** = the checks on the app before this change (tasks 1.2, 1.3, 1.4): **[RED RUN ids]**. Expected red: T1, T2, K-ask-first, K-ask-after, K-hold-front, U-first-set, U-first-ask.

INFO is never a proof: a row that waits for a check needs its PASS line. The cloud watches have no phone beside them. The phone's items come from the script.

Files: `WatchAsks.kt`, `WatchLayout.kt`, `WatchScreens.kt`, `MainActivity.kt`, `SelfDim.kt`, `Bridging.kt`, `WatchState.kt`, `WorkoutStarted.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | First opening with no workout | `ScreenSelector.select`; MainActivity `refreshAsks`, `answered` | T WatchLayoutTest.everyFlagCombinationPicksExactlyTheSpecOrder, WatchAsksTest.threeQuestionsCountToThree; K-ask-steps ("Not now" on each page, none comes back) | WAITS: [WEAR RUN] tests; [FEEL RUN first] K-ask-steps |
| 2 | First workout, the watch app was never opened | `select` (`!workoutOpen && ask...`), `askNow` | Red, then U-first-set and K-ask-first: a new install, no permission, opened by the phone's link, 6 looks, each one the set; pictures u-first-set, e-first-set | WAITS: [RED RUN ids]; [WEAR RUN] U-first-set on 3 watches; [FEEL RUN first] K-ask-first |
| 3 | Every page of the workout | the same; `LogFlow.screen` | Red, then T WatchLayoutTest.noQuestionWhileAWorkoutIsOpen (rest, "Rest over", between sets); effort and "Not saved" stand in place of these pages: WatchLogTest.screensFollowTheFlow; P 08c: a set, and no part of a question | WAITS: [RED RUN ids]; [WEAR RUN] these tests, picture 08c |
| 4 | Phone away in a workout | the same | T noQuestionWhileAWorkoutIsOpen ("phone away"), everyFlagCombinationPicksExactlyTheSpecOrder (a rest comes first); P 12b | WAITS: [WEAR RUN] these tests, picture 12b |
| 5 | The phone's link comes before the workout | `noteLinkStart`, `WatchAsks.wait`, `askNow` | T WatchAsksTest.aQuestionWaitsFifteenSecondsAfterTheLink; K-ask-link: no question between 7 and 14.5 s, then the late workout shows its set | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-link, pictures e-link, e-link-set |
| 6 | The phone's link and no workout | the same | K-ask-link: a question before 14.5 s is FAIL, and so is no question after 25 s | WAITS: [FEEL RUN first] K-ask-link |
| 7 | The watch opens itself for a workout | `WorkoutStarted.openIntent` (the link's address) | T WatchLinkTest.theWatchsOwnOpeningCountsAsALinkStart (the opening and the card; negative: the rest's card has no address); the wait itself: row 5 | WAITS: [WEAR RUN] this test |
| 8 | The watch app is installed or opened in the middle of a workout | `onStart` (`WatchSync.refresh`, 2 s), `heldRead`, the effect of `askNow` | T WatchLinkTest.aNewWatchAppReadsTheStoredItems (the data); Text watchContract (f) (`heldRead` turns true after the items). Nothing proves that a question waits for `heldRead`: U-first-set and K-ask-first start with the workout already on the watch, and by the link | NOT PROVEN: "no question before it" is only read in the code (`if (!calm \|\| !heldRead) return`). It is right for the first opening |
| 9 | Just finished | `select` (`saved` first), `WorkoutSaved` | Red, then T WatchLayoutTest.workoutSavedComesBeforeTheQuestions (3,999 ms saved, 4,000 ms the question); U-first-ask, K-ask-after | WAITS: [RED RUN ids]; [WEAR RUN] test, U-first-ask; [FEEL RUN first] K-ask-after, pictures e-saved, e-question-1 |
| 10 | Discarded workout, or an older phone app | the same; `dropTouches` | T onlyAFinishOfAnOpenWorkoutIsSaved, everyFlagCombinationPicksExactlyTheSpecOrder; the half second: Text StepsPrivateTest.noTouchCountsWhenTheQuestionComesAndWhenItGoes. No cloud watch sees a discard | WAITS: [WEAR RUN] these tests |
| 11 | He opens the app himself | `noteLinkStart` only with the link's address and a new screen; `select` before "Phone not connected" | T everyFlagCombinationPicksExactlyTheSpecOrder (phone away); K-ask-dialog, K-ask-swipe and K-ask-steps start this way, with no phone, and wait for the first question | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-steps or K-ask-dialog, picture e-dialog |
| 12 | A workout starts in the middle of the questions | `select`; `dropTouches`; `WatchAsks.stepNow` | K-ask-middle: the set in 3 looks, then the alerts question with the same number. The tap in the first half second: K-steps-tap (on the steps question, the same code) and Text StepsPrivateTest | WAITS: [FEEL RUN first] K-ask-middle; [FEEL RUN rest] K-steps-tap |
| 13 | MettleUp is still in front at Finish | `SelfDim.wanted`, `finishBrightens`; `onExitAmbient` (`brighten`) | T SelfDimTest.finishMakesADimmedScreenBright (with its negative cases); K-hold-finish: in front after 3 minutes, bright 3 s after Finish, the question, bright after the watch's own dim state | WAITS: [WEAR RUN] test; [FEEL RUN first] K-hold-finish, picture e-finish-ask |
| 14 | He does not look at the watch after the workout | nothing is saved without an answer; the effect has `frontAt` as a key | After the next workout: K-ask-middle. When he opens the app again: nothing. Task 2, point 12 (a) says that this place had a fault while it was built | NOT PROVEN for one half: that an unanswered question comes again when he leaves the app and opens it. By reading it is right |
| 15 | Three questions | `WatchAsks.step`, `stepNow`; `asksHere` | T WatchAsksTest.threeQuestionsCountToThree; P 08 "1 of 3", 09 "2 of 3", 09b "3 of 3"; K-ask-after "1 of 3"; no fourth: K-ask-steps | WAITS: [WEAR RUN] test, pictures; [FEEL RUN first] K-ask-after, K-ask-steps |
| 16 | Two questions | the same | T twoQuestionsCountToTwoAndOneHasNoNumber; the words of K-ask-settings (alerts allowed before) must say "2 of 2" | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-settings. Wear OS 4: unit test only |
| 17 | One question | `step` gives null | T the same test; P 08b has no number | WAITS: [WEAR RUN] test, picture 08b. Wear OS 3: unit test only |
| 18 | The app ends between two questions | `KEY_DONE` in the preferences | T threeQuestionsCountToThree reads the number from the preferences each time. No cloud check ends the app between two questions | WAITS: [WEAR RUN] this test |
| 19 | He allows one in the watch's settings | `refreshAsks` (never for a permission that is on) | T allowedInTheWatchsSettingsCountsOneLess; K-ask-settings: alerts allowed before, no alerts page, the number counts one less | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-settings, picture e-settings |
| 20 | All answered | `asked` (with the old key), `needExactAsk` | Parts A to D start with all answers saved, and their pictures show no question; T theAlertsQuestionIsLeftUntilItsAnswer (the old app's key) | WAITS: [WEAR RUN] test; [FEEL RUN rest] pictures of parts A to D |
| 21 | Not now | `answered`, `skipAlerts` (two keys) | T notNowOnAlertsIsOneAnswerForTwoKeys; K-ask-steps: "Not now" on two pages saves all three, and none comes at the new start | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-steps |
| 22 | A permission is taken away later | `asked` stays true after an answer | Nothing. K-steps-gone does it for steps only; K-front-no-alerts takes the permissions away, but with a workout open | NOT PROVEN: only read in the code. By reading it is right |
| 23 | A workout closes the watch's own box | `ask`, `askNotif` (`WatchAsks.isAnswer`); `launchMode` singleTask | T aBoxThatWasClosedForHimIsNoAnswer; K-ask-dialog: the set, no `askedHr`, then heart rate with "1 of 3" | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-dialog, picture e-dialog-after |
| 24 | A workout closes the watch's own box, without the phone's link | `MainActivity.closeBox`, called by `WatchState.onWorkout` | T WatchLinkTest.aWorkoutClosesTheAllowBoxWithoutTheLink: the switch off, one start of MettleUp; negative: no box, no start. That such a start closes the box: K-ask-dialog (there the script starts MettleUp). Both together: only his own watch, second line below | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-dialog |
| 25 | He swipes the watch's own box away | `isAnswer` (an answer with entries counts) | K-ask-swipe, which only measures. "saved as answered" = PASS; "asked again" = the THEN line of the spec changes in the same commit (task 2.7) | WAITS: [FEEL RUN first] the words of K-ask-swipe |
| 26 | A workout starts while he is in the watch's settings | `WatchAsks.sent`, `dropSent` | T aWorkoutWhileHeIsInTheSettingsIsNoAnswer; K-ask-settings | WAITS: [WEAR RUN] test; [FEEL RUN first] K-ask-settings, pictures e-settings-page, e-settings-after |
| 27 | Back from the watch's settings | `settle` in the effect of `askNow` | T backFromTheWatchsSettingsIsOneAnswer (one answer, also at a second time). No cloud check comes back without a workout; that part is read | WAITS: [WEAR RUN] this test |
| 28 | Two taps on Allow | `mayOpenBox`, asked by `requestAll`, `allowNotifications`, `allowSteps` | Nothing taps two times. WatchLinkTest sets `boxOpen` itself, and StepsPrivateTest.backInFrontThePermissionItselfCounts reads another line, for steps | NOT PROVEN: only read in the code. By reading it is right |
| 29 | MettleUp in front | the rest clock in MainActivity (`onAlarm` 0.3 s after the end); `Bridging.tagsFor` (`holding`) | T WatchLinkTest.theFirstWorkoutWithoutPermissionsBuzzes, BridgingTest.theCountdownStaysAwayUntilTheAlertsQuestionIsAnswered; Text watchBridge "the copies follow the held screen ..."; K-ask-buzz, K-ask-buzz-dim: one buzz, 2 s late at most | WAITS: [WEAR RUN] tests; [CI RUN] watchBridge; [FEEL RUN first] both checks |
| 30 | MettleUp closed, phone near | `WatchState.onRest` ("ended"), `RestOnTime.buzzOwn` | T WatchLinkTest.aRestThatEndsOnThePhoneFirstBuzzesOnce, RestOnTimeTest.theWatchOwnBuzzAlwaysComesWhenItIsOnTimeItself, BridgingTest ("Rest is over" still comes when closed) | WAITS: [WEAR RUN] these tests. The copy of a real phone: only his own watch |
| 31 | MettleUp closed, phone away | `WatchState.onAlarm` (`savedRest`, `LATE_ALARM_MS`), `buzzIfPhoneAway` | T aLateAlarmStillBuzzes (90 s late: one buzz; 5 min 1 s: none), aLateAlarmAfterFinishIsQuiet, RestOnTimeTest.aLateOwnAlarmStillBuzzesWhenThePhoneIsOutOfReach; K-ask-buzz-closed. Read its milliseconds: only over 60,000 proves the new 5 minutes | WAITS: [WEAR RUN] tests; [FEEL RUN first] K-ask-buzz-closed |
| 32 | The alerts question is still left | `WatchAsks.alertsLeft`, `Bridging.sync` | T BridgingTest.theCountdownStaysAwayUntilTheAlertsQuestionIsAnswered, WatchAsksTest.theAlertsQuestionIsLeftUntilItsAnswer; V watchBridge (`sync` uses both) | WAITS: [WEAR RUN] tests; [CI RUN] watchBridge |
| 33 | A member without MettleUp Plus rests | `alertsLeft` (`lastLocked`), `onWorkout` (`lockChanged`) | T WatchLockTest.aLockedMemberKeepsThePhonesCountdown (with the unlocked workout after it); Text watchBridge (`if (lockChanged) Bridging.sync`) | WAITS: [WEAR RUN] test; [CI RUN] watchBridge |
| 34 | Not now to alerts, a rest starts | `skipAlerts` (`Bridging.sync` at its end) | T the BridgingTest of row 32, negative case: "Not now" gives no "rest-card". That "Not now" calls `sync` is read | WAITS: [WEAR RUN] this test |
| 35 | No heart rate | `WatchCopy.heartLine` | P L53 (no numbers), L52 (steps only), 10: no heart and no place for it; K picture e-buzz: a rest on a new install | WAITS: [WEAR RUN] pictures L52, L53, 10; [FEEL RUN first] picture e-buzz |
| 36 | Arm down with Always-on on | `SelfDim.wanted` (`!canPost`), `refreshSelfDim` | Red, then T SelfDimTest.withoutAlertsTheAppHoldsTheScreen; K-hold-front: 3 minutes, in front, Awake, `self-dim-on` | WAITS: [RED RUN ids]; [WEAR RUN] test; [FEEL RUN first] K-hold-front, picture e-hold |
| 37 | Not now to alerts | the same: the rule reads the permission, not the answer | The same test; K-hold-front has the questions saved as answered, K-hold-finish has them open | WAITS: [FEEL RUN first] K-hold-front, K-hold-finish |
| 38 | "Rest over" on the dimmed page | `LogFlow.overWait`, MainActivity | T RestTickTest.restOverLeavesTheOwnDimScreenAfterFiveSeconds; Text theScreenUsesTheseWaits. D-rest-end sees that the page stays dimmed, not which page it is | WAITS: [WEAR RUN] these tests |
| 39 | Alerts are allowed in a workout | `refreshSelfDim` at each `RECHECK_MS` | T the negative case of withoutAlertsTheAppHoldsTheScreen; K-hold-allow (its PASS allows 10 s; read the seconds) | WAITS: [WEAR RUN] test; [FEEL RUN first] K-hold-allow |
| 40 | Sets logged on the phone before the heart rate question | `SelfDim.countsChange` (`heartLeft`), `onSnapshot` | T SelfDimTest.withTheHeartQuestionLeftAPhoneChangeCounts, activityIsTheLaterOfWatchInputAndAWorkoutChange; W D-change shows the same on a watch with heart rate allowed. 12 real minutes with the question left were not measured | WAITS: [WEAR RUN] tests, D-change |
| 41 | No use for 12 minutes, or Battery Saver | `releaseWhy`, `wanted` | T idleScreenIsLetGoAfterTwelveMinutesNotBefore, withoutAlertsTheAppHoldsTheScreen (Battery Saver); W D-idle, D-idle-off, D-saver | WAITS: [WEAR RUN] tests, D-idle, D-idle-off, D-saver |
| 42 | The workout ends | `refreshSelfDim` when `workoutActive` changes | T withoutAlertsTheAppHoldsTheScreen (no workout); W D-end: fully off 20 s later (Always-on off); K-hold-finish: the watch goes into its own dim state (Always-on on) | WAITS: [WEAR RUN] test, D-end; [FEEL RUN first] K-hold-finish |
| 43 | still works: the lock screen | `select` (`locked` first); `calm` (`!lastLocked`) | T WatchLockTest.theLockComesFirstOnTheWatch, afterALockedWorkoutNothingIsAsked (the saved value); Text watchBridge (`calm` uses it); P 20c. No cloud check has a locked workout | WAITS: [WEAR RUN] tests, picture 20c; [CI RUN] watchBridge |
| 44 | still works: the other pages with no workout | `select` | T everyFlagCombinationPicksExactlyTheSpecOrder, newsNeverCoversAWorkoutARestPermissionsOrWorkoutSaved; P 07, 12, 13, 17 | WAITS: [WEAR RUN] tests, pictures |
| 45 | still works: the steps question | `stepsAsk` (`!asksHere`) | T heartRateAndAlertsAreAskedBeforeSteps, theStepsQuestionNeverShowsInAWorkout; P 21 has no number; K-ask-steps; K-steps-ask, K-steps-no, K-steps-link | WAITS: [WEAR RUN] tests, picture 21; [FEEL RUN first] K-ask-steps; [FEEL RUN rest] K-steps-* |
| 46 | still works: the first tap on Done after a question | `dispatchTouchEvent` (500 ms) | K-steps-tap: the early tap logs nothing, the later one presses Done (after the steps question, the same code for all) | WAITS: [FEEL RUN rest] K-steps-tap |
| 47 | still works: a kept set is sent | `resumeHeld` | T SetSenderTest.theAppIsEndedDuringTheQuestion; Text watchContract (f); W K-done-killed | WAITS: [WEAR RUN] test, K-done-killed; [CI RUN] (f) |
| 48 | still works: the workout service after heart rate is allowed | `WorkoutLive.onScreenUp`, `KeepAlive.mode` | T WorkoutLiveTest.serviceOnlyFromTheScreenWithHeartRateOnAndroid14; W A-service, A-front | WAITS: [WEAR RUN] test, A-service, A-front |
| 49 | still works: one buzz with permissions | `Bridging.tagsFor`, `RestAlerts.restOver` | T BridgingTest ("all allowed, as before"), RestOnTimeTest, WatchLinkTest.aRestThatEndsOnThePhoneFirstBuzzesOnce; V watchBridge; W R-end | WAITS: [WEAR RUN] tests, R-end; [CI RUN] watchBridge |
| 50 | still works: the watch's own dim state with alerts allowed | `wanted` (`canPost`) | T the negative case of withoutAlertsTheAppHoldsTheScreen; W H-timeout, H-sleep, R-tick; K-hold-control must not be FAIL (it has no PASS) | WAITS: [WEAR RUN] test, 3 checks; [FEEL RUN first] K-hold-control |
| 51 | still works: the app's own dim screen with Always-on off | `SelfDim` | T dimsItselfOnlyMidWorkoutInFrontWithAlwaysOnOff; W D-keep, D-touch, D-tap-safe, D-end, D-idle, D-change | WAITS: [WEAR RUN] these |
| 52 | still works: a rest after a restart | `WatchState.recover`, `read` | T aRunningRestComesBackAfterARestart, aRestThatEndedTwoSecondsBeforeTheRestartBuzzesOnce, aRestThatEndedAMinuteBeforeTheRestartIsQuiet; W R-restart | WAITS: [WEAR RUN] tests, R-restart |
| 53 | still works: one opening for each workout | `WorkoutStarted.Rule` | T WatchLinkTest.theMessageThenTheItemOpenOnce, theItemThenTheMessageOpenOnce, theSwitchOffOpensNothing; W K-start-on, K-start-same, K-start-off | WAITS: [WEAR RUN] these |
| 54 | still works: the look of the three pages | `PermissionScreen` (`step`) | P 08, 09, 09b, small and large, bright and dim, beside the pictures of the start commit | WAITS: [WEAR RUN] these pictures, read one by one against the start commit |
| 55 | still works: the picture round | `watch_feel.sh` | The run itself: the same picture names and check names in parts A to D as before | WAITS: [FEEL RUN rest] |

## The measurement (task 4.2)

| Check | The app before this change (task 1.2), [RED RUN ids] | This tip (task 4.1), [FEEL RUN first] |
|---|---|---|
| K-front-no-alerts | small: ... / large: ... | small: ... / large: ... |
| K-hold-control | small: ... / large: ... | small: ... / large: ... |
| K-hold-front | small: ... / large: ... | small: ... / large: ... |

When K-front-no-alerts and K-hold-control both say "MettleUp is in front" on the app before this change, write here: "The watch face did not come on the cloud watch, so the proof of the hold is T7 and K-hold-front."

The box that K-ask-dialog saw (expected: com.google.android.permissioncontroller): ...

| Watch | What it has | Proof |
|---|---|---|
| Wear OS 3 | One question with no number; the end of a rest from the exact alarm | unit test only |
| Wear OS 4 | "1 of 2", "2 of 2"; the end of a rest from the exact alarm | unit test only |
| Wear OS 5 and newer | "1 of 3" to "3 of 3" | the cloud watches |

Battery on a real watch: not measured. Cloud (`part=battery`): K-hold-battery ... ; K-hold-battery-control ...

## Neighbours that nothing proves

| Neighbour | What is missing |
|---|---|
| The copies of the phone's alerts (rows 30, 32, 33, 34, 49) | The rules are tested. That Wear OS follows them needs a real phone |
| The service starts at the moment in which heart rate is allowed (row 48) | A-service has the permission from the start; the line in the `ask` callback is only read |
| MettleUp opened a second time on a kept screen, when a new workout has not reached the watch yet (beside row 8) | `heldRead` is true already, so a question can show until the item comes (P4, read in the code, not seen). The set then takes its place |

## Smallest tests for what is not proven
1. Row 8: one line in watchContract.test.ts (f): `if (!calm || !heldRead) return@LaunchedEffect` stands before `askNow = true`.
2. Row 14: at the end of K-ask-middle: HOME, a normal start, and the alerts question with the same number within 20 s.
3. Row 22: after K-ask-steps: heart rate and alerts allowed with their answers saved, both taken away, a new start: 10 s with no question about them.
4. Row 28: one test that `requestAll`, `allowNotifications` and `allowSteps` each ask `mayOpenBox()` before `launch`, and that it gives false when `boxOpen` is true. Or two taps in one shell line in `e_to_box`, and one box in the watch's log.

## What the cloud cannot test
A real arm, a real phone beside the watch, and the watch's battery. The two lines for the owner's own watch, from READY-FOR-MY-YES.md:

> [24 Dec 07:40 | Watch | R-1171, a check on your own Android watch AFTER the next release of the watch app, about 5 minutes, nothing to do now] It shows that a new member sees his first set at once, and that the watch still buzzes when MettleUp is closed. (1) Remove MettleUp from the watch, install it again and do not open it. In the watch's settings, turn "Always-on screen" on. (2) Start a workout on the phone and let your arm hang for 3 minutes. Good: MettleUp is still on the watch, dimmed, and no question covers your set. (3) Start a rest of 1 minute, press the crown so that MettleUp closes, and turn the phone's screen off. Good: the watch buzzes at the end of the rest. Only you: the cloud has no real watch on an arm.

> [24 Dec 07:40 | Watch | R-1171, a second check on your own Android watch AFTER the next release of the watch app, about 1 minute, nothing to do now] It shows that a question on the watch never hides a workout. Do it on a watch where MettleUp still has a question to ask, for example after a new install. (1) On the phone, turn "Open MettleUp on my watch" off. (2) Open MettleUp on the watch and tap "Allow" on the question. The watch now shows its own box. (3) Leave that box open and start a workout on the phone. Good: the box goes away and the watch shows your set. (4) Turn "Open MettleUp on my watch" on again. Only you: the cloud has no real watch with a real phone beside it.
