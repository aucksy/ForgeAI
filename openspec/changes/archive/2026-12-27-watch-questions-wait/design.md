# Design: the watch asks its questions when no workout is open (R-1171)

`WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear, `WEARTEST` = the same under src/test, `PHONE` = apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest. The build starts from a commit that has `heldRead` (64eae8795) and `d_front_face` (1455bdc14); find each place by its function name.

## 1. Root cause
- `ScreenSelector.select` (WEAR/WatchLayout.kt) puts `askHeartRate` and `askAlerts` before every workout screen and before `WORKOUT_SAVED`. `WatchScreen` (WEAR/WatchScreens.kt, `askHr`) holds back only the heart rate question.
- "1 of 2" and "2 of 2" are fixed words. A new watch with Wear OS 5 has three pages, one with Wear OS 3 has one.
- The phone's link opens the watch app a moment before the workout arrives: a question would flash up there. The link also closes the watch's own Allow box (`launchMode="singleTask"`), and the empty answer is saved as "answered".
- Without alerts nothing keeps MettleUp in front with "Always-on screen" on: the sign "Workout in progress" needs alerts (`WorkoutLive.show`), the workout service needs heart rate (`KeepAlive.mode`), and the app's own hold is only for "Always-on screen" off (`SelfDim.wanted`).

## 2. Build 1: the questions wait, and MettleUp holds the screen
1. **New file WEAR/WatchAsks.kt**, `object WatchAsks`, preferences `forgeai_watch_ui`:
   - `const val KEY_DONE = "asksDone"`: how many questions of this round he has answered.
   - `fun step(done: Int, left: Int): String? = if (done + left < 2) null else "${done + 1} of ${done + left}"`.
   - `fun wait(sinceLink: Long?): Long = if (sinceLink == null) 0L else maxOf(0L, StepsRule.ASK_AFTER_LINK_MS - sinceLink)` (15 seconds, the number of F378).
   - `fun isAnswer(result: Map<String, Boolean>, allowed: Boolean): Boolean = allowed || result.isNotEmpty()`.
   - `fun answered(p: SharedPreferences, vararg keys: String)`: `KEY_DONE` + 1 when at least one of `keys` was not true yet; then each key true; one `apply()`.
   - `fun stepNow(p: SharedPreferences, left: Int): String?`: with `left == 0` it removes `KEY_DONE` (the round is over) and gives null; else `step(p.getInt(KEY_DONE, 0), left)`.
2. **WEAR/WatchLayout.kt, `ScreenSelector.select`:** the two question lines move to directly after the `WORKOUT_SAVED` line and before `WHATS_NEW`, as `!workoutOpen && askHeartRate -> PERMISSION_HEART_RATE` and `!workoutOpen && askAlerts -> PERMISSION_ALERTS`. The numbers in its comments follow. `WatchCopy.STEP_HEART_RATE` and `STEP_ALERTS` go away.
3. **WEAR/WatchScreens.kt:** `askHr` and its comment go away; the selector gets `askHeartRate`. `WatchScreen` gets `askStep: String? = null` after `alertsAlarmOnly`. `PermissionScreen` gets `step: String? = null` as its last parameter and draws `if (step != null) Line(step, ...)` with the same size, colour and tag "step"; the heart rate and alerts pages get `step = askStep`, the steps page gets none. Its comment names no fixed number.
4. **WEAR/MainActivity.kt, when:** `heldRead` becomes `by mutableStateOf(false)`. New state `askNow` (false). Directly after `val calm`: `LaunchedEffect(calm, heldRead, linkAt) { askNow = false; if (!calm || !heldRead) return@LaunchedEffect; delay(WatchAsks.wait(if (linkAt > 0L) SystemClock.elapsedRealtime() - linkAt else null)); askNow = true }`. Then `val hrAsk = askHeartRate && askNow`, `val alertsAsk = askAlerts && askNow`, `val stepsAsk = askSteps && !askHeartRate && !askAlerts`. `WatchScreen` and the `select` call get these three.
5. **WEAR/MainActivity.kt, touches:** `stepsQuestion` becomes `val question = ScreenSelector.select(snap, hrAsk, alertsAsk, ..., askSteps = stepsAsk).takeIf { it == PERMISSION_HEART_RATE || it == PERMISSION_ALERTS || it == PERMISSION_STEPS }` and `DisposableEffect(question, alertsAlarmOnly)`: `dropTouches()` when it comes and when it goes.
6. **WEAR/MainActivity.kt, answers:** `askNotif` and `askStepsPermission` use `RequestMultiplePermissions()` as `ask` does (`launch(arrayOf(...))`). Each of the three first does: `if (!WatchAsks.isAnswer(result, <the permission is on now>)) return@registerForActivityResult`, before anything is saved (also `hrBlocked` and `notifBlocked`). `granted` in `askNotif` = `result.values.any { it }`.
7. **WEAR/MainActivity.kt, number:** `answered(key)` calls `WatchAsks.answered(prefs(), key)`, `skipAlerts()` calls it with both keys; both then `refreshAsks()`. `refreshAsks()` keeps its rules and ends with `askStep = WatchAsks.stepNow(prefs(), listOf(askHeartRate, notif, needExactAsk()).count { it })`. New state `askStep: String?`. The comments "1 of 2" and "2 of 2" here and in WEAR/Bridging.kt lose their numbers.
8. **The Allow box and a workout (find 7):** in the companion `@Volatile internal var boxOpen = false`. `requestAll`, `allowSteps` and the `askNotif` part of `allowNotifications` begin with `if (boxOpen) return`, set `boxOpen = true` before `launch` and false in their `catch`. `onResume` sets it false. Companion `fun closeBox(ctx: Context)`: nothing when `boxOpen` is false; else `startActivity` of MainActivity with the data `mettleup-watch://workout` and the flags of `WorkoutStarted.openIntent`, in a try with a log line "the Allow box did not close". `WatchState.onWorkout` calls it in `if (began || fresher)`, before `WorkoutStarted.onWorkoutBegan`. (`WorkoutStarted.open` does nothing here: MettleUp counts as visible under the box.) `LINK_SCHEME` becomes `internal`.
9. **The hold (finds 1 and 2), WEAR/SelfDim.kt:** `wanted` gets a last parameter `canPost: Boolean = true` and becomes `workoutOpen && onScreen && saverOn != true && (aodOn == false || !canPost || (aodOn == null && blackedOut))`. WEAR/MainActivity.kt, `refreshSelfDim`: `canPost = Bridging.canPost(this)`. The check that runs every 5 seconds in a workout ends the hold after alerts were allowed. The comments of both files say it; the diary needs no new key (`aod=1` with `hold=1` can only be this hold).
10. **Bright after the watch's own dim state, WEAR/MainActivity.kt, `onExitAmbient`:** new last line `if (selfDim || selfDimOn) brighten("ambient-exit")`. Until now the app's own dim and the watch's own dim could not meet. With the hold and "Always-on screen" on they do: he taps Finish with the arm down, the hold ends dimmed, the watch goes to its own dim state, and without this line the screen would come back at the lowest brightness.
11. **Changes on the phone count (find 6), WEAR/SelfDim.kt:** `countsChange` gets a last parameter `heartLeft: Boolean = false` and becomes `heartLeft || (<the condition of now>)`. `MainActivity.onSnapshot` gives `heartLeft = askHeartRate`. After the answer the rule of today stands.

