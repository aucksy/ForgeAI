# Verify: watch-rest-offers (R-1412)

A fresh checker who did not build it, 30 Dec 2026, on commit a8fcb2254. The new tests and the cloud checks of this change were read line by line; of the older ones the most important were read too. Results come from the reports and logs of the runs.

**Taken by name and green result only, body not opened** (all older than this change): Days `aNumber...`/`zeroSteps...`/`noNumberYet...`; Asks `threeQuestionsCountToThree`; RestTap `aTapOnTheLineEndsTheRestOneTime`; the bodies of the Screens tests; and the scripts of K-rest-mix, K-end-rest, K-steps-gone, K-steps-link, K-steps-tap, K-ask-first, K-ask-after, K-ask-middle, K-ask-open, K-ask-steps, K-ask-settings, K-ask-revoked, K-offer-tap (their result lines were read). These carry only untouched scenarios, except K-steps-gone in row 11.

## Where the proof comes from
- **RED** = wear-build.yml 52560059433 on 3f28ed7d1 (new tests, old app). Red on purpose: 1,433 tests, 34 failed, and all 34 are new cases: 4 in RestTapTest, 1 in RestTickTest, 1 in WatchAsksTest, 4 pictures on each of 7 watch sizes. No old test failed.
- **WATCH** = wear-build.yml 52573531266 on bb9088d07, green. Report `wear-unit-tests`: 1,433 tests of the watch app, 0 failed, 0 skipped. The three pretend watches: 56, 55 and 55 different checks PASS, 0 failed.
- **FEEL** = watch-feel.yml 52593566902 on f60d9319f, green, with the app of WATCH. Large and small watch: 42 PASS, 6 INFO, 0 failed on each. The INFO lines: K-heart-now, K-rest-mix-long, K-rest-strap, K-front-no-alerts, K-hold-control, K-ask-twice.
- **QUICK** = quick check 52579897911 on 60751dc5b, green (4,960 phone tests, the help article test, watchContract.test.ts alone).
- **The same app:** between bb9088d07 and a8fcb2254 no file of the watch app or its tests changed; only papers, the help article and scripts/ci/watch_feel.sh.
- **Pictures that were opened**, in D:/Brain/Handoffs/2026-12-23-new-setup/watch-turn-on/: verify-1412-large-watch.png and verify-1412-small-watch.png (11 pictures of FEEL each), verify-1412-drawn-and-neighbours.png (14 drawn pictures of the small size from WATCH, 4 of FEEL).
- **FEEL2** = watch-feel.yml run 52745205135, 30 Dec 2026, green: the same watch app (built in 52573531266) with five new checks for rows 6, 9 and 10. Large and small watch: 45 PASS, 0 failed each.
- **WEAR2** = wear-build.yml run 52745210419 on a175cbac5 (main cf8c6ad60 inside), green.
- **FEEL3** = watch-feel.yml run 52764871532, 30 Dec 2026, green, scripts of 13bf57459, the same watch app: large and small watch 47 PASS, 0 failed each. It holds the checks of FEEL and FEEL2 again, and two new ones for row 6.
- **FEEL4** = watch-feel.yml run 52821014969, 31 Dec 2026, green, scripts of d7b2cee9d, the same watch app: large and small watch 48 PASS, 6 INFO, 0 failed each. It holds one new check for row 9, K-rest-offer-quick.
- **LAND** = the whole run of ci.yml 52772413472 on land/watch-rest-offers, green; on main as 63d8809d9.
- Rows 6 and 10 were graded by a second fresh checker on 30 Dec 2026 from the raw results of FEEL3. Row 9 was NOT PROVEN then; a third fresh checker graded it again on 31 Dec 2026 from the raw results of FEEL4.

Short names: RestTap = RestTapTest, Asks = WatchAsksTest, Link = WatchLinkTest, Lock = WatchLockTest, Days = DayStepsTest, Screens = WatchScreensRenderTest, all in WATCH. L.. = a picture test of WatchLogRenderTest in WATCH, bright and dim on 7 sizes. K-.. = a check in FEEL, on both watches. "Read" = seen in the code, not run.

## Every scenario

