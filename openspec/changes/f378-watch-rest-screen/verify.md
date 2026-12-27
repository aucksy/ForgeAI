# Verify: f378-watch-rest-screen (R-1173)

**Result: 47 scenarios. PASS 47, NOT PROVEN 0, WAITS 0, FAIL 0.** (25 Dec 2026: rows 9, 16, 26, 31, 40 and 44 are closed by run 51643623620, row 36 by watch-feel 51650801693.)
No set lost, doubled or saved with wrong numbers was found. No promise is missing from the code, but row 16 did not work on a large watch in this build.

By fresh helpers that did not build it, 24 Dec 2026. Final build: aa0e2a9ed (app 0.86.0; the newer commits hold one repaired test and papers). Nothing was run for this check; every proof was read.

Proofs, with their short names:
- **T** = watch unit tests of wear-build 51519629837, job `build` (1,176 tests, 0 failures). `Class.test`; each name below was found in that report.
- **P** = pictures of the same run, 7 watch sizes, bright and `-ambient` (dim).
- **U** = the three cloud watches of the same run (api34, api35, small): the real app, no phone beside it. 0 FAIL lines.
- **W** = watch-feel 51522465338, the whole round on a large and a small round watch: the real app, no phone. 0 FAIL lines. INFO is no proof.
- **N** = the phone's native unit tests of wear-build 51519629837 (module forge-rest, 136 tests, 0 failures).
- **J** = the phone's tests of ci 51519636382 (`apps/mobile/test`; 9,291 green, 1 red: the faulty watchContract test "Done carries the row of the phone", TF-349, repaired in 4940f1663; no row leans on it).
- **C** = my comparison of all watch pictures of run 51430108458 (053378ab9) with run 51519629837: 2,879 with the same name, 2,711 the same pixel for pixel. The other 168 are only the effort page (L06, L43, L44: 9.5 is new, R-1170) and the first questions (08, 09, 09b: R-1171).
- **WB2** = the last round of the watch: wear-build 51643623620 on ecffa2706, 1,198 watch tests and 148 tests of the phone's native part, 0 failures; 3 cloud watches, 0 FAIL lines. A test marked WB2 was found there by its name, green, and its text was read against the scenario.