12. **Six points found while the checks were built (24 Dec 2026); they are part of build 1.** (a) `askNow` also becomes false in `onStart` and in `noteLinkStart`, where `askSteps = false` stands today, and `frontAt` is one more key of the effect of point 4; else a question flashes up, or never comes back after a quick stop and start. (b) `boxOpen` also becomes false at the top of the three result callbacks: a permission that is on already is answered with no box, and Allow would stay dead. (c) Allow in the moment in which a workout is saved: set `boxOpen = true`, then read `WatchState.workoutOpen(this)`; when it is open, set it back and do not launch. (d) `stepNow` removes `KEY_DONE` only when the preferences have it. (e) `apps/mobile/test/tracker/watchContract.test.ts` line 618 looks for `private var heldRead = false`: it follows the new text, and no comment in MainActivity.kt may hold `resumeHeld()`. (f) The comments "With Always-on ON nothing changes" (SelfDim.kt) and "or Always-on came back" (`refreshSelfDim`) name the hold.
13. **Finish makes the page bright.** When the workout ends while MettleUp dims the screen itself (`selfDimOn`), it calls `brighten("finish")` one time, in the place where the hold ends. So "Workout saved" and a question are bright until the watch's own timeout (15 to 30 seconds), also with "Always-on screen" off. Until now only a touch made them bright, because the wrist sensor of MettleUp stops at Finish. The timeout, the watch's own dim state and the dark screen after it stay as they are. K-hold-finish also looks at the window 3 seconds after the closing item: no `sbrt=0.0`; test in `SelfDimTest` or `MainActivity`'s own test, with the negative case (a workout that ends on a bright screen calls nothing).

