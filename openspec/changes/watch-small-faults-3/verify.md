# Verify: watch-small-faults-3 (R-1274)

**Result: 30 scenarios, 30 PASS on tests and cloud watches (25 Dec 2026). The phone round is still open: it comes with the landing (task 6.5).**

- The newest code, 5e33b6532: ci 51791694798 green, wear-build 51791691181 green (watch tests and the checks on 3 cloud watches).
- A fresh helper checked the 30 rows on 834e06244 (app code d06b7cbaf): 26 PASS, 1 PASS when ci is green, 3 without enough proof (rows 3, 4 and 22; row 22 was a real gap: a number that nobody saw could be saved). The three were repaired with tests first in 729a57e55 and are green in the two runs above. These three rows were closed by the chat that built them, not by that helper.
- The feel test of task 6.2 ran on d06b7cbaf. The repair after it changes no page; the 4,377 pictures of 51791691181 were compared with those of 51759464592 (25 Dec 2026, 20:40): the same names, and nothing differs but the time of day on the pages with no workout.

## The review was read first (task 1.1)
review.md, "Second round": 16 rows, 1 to 15 and J, each with an answer.

## The test files (task 1.2)
No old test changed outside impact-scan.txt

`git diff --name-only aadbe01eb HEAD` for the two test folders, on 0c3071f46 (aadbe01eb is the commit before 8cf0c640f), gives 13 files:
- apps/mobile/android/wear/src/test/java/com/forgeai/wear/: FirstSetPathTest.kt, RestCardActionsTest.kt, SetSenderTest.kt, WatchAsksTest.kt, WatchLayoutTest.kt, WatchLogRenderTest.kt, WatchLogTest.kt, WatchR689Test.kt, WatchScreensRenderTest.kt
- apps/mobile/test/tracker/: restDone.test.ts, watchContract.test.ts, watchLogging.test.ts
- New: BootReceiverTest.kt (T12).

The 12 old files stand in impact-scan.txt with "changes". Not in it: BootReceiverTest.kt, because it is a new file; it stands in task 1.3 and T12.

## Red first (task 1.3)
Branch red/watch-small-faults-3 = 3f0f70e54: the landing code c095b8d58 with the newest main, plus only the tests of 8cf0c640f. It never lands.

**Watch part: wear-build 51761989460, red on purpose, 25 Dec 2026.** 1,341 tests, 55 red, and each one stands in the table "Red first" of design.md:
- WatchLayoutTest `everyWordIsTheHandOffsCopy`
- WatchScreensRenderTest, on 7 sizes: `permissionAlarmsOnly`, `theThirdQuestionHasItsOwnPicture`, `fingerAreasDoNotOverlap`
- WatchLogRenderTest, on 7 sizes: `longNameRest`, `savedWithNoRest`, `savedThenTheTip`, `newExerciseIsAsBrightAsDropSet`
- RestCardActionsTest `completeSetIsOnTheRestCardOnlyWithARow`, `plusFifteenOnTheRestCardTellsThePhone`, `eachButtonOfTheRestCardHasItsOwnPicture`
- WatchR689Test `aTurnedNumberStaysWhenThePhoneSendsAnother`; SetSenderTest `aTurnedNumberIsSentAfterTheAppOpened`

Green, as planned: BootReceiverTest (T12).

**Phone app part (T11): ci.yml 51761974423, started by the push of the same commit 3f0f70e54, red on purpose, 25 Dec 2026.** 4 of 10,271 tests red in the jobs `mobile` and `mobile-zones`, exactly the four of T11: three cases of watchLogging.test.ts ("a weighted exercise is saved with no added weight", "an assisted exercise is saved with no help", "a card with no hint at all is an empty box too") and one of restDone.test.ts ("a box of help that was empty on the watch stays empty, not the 5 kg of the workout before": the old code saved 5 where 0 is right). The job `watch-tests` is red for the same watch cases as above. The jobs `check`, `panel`, `database` and `journeys` are green, as planned.

## The watch build (task 6.1, watch part)
**wear-build 51759464592 GREEN on d06b7cbaf, 25 Dec 2026:** the watch tests, 4,377 pictures, and the checks on 3 cloud watches (Wear OS 5 large and small, Wear OS 5.1 large). Compared with the pictures of 51744329593 (02f85889d), whose changed pages were read before (code-review.md): but for the clock, only two things differ. L71 with a long name says "Saved · New exercise" now (V11), whole on 384 and 456 px. Four pages L73 are new; they came in with the landing batch. Read on 384 and 456 px: right.

The build before it, 51756768823, was red for an old test (TF-401), no app fault.