### watch-rest-screen, ADDED

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 1 | O1 heart rate is on, steps were never answered | WatchAsks.kt `restOffer`; LogScreens.kt `RestScreen`, `RestOffer` | Asks `theRestOffersOneThingThatWasNeverAnswered`; L75 (place, words, "steps"); K-rest-offer (button at its place). Picture d-offer: 75 bpm left, "Turn on" with footprints and "steps" right (WATCH 52573531266, FEEL 52593566902) | PASS |
| 2 | O2 they tap it and allow | MainActivity.kt `allowInRest`, `allowSteps`, `askStepsPermission` | K-rest-offer: the box opened, after "Allow" the button is gone and the same rest counts on (595 to 581 s large, 594 to 581 s small). Picture d-offer-allowed: 70 bpm and 100 steps, 9:40. Log: "steps: listening" right after the answer (FEEL 52593566902) | PASS |
| 3 | O3 they say no | MainActivity.kt `askStepsPermission`, `stepsAnswered`, `refreshOffers` | This rest: K-rest-offer-no (button gone, answer saved, heart rate in the middle), picture d-offer-refused. A later rest: K-steps-no (answer saved, a new start and a new rest: heart rate in the middle); Asks: "both are answered" gives nothing (WATCH 52573531266, FEEL 52593566902) | PASS |
| 4 | O4 a new watch | WatchAsks.kt `restOffer`; `vitalPlaces`; MainActivity.kt `ask` | Asks (heart rate first; steps when heart rate is answered); RestTap `aTapOnTheOfferOpensItsBox` (heart rate in the middle takes the tap); L76, picture: one button, "heart rate", in the middle. Limit, known and accepted: "Turn on" for heart rate was never tapped on a watch with a heart sensor, so the change to the steps button after that answer is proven only by the rule test (WATCH 52573531266) | PASS |
| 5 | O5 a second tap on Done | LogScreens.kt `offerAt`; `LogLayout.lineShownAt`, `lineTaps` | RestTap `theFirstSecondOfTheOfferOpensNothing`: 0.3 s after the start two taps, one where Done was, open nothing and the rest goes on; after 1.4 s a tap opens it. Red on the old app only because it has no button (WATCH 52573531266) | PASS |
| 6 | O6 the box closes with no answer | WatchAsks.kt `isAnswer`; MainActivity.kt `closeBox`, `boxGone` | FEEL3, both pretend watches, the box opened from "Turn on steps" in a rest. K-rest-offer-new: the box was in front, 8 s later the item of a new workout came, and 10 ms after it MettleUp was called to the front and the box was gone. K-rest-offer-again: HOME, then a new opening; the box was gone. Both times no answer was saved on the watch, the same rest showed "Turn on" again, and so did the next rest (298, 363 large; 252, 307 small). Pictures opened, both watches: d-offer-new-set, d-offer-new-next, d-offer-again-box, d-offer-again-rest, d-offer-again-next. Limits: the new opening was a start command, not a finger on the watch face; "Turn on" for heart rate was not run. Also Asks `aBoxThatWasClosedForHimIsNoAnswer`; Link `aWorkoutClosesTheAllowBoxWithoutTheLink`; K-ask-dialog (WATCH 52573531266, FEEL3 52764871532) | PASS |
| 7 | O6b they swipe the box away | MainActivity.kt `ask`, `askStepsPermission`; WatchAsks.kt `isAnswer` | K-ask-swipe: the swipe closed the box and the question is saved as answered. That was the heart rate box of the calm page; the box from a rest gives its answer to the same function (FEEL 52593566902) | PASS |
| 8 | O7 no button | LogScreens.kt `RestScreen`; WatchAsks.kt `restOffer` | RestTap `noOfferWhereItDoesNotBelong` (dim, set page, effort question, "Rest over", a number that shows already); L75 to L78 dim; Asks (no sensor, cannot count, no word yet); locked: Lock `theLockComesFirstOnTheWatch` and `aLockedItemIsNoWorkoutOnTheWatch`. Pictures L75 and L76 dim: no button (WATCH 52573531266) | PASS |
| 9 | O8 a double tap on the answer | MainActivity.kt `boxGone` (`dropTouches`, half a second) | FEEL4, both pretend watches, read from the raw log. **K-rest-offer-quick:** "Allow", then tap after tap on the orange line under the box. The try that counts, large: 10 taps, Android dropped the first 2, the other 8 went on to MettleUp, about 170 to 435 ms after it came in front; the last 4 came when the box was gone completely. Small: 9 taps, Android dropped 1, the other 8 went on, about 180 to 430 ms after; the last 3 with the box gone. All inside the half second. The rest went on (picture d-offer-quick-after, opened on both: 9:38), one answer, no second box, no set logged; a later tap on the same place ended the rest. **That it is MettleUp's half second that stops them:** in 3 other tries (1 large, 2 small) the taps went on a little longer. There too the early taps did nothing, and the first tap 520 to 560 ms after the answer ended the rest. **K-rest-offer-twice and K-rest-offer-twice-no** (two taps on the same place, "Allow" and "Don't allow"): one answer, no second box, the rest goes on, no set logged; Android dropped the second tap in all 4, as in FEEL3. Limits: MettleUp writes no log line when it throws a tap away, so "went on to MettleUp" means that Android logged no drop. The tap after tap was run for "Allow" only; "Don't allow" goes through the same `boxGone`. A tap later than the half second is a new tap and may end the rest. Pretend watches, not a finger on a real one (FEEL3 52764871532, FEEL4 52821014969) | PASS |
| 10 | O9 the rest or the workout ends under the box | MainActivity.kt `boxGone`, `dimNow`; nothing closes the box | FEEL3, both pretend watches. The rest ends: K-rest-offer-end: one "rest buzz" line on each watch, in the second in which the rest ended (14:05:41 large, 14:12:15 small), 5 and 9 s before the answer; the box was still in front; after "Don't allow" the set page, nothing logged. Finish on the phone: K-rest-offer-finish: the item came under the open box (14:07:54 and 14:14:38), the box stayed until "Don't allow" (14:08:00 and 14:14:48), then the page with no workout; no low brightness was asked for. Pictures opened, both watches: d-offer-end-box and d-offer-finish-box (the box), d-offer-end-after (the bright set page with Done), d-offer-finish-after ("Start a workout on your phone" with "Turn on steps", bright). Limit: the buzz is the app's own log line; a pretend watch cannot be felt (FEEL3 52764871532) | PASS |
| 11 | O10 answered before | WatchAsks.kt `restOffer`; MainActivity.kt `refreshOffers` | "Not now" before: K-steps-ask, then K-steps-no (no button in the rest). Allowed once and off now: K-steps-gone (heart rate in the middle). The calm page: picture e-offer-link has "Turn on steps". Heart rate: the rule test only (FEEL 52593566902) | PASS |
| 12 | still works: the orange line ends the rest | LogScreens.kt `EndRestArea`, `ExactTouch` | RestTap `theLineStillEndsTheRestAboveTheOffer` (3 taps on the line end it; a tap in the gap does nothing; no box) and `aTapOnTheLineEndsTheRestOneTime`; K-end-rest (WATCH 52573531266, FEEL 52593566902) | PASS |
| 13 | still works: the places of heart rate and steps | LogScreens.kt `vitalPlaces` | Days `bothNumbersStandSideBySide`, `oneNumberAloneStandsInTheMiddle`; L50 to L52; K-rest-mix (WATCH 52573531266, FEEL 52593566902) | PASS |
| 14 | still works: a workout closes the Allow box | WatchState.kt `onWorkout`; MainActivity.kt `closeBox` | Link `aWorkoutClosesTheAllowBoxWithoutTheLink`; K-ask-dialog (the set shows, nothing saved, then the same question). A box opened from a rest: row 6 (WATCH 52573531266, FEEL 52593566902) | PASS |
| 15 | still works: the calm page and its questions | MainActivity.kt `refreshOffers` | K-steps-ask, K-steps-deny, K-ask-steps, K-ask-after, K-offer; pictures d-ask and e-offer (FEEL 52593566902) | PASS |

