# Design: watch-small-faults
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`, JS = `apps/mobile/src/tracker/services`. Line numbers are of commit 053378ab9.

## 1. The causes, in the code
- **9.5:** `LogMath.RPE` (WEAR/WatchLog.kt:127) has 8 values; `RPE_CHOICES` (`apps/mobile/src/tracker/lib/rpe.ts:7`) has 9.
- **Two buzzes:** `WatchState.shiftRest` (:456) and the phone's `RestCard.sub` (:576) both set the end to one second from their own now. The watch buzzes; then the phone's item comes with an end that is a little later. `WatchState.onRest` (:267) takes it as a new rest: countdown again, second buzz (or at once, `buzzOnLateArrival`).
- **Lost set:** Done keeps the set in `LogUi.held` (SetSender.kt:47), which is memory only (MainActivity.kt:111 and `keptLogUi`). `onStop` sends it; an app that is ended gets no `onStop`.
- **Old note:** `startRestDone` (JS/restDoneRun.ts, `offStore`) looks for a waiting Done only at the read-back and when the app comes to the front. `RestCard.restUp` keeps the live card down while the note is up.
- **Cloud check:** `service_fg` (scripts/ci/watch_keep_screen_uat.sh:58) prints "none" for an empty answer, and B-service reads "none" as PASS.

## 2. The change
1. **The list.** `val RPE = listOf(6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0)`, comment "The phone's effort choices (rpe.ts RPE_CHOICES; watchContract.test.ts compares them)".
2. **The grid.** In `LogLayout` (WEAR/LogScreens.kt), used by `EffortScreen` in place of `col`, `row`, `90f` and `84f`; the colour, the border, the round shape, the height 64, the line step 70 and the number size 28 stay:
```kotlin
/** R-1170: button [i] of the effort grid: its left edge, its line and its width. Five on the first line, four on the second. */
fun effortPill(i: Int): Triple<Float, Int, Float> =
  if (i < 5) Triple(51f + i * 72f, 0, 66f) else Triple(51f + (i - 5) * 90f, 1, 84f)
```
   | Watch | First line, one button | Second line, one button | Gap |
   |---|---|---|---|
   | 384 px (192 dp), the smallest | 56 x 54 px (28 x 27 dp); today 71 x 54 | 71 x 54 px, as today | 5 px |
   | 480 px (226 dp), the most pixels | 70 x 68 px (33 x 32 dp); today 89 x 68 | as today | 6 px |
   | 466 px (233 dp), the widest | 68 x 66 px (34 x 33 dp); today 86 x 66 | as today | 6 px |

   Both lines end at 405 of 454 as today, so nothing comes nearer to the round edge. "9.5" needs about 43 of the 66. A third line does not fit: Skip would end at 466 of 454.
3. **One buzz.** `WatchState.restOver` also writes `overStart` = `r.startedAt`; `clearOver` also removes it. In `onRest`, first thing inside `if (endsAt > 0L)`, before `val r`: when `RestText.sameEnd(startedAt, endsAt, p.getLong("overStart", 0L), p.getLong("overAt", 0L))`, write the log line "rest item for a rest that ended here already: no second buzz" and `return`. In WEAR/RestText.kt:
```kotlin
/** R-1170: the phone's answer to a rest that ended here a moment ago (the same start, an end at most 5 s after ours). "+15 s" gives a later end. PURE. */
fun sameEnd(startedAt: Long, endsAt: Long, overStart: Long, overEnd: Long): Boolean =
  startedAt > 0L && startedAt == overStart && endsAt - overEnd <= SAME_END_MS
