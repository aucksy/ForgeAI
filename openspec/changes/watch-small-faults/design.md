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
/** R-1170: button [i] of the effort grid: its left edge, its line and its width. Four on the first line, five on the second. */
fun effortPill(i: Int): Triple<Float, Int, Float> =
  if (i < 4) Triple(51f + i * 90f, 0, 84f) else Triple(22f + (i - 4) * 84f, 1, 76f)
```
   | Watch | First line, as today | Second line, one button | Between two of them | From its ends to the ring |
   |---|---|---|---|---|
   | 384 px (192 dp), the smallest | 71 x 54 px | 64 x 54 px (32 x 27 dp) | 6.7 px | 7.5 px |
   | 396 px / 408 px | 73 x 56 / 75 x 57 px | 66 x 56 / 68 x 57 px | 6.9 / 7.2 px | 7.7 / 7.9 px |
   | 450 px / 456 px | 83 x 63 / 84 x 64 px | 75 x 63 / 76 x 64 px | 7.9 / 8.0 px | 8.7 / 8.9 px |
   | 466 px (233 dp), the widest | 86 x 65 px | 78 x 65 px (39 x 33 dp) | 8.2 px | 9.0 px |
   | 480 px (226 dp), the most pixels | 88 x 67 px | 80 x 67 px (38 x 32 dp) | 8.4 px | 9.3 px |

   The ring is worked out from its inner edge: radius 218 less half its line of 4 = 216, the middle at 228. The end of the second line is a half circle of 32 around (54, 248): 175.1 + 32 = 207.1, so 8.9 of 456 stay free (8.3 at the largest text of the watch, 7.0 px on 384 px). "9.5" needs about 43 of the 76. A third line does not fit: Skip would end at 466 of 456.
   **The title (24 Dec 2026).** With the watch's text one step larger (1.1) "How hard was it?" touched the buttons. The 2 px between the set line and the title are gone, and the
   grid starts 12.5 px under the letters of the title: 146 at the normal text size, as before; 154 at 1.1; at most 157.5, where 6.0 px stay free to the ring on 384 px.
   At least 4 dp stay free over the buttons at 1.0 and 1.1 on each watch.
3. **One buzz.** `WatchState.restOver` also writes `overStart` = `r.startedAt`; `clearOver` also removes it. In `onRest`, first thing inside `if (endsAt > 0L)`, before `val r`: when `RestText.sameEnd(startedAt, endsAt, p.getLong("overStart", 0L), p.getLong("overAt", 0L))`, write the log line "rest item for a rest that ended here already: no second buzz" and `return`. In WEAR/RestText.kt:
```kotlin
/** R-1170: the phone's answer to a rest that ended here a moment ago (the same start, an end at most 7.5 s after ours). "+15 s" gives a later end. PURE. */
fun sameEnd(startedAt: Long, endsAt: Long, overStart: Long, overEnd: Long): Boolean =
  startedAt > 0L && startedAt == overStart && endsAt - overEnd <= SAME_END_MS