### watch-rest-screen, MODIFIED

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 16 | Both numbers | LogScreens.kt `RestVitals` | L50 (words "132", "bpm", "6,420", "steps"); K-rest-mix (no Skip) (WATCH 52573531266, FEEL 52593566902) | PASS |
| 17 | Only one number | `vitalPlaces` | L51, L52 with pictures; Days `oneNumberAloneStandsInTheMiddle`; K-steps-no (WATCH 52573531266, FEEL 52593566902) | PASS |
| 18 | No number | `vitalPlaces` | L53 with picture; Days `noNumberHasNoPlace` (WATCH 52573531266) | PASS |
| 19 | No steps yet | `vitalPlaces`; StepsRule | L54 with picture; Days `noNumberYetShowsNothing`, `zeroStepsShowNothing` (WATCH 52573531266) | PASS |
| 20 | The sensor searches or the strap is loose | `RestVitals` | L55 "Reading..." and L56 "Check strap", with pictures. The pretend watch cannot leave the wrist (K-rest-strap INFO) (WATCH 52573531266, FEEL 52593566902) | PASS |
| 21 | Big numbers on a small round watch | `RestVitals`, `RestScreen` | L57 on 7 sizes, picture of the small one: 188, 28,640 and 10:00, nothing touches (WATCH 52573531266) | PASS |
| 22 | First time after the update | MainActivity.kt; StepsRule `askAfter` | K-steps-ask; picture d-ask has the exact words. After "Workout saved": Days `theQuestionWaitsThreeSecondsAndFifteenAfterAStartByThePhone` (rule only) (WATCH 52573531266, FEEL 52593566902) | PASS |
| 23 | Never in a workout | StepsRule `askAfter`; `RestOffer` | Days `noQuestionWhenOneThingIsMissing`; K-ask-first and K-ask-open (6 looks each, always the set); the button opens nothing without a tap: rows 2 and 5 (WATCH 52573531266, FEEL 52593566902) | PASS |
| 24 | The workout starts while the question could show | MainActivity.kt `noteLinkStart`, `dropTouches` | K-steps-link, K-steps-tap (FEEL 52593566902) | PASS |
| 25 | The member says no | MainActivity.kt `stepsAnswered` | K-steps-ask, K-steps-deny, K-steps-no (FEEL 52593566902) | PASS |
| 26 | The watch cannot count steps | StepsRule `askAfter` | Days `aWatchThatCannotCountStepsIsNeverAsked` (WATCH 52573531266) | PASS |
| 27 | A new watch | WatchAsks.kt `stepNow` | Asks `threeQuestionsCountToThree`; K-ask-after ("1 of 3"), K-ask-allow, K-ask-swipe ("2 of 3"), K-ask-steps (steps at the next opening) (WATCH 52573531266, FEEL 52593566902) | PASS |