## 3. Build 2: the smaller faults around it
1. **A late alarm (find 3), WEAR/WatchState.kt:** new `private fun savedRest(p: SharedPreferences): Rest?` = the rest as saved, with no age limit; `read` uses it and drops a rest that ended over `STALE_MS` ago, as now. `onAlarm` reads `savedRest`. New `RestText.LATE_ALARM_MS = 5 * 60_000L`: later than that `onAlarm` deletes the rest quietly (`saveRest(ctx, null)`, `RestAlerts.restCleared(ctx)`, `publish(ctx)`, a log line). So he gets a late buzz up to 5 minutes after the end. The next set or rest replaces the saved rest, so it never comes for an old one.
2. **Fewer copies (find 4), WEAR/Bridging.kt:** new `fun tagsFor(canPost: Boolean, alertsLeft: Boolean, onTime: Boolean, holding: Boolean): List<String> = excludedTags(canPost || alertsLeft, onTime || holding)`; `sync` uses `val tags = tagsFor(canPost(app), WatchAsks.alertsLeft(app), RestOnTime.ownOnTime(RestAlerts.plan(app)), MainActivity.holding)`. `WatchAsks.alertsLeft(ctx)`: SDK 33 or newer, and neither `askedNotif` nor `asked` is true. Companion `@Volatile var holding = false; private set`, set in `refreshSelfDim` where `selfDimOn = want` stands, and directly after it `Bridging.sync(this)`. `skipAlerts()` ends with `Bridging.sync(this)`. The line in apps/mobile/test/tracker/watchBridge.test.ts that names the old `val tags` follows. **Changed by the code review (24 Dec 2026, find 1):** `alertsLeft` is false when the newest workout was locked (`WatchState.lastLocked(ctx)`), because point 4 never asks such a member; else his copy of the countdown would stay away for good. `WatchState.onWorkout` calls `Bridging.sync` after its save when `lastLocked` changed, because the sync at the start of `onDataChanged` runs before the item is read.
3. **"Open settings" is saved when he is back (find 8):** `WatchAsks.sent(p, key)` keeps `KEY_SENT = "asksSent"`; `sentKey(p)`; `settle(p): Boolean` = `answered` for that key, then the key goes; `dropSent(p)`. `allowExactAlarms` and the two settings paths in `allowHeartRate` and `allowNotifications` call `sent`, directly after a `startActivity` that worked, in place of `answered` before it; when the settings page does not open they do what they do now (alerts and Alarms & reminders: `answered`; heart rate: `requestAll`). The effect of 2.4 does `if (WatchAsks.settle(prefs())) refreshAsks()` directly before `askNow = true`. New `LaunchedEffect(snap.workoutActive) { if (snap.workoutActive) WatchAsks.dropSent(prefs()) }`.
4. **After a locked workout (find 10), WEAR/WatchState.kt:** `Snapshot.lastLocked: Boolean = false`; `onWorkout`: `if (active) edit.putBoolean("lastLocked", locked)`; `read` gives it. `val calm` gets `&& !snap.lastLocked` (so the steps question too). While his newest workout was locked nothing is asked, also when he opens the app himself. No workout seen yet = no lock known = the questions come.
5. **Steps not as a fourth question (find 11), WEAR/MainActivity.kt:** state `asksHere` (false). `refreshAsks()` ends with `if (askHeartRate || askAlerts) asksHere = true`. `onStop`: `if (!boxOpen && WatchAsks.sentKey(prefs()) == null) asksHere = false`. `stepsAsk = askSteps && !asksHere`. So the steps question comes at his next opening after the others.
6. **The watch opens itself (find 14), WEAR/WorkoutStarted.kt:** `openIntent` gets `.setData(Uri.parse("${MainActivity.LINK_SCHEME}://workout"))`; `noteLinkStart` then waits 15 seconds as for the phone's link.