## The feel test (task 6.2)
**watch-feel 51768231395, part=rest, on the app of wear-build 51759464592, 25 Dec 2026: no FAIL.** Large watch 38 PASS and 6 not decided, small watch 37 PASS and 7 not decided (the same ones as in the run of the landing batch, 51757874884). PASS on both: K-offer, K-offer-tap, K-ask-first, K-ask-steps, K-ask-revoked, K-ask-settings. K-offer left out the offer of heart rate: this cloud watch names no heart sensor. That page is proven by the pictures 25 and 28 only.

## The 30 scenarios
"Read in the code only" names a part of a scenario that no test holds.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | V1 a member said "Not now" on the first day | WatchScreensRenderTest: `offerOnTheCalmPage` (pictures 07b, four), WatchAsksTest `theOfferIsTheBiggestLossFirst`, `theButtonSaysWhatItTurnsOn`; cloud watch K-offer, step 3 | PASS |
| 2 | V2 the same question again | WatchScreensRenderTest: `offeredQuestion` (no number, "Allow"); WatchAsksTest `notNowToAlertsPutsTheAlarmsOffToo`; cloud watch K-offer, steps 4 to 7 and 9 | PASS |
| 3 | V17 "Not now" to heart rate or steps rests for 30 days | WatchAsksTest `aButtonThatRests` (29, 30 and 31 days). Read in the code only: the date outlives a new start of the app, and a thing that was on in between is offered at once (`forgetRest`); `theDateOfNotNowIsSavedReadAndForgotten` (added after the check) | PASS |
| 4 | V3 Android does not ask any more | WatchScreensRenderTest: `offeredQuestion` ("Open settings"); WatchAsksTest `aNoFasterThanAFingerHadNoBox`; cloud watch K-offer, step 8 (the settings of Alarms & reminders). Read in the code only: two refusals in the watch's own box, then the same button and "Open settings"; `whenAndroidShowsNoBoxAnyMoreThePageLeadsToTheSettings` (added after the check) | PASS |
| 5 | V4 nothing to offer | WatchScreensRenderTest: `noOfferNoButton`; WatchAsksTest `theButtonWaitsForTheQuestions` (a watch that cannot count steps). Read in the code only: no heart sensor (`refreshOffers`) | PASS |
| 6 | V5 a workout comes | cloud watch K-offer-tap (the tap in the first half second), K-offer, steps 10 (15 seconds after the phone's link) and 12 (no button over a set); WatchLinkTest `aWorkoutClosesTheAllowBoxWithoutTheLink`; WatchAsksTest `aWorkoutWhileHeIsInTheSettingsIsNoAnswer` | PASS |
| 7 | V6 the page stays calm | WatchScreensRenderTest: `offerWaitsWithNoJump`, `offerOnTheCalmPage` (each size, bright and dim); WatchAsksTest `theButtonWaitsForTheQuestions` | PASS |
| 8 | still works: the first questions | WatchAsksTest, the older cases unchanged; BridgingSyncTest; watchContract.test.ts; cloud watch K-ask-first, K-ask-steps, K-ask-revoked, K-ask-settings | PASS |
| 9 | still works: the calm page with nothing off | WatchScreensRenderTest: `nothingOpen` (picture 07, beside the one of wear-build 51692593063), `noOfferNoButton` | PASS |
| 10 | still works: the other pages with no workout open | WatchScreensRenderTest: `noOfferNoButton`, and the pictures 12, 13, 14, 17 and 20 | PASS |
| 11 | V7 the questions of the first day | WatchScreensRenderTest: `theThirdQuestionHasItsOwnPicture`, `permissionAlarmsOnly` (picture 09b); WatchLayoutTest, the case with the exact words of `REASON_ALARMS` and `TITLE_ALARMS` | PASS |
| 12 | V8 a wet finger between the two | WatchScreensRenderTest: `fingerAreasDoNotOverlap` | PASS |
| 13 | still works: "Not now" as a button | WatchScreensRenderTest: `allowAndNotNowStandApart` (unchanged), and the pictures 08, 09, 09b and 21 | PASS |
| 14 | V9 Single-Arm Overhead Dumbbell Extension | WatchLogRenderTest: `longNameRest` (pictures L21, L21 wide, L21 library) | PASS |
| 15 | still works: the rest page | WatchLogRenderTest: `longNameRest` (its part for a name in one line), `restTimer`, `restAllSetsDone`, `restSavedChip`, `restHeartAndSteps`; RestTapTest unchanged | PASS |
| 16 | V10 Done with no rest | WatchLogRenderTest: `savedWithNoRest` (pictures L71), `savedThenTheTip`; WatchLogTest `memberWordsStayPlain` | PASS |
| 17 | V11 a long name and a new exercise | WatchLogRenderTest: `savedWithNoRest`, the cases "long-name" and "new-short-name" | PASS |
| 18 | V12 "New exercise" on the dim screen | WatchLogRenderTest: `newExerciseIsAsBrightAsDropSet` (picture L69, dim) | PASS |
| 19 | still works: Done with no rest | WatchLogRenderTest: `sendingSaysSaving`, `savedThenTheTip`, `warmUp`, `dropSet`, `restOverNewExercise` (picture L72), `notSaved`; SetSenderTest `aSecondTapOnDoneNeverLogsTheNextSet`; the check of `d_is` of task 3.2 | PASS |
| 20 | V13 a glance at the card | RestCardActionsTest `eachButtonOfTheRestCardHasItsOwnPicture`, `completeSetIsOnTheRestCardOnlyWithARow` | PASS |
| 21 | still works: what the buttons of the rest card do | RestCardActionsTest `completeSetIsOnTheRestCardOnlyWithARow`, `plusFifteenOnTheRestCardTellsThePhone`, `skipOnTheRestCardEndsTheRest`; WatchLinkTest and RestWordsTest unchanged | PASS |
| 22 | V14 the first pull-up with no help | watchLogging.test.ts, block "R-1274: a box that was empty on the watch" (no help, no added weight, no hint, 20 minutes late, from the queue); restDone.test.ts, "R-1274: a box of help that was empty on the watch stays empty, not the 5 kg of the workout before"; SetSenderTest `anEmptyBoxAtDoneIsNeverFilledByThePhone` and "an open row carries no hint" (added after the check, red on the old code in ci 51791061249) | PASS |
| 23 | still works: a weight that the watch showed | watchLogging.test.ts, the three "still works" cases of the R-1274 block and Z1 to Z5; restDone.test.ts; firstSetPath.test.ts unchanged | PASS |
| 24 | V18 the phone app opens after the turn | WatchR689Test `aTurnedNumberStaysWhenThePhoneSendsAnother` (the reps, two numbers of the phone); SetSenderTest `aTurnedNumberIsSentAfterTheAppOpened`; WatchR689Test `aTurnedWeightStaysWhenThePhoneSendsAnother` (a turned weight, in kilos and pounds) | PASS |
| 25 | V19 a number typed on the phone after the turn | WatchR689Test `typedOnPhone`, `thePhonesLaterChangeToTheSameBoxWins` (the weight), `aRepsChangeOnThePhoneShowsAndKeepsTheWatchWeight`, `typedRepsWinOverTurnedReps` (typed reps over turned reps) | PASS |
| 26 | still works: a number that they did not touch | WatchR689Test `aTurnedNumberStaysWhenThePhoneSendsAnother` (a tap alone), `whileTheSetIsBeingSentOrTheEffortIsAskedNothingMoves`; SetSenderTest `notSavedKeepsAChangedNumber`, `aNumberTypedOnThePhoneAfterNotSavedWins`, `aNumberTypedOnThePhoneDuringTheQuestionWins`; FirstSetPathTest | PASS |
| 27 | V15 the watch restarts in a rest | BootReceiverTest `aRunningRestHasItsAlarmAndItsCardAgain`, `aRestThatEndedAMinuteAgoIsQuietlyGone`, `aSecondMessageRightAfterStillGivesOneCard`, `anotherMessageChangesNothing` | PASS |
| 28 | V16 one empty answer | WatchLayoutTest `oneEmptyAnswerIsNotEnough` | PASS |
| 29 | still works: the link to the phone | WatchLinkTest `goneAfterTwoEmptyAnswers`, `oneEmptyAnswerIsNotARemovedPhoneApp`, `aCheckSawThePhoneApp`; WatchScreensRenderTest: `phoneNotConnected` (picture 12), `phoneAppMissing` | PASS |
| 30 | V20 The phone changes from kilos to pounds while a weight was turned on the watch | WatchR689Test `anotherUnitOnThePhoneTakesThePhonesWeight` (kilos to pounds and pounds to kilos, and a row with no weight); SetSenderTest `aChangeToPoundsDuringTheQuestionNeverMakesPoundsOfKilos` (the set on its way, and "Not saved") | PASS |

## The landing
On main since 26 Dec 2026, 09:54 (9d3bb1607): ci 51879473041 green; Android phone parts br, inv, invf, uatc green on both phones (51879569360, 51879571183); the other Android parts and the iPhone tests were kept from earlier runs of this landing (51852235823, 51852237836 on bafd26af6).