### watch-workout, MODIFIED

| # | Scenario | Built | Proof | Result |
|---|---|---|---|---|
| 28 | MettleUp in front | WatchState.kt `onAlarm`; Bridging.kt `tagsFor` | K-ask-buzz and K-ask-buzz-dim: one buzz, 304 or 305 ms after the end; BridgingTest `theCountdownStaysAwayUntilTheAlertsQuestionIsAnswered` (WATCH 52573531266, FEEL 52593566902) | PASS |
| 29 | MettleUp closed, phone near | WatchState.kt; Bridging.kt | In parts: Link `aRestThatEndsOnThePhoneFirstBuzzesOnce`; the same BridgingTest ("Rest is over" still comes). No cloud watch has a phone (WATCH 52573531266) | PASS |
| 30 | MettleUp closed, phone away | WatchState.kt `onAlarm` | Link `aLateAlarmStillBuzzes` (90 s late buzzes, over 5 minutes is silent); K-ask-buzz-closed (WATCH 52573531266, FEEL 52593566902) | PASS |
| 31 | The alerts question is still left | Bridging.kt; WatchAsks.kt `alertsLeft` | The same BridgingTest (WATCH 52573531266) | PASS |
| 32 | A member without MettleUp Plus rests | WatchAsks.kt `alertsLeft` | Lock `aLockedMemberKeepsThePhonesCountdown`, both halves (WATCH 52573531266) | PASS |
| 33 | Not now to alerts, a rest starts | Bridging.kt `tagsFor` | The same BridgingTest, its "Not now" lines (WATCH 52573531266) | PASS |
| 34 | No heart rate | LogScreens.kt `RestScreen` | L76 with picture (button, no number); RestTap `aTapOnTheOfferOpensItsBox`; after the answer L53: an empty place. Not tapped on a watch with a heart sensor, see row 4 (WATCH 52573531266) | PASS |
| 35 | V1 a member said "Not now" on the first day | WatchAsks.kt `offer` | K-offer step 3, picture e-offer; Screens `offerOnTheCalmPage`; K-ask-revoked, then K-offer (allowed and taken away) (WATCH 52573531266, FEEL 52593566902) | PASS |
| 36 | V2 the same question again | MainActivity.kt `openOffer`, `skipOffer` | K-offer steps 4 to 9; Screens `offeredQuestion`; Asks `notNowToAlertsPutsTheAlarmsOffToo` (WATCH 52573531266, FEEL 52593566902) | PASS |
| 37 | V17 "Not now" to heart rate or steps rests for 30 days | WatchAsks.kt `rests`, `startRest` | Asks `aButtonThatRests`, `theDateOfNotNowIsSavedReadAndForgotten` (WATCH 52573531266) | PASS |
| 38 | V3 Android does not ask any more | WatchAsks.kt `needsSettings`, `noBox` | Asks `whenAndroidShowsNoBoxAnyMoreThePageLeadsToTheSettings`, `aNoFasterThanAFingerHadNoBox`; K-offer step 8 (settings, back, button gone) (WATCH 52573531266, FEEL 52593566902) | PASS |
| 39 | V4 nothing to offer | WatchAsks.kt `offer`, `offerReady` | Asks `theOfferIsTheBiggestLossFirst`, `theButtonWaitsForTheQuestions`; Lock `afterALockedWorkoutNothingIsAsked`; Screens, the "27-no-offer" pages (WATCH 52573531266) | PASS |
| 40 | V5 a workout comes | MainActivity.kt `closeBox`, `dropTouches` | K-offer-tap, K-steps-tap, K-ask-middle, K-ask-dialog, K-ask-settings; K-offer steps 10 and 12 (FEEL 52593566902) | PASS |
| 41 | V6 the page stays calm | WatchScreens.kt | Screens `offerOnTheCalmPage`, `offerWaitsWithNoJump`, 7 sizes, bright and dim (WATCH 52573531266) | PASS |
| 42 | still works: the first questions | WatchAsks.kt; MainActivity.kt | K-ask-after, K-ask-swipe, K-ask-dialog, K-ask-steps; BridgingTest (WATCH 52573531266, FEEL 52593566902) | PASS |
| 43 | still works: the calm page with nothing off | WatchScreens.kt | Screens "27-no-offer": no button. No pixel comparison was made; this change has no line in that page (WATCH 52573531266) | PASS |
| 44 | still works: the other pages with no workout open | WatchScreens.kt | Screens "27-no-offer" for lock, saved, not connected, news, missing app (WATCH 52573531266) | PASS |

