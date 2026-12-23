# Verify: f378-watch-rest-screen (R-1173)

By a fresh helper that did not build it, 24 Dec 2026. Build checked: 053378ab9. Nothing was run for this check; every proof below was read.

**Result: 47 scenarios. PASS 36, NOT PROVEN 8, WAITS 3, FAIL 0.** No set lost, doubled or saved with wrong numbers was found. No promise is missing from the code.

Proofs, with their short names:
- **T** = watch unit tests of wear-build 51430108458 (1,100 tests, 0 failures). `Class.test`.
- **P** = pictures of the same run, 7 watch sizes, bright and `-ambient` (dim). `198dp-L50-...` stands for the picture of that name on all sizes; `checkRest` in WatchLogRenderTest measures each one.
- **W** = cloud watch, small round, watch-feel 51435896022 (`feel/small`): real app, no phone.
- **C** = my own comparison of run 51430108458 with the pictures from before this change (watch-first-sets, folder f510run): 2,249 pictures with the same name. Only the pictures of this rest screen differ. All others are the same, pixel for pixel.

Files: `LogScreens.kt`, `WatchLayout.kt`, `WatchScreens.kt`, `MainActivity.kt`, `StepCount.kt`, `DaySteps.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear.

The three FAIL lines of W (K-rest-mix, K-rest-mix-dim, K-rest-mix-end) are the known script fault TF-343. The same fault makes K-steps, K-steps-no and K-steps-gone print "Previous workout ..." as the heart rate. So I read the .xml files and the pictures for all six, not the lines.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | Baseline | The screen from before; the next requirements change it | Picture 198dp-F378-0-today-round (run 51339177796): clock and heart rate, name, countdown, -15/+15, Previous, Next, Skip, ring | PASS (old state) |
| 2 | Both numbers | LogScreens `RestVitals`, `Vital` | P 198dp-L50: 132 over "bpm" left, 6,420 over "steps" right, no Skip; T `restHeartAndSteps`; W d-mix-bright.xml: 145 at x 128, 6,420 at x 252 of 384 | PASS |
| 3 | Only one number | `LogLayout.vitalPlaces` | P 198dp-L51 (132 bpm in the middle), 198dp-L52 (6,420 steps in the middle); T DayStepsTest.oneNumberAloneStandsInTheMiddle; W d-no.xml: 70 at x 193 of 384 | PASS |
| 4 | No number | `RestVitals` | P 198dp-L53: empty, the other parts at the same places | PASS |
| 5 | No steps yet | `StepsRule.shown`, `RestVitals` | P 198dp-L54: 132 left, right side empty; T DayStepsTest.zeroStepsShowNothing, noNumberYetShowsNothing | PASS |
| 6 | The sensor searches or the strap is loose | `RestVitals`, `WatchCopy.heartLine` | P 198dp-L55 "Reading...", 198dp-L56 "Check strap", grey, over "bpm"; T checks the exact words | PASS |
| 7 | Big numbers on a small round watch | `RestScreen`, `REST_CLOCK_LONG_DOWN` | P small-L57: 188 bpm, 28,640 steps, 10:00, nothing cut or touching; T `restBigNumbers` measures overlap, cut, ring and the middle line of the digits; W d-mix-long | PASS |
| 8 | The gap under the clock | `REST_TIME_TOP` 44, name at 96 | My own measurement of L50 against picture B-1 of his pick, 7 sizes, bright and dim: the same number each time (bright 21.4 to 23.4, dim 23.0 to 24.5 px of 456; difference 0.0). Very long name: T allows 18.5 to 25.5 | PASS |
| 9 | Tap on the next line | `EndRestArea` -> MainActivity `onSkipRest` | Watch side proven: T RestTapTest.aTapOnTheLineEndsTheRestOneTime, WatchLinkTest.minusFifteenPlusFifteenAndSkip (no buzz); W K-end-rest, d-end-after shows Set 3 of 4. Phone side not: the log says "/forge/act/skip not sent", because that watch has no phone | NOT PROVEN: "the rest ends on the phone in 2 seconds or less" was never seen or measured |
| 10 | Tap with the phone away | the same; `ScreenSelector` | W K-end-rest is this case: message not sent, the rest ended at once, next set on screen; T WatchLinkTest (skip: no buzz), WatchLayoutTest.theStepsQuestionNeverShowsInAWorkout ("phone away" gives Phone not connected) | PASS |
| 11 | The next set has no numbers | `WatchCopy.restLine` | P 198dp-L60 "Next: set 1 of 3 ›"; T WatchLayoutTest.theOrangeLineNamesTheNextSetWithoutNumbers (warm-up, final set, set 1 of 3); the tap area is the same for every line (RestTapTest) | PASS |
| 12 | No set is left | `RestScreen` (`done`) | P 198dp-L61 and W d-mix-end-rest: "All sets done", "Tap Finish on your phone", "End rest ›"; T RestTapTest.endRestAfterTheLastSet | PASS |
| 13 | The phone does not name the next set | `restLine` (`waitedMs`) | P 198dp-L63 (2.9 s: no line), 198dp-L62 (3 s: "End rest ›"); T RestTapTest.noTapAreaWhileTheLineIsNotThere, WatchLayoutTest.theOrangeLineWaitsThreeSecondsForThePhone | PASS |
| 14 | The line looks like something to tap | `RestScreen` (" ›") | P 198dp-L50 with the arrow, -ambient without; W d-mix-bright, d-mix-dim | PASS |
| 15 | A second tap on the effort numbers | `LogLayout.lineTaps` | T RestTapTest.aSecondTapOnAnEffortNumberLetsTheRestGoOn, theFirstSecondOfTheLineEndsNothing (real touches) | PASS |
| 16 | Screen reader | `EndRestArea` contentDescription | T RestTapTest (the exact spoken words); W d-mix-bright: the screen tree has the line and "End the rest and open the next set". They are two stops for a screen reader. No talking screen reader was run | PASS |
| 17 | A tap that does not end the rest | `Vital` takes the tap; exact tap area | T RestTapTest.aTapBesideTheLineEndsNothing (heart, steps, clock, countdown, just above the line); W K-end-rest: 5 taps, rest runs on | PASS |
| 18 | Dim and bright | `RestScreen` | T `both()` compares every line, bright and dim, at most 1.5 px; W d-mix-bright.xml and d-mix-dim.xml: bpm, steps and 6,420 at the same place, -15/+15 gone | PASS |
| 19 | Tap on the dim screen | no tap area when dim; MainActivity `dispatchTouchEvent` | T RestTapTest.theDimScreenTakesNoTap: the rest goes on. The waking itself on the real app is D-tap-safe | PASS: UAT run 51430108458 (24 Dec 2026, 053378ab9), all 3 cloud watches: the waking tap on the line did not end the rest; a bright tap on the old place of Skip did not end it; the bright tap on the line did |
| 20 | No jump between bright and dim | `vitalPlaces` with `heartCan` (allowed and a sensor there) | Rules only: T DayStepsTest.bothNumbersStandSideBySide, WatchLayoutTest.aSensorThatIsOffDrawsNoDimHeartLine | NOT PROVEN: no picture and no watch run shows a rest with the heart rate gone and the steps still right |
| 21 | Words on the app's own dim screen | `Vital`, `DimHeart` | P 198dp-L55-ambient "Reading...", 198dp-L56-ambient "Check strap", grey, same place | PASS |
| 22 | Steps are allowed | StepCount.kt (STEPS_DAILY) | W, no phone, the watch's own count: 130 (d-not-saved-gone), 140 in the next rest (d-steps-1), 220 (d-steps-2). The walk is the emulator's own | PASS |
| 23 | Past midnight | `StepsRule.shown` | T DayStepsTest.aNumberFromBeforeMidnightDoesNotShow (23:50, 00:05), theDayIsTheDayOfTheWatchsOwnTimeZone; empty right side: P 198dp-L54 | PASS |
| 24 | Permission taken away later | MainActivity `onStart`, `onStepsLost` | Place and question are rules in T; K-steps-gone was "not decided" (script fault) | WAITS: second feel round (K-steps-gone) |
| 25 | Watch is locked | `StepsRule.listen`, `ScreenSelector` | T DayStepsTest.theWatchDoesNotListenWhenOneThingIsMissing (locked), WatchLayoutTest.theStepsQuestionWaitsForTheLockWorkoutSavedAndTheNews; P large-20c | PASS |
| 26 | The workout ends | MainActivity 325 to 342 | Leaving the screen: W K-steps-listen (listening, stopped after HOME), number there again (d-steps-2). End of the workout: T says only that the watch does not want to listen then | NOT PROVEN: no run shows "stopped" and the number forgotten at the end of a workout; the code does it |
| 27 | First time after the update | MainActivity `askSteps`, `PermissionScreen` | W d-ask: "Steps", "See your daily steps while you rest.", Allow, Not now; T WatchLayoutTest (after "Workout saved" is gone) | PASS |
| 28 | Never in a workout | `ScreenSelector.select` | T WatchLayoutTest.theStepsQuestionNeverShowsInAWorkout; P large-21b: the rest stays | PASS |
| 29 | The workout starts while the question could show | `StepsRule.askWait`, `dropTouches` | W K-steps-link (no question at 12.7 s, there at 16.8 s), K-steps-tap (tap 286 ms after the change logged nothing) | PASS |
| 30 | The member says no | `stepsAnswered`, `askStepsPermission` | "Not now": W K-steps-ask, and d-no / d-no-over: 75 bpm in the middle, 4:55 counts down, no question | NOT PROVEN for one half: "Don't allow" in the system question was never tapped in a run |
| 31 | The watch cannot count steps | MainActivity 348 (`stepsCan != true`), `StepCount.ask` | Code only | NOT PROVEN: no test and no watch image without a step count |
| 32 | A new watch | `ScreenSelector` | T WatchLayoutTest.heartRateAndAlertsAreAskedBeforeSteps; P large-08 "1 of 2", large-09 "2 of 2", large-21 with no number | PASS |
| 33 | Nothing leaves the watch | StepCount.kt, MainActivity | T StepsPrivateTest (10 tests; one shows that the reader finds a leak); W: no app log line has the shown counts | PASS |
| 34 | The words are true | docs/legal/privacy.body.html, privacy-hi.body.html | The sentences stand in both files, section 4C: shown if allowed, not saved, not sent, turn it off in the watch's settings | WAITS: panel deploy, then a live read in both languages |
| 35 | The store forms are true | PRIVACY-AUDIT-2026-11-10.md | Forms read live on 23 Dec 2026, 23:27 IST. "Health apps" does not name ACTIVITY_RECOGNITION yet, because no uploaded build asks for it | WAITS: the release upload; "Health apps" needs the new permission |
| 36 | Only the steps change | the number is not in `WatchState.Snapshot`; the dim wait counts from `inputAt` | By code: T StepsPrivateTest.nothingThatIsSavedOrSentKnowsTheSteps, theScreenOnlyKeepsShowsAndForgetsTheNumber; the number changed on screen in W | NOT PROVEN: no run measured the time until the screen dims while steps come in |
| 37 | still works: countdown, -15 and +15 | `RoundSmall`, `WatchState.shiftRest` | T RestTapTest (-15, +15 at the edge), WatchLinkTest.minusFifteenPlusFifteenAndSkip (never under 1 s); C: that part of L07 is the same on 7 sizes, bright and dim. The phone code that takes -15 and +15 is not changed by this plan | PASS |
| 38 | still works: the exercise name and the "Saved" chip | `RestScreen` | P 198dp-L58 chip, 198dp-L50 name; T WatchLogTest.sentThenConfirmedShowsSavedForTwoSeconds; C: the name is the same | PASS |
| 39 | still works: effort screen | `EffortScreen` | T RestTapTest.theEffortScreenKeepsItsSkip; C: L06 is the same | PASS |
| 40 | still works: rest card in the notification list | RestAlerts.kt 238 | That line is not changed; what Skip does is in T WatchLinkTest | NOT PROVEN: no run opened the card and tapped its Skip. RestOnTimeTest, named in the plan, does not test it |
| 41 | still works: Rest is over | `RestOverScreen`, RestAlerts | T WatchLinkTest.aRestTwoSecondsOverBuzzesOnce and the others about one buzz; C: 02 and L09 are the same | PASS |
| 42 | still works: the older rest screen | `RestTimerScreen` | C: 01, 04, b1, b2, x3, x6 are the same; T WatchLinkTest.oldPhoneRestWorks | PASS |
| 43 | still works: next set and not saved screens | `TopBar` | C: L01 to L05, L11 to L18, L36, L39 are the same; no steps in W d-end-after, d-not-saved | PASS |
| 44 | still works: the phone's rest ends with the watch | phone: RestActionReceiver.kt, workoutPresence.ts | Phone code not changed by this plan | NOT PROVEN: no run has a watch and a phone together; restDone.test, named in the plan, tests Done, not this |
| 45 | still works: the first questions and the lock screen | `PermissionScreen`, `ScreenSelector` | C: 08, 09, 09b, 20, 20c are the same; T WatchLockTest | PASS |
| 46 | still works: a tap on the dim screen | MainActivity `dispatchTouchEvent` | T RestTapTest.theDimScreenTakesNoTap | PASS: UAT run 51430108458 (24 Dec 2026, 053378ab9), all 3 cloud watches: the waking tap on the line did not end the rest; a bright tap on the old place of Skip did not end it; the bright tap on the line did |
| 47 | still works: the open workout stays on screen | WorkoutService | None yet | PASS: UAT run 51430108458 (24 Dec 2026, 053378ab9), all 3 cloud watches: A-front, the wake after 75 s with the screen off shows MettleUp |

## Neighbours that still work

| Neighbour | Proof | Result |
|---|---|---|
| Set, warm-up, adjust, long name, pounds, reps only, effort, rest over, not saved | C: the same, pixel for pixel, 7 sizes, bright and dim | PASS |
| Older phone app screens, "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp" | C: the same | PASS |
| First-time set (empty boxes, hold with no time) | C: L43 to L46 are the same | PASS |
| Phone app | Between watch-first-sets and this build only What's new changed in the phone app | PASS |

## Not proven in the cloud

2 minutes on the owner's own watch, with his phone beside it:
1. Before a workout, open MettleUp on the watch and wait 3 seconds. "Steps" comes. Tap Allow. (On a second watch, or later: "Don't allow" must never bring it back.)
2. Start a workout on the phone and log one set. The rest screen shows the heart rate left and the steps right. Compare the steps with the watch's own step screen.
3. Let the watch dim. The steps stay at the same place on the right.
4. Tap the bottom line ("Next: ..."). The rest must end on the watch at once and on the phone in 2 seconds, with no bell.
5. In the next rest, open the rest card in the watch's notification list and tap Skip. The rest ends on both.
6. Finish the workout. No question about steps comes.