**Why the number is true.** It counts the questions this watch still has plus the ones he answered in this round, and it stands in the preferences. When none is left the round ends, so a question that comes months later has no number. "Not now" on "Rest alerts" closes the page after it too (L2), so "2 of 3" can be his last page.
**Source of truth:** the watch's own settings for each permission, read at each start; the preferences for "was asked". Nothing goes to the phone. No key of the link changes.
**Words:** no new word. Before: "1 of 2", "2 of 2", "2 of 2". After: "1 of 3", "2 of 3", "3 of 3" (Wear OS 5 and newer), "1 of 2", "2 of 2" (Wear OS 4), no number (Wear OS 3).

## 4. Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Workout open, resting, effort question, "Not saved" | The workout page, never a question | Log, rest, end the rest |
| Workout open, alerts not allowed, arm down | MettleUp, dimmed | Raise the arm or tap: bright |
| "Workout saved" (4 seconds) | "Workout saved" | Nothing to do |
| No workout, questions left | Question k of N | Allow, Not now |
| No workout, opened by the phone's link or by the watch itself | "Start a workout on your phone"; a question only after 15 seconds | Wait |
| Locked, or the newest workout was locked | The MettleUp Plus page; after it "Start a workout on your phone" | As today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member starts a workout on the phone | His watch | The set, never a question; an open Allow box closes | Link, message and item of today | 5 seconds |
| Member taps Finish on the phone | His watch | "Workout saved", then the question that is left | The item of today | 2 seconds |
| Member answers on the watch | Nobody | The phone shows nothing new | Not told | 0 seconds |

## 5. Who buzzes at the end of a rest without permissions (read in the code)
The buzz itself is `RestAlerts.buzz`; it needs no permission that is asked for.

| Watch | MettleUp in front (the hold keeps it there) | Closed, phone near | Closed, phone away |
|---|---|---|---|
| Wear OS 3 and 4 (exact alarms are on) | Alarm clock -> `RestAlarmReceiver` -> `WatchState.onAlarm`: one buzz | The same alarm | The same alarm |
| Wear OS 5 and newer (`RestOnTime.Plan.BRIDGE`) | The rest clock in `MainActivity.onCreate` calls `onAlarm` 0.3 s after the end: one buzz; from build 2 the phone's copy stays away while MettleUp holds the screen | The phone's "ended" (`RestCard.fireEnd` -> `WearSync.restGone` -> `WatchState.onRest`): a buzz. The copy of the phone's alert buzzes too. Two buzzes are normal here | `setAndAllowWhileIdle` comes late; `buzzIfPhoneAway`: a late buzz, up to 60 s after the end now, up to 5 minutes from build 2 |

**Why the copy may go while MettleUp holds the screen, and not when it is closed.** In front the watch buzzes from its own clock and needs no phone. When the app dies in the middle, the phone's "ended" wakes it and it buzzes; phone away: the late alarm. When MettleUp is closed, "ended" is the only own buzz that is on time, and one lost message would leave him with none. So both stay there.

## 6. Known limits
- He turns the screen off himself (a palm, the button), Battery Saver, or 12 minutes with no use and no change: MettleUp lets go, and the watch face can come. As today with "Always-on screen" off. Then no question shows at Finish; it shows at the next opening with no workout.
- Without heart rate the watch cannot tell that it is off the wrist. While that question is left, a watch on a bench stays on (dimmed) as long as sets are logged on the phone.
- After "Not now" to heart rate, sets logged on the phone do not count as use, as today.
- He is in the watch's own settings page when a workout starts, and "Open MettleUp on my watch" is off: the settings page stays until he leaves it. Android does not let MettleUp come up there.
- **Not proven:** that Wear OS brings the watch face without the hold (K-front-no-alerts measures it; the hold is built in any case, because of his rule); that a real watch with "Always-on screen" on keeps the held screen (task 4.4); what Android answers after a swipe on the Allow box (K-ask-swipe); how much battery the hold takes on a real watch (task 1.5 measures the screen time, the brightness and the wake locks on a cloud watch, 45 minutes).
- Wear OS 3 and 4: unit test only. The cloud watches are Wear OS 5 and newer.