44 scenarios: 44 PASS, 0 failed, 0 NOT PROVEN.

## Every neighbour of the impact map

| Neighbour | Proof | Result |
|---|---|---|
| `RestScreen`: the orange line ends the rest | The 11 old cases of RestTapTest are green in WATCH and in RED; K-end-rest; row 12 | PASS |
| `vitalPlaces`: the places of heart rate and steps | DayStepsTest (18), L50 to L57 and L66; K-rest-mix, K-rest-mix-dim | PASS |
| `mayOpenBox`: a workout closes the Allow box | Link `aWorkoutClosesTheAllowBoxWithoutTheLink`; K-ask-dialog; watchContract.test.ts in QUICK (each box still asks the gate first) | PASS |
| `refreshOffers`: the calm page and its questions | WatchAsksTest (22); K-steps-ask, K-steps-deny, K-steps-no, K-steps-gone, K-offer | PASS |

## Tried to break it
- **A box with no tap on the button:** not found. By reading, only `allowInRest` may open a box in a workout, and only the button calls it.
- **A tap on Done that opens it:** not found for a second tap within one second (row 5). After one second the button takes a tap, as planned.
- **A second buzz:** not found. One "rest buzz" line for the rest that ended under the box, on both watches.
- **Numbers against their labels:** no contradiction in the opened pictures. The countdown, the ring and the clock agree; "bpm" and "steps" stand under their own numbers.

## Not proven, known and accepted
1. "Turn on" for heart rate on a real watch with a heart sensor. K-rest-offer-heart and K-rest-offer-end say "steps" in their result lines, because the pretend watches name no heart sensor.
2. Not a scenario, not run: a box that nobody answers lets the screen go after 2 minutes. Only a text check of the code.
3. K-rest-offer-quick, two limits that the third fresh checker found. It could say PASS with no tap that reached MettleUp: closed in the script on 31 Dec 2026 (it now says "not decided"; not run again, both watches of FEEL4 had 8 such taps). It counts the half second from the "resume" line, a little later than MettleUp does, and it tries again when a later tap ends the rest: so a half second that is somewhat too short could stay unseen there. The raw log of FEEL4 shows the true end, 520 to 560 ms after the answer.
