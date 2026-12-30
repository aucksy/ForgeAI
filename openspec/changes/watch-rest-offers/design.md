# Design: watch-rest-offers

WEAR = apps/mobile/android/wear/src/main/java/com/forgeai/wear, TEST = apps/mobile/android/wear/src/test/java/com/forgeai/wear. Read at 7afa33df5.

## 1. The cause, in the code
- WEAR/MainActivity.kt: `calm` = on screen, no workout, not locked. `askSteps` and `askNow` wait for `calm` (3 s, or 15 s after the phone's link). With a workout open nothing asks.
- WEAR/LogScreens.kt `RestScreen`: `vitalPlaces(heartCan, stepsCan)`; a permission that is not there leaves nothing to see.
- WEAR/MainActivity.kt `mayOpenBox()`: refuses the watch's own Allow box while a workout is open.

## 2. The change
1. **Which one.** WEAR/WatchAsks.kt, new and pure: `fun restOffer(heartLeft: Boolean, heartSensor: Boolean, stepsLeft: Boolean, stepsCan: Boolean?): Offer?`. Heart rate when `heartLeft && heartSensor`; else steps when `stepsLeft && stepsCan == true`; else null. `heartLeft`, `stepsLeft` = not allowed and never answered.
2. **MainActivity.** New state `restOffer`, set at the end of `refreshOffers()` with `heartLeft = askHeartRate`, `heartSensor = hasSystemFeature(FEATURE_SENSOR_HEART_RATE)`, `stepsLeft = !hasStepsPermission() && !stepsAsked()`, `stepsCan`. `refreshOffers()` runs already at each start, after each answer and when the watch says whether it can count.
   - `private fun allowInRest(what)`: heart rate -> `requestAll(heartPermissions(), inRest = true)`; steps -> `allowSteps(inRest = true)`; others -> nothing.
   - `mayOpenBox(inRest: Boolean = false)`: with `inRest` an open workout is no reason to refuse. All other callers stay as they are. A workout that BEGINS still closes the box (`closeBox`, called only when a workout began), and that empty answer is no answer (`WatchAsks.isAnswer`), so the button comes back.
   - **While the box is open** (it never opened in a workout before): `dimNow` does nothing while `boxOpen`; when the box goes the screen is bright; `onStop` with `boxOpen` counts no blackout (`blackoutSeen`, `blackedWorkout`). A box that nobody answers for 2 minutes (`BOX_HOLD_MS`) no longer holds the screen on: the watch's own timeout decides, and back in front MettleUp holds it again.
   - **Right after it:** one helper `boxGone()` (boxOpen off, `dropTouches()`, `brighten("box")`), called first in the three answers and in `onResume`; only the first call does something: the second tap of a double tap on "Allow" must not hit the orange line, Done or the next button.
   - **The rest or the workout ends under the box:** nothing closes it (they opened it, and a page that jumps under a finger is worse). The rest buzzes as always. After the answer the page of that moment shows.
   - The answer goes through the callbacks of today: heart rate also starts the workout's service (`WorkoutLive.onScreenUp`), steps start the listener.
3. **WatchScreen, LogScreens, RestScreen** get `restOffer: WatchAsks.Offer? = null` and `onRestOffer: (WatchAsks.Offer) -> Unit = {}`. Only `RestScreen` draws it. A thing that shows already is never offered: `restOffer.takeIf { !(it == HEART_RATE && heartCan) && !(it == STEPS && stepsCan) }`.
4. **Places.** `vitalPlaces(heartCan || offer == HEART_RATE, stepsCan || offer == STEPS)`, also dim, so nothing moves between bright and dim.
5. **The look** (`RestOffer` in WEAR/LogScreens.kt), in the box of a number (top 304, 150 wide):
   - "Turn on", 20 px SemiBold, `ink.ink`, in an outline pill 2 px `ink.grey`, 38 px high, at least 112 px wide, in the 42 px row of the number.
   - Under it the mark (18 px, `ink.grey`) and "steps" or "heart rate", 20 px Medium, `ink.grey`: the row of a number.
   - A screen reader hears one button: "Turn on steps" or "Turn on heart rate" (`WatchCopy.offer`).
   - Dim: nothing is drawn.
6. **The tap.** Area 150 x 104 px, from y 312 to 416, exactly this box. The 8 px above it (304 to 312) take a tap and do nothing, so a low tap on the orange line opens no box (the `ViewConfiguration` of `EndRestArea`; both use one helper `ExactTouch`). A tap counts from one second after this button shows: per rest and per thing, and again after a dim screen (`LogLayout.lineShownAt`, `lineTaps`). Before that a tap is taken and does nothing. It never ends the rest.

7. **One move, one time:** when MettleUp is opened in the middle of a rest, the watch says a moment later whether it can count steps. The heart rate then goes from the middle to the left one time. Accepted: no number is wrong, and it happens at an opening only.

Words: "Turn on", "steps", "heart rate". The watch's own box is Android's.

## 3. What does not change
The calm page, its three questions, the question about steps and "Turn on ..." there; `Rest over`; the set page; the old rest page for an old phone app (it never showed steps).

## Who sees what
| Who | Before | After |
|---|---|---|
| Heart rate on, steps never answered, the watch can count | heart rate in the middle | heart rate left, "Turn on / steps" right |
| Heart rate on, steps refused | heart rate in the middle | the same |
| Both never answered | nothing | "Turn on / heart rate" in the middle, then steps |
| Heart rate refused, steps never answered | nothing | "Turn on / steps" in the middle |
| Steps on, heart rate never answered | steps in the middle | "Turn on / heart rate" left, steps right |
| Both on | both numbers | the same |
| The watch cannot count, or gave no word yet | heart rate in the middle | the same |
| Said "Not now" before, or allowed once and off now | no number | the same: no button in the rest, only on the calm page |
| "Don't allow" to heart rate in this rest, logs on the phone only, and MettleUp holds the screen itself | MettleUp stays in front as long as the question is open | after 12 minutes with no touch the watch may show its face, as for each member who said no (SelfDim.countsChange) |
| Dim screen | numbers in grey | the same, no button |
| No MettleUp Plus | the lock page | the same |
| Old phone app | the old rest page | the same |
| Apple Watch, phone | - | the same |

## Other side
| Who | What they see | How they are told |
|---|---|---|
| The member's phone | nothing: no message goes out | nothing changes |
| Gym owner, trainer, HQ | nothing: no gym sees heart rate or steps | nothing changes |

## Impact map
| Touched | Connected journeys | Still works |
|---|---|---|
| WEAR/LogScreens.kt `RestScreen` | the rest screen: the orange line ends the rest | still works: the orange line ends the rest (RestTapTest unchanged) |
| WEAR/LogScreens.kt `vitalPlaces` callers | the places of heart rate and steps | still works: the places of heart rate and steps (DayStepsTest, pictures L50 to L66 unchanged) |
| WEAR/MainActivity.kt `mayOpenBox` | a workout closes the Allow box | still works: a workout closes the Allow box (WatchLinkTest `aWorkoutClosesTheAllowBoxWithoutTheLink`, cloud check K-ask-dialog) |
| WEAR/MainActivity.kt `refreshOffers` | the calm page and its questions | still works: the calm page and its questions (WatchAsksTest, cloud checks K-steps-ask, K-steps-deny, K-steps-no, K-steps-gone) |

## Tests
- **T1** TEST/WatchAsksTest.kt `theRestOffersOneThingThatWasNeverAnswered`: 8 calls of `restOffer` (steps, heart rate first, steps answered, both answered, no sensor, cannot count, no word yet two times).
- **T2** TEST/RestTapTest.kt, real touches on the real `WatchScreen`; its old cases stay as they are. New: `aTapOnTheOfferOpensItsBox`, `theFirstSecondOfTheOfferOpensNothing`, `noOfferWhereItDoesNotBelong`, `theLineStillEndsTheRestAboveTheOffer`.
- **T3** TEST/WatchLogRenderTest.kt, bright and dim on each size: L75-rest-offer-steps, L76-rest-offer-heart-rate, L77-rest-offer-heart-rate-beside-steps, L78-rest-offer-all-sets-done.
- **T4** scripts/ci/watch_feel.sh `d_rest_offer`, `d_rest_offer_heart`, on the cloud watches: K-rest-offer (Allow), K-rest-offer-no (Don't allow), K-rest-offer-heart (a new watch, Always-on off, the arm goes down while the box is open: bright after it), K-rest-offer-end (the rest ends under the box, then Don't allow: no set is logged). The place is read from the button's own box.
- **T5** TEST/RestTickTest.kt `theBoxInARestGuardsTheScreenUnderIt`: the lines of point 2 stand in MainActivity.kt (this file has no screen in the tests; T4 is the real proof).
- Old pictures that change: in parts A to C of watch_feel.sh steps were never answered, so on an image that counts steps each bright rest picture (a1 to a6, b7) has the button now, and the e-buzz pictures have the one for heart rate. That is right.