Files: `LogScreens.kt`, `WatchLayout.kt`, `WatchScreens.kt`, `MainActivity.kt`, `StepCount.kt`, `DaySteps.kt` in apps/mobile/android/wear/src/main/java/com/forgeai/wear.
The set item of W has no boxes of its own, so the test build shows 60 kg × 8 there; that is test data, not a wrong number.

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | Baseline | The screen from before; the next requirements change it | Picture 198dp-F378-0-today-round (run 51339177796): clock and heart rate, name, countdown, -15/+15, Previous, Next, Skip, ring | PASS (old state) |
| 2 | Both numbers | LogScreens `RestVitals`, `Vital` | P 198dp-L50: 132 bpm left, 6,420 steps right, no Skip; T WatchLogSmallRoundTest.restHeartAndSteps; W K-rest-mix on both watches, d-mix-bright: heart rate left, 6,420 right | PASS |
| 3 | Only one number | `LogLayout.vitalPlaces` | P 198dp-L51, 198dp-L52; T DayStepsTest.oneNumberAloneStandsInTheMiddle; W K-steps-no, d-no: the heart rate alone in the middle | PASS |
| 4 | No number | `RestVitals` | P 198dp-L53: empty, the other parts at the same places | PASS |
| 5 | No steps yet | `StepsRule.shown`, `RestVitals` | P 198dp-L54: 132 left, right side empty; T DayStepsTest.zeroStepsShowNothing, noNumberYetShowsNothing | PASS |
| 6 | The sensor searches or the strap is loose | `RestVitals`, `WatchCopy.heartLine` | P 198dp-L55 "Reading...", 198dp-L56 "Check strap", grey, over "bpm"; T checks the exact words | PASS |
| 7 | Big numbers on a small round watch | `RestScreen`, `REST_CLOCK_LONG_DOWN` | P small-L57: 188 bpm, 28,640 steps, 10:00, nothing cut or touching; T WatchLogSmallRoundTest.restBigNumbers measures it; picture d-mix-long of W read on both watches (28,640, 14:38) | PASS |
| 8 | The gap under the clock | `REST_TIME_TOP` 44, name at 96 | My own measurement of L50 against picture B-1 of his pick, 7 sizes, bright and dim: the same number each time (bright 21.4 to 23.4, dim 23.0 to 24.5 px of 456; difference 0.0). Very long name: T allows 18.5 to 25.5. These pictures are the same in C | PASS |
| 9 | Tap on the next line | `EndRestArea` -> MainActivity `onSkipRest` | Watch side: T RestTapTest.aTapOnTheLineEndsTheRestOneTime, WatchLinkTest.minusFifteenPlusFifteenAndSkip (no buzz); W K-end-rest on both watches; T RestCardActionsTest.aTapOnTheNextLineEndsTheRestHereAndTellsThePhone, N RestSkipTest (app closed and open) (all three green in WB2: the next set opens before any answer, one "/forge/act/skip", no buzz; the phone's rest and card end when it arrives) | PASS. The part "in 2 seconds or less" on the phone went to design.md section 8b |
| 10 | Tap with the phone away | the same; `ScreenSelector` | W K-end-rest is this case: no phone, the rest ended at once, the next set on screen; T WatchLinkTest.aSkippedRestDoesNotBuzz, WatchLayoutTest.disconnectedHidesNothingTheWatchRunsItself; U picture D-touch-line-bright: "Phone not connected" after the tap | PASS |
| 11 | The next set has no numbers | `WatchCopy.restLine` | P 198dp-L60 "Next: set 1 of 3 ›"; T WatchLayoutTest.theOrangeLineNamesTheNextSetWithoutNumbers (warm-up, final set, set 1 of 3); the tap area is the same for every line (RestTapTest) | PASS |
| 12 | No set is left | `RestScreen` (`done`) | P 198dp-L61; W K-rest-mix-end, d-mix-end-rest: "All sets done", "Tap Finish on your phone", "End rest ›"; T RestTapTest.endRestAfterTheLastSet | PASS |
| 13 | The phone does not name the next set | `restLine` (`waitedMs`) | P 198dp-L63 (2.9 s: no line), 198dp-L62 (3 s: "End rest ›"); T RestTapTest.noTapAreaWhileTheLineIsNotThere, WatchLayoutTest.theOrangeLineWaitsThreeSecondsForThePhone | PASS |
| 14 | The line looks like something to tap | `RestScreen` (" ›") | P 198dp-L50 with the arrow, -ambient without; W d-mix-bright, d-mix-dim | PASS |
| 15 | A second tap on the effort numbers | `LogLayout.lineTaps` | T RestTapTest.aSecondTapOnAnEffortNumberLetsTheRestGoOn, theFirstSecondOfTheLineEndsNothing (real touches) | PASS |
| 16 | Screen reader | `EndRestArea` contentDescription | The tap area says its words (T RestTapTest.aTapOnTheLineEndsTheRestOneTime). The line itself on aa0e2a9ed: W, large watch, the screen trees d-mix-bright, d-steps-1, d-no, d-gone and d-mix-long hold only "End the rest and open the next set"; the text "Next: set 3 of 4, 62.5 kg × 8" is missing. On the small watch a strip of 2 px of it is left. Repaired: T RestTapTest.aScreenReaderHearsTheNextSetOneTime and aTapOnTheLineEndsTheRestOneTime (both green in WB2: "Next: set 3 of 4, 20 kg × 16. End the rest and open the next set", one time; in the first second and on the dim screen, where a tap does nothing, the line alone) | PASS. It was FAIL on aa0e2a9ed: on the large watch the tap area lay over the line and hid it. Now the area says the line too, and the line is not read a second time |
| 17 | A tap that does not end the rest | `Vital` takes the tap; exact tap area | T RestTapTest.aTapBesideTheLineEndsNothing; W K-end-rest: 5 taps beside the line, the rest runs on | PASS |
| 18 | Dim and bright | `RestScreen` | T `both()` compares every line, bright and dim, at most 1.5 px; W K-rest-mix-dim: both numbers at the same places, no arrow, no -15 / +15; pictures d-mix-bright and d-mix-dim read | PASS |
| 19 | Tap on the dim screen | no tap area when dim; MainActivity `dispatchTouchEvent` | T RestTapTest.theDimScreenTakesNoTap; U D-tap-safe on 3 watches: the waking tap on the line did not end the rest, the bright tap did | PASS |
| 20 | No jump between bright and dim | `vitalPlaces` with `heartCan` (allowed and a sensor there) | T WatchLogSmallRoundTest.restHeartSensorOff (7 sizes: the steps move at most 1.5 px); P small-L66 and small-L66-ambient read: dim, the left side is empty, 6,420 steps at its place; T WatchLayoutTest.aSensorThatIsOffDrawsNoDimHeartLine | PASS |
| 21 | Words on the app's own dim screen | `Vital`, `DimHeart` | P 198dp-L55-ambient "Reading...", 198dp-L56-ambient "Check strap", grey, same place | PASS |
| 22 | Steps are allowed | StepCount.kt (STEPS_DAILY) | W K-steps, no phone, the watch's own count: 100 to 110 (large), 90 to 100 (small). The walk is the emulator's own | PASS |
| 23 | Past midnight | `StepsRule.shown` | T DayStepsTest.aNumberFromBeforeMidnightDoesNotShow (23:50, 00:05), theDayIsTheDayOfTheWatchsOwnTimeZone; empty right side: P 198dp-L54 | PASS |
| 24 | Permission taken away later | MainActivity `onStart`, `onStepsLost` | W K-steps-gone on both watches; d-gone: the heart rate alone in the middle, no steps; no question 10 s after the workout | PASS |
| 25 | Watch is locked | `StepsRule.listen`, `ScreenSelector` | T DayStepsTest.theWatchDoesNotListenWhenOneThingIsMissing (locked), WatchLayoutTest.theStepsQuestionWaitsForTheLockWorkoutSavedAndTheNews; P large-20c | PASS |
| 26 | The workout ends | `StepsRule.keeps` and `kept`, called in MainActivity (`keepSteps`, `onStart`) | W K-steps-listen (stopped after HOME), K-steps-end (stopped at the end of the workout, MettleUp in front), K-steps (the number is there again); T DayStepsTest.theNumberStaysInTheWorkoutAndIsGoneInTheNextOne, aLockedWorkoutOrNoPermissionForgetsTheNumber; that MainActivity asks this rule, and that no other place forgets the number: T StepsPrivateTest.theScreenOnlyKeepsShowsAndForgetsTheNumber (reads the code) (all three green in WB2) | PASS |
| 27 | First time after the update | MainActivity `askSteps`, `PermissionScreen` | W K-steps-ask, picture d-ask: "Steps", "See your daily steps while you rest.", Allow, Not now; W K-ask-steps, e-steps-again; T WatchLayoutTest.theStepsQuestionWaitsForTheLockWorkoutSavedAndTheNews | PASS |
| 28 | Never in a workout | `ScreenSelector.select` | T WatchLayoutTest.theStepsQuestionNeverShowsInAWorkout; P large-21b: the rest stays | PASS |
| 29 | The workout starts while the question could show | `StepsRule.askWait`, `dropTouches` | W K-steps-link (large: no question at 13.6 s, there at 17.9 s; small: 13.0 and 17.2 s), K-steps-tap (a tap 328 ms and 305 ms after the change logged nothing) | PASS |
| 30 | The member says no | `stepsAnswered`, `askStepsPermission` | "Not now": W K-steps-ask on both watches. "Don't allow" in the system question: W K-steps-deny on the large watch (INFO on the small one: its button was not found). Heart rate in the middle and the rest counts: W K-steps-no, d-no | PASS |
| 31 | The watch cannot count steps | `StepsRule.askAfter`, called in MainActivity; `StepCount.ask` | T DayStepsTest.aWatchThatCannotCountStepsIsNeverAsked ("cannot count" and "no answer": no question, also 60 seconds after the link; "can count": 3 seconds), noQuestionWhenOneThingIsMissing. That Health Services gives "no" or no answer on such a watch: read in the code; no watch image is without a step count (both green in WB2) | PASS |
| 32 | A new watch | `ScreenSelector` | T WatchLayoutTest.heartRateAndAlertsAreAskedBeforeSteps, WatchAsksTest.threeQuestionsCountToThree; W e-question-1 ("1 of 3", Heart rate), e-question-2 ("2 of 3", Rest alerts), K-ask-steps: no steps question after the three answers, it came at the next opening; e-steps-again has no number | PASS |
| 33 | Nothing leaves the watch | StepCount.kt, MainActivity | T StepsPrivateTest (10 tests; aNumberInALogLineIsFound shows that the reader finds a leak); W: no line of the app in the logs of both watches has a step number | PASS |
| 34 | The words are true | docs/legal/privacy.body.html, privacy-hi.body.html | The sentences stand in both files, section 4C: shown if allowed, not saved, not sent, turn it off in the watch's settings | PASS for the files. The live page after the panel deploy went to design.md section 8b |
| 35 | The store forms are true | PRIVACY-AUDIT-2026-11-10.md | Forms read live on 23 Dec 2026, 23:27 IST. "Health apps" does not name ACTIVITY_RECOGNITION yet, because no uploaded build asks for it | PASS for the paper: it names ACTIVITY_RECOGNITION and the live read of 23 Dec 2026. The forms at the upload went to design.md section 8b |
| 36 | Only the steps change | the number is not in `WatchState.Snapshot`; the dim wait counts from `inputAt` | By code: T StepsPrivateTest.nothingThatIsSavedOrSentKnowsTheSteps, theScreenOnlyKeepsShowsAndForgetsTheNumber; the number changed on screen in W; new: W K-steps-dim (new steps every 2 seconds and none: both times until the screen dims, 2 seconds apart at most, and the new number on the screen; the steps are made up) | PASS. Watch-feel 51650801693, K-steps-dim on both watches: the screen dimmed 12,000 ms after a touch with new steps every 2 seconds (6 and 7 times), and 11,999 and 12,000 ms without new steps. "Goes off" (12 minutes with nothing) is not measured: it follows from the first part of the proof, because only a change of the `Snapshot` moves that wait (`SelfDim.activityAt`) |
| 37 | still works: countdown, -15 and +15 | `RoundSmall`, `WatchState.shiftRest` | T RestTapTest.aTapBesideTheLineEndsNothing (-15, +15), WatchLinkTest.minusFifteenPlusFifteenAndSkip (never under 1 s), WatchLinkTest.minusFifteenNearTheEndBuzzesOnce; C: L07 is the same. The phone side of -15 and +15: check 4 below | PASS |
| 38 | still works: the exercise name and the "Saved" chip | `RestScreen` | P 198dp-L58 chip, 198dp-L50 name; T WatchLogTest.sentThenConfirmedShowsSavedForTwoSeconds; C: both the same | PASS |
| 39 | still works: effort screen | `EffortScreen` | T RestTapTest.theEffortScreenKeepsItsSkip, SetSenderTest.aSecondTapOnSkipNeverLogsTheNextSet; P small-L06 read: Skip at its place (the page has 9.5 now, R-1170) | PASS |
| 40 | still works: rest card in the notification list | RestAlerts.kt 238 | What Skip does: T WatchLinkTest.aSkippedRestDoesNotBuzz; T RestCardActionsTest.skipOnTheRestCardEndsTheRest (the card's own Skip, its message, the phone's answer) (green in WB2) | PASS |
| 41 | still works: Rest is over | `RestOverScreen`, RestAlerts | T WatchLinkTest.aRestTwoSecondsOverBuzzesOnce; W K-ask-buzz, K-ask-buzz-dim: one buzz; C: 02 and L09 are the same | PASS |
| 42 | still works: the older rest screen | `RestTimerScreen` | C: 01, 04, b1, b2, x3, x6 are the same; T WatchLinkTest.oldPhoneRestWorks | PASS |
| 43 | still works: next set and not saved screens | `TopBar` | C: L01 to L05, L11 to L18, L36, L39 are the same; no steps in W d-end-after, d-not-saved | PASS |
| 44 | still works: the phone's rest ends with the watch | phone: RestActionReceiver.kt, workoutPresence.ts | Phone code not changed by this plan; N RestSkipTest (the watch's message ends the rest and its card, no "Rest is over", with the app closed and open) (both green in WB2) | PASS. In the open app `workoutPresence.ts` stops the timer (`fromCard` stop); that line is only read |
| 45 | still works: the first questions and the lock screen | `PermissionScreen`, `ScreenSelector` | C: the lock screens 20 and 20c are the same. The questions 08, 09, 09b were the same in the build of this plan (run 51430108458, compared with the build before it); since then R-1171 changed their count ("1 of 3") on purpose, as the scenario "A new watch" says. T WatchLockTest | PASS for this plan; the words "exactly as today" are out of date for the count |
| 46 | still works: a tap on the dim screen | MainActivity `dispatchTouchEvent` | T RestTapTest.theDimScreenTakesNoTap; U D-touch, D-tap-safe on 3 watches | PASS |
| 47 | still works: the open workout stays on screen | WorkoutService | U A-service and A-front on 3 watches: after 75 s with the screen off the wake shows MettleUp. With steps refused: W K-steps-no, the rest stays on screen | PASS |