## 7. Only a real watch, a deploy or the store can show this

What Wear OS does with the phone's copy of an alert needs a real phone beside a real watch. Moved out of the scenarios on 24 Dec 2026, word for word. BridgingSyncTest proves what MettleUp asks the watch to keep away.
- "MettleUp in front": "the phone's alert is not copied".
- "MettleUp closed, phone near": "the phone's "Rest is over" is copied too". The buzz "when the phone's message about the end comes" stays in the scenario; the way of that message through the air is not tested.
- "The alerts question is still left": "the phone's rest countdown is not copied to the watch, so nothing buzzes at the start of a rest".
- "A member without MettleUp Plus rests": "the phone's countdown is copied to the watch, as before this change" and "the countdown is not copied until he answers".
- "Not now to alerts, a rest starts": "the phone's rest countdown is copied to the watch, as today".
- "still works: one buzz with permissions": "the phone's alert is not copied".

Check, 2 minutes, on a watch where MettleUp was just installed again, with the phone near: (a) before "Rest alerts" is answered, start a rest: no countdown card of the phone on the watch, and one buzz at the end with MettleUp open. (b) Tap "Not now" on "Rest alerts" and start a rest: the phone's countdown is there. (c) Close MettleUp with the crown before the end: the watch buzzes. (d) Allow both alerts and start a rest: one buzz. The locked member needs an account without MettleUp Plus: the countdown is there in a rest.

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| ScreenSelector.select | The lock screen | still works: the lock screen | WatchLockTest, WatchLayoutTest `everyFlagCombinationPicksExactlyTheSpecOrder` (run again) |
| ScreenSelector.select | "New on your watch"; "Phone not connected"; "Get MettleUp on your phone" | still works: the other pages with no workout ("New on your watch", "Phone not connected", "Get MettleUp on your phone") | WatchLayoutTest, WatchLinkTest (run again); WatchScreensRenderTest pictures |
| MainActivity, `askSteps` and `askStepsPermission` | The steps question (F378) | still works: the steps question | K-steps-ask, K-steps-no, K-steps-link, K-steps-tap in watch_feel.sh; WatchLayoutTest `theStepsQuestion...` (run again) |
| `dropTouches` | The first tap on Done after a question | still works: the first tap on Done after a question | K-steps-tap in watch_feel.sh (runs again) |
| `heldRead`, `onStart` | A set that was kept when the app ended (R-1170) | still works: a kept set is sent (when the app ended) | SetSenderTest; K-done-killed in watch_keep_screen_uat.sh; watchContract.test.ts (run again) |
| `ask` callback | The workout service that starts when heart rate is allowed | still works: the workout service after heart rate is allowed | WorkoutLiveTest; A-service in watch_keep_screen_uat.sh (run again) |
| `askNotif`, `refreshAsks`, `Bridging.sync` | The rest buzz and the copy of the phone's alert | still works: one buzz with permissions (rest buzz, copy of the phone's alert) | RestOnTimeTest, BridgingTest, WatchLinkTest, d66TimedWork.test.ts (run again); watchBridge.test.ts |
| `SelfDim.wanted`, `refreshSelfDim` | A watch with alerts allowed and "Always-on screen" on: its own dim state | still works: the watch's own dim state with alerts allowed | SelfDimTest; H-timeout, H-sleep, R-tick in watch_dim_uat.sh (run again); K-hold-control |
| `SelfDim.wanted`, `countsChange`, `onExitAmbient` | The app's own dim screen with "Always-on screen" off (R-442, R-636) | still works: the app's own dim screen with Always-on off | D-keep, D-end, D-idle, D-change in watch_dim_aod_off_uat.sh (run again) |
| `WatchState.onAlarm`, `read` | A rest that comes back after a restart (R-1162) | still works: a rest after a restart | WatchLinkTest R5, R6, R7 (run again) |
| `WorkoutStarted.openIntent`, `onWorkout` | One opening for each workout, and the "Workout started" card (R-1161) | still works: one opening for each workout | WorkoutStartedTest, WatchLinkTest; K-start-on, K-start-same, K-start-off (run again) |
| PermissionScreen | The look of the three pages (small and large watches, bright and dim) | still works: the look of the three pages (small and large watch, bright and dim) | WatchScreensRenderTest pictures 08, 09, 09b, 21 |
| watch_feel.sh `load`, `d_is`; watch-feel.yml `part` | Parts A to D of the picture round | still works: the picture round | The run of task 4.1, parts A to D |
| Apple Watch app (F318) | none: its screen plan asks for no permission | none: one line for its later step | none |