/** The middle between 0 (the answer to "-15") and 15 s ("+15 s"). */
const val SAME_END_MS = 7_500L
```
4. **The kept set on the storage.** In WEAR/SetSender.kt `internal object HeldStore` with `save(ctx, held: HeldSet)`, `read(ctx, now): HeldSet?` and `drop(ctx, at: Long? = null)`, which deletes only a set with this Done time (null = any). Own preferences "forgeai_watch_done", one text key "held": a JSONObject with `row`, `at`, `w`, `r`, `wMine`, `rMine` and the boxes under the names of `WatchState.readEntry` (`eWOn` to `eWNeed`); an empty number is left out; written with `commit()`. `read` takes `key` and `workout` from the row (`LogMath.setKeyOf`, `workoutOf`) and gives null, and deletes what it refuses, for a text that does not read back, a time more than 60 seconds after `now`, or one older than `LogMath.DONE_AT_MAX_MS` (10 minutes: after that the phone would start a new rest from now).
   A Done up to 60 seconds after `now` is a watch clock that was set back a little: `send` then takes now as its time.
5. **SetSender** gets two last parameters, `private val keep: (HeldSet) -> Unit = {}` and `private val drop: (Long) -> Unit = {}`. `doneTapped`: `keep(held)` just before `awake(true)`. `send`: `drop(held.at)` in the branch "its workout is closed", and `if (ok) drop(held.at)` as the first line of the answer of `transmit`. A failure (`ok` false: no phone) is an answer too and deletes nothing: the set stays until it has reached the phone, he taps OK on "Not saved", or 10 minutes are over. A set that goes twice changes nothing (`decideRestDone` "already", `OfflineTick` ALREADY). New:
```kotlin
/** R-1170: the app was ended during the effort question: the set kept on the storage goes now, without an effort. */
fun resume(held: HeldSet?) {
  if (held == null || ui().phase != LogPhase.IDLE) return
  val snap = snapshot()
  if (LogFlow.sameWorkout(held, snap) && !LogFlow.stillAsked(held, snap)) {
    Log.i(TAG, "kept set not sent: the phone asks for another set")
    drop(held.at)
    return
  }
  Log.i(TAG, "set sent without effort: the app was ended during the question")
  setUi(ui().copy(held = held))
  send(null)
}
```
   `LogFlow.stillAsked`: the newest item names the row of the kept set (`setKeyOf`), and no rest that began after Done runs. Else he went on with the phone (logged it, deleted it, or left it open), and the kept set is deleted.
6. **MainActivity:** `keep = { HeldStore.save(applicationContext, it) }`, `drop = { HeldStore.drop(applicationContext, it) }`, and `onOk` also calls `HeldStore.drop(this)`. The set goes only after the phone's stored items are read, because the watch's own copy can still show a workout that is closed. `WatchSync.refresh(ctx, onDone: () -> Unit = {})` calls `onDone` one time: after the `finally` of its success, after its failure, and in its `catch`. In `onStart`, in place of `WatchSync.refresh(this)`:
```kotlin
val main = Handler(Looper.getMainLooper())
WatchSync.refresh(this) { main.post { resumeHeld() } } // posted, so it runs after the snapshot that the items posted
if (!heldRead) main.postDelayed({ resumeHeld() }, 2_000L) // no answer from the Data Layer
```
   `private fun resumeHeld() { if (heldRead || isDestroyed) return; heldRead = true; sender.resume(HeldStore.read(applicationContext, System.currentTimeMillis())) }`, with `private var heldRead = false` in the activity, not in the companion: one time for each screen, because the process lives on when he swipes MettleUp away in a workout. A screen that is only rebuilt looks again too; the phase (question, sending, "Not saved") then stops `resume`.
7. **The phone.** In JS/restDoneRun.ts, inside `startRestDone`; `restCard.ts` and `activeWorkoutStore.ts` do not change:
```ts
/** R-1170: a new workout is open: a Done that waits for an older one is let go, so its note no longer hides this workout's card. */
const letOldGo = (startedAt: number): void => {
  const waits = peekPendingDone();
  if (waits && waits.workout !== startedAt) takePendingDone();
};
```
   `offStore`: return when `!s.hydrated`; `run(false)` when `!prev.hydrated`; else `letOldGo(s.startedAt)` when `s.active && !s.editingSessionId && !s.pastLog && s.startedAt != null && s.startedAt !== prev.startedAt`.
8. **The cloud check.** `service_fg` asks up to 4 times with `sleep 1`: "fg" or "bg" when the answer names WorkoutService; "none" only when it has the line "ACTIVITY MANAGER SERVICES", which Android writes first in every answer; else "?" at the end. B-service: "?" is FAIL "no answer from the watch about its services (asked 4 times)", as B-notice has it. New check `K-done-killed` after `K-done-home`, a copy of its loop: 3 tries with the same pauses and the same item, and the same wait for `new-intent`. In place of HOME: `adb shell "log -p i -t ForgeUat k-kill; am force-stop $PKG"`, because an app that is ended writes no "stop" line. `K_GAP` is `k_ms 'k-kill'` less `k_ms 'diag .* new-intent'`; a try counts only from 700 to 4300 ms. Then `k_bring`, `k_wait 15` for the line of `resume`, `sleep 4`. PASS: that line 1 time, `$K_MSG` 1 time, no "set not sent"; else FAIL. No try that counts: `k_undecided K-done-killed "SetSenderTest.theAppIsEndedDuringTheQuestion"`. At the end `k_close`. The cloud has no phone, so the set rightly stays on the storage; SetSenderTest proves that it is deleted.
9. **Comments:** "two rows of four" (WEAR/WatchLog.kt:126) becomes "four, then five", and "the 2 x 4 grid" (WEAR/LogScreens.kt:274) becomes "the grid of 4 and 5".

**Source of truth:** the phone, for the list, the sets and the rest. The watch keeps one set for at most 10 minutes. No key of the link changes.

**Known limits:** a watch that is not opened again within 10 minutes does not send the set; it is still open on both screens. A set with no effort question goes at once and is not kept on the storage. A kept set is let go with no word when the phone names another set or a rest that began after Done runs (also when he only ticked an earlier set, or the partner of a superset): it is still open on both screens, or logged. The watch judges by its newest stored item: when the phone went on while out of reach and that item has not come yet, the set can still go, with the old Done time. When he logs a failed set on the phone and unticks it again, the watch can send it at a start within 10 minutes. That a new screen looks again after a swipe away is read in the code (`watchContract.test.ts`), not run: no test here starts MainActivity. The 7.5 seconds: when the phone's answer to "-15" gives an end more than 7.5 seconds after the watch's own, the second buzz comes as today; when the phone's rest ended more than 7.5 seconds before the watch's (two clocks apart), a "+15 s" on the phone is taken for the same end and the watch stays at "Rest over".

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
| LogMath.RPE, EffortScreen | Skip, the 4 seconds, warm-ups, the switch | still works: the effort question (Skip; the 4 seconds; warm-ups get no question; the switch) | SetSenderTest, WatchLogTest and WatchLayoutTest `effortGridSitsUnderTheTitleAndSkipStaysOnTheGlass` (run again); pictures L06, L43, L44 |
| WatchState.onRest, restOver, clearOver | "+15", "-15", the end of a rest, a rest from an old phone app | still works: the rest buttons | WatchLinkTest R1 to R8, `oldPhoneRestWorks`; RestTapTest (run again) |
| SetSender.send, MainActivity.onStart, WatchSync.refresh | The first look at the phone's items; the screen closes, the arm goes down, the repair of a black screen | still works: the screen closes or is built again during the question (the first look at the phone's items; the arm goes down; the repair of a black screen) | SetSenderTest D8, D11, D12; WatchLinkTest `aNewWatchAppReadsTheStoredItems`; `watchContract.test.ts` (f); checks K-done-home and K-done-rebuild |
| startRestDone | The late set (K1 to K10), Done from the watch's rest card | still works: a waiting set of the open workout (the late set; Done from the watch's rest card) | restDone.test.ts, the cases K1 to K10 (run again) |
| service_fg | Checks A-service and K-restore | none: they print the same words for "fg" and "bg" | none: read in the same run |

## Test cases
- **T1 (X1):** `watchContract.test.ts`: the numbers in `val RPE = listOf(...)` are `RPE_CHOICES`. Red on the old code. Negative: a sample list without 9.5 is found. `SetSenderTest`: `send(9.5)` saves 9.5 on the phone (kg, and a set in lb).
- **T2 (X2):** `WatchLayoutTest.theEffortGrid`: 4 and 5 buttons, the first line from 51 to 405 as today, the second from 22 to 434, a gap of 6 and of 8, and for the text sizes 1.00 to 1.24 at least 6 px from the ends of the second line to the ring on each size of `WatchSizes`. Picture L06 (all sizes, bright and dim).
- **T3 (X3):** `WatchLinkTest.minusFifteenNearTheEndBuzzesOnce`: a rest with 10 s left, `shiftRest(-15_000)`, its alarm (`endRestNow` with the start kept: write only `endsAt`), then `phone.rest` with the same start and an end 800 ms ahead, then `restGone(ended = true)`: one buzz, no rest. Red on the old code (2). The same with an end 300 ms ago, and with an end 7 s after the watch's own.
- **T4 (X4, negative):** after that end, the same start with an end 8 s and 15 s after the watch's own, and another start: a rest runs, and its end buzzes.
- **T5 (X5):** `SetSenderTest.theAppIsEndedDuringTheQuestion`: `askedOnSetTwo()`, `ui = LogUi()`, 60 s later a new sender: `resume(HeldStore.read(...))`; one message for set 2, no effort, the time of Done; `HeldStore` is empty; with 137.5 lb and with an empty box of the phone too. With no phone: "Not saved", his numbers in the boxes, the set is still kept, one more start sends it again, and it is gone after `HeldStore.drop(ctx)` (OK). `aFailureKeepsTheSet`: no phone, the arm goes down (`onStop`), a new start with the phone near: it goes. The red proof on the old app is `K-done-killed`: a unit test of code that is not there proves nothing.
- **T6 (X6, negative):** 10 minutes and 1 ms later; the workout closed; another workout; an effort picked before the end; `aKeptSetIsLetGoWhenThePhoneWentOn` (he logged that set on the phone, he logged a later one and left this one open, he deleted the row: nothing is sent, no "Saved"); `aKeptSetNeverTouchesANewerRest`; a clock that went back 5 seconds (it goes) and more than 60 (deleted); a late answer for set 2 does not delete the kept set 3; what `read` refuses is deleted. The closing item comes only with the refresh: the watch's copy says "open", `phone.close()`, then `resume`: nothing is sent. `watchContract.test.ts` (f) reads the order in the text: `sender.resume(` stands only in `resumeHeld`, and `onStart` calls that only from the end of `WatchSync.refresh` and after 2 seconds.
- **T7 (X7):** `restDone.test.ts`: as the case "K10: a watch set still waits when a second workout is open", without `frontListener`: nothing waits, no set is ticked, nothing opens. Red on the old code. Negative: an edit or a past log opens, or the same workout is paused and goes on: it still waits.

**User states.** Workout open, closed, paused: X5, X6, X7 (a pause changes nothing on the watch). Phone away: X5, still works: the rest buttons. Phone app closed: X1. Old phone app or old watch app: X1 and "Who sees what". Dim screen: X2, X3. kg and lb: X1, X5. Locked, signed out, no gym: no, the watch names no set there.

**Cloud time:** 3 runs of wear-build.yml and 2 of ci.yml on `lab/watch-small-faults`. The old app needs 2 watch runs: a red unit test ends the job `build`, and the watches (`uat`, `needs: build`) then never start. No phone round: the phone change is TypeScript that ci.yml runs. **Unproven in the cloud:** the real Bluetooth way. **His 1-minute check after the release:** in a rest with 10 seconds left tap "-15": one buzz. Then log a set and pick 9.5: the phone shows 9.5.