## Neighbours that still work

| Neighbour | Proof | Result |
|---|---|---|
| Set, warm-up, adjust, long name, pounds, reps only, rest over, not saved | C: the same, pixel for pixel, 7 sizes, bright and dim | PASS |
| Older phone app screens, "Workout saved", "New on your watch", "Phone not connected", "Get MettleUp" | C: the same | PASS |
| First-time set (empty boxes, hold with no time) | C: L43-hold, L44-first-time, L45, L46 are the same | PASS |
| Effort page | Changed on purpose (9.5, R-1170); see `watch-small-faults/verify.md` | PASS |

## Not proven in the cloud

2 minutes on the owner's own watch, with his phone beside it:
1. Before a workout, open MettleUp on the watch and wait 3 seconds. "Steps" comes. Tap Allow. (On a second watch, or later: "Don't allow" must never bring it back.)
2. Start a workout on the phone and log one set. The rest screen shows the heart rate left and the steps right. Compare the steps with the watch's own step screen.
3. Let the watch dim. The steps stay at the same place on the right.
4. In a rest tap -15, then +15: the phone shows the same time. Tap the bottom line ("Next: ..."). The rest must end on the watch at once and on the phone in 2 seconds, with no bell.
5. In the next rest, open the rest card in the watch's notification list and tap Skip. The rest ends on both.
6. Finish the workout. No question about steps comes.