## Test cases
- **T1** `WatchLayoutTest.noQuestionWhileAWorkoutIsOpen`: both questions left; a rest gives REST_TIMER, `overAt` gives REST_IS_OVER, between sets BETWEEN_RESTS, phone away PHONE_NOT_CONNECTED. Red on the old code. It replaces `permissionsComeFirstHeartRateBeforeAlerts`.
- **T2** `WatchLayoutTest.workoutSavedComesBeforeTheQuestions`: `savedAt = 100_000`; at 103_999 WORKOUT_SAVED, at 104_000 PERMISSION_HEART_RATE. Red on the old code. The model in `everyFlagCombinationPicksExactlyTheSpecOrder` gets the new order, and the case `select(open, true, true, true, news = true)` becomes BETWEEN_RESTS.
- **T3** new `WEARTEST/WatchAsksTest.kt` (Robolectric preferences). Number: 3 left "1 of 3"; answer one "2 of 3"; the same key again, still "2 of 3"; read again from the preferences "2 of 3"; answer "3 of 3"; none left: null and `asksDone` gone; then one new question: null. 2 left "1 of 2". 3 left, one allowed in the watch's settings: "1 of 2". "Not now" on alerts saves two keys and counts as one answer.
- **T4** the same file. Wait: no link 0; link 4 s ago 11_000; link 1 hour ago 0. Answer: empty and not allowed = no answer (negative); empty and allowed = answer; refused = answer.
- **T5** `WatchLinkTest.theFirstWorkoutWithoutPermissionsBuzzes`: `setCanScheduleExactAlarms(false)`, alerts and heart rate denied: plan is BRIDGE; `onAlarm` 0.3 s after the end gives one buzz, a second `onAlarm` none. Green on the old code: it guards section 5.
- **T6** `WatchScreensRenderTest`: `Shot` gets `askStep`; 08 "1 of 3", 09 "2 of 3", 09b "3 of 3"; new 08b `permissionHeartRateAlone` with no tag "step"; new 08c: a set open with both questions left shows the set page and no "allow".
- **T7** `SelfDimTest.withoutAlertsTheAppHoldsTheScreen`: Always-on on and `canPost = false`: true; the same with `canPost = true`, with no workout, with MettleUp not in front, in Battery Saver: false each (negative).
- **T8** `SelfDimTest.withTheHeartQuestionLeftAPhoneChangeCounts`: each status with `heartAllowed = false, heartLeft = true`: true; with `heartLeft = false`: false (the test of today stays).
- **T9** `WatchLinkTest.aWorkoutClosesTheAllowBoxWithoutTheLink`: `boxOpen = true`, a workout item with the switch "Open MettleUp on my watch" off: MainActivity is started one time, with the scheme `mettleup-watch`; `boxOpen = false`: no start (negative).
- **T10** `WatchLinkTest.aLateAlarmStillBuzzes`: exact alarms on; a saved rest that ended 90 s ago: `onAlarm` gives one buzz and "Rest over"; 5 minutes and 1 second: no buzz, and the rest is deleted (negative). The first half is red on the old code.
- **T11** `BridgingTest.theCountdownStaysAwayUntilTheAlertsQuestionIsAnswered`: `tagsFor(false, true, false, true)` = both tags; `(false, true, false, false)` = only "rest-card"; `(false, false, false, false)` = empty; `(true, false, true, false)` = both, as today.
- **T12** `WatchLockTest.afterALockedWorkoutNothingIsAsked`: locked item, then the closing item: `lastLocked` true and `locked` false; then an open, unlocked item: `lastLocked` false.
- **T13** `WatchAsksTest`: `sent` then `settle` = answered one time; `sent`, `dropSent`, `settle` = not answered (negative); `alertsLeft` true for a new install on SDK 33, false after `askedNotif` or the old `asked`.
- **T14** `WatchLinkTest.theWatchsOwnOpeningCountsAsALinkStart`: the started intent has the scheme `mettleup-watch`.
- **T15** the cloud checks: the table in tasks.md, section 1.
