# Design: the watch asks its questions when no workout is open (R-1171)

`WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear, `WEARTEST` = the same under src/test. Function names are from this folder (579f03baa); `heldRead` and `refresh(ctx, onDone)` are from `build/watch-small-faults` (64eae8795). The build starts from a commit that has both.

## 1. Root cause
- `ScreenSelector.select` (WEAR/WatchLayout.kt) puts `askHeartRate` and `askAlerts` before every workout screen and before `WORKOUT_SAVED`. `WatchScreen` (WEAR/WatchScreens.kt, `askHr`) holds back only the heart rate question, and only with a phone app that has the set screens.
- "1 of 2" and "2 of 2" are fixed words. A new watch with Wear OS 5 has three pages (the third is "Alarms & reminders"), one with Wear OS 3 has one.
- Two more faults in the same lines, found while planning:
  - The phone's link opens the watch app a moment before the workout arrives. A question would flash up there, now that it needs "no workout open".
  - The phone's link closes the watch's own Allow box when it is open (`launchMode="singleTask"`). Android then gives an empty answer, and `ask`, `askNotif` and `askStepsPermission` in MainActivity.kt save it as "answered". That question never comes back. A second tap on Allow does the same. (Read in the code and in Android's rules; K-ask-dialog shows it.)

## 2. The exact change
1. **New file WEAR/WatchAsks.kt**, `object WatchAsks`, all of it tested on the JVM:
   - `const val KEY_DONE = "asksDone"` (preferences `forgeai_watch_ui`): how many questions of this round he has answered.
   - `fun step(done: Int, left: Int): String? = if (done + left < 2) null else "${done + 1} of ${done + left}"`.
   - `fun wait(sinceLink: Long?): Long = if (sinceLink == null) 0L else maxOf(0L, StepsRule.ASK_AFTER_LINK_MS - sinceLink)` (15 seconds, the number of F378).
   - `fun isAnswer(result: Map<String, Boolean>, allowed: Boolean): Boolean = allowed || result.isNotEmpty()`.
   - `fun answered(p: SharedPreferences, vararg keys: String)`: `KEY_DONE` + 1 when at least one of `keys` was not true yet; then each key true; one `apply()`.
   - `fun stepNow(p: SharedPreferences, left: Int): String?`: with `left == 0` it removes `KEY_DONE` (the round is over) and gives null; else `step(p.getInt(KEY_DONE, 0), left)`.
2. **WEAR/WatchLayout.kt, `ScreenSelector.select`:** the two question lines move to directly after the `WORKOUT_SAVED` line and before `WHATS_NEW`, as `!workoutOpen && askHeartRate -> PERMISSION_HEART_RATE` and `!workoutOpen && askAlerts -> PERMISSION_ALERTS`. New order: lock, rest, rest over, "Workout saved", heart rate, alerts, "New on your watch", steps, phone not connected, and so on. The numbers in its comments follow. `WatchCopy.STEP_HEART_RATE` and `STEP_ALERTS` go away.
3. **WEAR/WatchScreens.kt:** `askHr` and its comment go away; the selector gets `askHeartRate`. `WatchScreen` gets `askStep: String? = null` after `alertsAlarmOnly`. `PermissionScreen` gets `step: String? = null` as its last parameter and draws `if (step != null) Line(step, ...)` with the same size, colour and tag "step"; the heart rate and alerts pages get `step = askStep`, the steps page gets none. Its comment names no fixed number.
4. **WEAR/MainActivity.kt, when:** `heldRead` becomes `by mutableStateOf(false)` (true when the phone's saved items were read, or after 2 seconds). New state `askNow` (false). Directly after `val calm`: `LaunchedEffect(calm, heldRead, linkAt) { askNow = false; if (!calm || !heldRead) return@LaunchedEffect; delay(WatchAsks.wait(if (linkAt > 0L) SystemClock.elapsedRealtime() - linkAt else null)); askNow = true }`. Then `val hrAsk = askHeartRate && askNow`, `val alertsAsk = askAlerts && askNow`, `val stepsAsk = askSteps && !askHeartRate && !askAlerts` (so the steps page never comes first during the wait). `WatchScreen` and the `select` call get these three.
5. **WEAR/MainActivity.kt, touches:** `stepsQuestion` becomes `val question = ScreenSelector.select(snap, hrAsk, alertsAsk, ..., askSteps = stepsAsk).takeIf { it == PERMISSION_HEART_RATE || it == PERMISSION_ALERTS || it == PERMISSION_STEPS }` and `DisposableEffect(question, alertsAlarmOnly)`: `dropTouches()` when it comes and when it goes. So for half a second a tap for the page before never presses "Not now", "Allow" or Done.
6. **WEAR/MainActivity.kt, answers:** `askNotif` and `askStepsPermission` use `RequestMultiplePermissions()` as `ask` does (`launch(arrayOf(...))`). Each of the three first does: `if (!WatchAsks.isAnswer(result, <the permission is on now>)) return@registerForActivityResult`, before anything is saved (also `hrBlocked` and `notifBlocked`). `granted` in `askNotif` = `result.values.any { it }`.
7. **WEAR/MainActivity.kt, number:** `answered(key)` calls `WatchAsks.answered(prefs(), key)`, `skipAlerts()` calls it with both keys; both then `refreshAsks()`. `refreshAsks()` keeps its rules and ends with `askStep = WatchAsks.stepNow(prefs(), listOf(askHeartRate, notif, needExactAsk()).count { it })`. New state `askStep: String?`. The comments "1 of 2" and "2 of 2" here and in WEAR/Bridging.kt lose their numbers.

**Why the number is true.** It counts the questions this watch still has plus the ones he answered in this round. An app that is ended, or a workout in between, changes nothing: it stands in the preferences. When none is left the round ends, so a question that comes months later stands alone and has no number. "Not now" on "Rest alerts" closes the page after it too (L2), so "2 of 3" can be his last page.

**Source of truth:** the watch's own settings for each permission, read at each start; the preferences for "was asked". Nothing goes to the phone. No key of the link changes.

## 3. Words
No new word. Before: "1 of 2", "2 of 2", "2 of 2". After: "1 of 3", "2 of 3", "3 of 3" (Wear OS 5 and newer), "1 of 2", "2 of 2" (Wear OS 4), no number (Wear OS 3, one question). The help pages name no question (searched 24 Dec 2026).

## 4. Who sees what
The two tables of proposal.md are the source; these are the same rows by state.

| Who | What he sees | What he can do |
|---|---|---|
| Workout open, resting, effort question, "Not saved" | The workout page, never a question | Log, rest, end the rest |
| "Workout saved" (4 seconds) | "Workout saved" | Nothing to do |
| No workout, questions left | Question k of N | Allow, Not now |
| No workout, opened by the phone's link, workout not here yet | "Start a workout on your phone" until it comes; a question only after 15 seconds | Wait |
| Locked | The MettleUp Plus page | As today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member starts a workout on the phone | His watch | The set, never a question | Link, message and item of today | 5 seconds |
| Member taps Finish on the phone | His watch | "Workout saved", then the question that is left | The item of today | 2 seconds |
| Member answers on the watch | Nobody | The phone shows nothing new | Not told | 0 seconds |

## 5. Who buzzes at the end of a rest without permissions (read in the code)
The buzz itself is `RestAlerts.buzz`. It needs no permission that is asked for. Who starts it on time:

| Watch | MettleUp in front, bright or dimmed by the app | Arm down, the watch's own dim screen | MettleUp closed or behind the watch face |
|---|---|---|---|
| Wear OS 3 and 4 (exact alarms are on from the start) | `RestAlerts.arm` sets an alarm clock -> `RestAlarmReceiver` -> `WatchState.onAlarm` -> `restOver`: buzz | The same alarm | The same alarm |
| Wear OS 5 and newer, first workout (no exact alarm, no workout service: `RestOnTime.Plan.BRIDGE`) | The rest clock in `MainActivity.onCreate` calls `WatchState.onAlarm` 0.3 s after the end: buzz | The same clock holds a wake lock ("mettleup:rest-end") and calls `onAlarm`: buzz | `setAndAllowWhileIdle` comes late. Up to 10 s late: buzz. Later: the phone's own "Rest is over" is copied to the watch (`Bridging.excludedTags`, `RestCard.postOver`). Phone out of reach: `buzzIfPhoneAway` gives the late buzz |

So each case has a buzz. One hole, and it is there today for a "Not now" member too: notifications are off on the PHONE, MettleUp is closed on the watch, and the alarm is over 10 s late. Then nobody buzzes. He switched the phone's alerts off himself.

## 6. Known limits
- **First workout, Wear OS 5 or newer, "Always-on screen" on:** the "Workout in progress" sign needs the alerts permission, and the workout service needs heart rate (`WorkoutLive.KeepAlive.mode`). Without them Wear OS can put the watch face over MettleUp while the arm is down (note of R-236; never measured). He then opens MettleUp by hand. With "Always-on screen" off, the app holds the screen itself (`SelfDim.wanted`), so nothing changes. K-ask-front measures it. If it shows the watch face, the repair is a card of its own: `SelfDim.wanted` also when the sign cannot be posted.
- **Two buzzes** in that first workout when MettleUp is in front and the phone lies unused: its own and the copied one. R-775 accepted this as rare (its R3); now each new Wear OS 5 member can meet it one time. Taking the copy away while MettleUp is in front could leave him with no buzz when the app ends in the middle, so it stays.
- A member who does not look at the watch after a workout is asked after the next one, or when he opens the app.
- An old watch app asks as today. The copy of the phone's alert cannot be shown in the cloud (no phone there): his own watch shows it (task 3.4).

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| ScreenSelector.select | The lock screen | still works: the lock screen | WatchLockTest, WatchLayoutTest `everyFlagCombinationPicksExactlyTheSpecOrder` (run again) |
| ScreenSelector.select | "New on your watch"; "Phone not connected"; "Get MettleUp on your phone" | still works: the other pages with no workout ("New on your watch", "Phone not connected", "Get MettleUp on your phone") | WatchLayoutTest, WatchLinkTest (run again); WatchScreensRenderTest pictures |
| MainActivity, `askSteps` and `askStepsPermission` | The steps question (F378) | still works: the steps question | K-steps-ask, K-steps-no, K-steps-link, K-steps-tap in watch_feel.sh; WatchLayoutTest `theStepsQuestion...` (run again) |
| `dropTouches` | The first tap on Done after a question | still works: the first tap on Done after a question | K-steps-tap in watch_feel.sh (runs again) |
| `heldRead`, `onStart` | A set that was kept when the app ended (R-1170) | still works: a kept set is sent (when the app ended) | SetSenderTest; K-done-killed in watch_keep_screen_uat.sh (run again) |
| `ask` callback | The workout service that starts when heart rate is allowed | still works: the workout service after heart rate is allowed | WorkoutLiveTest; A-service in watch_keep_screen_uat.sh (run again) |
| `askNotif`, `refreshAsks`, `Bridging.sync` | The rest buzz and the copy of the phone's alert | still works: one buzz with permissions (rest buzz, copy of the phone's alert) | RestOnTimeTest, BridgingTest, WatchLinkTest (run again); watchBridge.test.ts |
| PermissionScreen | The look of the three pages (small and large watches, bright and dim) | still works: the look of the three pages (small and large watch, bright and dim) | WatchScreensRenderTest pictures 08, 09, 09b, 21 |
| watch_feel.sh `load`, `d_is`; watch-feel.yml `part` | Parts A to D of the picture round | still works: the picture round | The run of task 3.1, parts A to D |
| Apple Watch app (F318) | none: its screen plan asks for no permission | none: one line for its later step | none |

## Test cases
- **T1** `WatchLayoutTest.noQuestionWhileAWorkoutIsOpen`: heart rate and alerts both left; a rest gives REST_TIMER, `overAt` gives REST_IS_OVER, between sets BETWEEN_RESTS, phone away PHONE_NOT_CONNECTED. Red on the old code. It replaces `permissionsComeFirstHeartRateBeforeAlerts`.
- **T2** `WatchLayoutTest.workoutSavedComesBeforeTheQuestions`: `savedAt = 100_000`; at 103_999 WORKOUT_SAVED, at 104_000 PERMISSION_HEART_RATE. Red on the old code. The model in `everyFlagCombinationPicksExactlyTheSpecOrder` gets the new order, and the case `select(open, true, true, true, news = true)` becomes BETWEEN_RESTS.
- **T3** new `WEARTEST/WatchAsksTest.kt` (Robolectric preferences). Number: 3 left "1 of 3"; answer one "2 of 3"; the same key again, still "2 of 3"; read again from the preferences "2 of 3"; answer "3 of 3"; none left: null and `asksDone` gone; then one new question: null. 2 left "1 of 2". 3 left, one allowed in the watch's settings: "1 of 2". "Not now" on alerts saves two keys and counts as one answer.
- **T4** the same file. Wait: no link 0; link 4 s ago 11_000; link 1 hour ago 0. Answer: empty and not allowed = no answer (negative); empty and allowed = answer; refused = answer.
- **T5** `WatchLinkTest.theFirstWorkoutWithoutPermissionsBuzzes`: `ShadowAlarmManager.setCanScheduleExactAlarms(false)`, POST_NOTIFICATIONS and BODY_SENSORS denied: plan is BRIDGE; `onAlarm` 0.3 s after the end gives one buzz, a second `onAlarm` none; `excludedTags(false, false)` is empty. Green on the old code: it guards section 5.
- **T6** `WatchScreensRenderTest`: `Shot` gets `askStep`; 08 "1 of 3", 09 "2 of 3", 09b "3 of 3"; new 08b `permissionHeartRateAlone` with no tag "step"; new 08c: a set open with heart rate and alerts left shows the set page and no "allow".
- **T7** part E of `scripts/ci/watch_feel.sh` (task 1.1): K-ask-first, K-ask-after, K-ask-middle, K-ask-link, K-ask-dialog, K-ask-buzz, K-ask-buzz-dim, K-ask-buzz-closed, K-ask-front.
