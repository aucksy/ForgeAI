# Design: watch-and-phone-agree

Code read on origin/main 5f1e15360 (23 Dec 2026). Short names used below:
- WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear/`, WEARTEST = `apps/mobile/android/wear/src/test/java/com/forgeai/wear/`
- REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/`, RESTTEST = the same with `src/test/`
- JS = `apps/mobile/src/tracker/services/`

Line numbers are from that commit. Find the function by its name when a line has moved.

## 1. Cause and choice

One cause: the watch copies facts from the phone and guesses the rest. It guesses which set (the newest row), which workout (a
10-minute window), which switches (stored inside one rest) and which item is newer (the phone's clock). The change makes each
of them a fact that travels: the kept set, the workout's start time, the two switches, and a counter that is saved.

| Choice | Picked | Not picked, and why |
|---|---|---|
| Wrong set | Keep the set at Done, send it later | Send at Done and the effort later: an old phone app cannot read a second message |
| Send when the phone is ahead? | Always send while the workout is open. The phone ignores a ticked set. | Send nothing: if the phone named another row because an earlier set was unticked, the finished set would be lost |
| Restarted counter | Saved counter plus an install id, per item | A list of old installs: not needed, and a wrong entry would lock out the real phone for ever |
| Where the counter lives | A small file in Android's no-backup folder | A settings file with new lines in three backup files owned by another lane |
| Install rule | The rule that "Update on watch" uses today, for all | A second, narrower rule: two rules are the fault we fix |
| Log lines | The watch's system log | The support log: the privacy notice says exactly what that log holds |
| Screen closed during the question | Send at once in `onStop`, plus a lock of 6 seconds | Move the 4 seconds into a service: more parts, and the approved question would have two clocks |
| A test for the Done fault | A small class without a screen, `SetSender`, driven by a fake phone | A test of the whole screen: it needs Wear parts that a unit test does not have |

## 2. Done keeps the set (R-1160, first)

Today: `MainActivity.doneTapped` keeps only `doneAt`. `MainActivity.sendSet` reads `WatchState.snapshot` again after the
question. If the phone moved on, `snapshot.row` is the next row, `LogMath.weight` falls back to the next row's numbers, and the
phone ticks what it gets (`decideRestDone` returns `tick` for an open row).

New file `WEAR/SetSender.kt`:

```kotlin
/** The set as it was when he tapped Done. */
data class HeldSet(
  val row: String, val key: String, val workout: Long, val entry: SetEntry?, val title: String,
  val setIndex: Int, val setCount: Int, val weight: Double?, val reps: Int?, val at: Long,
  /** He changed this box on the watch: a number typed on the phone later does not replace it. */
  val wMine: Boolean = false, val rMine: Boolean = false,
)

/** Sends a set logged on the watch. No screen in here, so a JVM test drives it with a fake phone. */
internal class SetSender(
  private val snapshot: () -> WatchState.Snapshot,
  private val ui: () -> LogUi,
  private val setUi: (LogUi) -> Unit,
  private val now: () -> Long,
  private val startRest: (sec: Int, startedAt: Long) -> Unit,
  private val transmit: (row: String, onSent: (Boolean) -> Unit) -> Unit,
  private val notSaved: (why: String) -> Unit,
  /** true: keep the CPU awake until the set is sent; false: let it go. */
  private val awake: (Boolean) -> Unit,
) {
  fun doneTapped() {
    val u = ui()
    if (u.phase == LogPhase.SENDING || u.phase == LogPhase.EFFORT) return
    val held = LogFlow.hold(u, snapshot(), now()) ?: return
    setUi(LogFlow.done(u, held.entry, held.at).copy(held = held))
    if (ui().phase == LogPhase.EFFORT) awake(true) else send(null)
  }

  /** The screen goes away: the set goes now. A rebuild of the screen keeps the question. */
  fun onStop(rebuild: Boolean) {
    if (rebuild || ui().phase != LogPhase.EFFORT) return
    Log.i("ForgeWear", "set sent without effort: the screen closed")
    send(null)
  }

  fun send(rpe: Double?) {
    val snap = snapshot()
    val held = LogFlow.heldNow(ui().held ?: return, snap)
    val t = now()
    if (!LogFlow.sameWorkout(held, snap)) {
      Log.i("ForgeWear", "set not sent: its workout is closed")
      LogBus.waiting = false
      setUi(LogFlow.closed(ui(), t))
      awake(false)
      return
    }
    val e = held.entry
    val at = if (held.at in 1L..t) held.at else t
    val last = e != null && !e.warm && held.setCount > 0 && held.setIndex == held.setCount
    setUi(LogFlow.sent(ui(), held.key, t, last, held.title, held.setCount))
    LogBus.waiting = true
    if (e != null && LogFlow.startsOwnRest(held, snap)) startRest(e.rest, at)
    if (LogMath.confirmed(held.key, snap.row, true)) {
      Log.i("ForgeWear", "set kept from Done sent: the phone named another set first")
      LogBus.waiting = false
      setUi(LogFlow.confirmed(ui(), t))
    }
    transmit(LogMath.withLog(held.row, e, held.weight, held.reps, rpe, at = at)) { ok ->
      awake(false)
      if (!ok && ui().phase == LogPhase.SENDING && ui().sentAt == t) notSaved("not sent")
    }
  }
}
```

In `WEAR/WatchLog.kt`:
- `LogUi` gets a last field `val held: HeldSet? = null`.
- `LogMath.workoutOf(row): Long` = the digits after `"workout":` in the row, in the form of `setKeyOf`; 0 = none.
- `LogFlow.hold(ui, snap, now): HeldSet?`: takes `e = snap.entry`, `key = LogMath.setKeyOf(snap.row)`, the weight and reps from
  `LogMath.weight` and `LogMath.repsNow`; returns null when `LogMath.canLog(snap.row, e, w, r)` is false; `setIndex` and
  `setCount` come from `WatchCopy.card(snap)`; `at = now`; `workout = LogMath.workoutOf(snap.row)`; `wMine = ui.edited && ui.rowKey == key &&
  ui.weight != ui.baseW`, and `rMine` the same for the reps.
- `LogFlow.heldNow(held, snap): HeldSet`: returns `held` unless `snap` still names the same set (`setKeyOf(snap.row) == held.key`) with an entry in the same
  unit. Then `row = snap.row`; the weight is `snap.entry.w` when `!held.wMine`, it is not null and it differs from `held.entry.w`; the reps are
  `snap.entry.r` when `!held.rMine`, it is above 0 and it differs from `held.entry.r`. Every other field stays.
- `LogFlow.sameWorkout(held, snap): Boolean`: false when `!snap.workoutActive`. Else `open = if (snap.workoutStart > 0L) snap.workoutStart else
  LogMath.workoutOf(snap.row)`, and the answer is `open <= 0L || held.workout <= 0L || open == held.workout`.
- `LogFlow.startsOwnRest(held, snap): Boolean` = the phone still names the kept row, and no rest that began at or after the Done
  time is on the watch: `!LogMath.confirmed(held.key, snap.row, snap.workoutActive) && (snap.rest == null || snap.rest.startedAt < held.at)`.
- `LogFlow.closed(ui, now)` = `ui.copy(adjust = Adjust.NONE, phase = LogPhase.IDLE, phaseAt = now, sentKey = "", held = null, edited = false)`.
- `LogFlow.sent` also sets `held = null`.

`MainActivity`: a `private val sender = SetSender(...)` replaces the bodies of `doneTapped` and `sendSet`; `doneAt` goes.

`EffortScreen` in `WEAR/LogScreens.kt`: `val held = ui.held?.let { LogFlow.heldNow(it, snap) }`, `val e = held?.entry ?: snap.entry`, and the weight and reps of the
set line come from `held` when it is not null. The picture is the same as today while nothing changed on the phone.

**The screen goes away.** Today the 4 seconds are a timer of the screen. When the screen is closed for good the timer dies, and the set
is lost without a word. When the wrist goes down the watch's processor sleeps, and the timer waits until the next wrist raise.
- `onStop` (home, another app, a swipe, a black screen) sends the kept set at once without an effort. When the system rebuilds the screen
  (`isChangingConfigurations`), `onStop` keeps `logUi` in `keptLogUi` in place of sending, and the new screen asks on with the time that is left.
  Today only our own black-screen repair fills `keptLogUi`, so a change of the watch's language in these 4 seconds would lose the set.
- `private val doneLock by lazy { (getSystemService(POWER_SERVICE) as PowerManager).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mettleup:set-done").apply { setReferenceCounted(false) } }`;
  `awake = { on -> if (on) doneLock.acquire(6_000L) else if (doneLock.isHeld) doneLock.release() }`. The watch manifest has `WAKE_LOCK` today (line 11).
- The approved question stays: 4 seconds, the same choices, the same look.

Known small gap: he closes MettleUp and the phone is out of reach at that moment. The set is not saved, and the new screen does not show "Not
saved", because that state lives in the closed screen. Today it is the same for a set that is on its way.

**Another workout is open when the question closes.** The watch sends nothing, because the phone would answer an old set with a confusing note
(`decideRestDone`: `stale`), and "Saved" would be false. He threw that workout away himself. The question closes and the watch shows the first set of
the new workout. An old phone app sends no `workoutStart`; then the row itself names its workout. When neither is there, the watch sends as today
and the phone drops the set.

**The effort answer when the phone was first.** The watch still sends it with the set. The phone reads the set, finds it ticked
(`decideRestDone`: `if (s.done) return { do: 'already' }`; `restDoneRun.handle`: `case 'already': return`) and stores nothing:
no numbers, no effort. With the phone app closed, `OfflineTick.enqueue` answers `ALREADY` and also stores nothing. So the 9 that he
picks on the watch is lost, and an effort typed on the phone stays. This is accepted: the phone saw the set last in its own
order, and overwriting a set that he just ticked there would be a surprise.

Known small gap: if the phone named another row because he unticked an earlier set, and the phone goes out of reach in the same
seconds, the watch shows "Saved" though the message was lost. It needs two rare things in 4 seconds. Today it is the same.

`restDone.ts` and `restDoneRun.ts` do not change here. A set that the phone reads more than 10 minutes late, and a set with no numbers on the phone,
are in the change `watch-first-sets`.


## 3. The link: new keys and the counter (R-1160, R-1161)

| Key | Item | Type | Who writes it | Absent means |
|---|---|---|---|---|
| `link` | both | text | `WearLink` | an older phone app: only the higher `seq` counts |
| `seq` | both | number | `WearLink` | 0 = always apply (a test push) |
| `workoutStart` | workout; a closing item names the workout that it closes | number (ms) | `WearSync.settings` | an older phone app: the 10-minute rule |
| `openOnWatch` | workout | yes/no | `WearSync.settings`, only once known | keep the last value; never heard = on |
| `ringThroughDnd` | workout (new here), rest (as today) | yes/no | `WearSync.settings`, `WearSync.rest` | keep the last value; never heard = off |

**Phone, counter.** New file `REST/WearLink.kt`, `internal object WearLink` with `@Synchronized fun next(ctx): Stamp` (`id`, `seq`).
It keeps `{"id": "...", "seq": n}` in `File(ctx.applicationContext.noBackupFilesDir, "forgeai_wear_link.json")`. First call in a
process: read the file with `WearWire.readLink(text)`; null (no file, bad text) gives a new `UUID.randomUUID().toString()` and seq 0.
Each call: `seq = WearWire.nextSeq(seq, System.currentTimeMillis())`, where `nextSeq(saved, clock) = maxOf(clock, saved + 1L)`; write to
`forgeai_wear_link.json.tmp` and rename it over the file; a failed write logs a warning and the memory value still counts.
`WearSync.flush` uses it in place of `nextSeq()` and puts `link` beside `seq`. `WearSync.lastSeq` and `WearSync.nextSeq` go.

**Watch, apply rule.** New file `WEAR/WatchLink.kt`:

```kotlin
/** Is this item from the phone newer than the last one of its kind? See the spec watch-phone-link. */
object WatchLink {
  fun accept(seq: Long, link: String, lastSeq: Long, lastLink: String, fresh: Boolean): Boolean =
    seq == 0L ||
      (fresh && link.isNotEmpty() && link != lastLink) ||
      (seq > lastSeq && (fresh || link == lastLink || lastLink.isEmpty()))
}
```

`fresh` = delivered by `ForgeListenerService.onDataChanged`; false when `WatchSync.refresh` reads the stored items. The watch keeps
`restSeq` + `restLink` and `workoutSeq` + `workoutLink`, each pair on its own. Why this is safe:
- Clock moved back, same install: the saved counter still rises, so an old watch app follows too.
- New install, clock moved back: a new delivery has a new `link`, so it is applied, for each item on its own.
- An item of the old install, read again: it is not a new delivery and its `link` is not the last one, so it is dropped, also when its
  `seq` is higher because the clock was moved back. No flip-flop.
- A new phone. Since Wear OS 4 a watch can move to a new phone without a reset, so the watch app keeps its last `seq` and `link`. The new phone's app
  has a new `link` (it is never in a backup), so its first new item is applied, also when its clock is behind.
  Google hands the old phone's items to the new phone's app (`onNodeMigrated`); we do not use them. Source: developer.android.com, "Transfer Wear
  OS data to a new mobile device".
- A watch app that was just installed: its last `seq` is 0, so the stored items are applied.
- Old phone app after a newer one: no `link`, so a new delivery needs a higher `seq`, as today.

| `seq` | `link` | New delivery | Answer |
|---|---|---|---|
| 0 | any | any | apply |
| higher | the same | any | apply |
| not higher | the same | any | drop |
| any | another one, not empty | yes | apply |
| higher | another one | no, read again | drop |
| higher | empty (old phone app) | yes | apply |
| higher | any | no, and the watch has no saved link | apply |

Known small gap: if Google does not deliver the first item of a new install to the watch, the read-back does not apply it, and the watch
follows at the next item.

**Phone, settings.** `WearSync.settings(ctx): Map<String, Any>` gives `ringThroughDnd` always, `openOnWatch` only when the
setting was saved once (`prefs.contains("openOnWatch")`), and `workoutStart` when it is saved above 0, also in the item that closes the workout. `workout` and
`workoutLocked` add this map to the item and to the "same as the last one" key. New functions: `setOpenOnWatch(ctx, on)` and
`setWorkoutStart(ctx, startedAt)` save in the existing settings file `forgeai_wear_sync`. `settingsChanged(ctx)` calls `workout` again
with the last arguments when the last workout is open; the key differs, so it is sent. `setOpenOnWatch` and
`RestCard.setRingThroughDnd` call it only when the value changed. The log line "watch next: ..." keeps its exact form, because phone
tests read it.

**Phone app code (JS).** `restCard.ts` gets `setWatchOpenNative(on)` and `setWatchWorkoutNative(startedAt)`. `workoutPresence.ts`:
- calls `setWatchWorkoutNative(w.startedAt)` in `postLive`, just before `showLiveWorkoutCard` / `hideLiveWorkoutCard`, when
  `w.startedAt` is not null. A live workout's start time cannot be edited (`setEditStartTime` works only for a saved workout), so
  the identity does not change during a workout.
- sends both switches once the saved choices are read (the same pattern as the rest sound in that file), then on each change.
  Today "Ring through Do Not Disturb" is sent as off for a moment at each cold start; this stops.

**Watch, settings.** `WatchState` keeps `s_ringThroughDnd` and `s_openOnWatch`. `onRest` with an end above 0 also writes
`s_ringThroughDnd` from the item, so an older phone app gets the DND fix after its first rest. `startLocalRest` reads
`s_ringThroughDnd`. When a workout item brings another DND value while a rest is saved, that rest's own `ringThroughDnd` follows. The
end of a rest deletes only the rest's own keys, as today.

## 4. One opening for each workout (R-1161)

`WorkoutStarted.Rule` gets two pure functions. `shouldOpen` stays for its tests and for the age check.

`enum class Act { OPEN, NOTE, IGNORE }`

`onItem(start, now, handled, handledAt, switchOn, alreadyOpen): Act`, first line that fits:

| Case | Answer |
|---|---|
| `start == 0` (older phone app) and `now` is within 10 minutes of `handledAt` | IGNORE |
| `start == 0` | OPEN |
| `start == handled` | IGNORE |
| the switch is off, or `alreadyOpen` | NOTE |
| anything else | OPEN |

`onMessage(start, now, handled, handledAt, itemStart, itemOpen): Act`, first line that fits:

| Case | Answer |
|---|---|
| `start <= 0`, or `start == handled` | IGNORE |
| `start` is more than 10 minutes from `now` | IGNORE (the item opens it) |
| `itemStart > start` | IGNORE (an older workout) |
| `itemStart == start` and the item is closed | IGNORE (already finished) |
| `itemStart == 0` and `now` is within 10 minutes of `handledAt` | IGNORE |
| anything else | OPEN |

OPEN saves `handled = start` (only when `start > 0`) and `handledAt = now`, then calls `open(app)`. NOTE saves only `handled = start`. IGNORE
saves nothing. The message path does not look at the switch: the phone sends the message only when the switch is on.

`WatchState.onWorkout`: `knownStart` = the saved `workoutStart`. `began` stays as it is today. A new variable
`fresher = active && !locked && workoutStart > 0L && workoutStart != knownStart`. When `began || fresher`: call `AmbientDiag.newWorkout()`
unless `alreadyOpen`, then `WorkoutStarted.onWorkoutBegan(ctx, workoutStart, switchOn, alreadyOpen)`.
`alreadyOpen = wasOpen && knownStart == 0L && workoutStart > 0L && !began` (the phone app was updated in the middle of a workout).
The watch saves a `workoutStart` above 0 from an open item and from a closing item, so a late message can be told apart also when the watch never
saw the workout open.

**No card for a closed workout.** `open(app)` waits 4 seconds (`CHECK_MS`) and then posts the "Workout started" card. Today it does not ask whether
the workout is still open, and `cancel` came before the card. New pure rule: `Rule.cardDue(openedAt, itemOpen, itemAt): Boolean = itemOpen || itemAt < openedAt`, where
`openedAt` is the time of the `open` call and `itemAt` the saved `workoutAt`. A closing item that came after `openedAt` means: no card. A closed item from an
earlier workout does not stop the card. This works with an old phone app too.

## 5. The smaller fixes

- **"Rest over" (R-1161):** `WatchState.clearOver` also calls `RestAlerts.overTapped(ctx)`, which removes card 51002. One place, so the card
  and the screen always go together.
- **Restart (R-1162):** `WatchState.recover`: a saved rest with `endsAt <= now` that is inside `RestText.LATE_MS` (5 s) gets
  `saveRest(ctx, null)`, `restOver(ctx, r)` and `publish(ctx)`. A late alarm finds no rest and does nothing (`onAlarm`).
- **Phone app gone (R-1161):** `PhoneApp.missing` gets `declared: Boolean = false` and returns
  `connected && !hasCapability && (declared || !seenBefore)`. `WatchState.markPhoneAppDeclared` saves `phoneAppDeclared` when a check sees the
  capability. `clearPhoneAppDeclared` removes it at every NEW item and at `/forge/open`: an item proves that the phone app is there, so an empty answer
  after it is wrong. A read-back of the stored items does not clear it: a removed phone app may leave its items behind, and each opening of the
  watch app reads them, so the screen would never come. If no check saw the capability after the last item, the watch says what it says today. The rule "two empty answers in a row" stays in `MainActivity.checkPhoneApp`. `ScreenSelector` shows this screen only with
  no workout open, so it never covers a workout.
- **Install rule (R-1160):** `WearWire.watchMode(signals, nowMs): String?` returns null when the connected watches are not known, or when a
  connected watch has no signal and the reachable-capability question failed; "none" with no watch; "plain" when a connected watch
  has no signal; else "app". `WearSync.probeWatch` reads `WatchSignalRead` and saves the mode when it is not null.
  `WearWire.openAlso(seen, asked): List<String>` = connected watches with the app that were not asked yet. `WearSync.openWatch` asks the
  capability's watches at once, as today, and then the ones that only the full read finds (up to 4.5 s later). `watchDiag` keeps its
  own capability question: it only asks for a log, and R-695 will delete it.
- **Log lines (all):** tag `ForgeWear`, `Log.i`, exact texts in tasks.md. None goes through `AmbientDiag.note`.

## 6. Source of truth and refresh

| Fact | Owner | How the other side gets it |
|---|---|---|
| Is a set saved, and its numbers | Phone app (its database) | The workout item names the next row |
| The kept set | Watch, until it is sent | The Done message |
| The two switches | Phone app settings | Workout item; at once on a change |
| The workout's identity | Phone app (`startedAt` of the open workout) | Workout item, start message |
| A rest's end | Phone; the watch only when the phone is away | Rest item; the phone's rest replaces the watch's own |
| Does the watch have our app | Phone, asked at app start and at most once a minute at a rest | - |

The watch reads new items in its listener service (also with its screen off) and reads the stored items when its screen comes up. No
polling is added.

**Android and iPhone:** the iPhone app has no native rest module and no watch app, so the two new JS calls do nothing there. The
parity list gets the two function names and one sentence for the Apple Watch app.

## User states

| State | Applies? | Where |
|---|---|---|
| New and returning member | Yes, both the same | All scenarios |
| Offline or slow link | Yes: the phone is out of reach | D7, L8, L17, R3, S7 |
| App killed in the middle | Yes, on both devices | D8, D11, L10, N3, R5, R6, R7 |
| Old app on one side | Yes | L4, L5, P3, S5 |
| Locked without MettleUp Plus | Yes | L19, S6 |
| Second phone | Yes: since Wear OS 4 a watch can move to a new phone without a reset; older watches are reset | L23 |
| Signed out, unverified, verified, paused, request pending, plan expired, no gym | No: the link is between his own two devices and knows no account and no gym | - |

## Who sees what

| Who | What he sees | What he can do |
|---|---|---|
| Member, both apps updated | Every fix in the owner summary; the same screens | Everything he can do today |
| Member, new phone app and old watch app | The same as today | The same as today |
| Member, old phone app and new watch app | The same as today, plus the fixes that need only the watch | The same as today |
| Locked member | The same lock screen | The same as today |
| Member without a watch, iPhone member, gym, HQ | Nothing new | The same as today |

## Other side

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Done on the watch | His phone | The set ticked, the rest runs | Watch message | 2 seconds or less |
| Member ticks the set on the phone | His watch | The next set; "Rest over" goes | Phone item | 2 seconds or less |
| Member changes a switch on the phone | His watch | Nothing; the next start or buzz follows | Phone item | 2 seconds or less while a workout is open |
| Member starts a workout on the phone | His watch | MettleUp opens or the card pops up; nothing with the switch off | Phone item and message | 5 seconds or less |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| WatchState.onWorkout | "Workout saved" after Finish | still works: "Workout saved" after Finish (N1) | WatchLinkTest `finishStillShowsWorkoutSaved` (new); apps/mobile/test/tracker/watchWorkoutSaved.test.ts |
| WatchState.onWorkout | The locked watch (F56, R-730) | still works: the locked watch (L19) | WatchLockTest (runs again); WatchLinkTest `lockedItemWithNewKeysOpensNothing` (new) |
| WatchState.onWorkout | Workout service that keeps MettleUp in front | still works: the watch keeps MettleUp in front during a workout (N2) | wear-build.yml job uat: watch_keep_screen_uat.sh (A-service, A-front) |
| WatchState.onWorkout | Quiet workout icon on the watch face | still works: the watch keeps MettleUp in front during a workout (N2) | wear-build.yml job uat: watch_keep_screen_uat.sh (A-notice) |
| WatchState.onWorkout | The dim screen during a workout | still works: the watch keeps MettleUp in front during a workout (N2) | wear-build.yml job uat: watch_dim_aod_off_uat.sh; SelfDimTest |
| WatchState.recover | Reboot of the watch (BootReceiver) | still works: a rest that still runs after a restart (R7) | WatchLinkTest `aRunningRestComesBackAfterARestart` (new) |
| WatchState.recover | Update of the watch app (BootReceiver) | still works: a rest that still runs after a restart (R7) | WatchLinkTest `aRunningRestComesBackAfterARestart` (new): the same call |
| MainActivity.onStop | The repair of a black screen by a rebuild (R-353, R-437) | D8 the watch screen is rebuilt during the effort question | SetSenderTest `theKeptSetSurvivesARebuild` (new); AmbientDiagTest (runs again) |
| WatchSync.rest | The rest countdown that the phone starts | L12 the same item comes twice | WatchLinkTest, the onRest cases (new) |
| WorkoutStarted.open | The "Workout started" card with its one buzz (R-237) | S1 a start with the switch on | WatchLinkTest; WorkoutStartedTest (runs again); watch_keep_screen_uat.sh K-start-on |
| LogFlow and LogUi | The number on the next set screen | still works: a number typed on the phone reaches the watch (D9) | WatchR689Test, WatchLogRenderTest (run again) |
| LogFlow and LogUi | Crown and the two numbers | still works: the two numbers and the crown on the next set (N8) | WatchLogTest, WatchR674Test (run again) |
| LogFlow and LogUi | "Exercise done" screen | D4 the last set of an exercise is ticked on the phone during the effort question | SetSenderTest `theLastSetTickedOnThePhone` (new); WatchLogTest |
| LogFlow and LogUi | "Not saved" screen | D7 "Not saved": the phone is out of reach after Done | SetSenderTest `thePhoneIsAway` (new); WatchLogTest |
| WearSync.workout and flush | An old watch app | still works: an old watch app with a new phone app (L4) | watchContract.test.ts (new), WearWireTest (new cases) |
| WatchSync | An old phone app | still works: an old phone app with a new watch app (L5) | WatchLinkTest `oldPhone...` cases (new) |
| WearSync.workout, WorkoutCard.keep | A set logged with the phone app closed (OfflineTick) | still works: a set logged with the phone app closed (N3) | apps/mobile/test/tracker/offlineTick.test.ts (runs again, with a new case) |
| WearSync.probeWatch | The phone's rest card channel (RestCard) and its one buzz | still works: the phone's rest card and its one buzz (N4) | apps/mobile/qa/run-device-qa.sh (notif.py checks); watchBridge.test.ts |
| WearWire watch signals | Install on watch, Update on watch (settings page, pop-ups) | still works: Install on watch and Update on watch (N5) | WearWireTest signal-table cases (run again); watchInstall.test.ts, watchUpdate.test.ts, watchUpdateCard.test.ts |
| restAlertPrefsStore, workoutPresence.ts | Settings switches, backup and restore | still works: the two switches in Settings and in a backup (N6) | phase2RestPresence.test.ts, backupFormat.test.ts, backupRoundTrip.test.ts |
| WEAR log lines | Support log in Help and feedback (F-phone-1718) | still works: the support log (N7) | watchDiag.test.ts, AmbientDiagTest; watchContract.test.ts checks that no new `AmbientDiag.note` exists |
| Words "Open MettleUp on my watch", "Rest over" | Settings page, help article "Your watch", poster, member site | none: no word changes, and the help text becomes fully true | none: nothing to run |

## Cloud time

From run 49168349819 (13 Dec 2026): 1 `build` machine for 21 minutes, then 3 `watch UAT` machines for 28 minutes each. The new
checks add about 2 minutes to each of 2 of the 3 legs (an estimate; the try-out run gives the real number): about 4 machine minutes a
run, and about 2 minutes of waiting. No new job and no new machine: 3 of the 40 allowed at once. Limit of a leg: 70 minutes. Planned
runs: 2 try-outs, 1 on the land/ branch, 1 on main.

## What stays unproven in the cloud

A real phone and a real watch cannot be paired in the cloud. These stay unproven until the owner's check:
1. That a real watch gets the two switches, the start time and the link id over Bluetooth, and how fast.
2. That the end buzz really comes through Do Not Disturb on a real watch.
3. That Wear OS really opens MettleUp on the wrist at a start.
4. That a watch app 0.78.0 or older is found by its version or log item, and that Google removes these items when the watch app is
   uninstalled. If Google keeps them, a watch that lost the app would buzz softly at each rest start.
5. That the phone's capability goes away in about 30 seconds after the phone app is removed.
6. That the set really goes 4 seconds after Done with the wrist down: the cloud watch's processor does not sleep. The tests prove the lock and its limit.
7. Battery: not measured at all. The lock lasts 6 seconds at most for each set with an effort question.

## The owner's 2-minute check (after the release, with his watch)

1. On the phone, open Settings, then "Your watch". Turn off "Open MettleUp on my watch". Start a workout. The watch must stay quiet
   and must not open.
2. Turn the switch on again. Throw this workout away and start a new one. The watch must open once.
3. Tap Done on the watch. While it asks "How hard was it?", tick the same set on the phone. Look at the phone: only this set is
   ticked. The next set is open.