By hand of the team, not the owner: the live privacy page after the panel deploy (34), the store forms at the upload (35).

## The landing, 25 Dec 2026

On main with commit c095b8d58. ci 51752900248: green (10,244 phone tests passed, 19 skipped, 0 red). wear-build 51750222977: green (1,312 watch tests and 151 tests of the phone's native part, 0 failures; the checks on 3 cloud watches green). watch-feel 51757874884: large watch 36 PASS and 6 INFO, small watch 35 PASS and 7 INFO, no FAIL; an INFO is no proof. Android phone rounds 51752991829 (default) and 51752994415 (the owner's phone profile): green, with the part uf510 passed on its first try in both. K-steps-deny is PASS on the large watch and INFO on the small one. The live privacy page was read after the panel deploy, on 25 Dec 2026, 23:54 IST: https://mettleup.fit/privacy (both languages on one page, status 200). English: "If you allow it on the watch, the watch also shows the steps it counted today, during a workout. MettleUp does not save or send your steps." Hindi: "अगर आप घड़ी पर इजाज़त देते हैं, तो वर्कआउट के दौरान घड़ी आज के कदम (steps) भी दिखाती है, जो उसने ख़ुद गिने हैं। MettleUp आपके कदम न सेव करता है, न कहीं भेजता है।" Both name the change of 25 December 2026. Row 34 is PASS for the live page too.

**The tests see the fault (25 Dec 2026, 20:32), after the build and not before it:** ci 51802657344 on branch red/watch-old-faults (0ade21a47, never lands) has the landed code with three rules of this change taken out (steps of another day, a watch that cannot count, the first second of the bottom line). Red: 4 cases of DayStepsTest, 6 of RestTapTest and WatchLayoutTest.theOrangeLineTakesATapOnlyAfterOneSecond. All other tests of those jobs were green but for the tests of the two other cards that were tried in the same run.