const val SAME_END_MS = 5_000L
```
4. **The kept set on the storage.** In WEAR/SetSender.kt `internal object HeldStore` with `save(ctx, held: HeldSet?)` (null deletes) and `read(ctx, now): HeldSet?`. Own preferences "forgeai_watch_done", one text key "held": a JSONObject with `row`, `at`, `w`, `r`, `wMine`, `rMine` and the boxes under the names of `WatchState.readEntry` (`eWOn` to `eWNeed`); an empty number is left out; written with `commit()`. `read` takes `key` and `workout` from the row (`LogMath.setKeyOf`, `workoutOf`) and gives null for no text, a text that does not read back, a time after `now`, or one older than `LogMath.DONE_AT_MAX_MS` (10 minutes: after that the phone would start a new rest from now).
5. **SetSender** gets a last parameter `private val keep: (HeldSet?) -> Unit = {}`. `doneTapped`: `keep(held)` just before `awake(true)`. `send`: `keep(null)` in the branch "its workout is closed", and as the first line of the answer of `transmit`: so the set is deleted only when the message is on its way or he reads "Not saved". A set that goes twice changes nothing (`decideRestDone` "already", `OfflineTick` ALREADY). New:
```kotlin
/** R-1170: the app was ended during the effort question: the set kept on the storage goes now, without an effort. */
fun resume(held: HeldSet?) {
  if (held == null || ui().phase != LogPhase.IDLE) return
  Log.i(TAG, "set sent without effort: the app was ended during the question")
  setUi(ui().copy(held = held))
  send(null)
}
```
6. **MainActivity:** `keep = { HeldStore.save(applicationContext, it) }`. In `onStart`, straight after `WatchState.load(this)`: when the companion's new `private var heldRead = false` is false, set it to true and run `Handler(Looper.getMainLooper()).post { if (!isDestroyed) sender.resume(HeldStore.read(applicationContext, System.currentTimeMillis())) }`. `load` posts its snapshot to the same line before that, so the open workout is known.
7. **The phone.** In JS/restDoneRun.ts, inside `startRestDone`; `restCard.ts` and `activeWorkoutStore.ts` do not change:
```ts
/** R-1170: a new workout is open: a Done that waits for an older one is let go, so its note no longer hides this workout's card. */
const letOldGo = (startedAt: number): void => {
  const waits = peekPendingDone();
  if (waits && waits.workout !== startedAt) takePendingDone();
};
```
   `offStore`: return when `!s.hydrated`; `run(false)` when `!prev.hydrated`; else `letOldGo(s.startedAt)` when `s.active && !s.editingSessionId && !s.pastLog && s.startedAt != null && s.startedAt !== prev.startedAt`.
8. **The cloud check.** `service_fg` asks up to 4 times with `sleep 1`: "fg" or "bg" when the answer names WorkoutService; "none" only when it has the line "ACTIVITY MANAGER SERVICES", which Android writes first in every answer; else "?" at the end. B-service: "?" is FAIL "no answer from the watch about its services (asked 4 times)", as B-notice has it. New check `K-done-killed` after `K-done-home`, with the item of that check (`eOn`, `qaDone`): 1.5 s after the item `adb shell am force-stop $PKG`, 5 s later `am start` of the app; PASS when the log has the line of `resume` one time and none of "set sent without effort: the screen closed"; no second line after one more start.

**Source of truth:** the phone, for the list, the sets and the rest. The watch keeps one set for at most 10 minutes. No key of the link changes.

**Known limits:** a watch that is not opened again within 10 minutes does not send the set; it is still open on both screens. While the phone's answer to "-15" is under way, a "+15 s" gives a new countdown, as wanted.

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Member, new watch app, any phone app | 9 efforts; one buzz after "-15"; his set after the app was ended | Pick 9.5; nothing else to do |
| Member, old watch app, new phone app | 8 efforts and the second buzz, as today; the old note goes | The same as today |
| Member without MettleUp Plus on the watch, or without a watch; iPhone member; gym; HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member picks 9.5 on the watch | His phone | The set ticked with RPE 9.5, the rest | The Done message of today (the phone takes 1 to 10) | 2 seconds |
| The watch app starts again after it was ended | His phone | The set ticked, the rest from the time of Done | The same message | 2 seconds after the start |
| Member taps "-15" on the watch | His phone | A rest that ends in one second | The message of today | 1 second |
| Member starts a workout on the phone | His phone's shade | The card of this workout, no old note | Inside the phone | At once |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| LogMath.RPE, EffortScreen | Skip, the 4 seconds, warm-ups, the switch | still works: the effort question | SetSenderTest, WatchLogTest (run again); pictures L06, L43, L44 |
| WatchState.onRest, restOver, clearOver | "+15", "-15", the end of a rest, a rest from an old phone app | still works: the rest buttons | WatchLinkTest R1 to R8, `oldPhoneRestWorks`; RestTapTest (run again) |
| SetSender.send, MainActivity.onStart | The screen closes, the arm goes down, the repair of a black screen | still works: the screen closes or is built again during the question | SetSenderTest D8, D11, D12; `watchContract.test.ts` (f); checks K-done-home and K-done-rebuild |
| startRestDone | The late set (K1 to K10), Done from the watch's rest card | still works: a waiting set of the open workout | restDone.test.ts, the cases K1 to K10 (run again) |
| service_fg | Checks A-service and K-restore | none: they print the same words for "fg" and "bg" | none: read in the same run |

## Test cases
- **T1 (X1):** `watchContract.test.ts`: the numbers in `val RPE = listOf(...)` are `RPE_CHOICES`. Red on the old code. Negative: a sample list without 9.5 is found. `SetSenderTest`: `send(9.5)` saves 9.5 on the phone (kg, and a set in lb).
- **T2 (X2):** `WatchLogTest.theEffortGrid`: 5 and 4 buttons, both lines from 51 to 405, a gap of 6 between two, 10 where it is today. Picture L06 (all sizes, bright and dim).
- **T3 (X3):** `WatchLinkTest.minusFifteenNearTheEndBuzzesOnce`: a rest with 10 s left, `shiftRest(-15_000)`, its alarm (`endRestNow` with the start kept: write only `endsAt`), then `phone.rest` with the same start and an end 800 ms ahead, then `restGone(ended = true)`: one buzz, no rest. Red on the old code (2). The same with an end 300 ms ago.
- **T4 (X4, negative):** after that end, the same start with an end 15 s later, and another start: a rest runs, and its end buzzes.
- **T5 (X5):** `SetSenderTest.theAppIsEndedDuringTheQuestion`: `askedOnSetTwo()`, `ui = LogUi()`, 60 s later a new sender: `resume(HeldStore.read(...))`; one message for set 2, no effort, the time of Done; `HeldStore` is empty; with 137.5 lb and with an empty box of the phone too; with no phone "Not saved" and his numbers in the boxes. The red form for the old code has no `resume` line: 0 messages.
- **T6 (X6, negative):** 10 minutes and 1 ms later; the workout closed; another workout; an effort picked before the end; a set that he ticked on the phone (the phone ignores it, no rest).
- **T7 (X7):** `restDone.test.ts`: as the case "K10: a watch set still waits when a second workout is open", without `frontListener`: nothing waits, no set is ticked, nothing opens. Red on the old code. Negative: an edit or a past log opens, or the same workout is paused and goes on: it still waits.

**User states.** Workout open, closed, paused: X5, X6, X7 (a pause changes nothing on the watch). Phone away: X5, still works: the rest buttons. Phone app closed: X1. Old phone app or old watch app: X1 and "Who sees what". Dim screen: X2, X3. kg and lb: X1, X5. Locked, signed out, no gym: no, the watch names no set there.

**Cloud time:** round 1 with the red tests (wear-build and ci on `lab/watch-small-faults`), round 2 with the repair. No phone round: the phone change is TypeScript that ci.yml runs. **Unproven in the cloud:** the real Bluetooth way. **His 1-minute check after the release:** in a rest with 10 seconds left tap "-15": one buzz. Then log a set and pick 9.5: the phone shows 9.5.
