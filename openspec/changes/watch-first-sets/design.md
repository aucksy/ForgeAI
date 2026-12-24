# Design: watch-first-sets

Code read on commit beaa44514 of `lab/watch-and-phone-agree` (23 Dec 2026): main plus both parts of `watch-and-phone-agree`, called PART 1. Only its `watch-link-contract.json` and `watchContract.test.ts` were not there yet. Start only when PART 1 is on main. Short names:
- WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear/`, WEARTEST = the same with `src/test/`
- REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest/`, RESTTEST = the same with `src/test/`
- JS = `apps/mobile/src/tracker/services/`

Find a function by its name when a line has moved. An "open row" is a set that a tick cannot save yet, because a number that it needs is neither typed nor
hinted (`CardDone.open` is true). A row with 50 kg typed and no reps is open too.

## 1. Cause and choices

**Cause.** Three places stop at an open row, because they were made when only the phone could tick a set:
1. `WorkoutCard.keep` (line 145) gives the watch the row only when `!done.first.open`. So the watch gets "" and `LogMath.canLog` is false
   whatever numbers he sets. `LogMath.missing` looks only at the numbers, so the grey Done has no reason.
2. `WearWire.parseDone` refuses every row with `open` true.
3. `livePlan` stops at the first open row, and `OfflineTick.find` refuses an open row and the last row of the plan. So nothing works with the
   phone app closed, also not the sets behind it.
With the phone app open nothing else is in the way: `decideRestDone` looks at `req.log` before it looks at the hint, and saves the watch's numbers.

**Who reads the row on the watch** (every reader of `done`, `workoutDone` and `Snapshot.row`; read on main and in the tags v0.71.0, v0.81.0 and v0.86.0)

| Reader | With an open row in `done` | Safe? |
|---|---|---|
| `LogScreens` Done button and `MainActivity` / `SetSender` | `canLog` asks for every number, then `withLog` sends the row with `log` | Yes. In the watch apps v0.71.0 to v0.80.0 `canLog` does not ask for the weight, so the phone checks it (section 2, `canSave`) |
| `LogMath.confirmed` and `nextKnown` | Compare the set key. The open set keeps its key until the phone names another set | Yes. "Saved" comes only after that. Today the row is "" for an open next set, which also reads as another set |
| `WatchState.workoutDone`, given to `RestAlerts.restOver` | Not used: the "Rest over" card has had no "Complete set" since 30 Oct 2026 (R-207) | Yes |
| The running rest card in the notifications ("Complete set"; "Done" before 0.86.0) | It reads the REST item, and `WearSync.restDone` sends "" for an open row | Yes, no change |
| `WatchState.setKey` ("Rest over" waits for this set) | Compares the set key since PART 1 (`LogMath.setKeyOf(done)` comes first) | Yes, no change. A test guards it (N19) |

`WatchLog.kt`, `LogScreens.kt`, `WatchState.kt` and `MainActivity.kt` are the same files in v0.81.0 (4 Dec 2026), v0.86.0 and on main. So a watch app from
4 December logs a first-time set without an update. Task 3.1 proves it with today's watch code. Before 23 Dec 2026 the product had no members.

**Choices**

| Choice | Picked | Not picked, and why |
|---|---|---|
| How the watch gets the open row | In `done`, the key that exists, when the set has a reps box | A new key `rowOpen`: our first plan. Its reason was wrong (no card shows a button for it), and members would need a watch update first |
| Numbers for the set after a first set, phone app closed | The phone copies the numbers of the set above into the empty boxes, by a pointer that the app worked out (`from`) | Empty boxes: he would turn the crown 24 clicks again for each set. The rule in Kotlin: a second copy of `fillForSet` that can drift |
| Numbers for a brand-new set | Empty | A suggestion: a made-up number in a training record |
| How long the phone's list of sets works | 3 hours after its card last changed, the same limit as for a late set | 60 minutes, as today. The reason for it (C5-11, 16 Oct 2026) was a stray tap on the card of a workout that was forgotten for days. The phone's cards have no button since 5 Dec 2026, and 3 hours still stops that case. No limit: a Done days later would log a set and ring |
| Sets that the list cannot place | One waiting set; the first complete one stays, a correction within 45 seconds counts | The newest one stays, as today: set 5 would be saved as set 3. A correction within 2 minutes: a normal rest is shorter, so set 5 would be saved as set 4. A list of waiting sets: the watch can only send the same set again, so it would hold guesses |
| A second Done with other numbers for a set that is in the list | Within 45 seconds, and only for the newest set in the list, its numbers are replaced | Nothing changes, as today: the watch says "Saved" and the first numbers stay. The same with the phone app open: not changed, see "Known limits" |
| A late Done without watch numbers (a plank) | The numbers that the watch showed, as for a set in the list | Compare with the phone's hint of now: after a cold start the Targets are not back yet, so a plank with a Target was refused |
| A timed or distance set with no numbers | Grey Done with "Log this set on your phone" | A time box on the watch: a new screen |
| How the tests get their input | One path file: each step's test reads what the step before it wrote | Requests built by hand: that is how this fault stayed hidden |

## 2. The open row travels (R-1164)

**Phone app, the plan. `JS/livePlan.ts`.** The loop goes on behind an open row when the watch can fill it, which means that its type has reps
(`hasReps`: weight and reps, reps only, added weight, assisted). `PlanStep` gets `from?: PlanFrom | null`.

```ts
/** The set above whose numbers an empty row takes once they are logged on the watch, and the words for them (`setWordsForm`). */
export interface PlanFrom { setKey: string; w: string | null; bare: string | null }

if (d.open) {
  const ex = exercises.find((e) => e.key === d.exKey);
  const s = ex?.sets.find((x) => x.key === d.setKey);
  // The watch can log this row with his own numbers. Nobody knows them here, so the ticked copy keeps its empty boxes.
  const onWatch = ex != null && s != null && hasReps(ex.logType ?? 'weight_reps');
  let after = exercises;
  let rest = 0;
  if (onWatch) {
    clock += 1;
    const ticked = { ...s, done: true, doneAt: clock };
    after = exercises.map((e) => (e.key === ex.key ? { ...e, sets: e.sets.map((x) => (x.key === s.key ? ticked : x)) } : e));
    rest = afterSetCompleted(after, ex.key, s.key, defaultRestSec).restSec ?? 0;
  }
  const above = onWatch ? fromAbove(ex, s, openKeys) : null;
  const from = above && ex ? { setKey: above, ...setWordsForm(ex.logType ?? 'weight_reps', units, ex.loadMode ?? 'one') } : null;
  steps.push({ exKey: d.exKey, setKey: d.setKey, open: true, values: null, label: card.label, ...base, watch: withRest(base.watch, rest), rest, from });
  if (!onWatch) break;
  openKeys.add(s.key);
  exercises = after;
  continue;
}
```
`openKeys` is a `Set<string>` made before the loop.
```ts
/** The set above whose numbers this empty row takes, while nobody knows them yet (the "typed above" rule of `fillForSet`). PURE. */
function fromAbove(ex: DraftExercise, s: DraftSet, openKeys: ReadonlySet<string>): string | null {
  if (s.isWarmup || s.setType === 'drop' || s.weightKg != null || s.reps != null) return null;
  const at = ex.sets.findIndex((x) => x.key === s.key);
  for (let k = at - 1; k >= 0; k -= 1) {
    const a = ex.sets[k];
    if (a.isWarmup || a.setType === 'drop') continue;
    return openKeys.has(a.key) ? a.key : null;
  }
  return null;
}
```
New in `apps/mobile/src/tracker/lib/previousSource.ts`, right after `setInWords`:
```ts
/** `setInWords` with {w} (weight), {r} (reps) and {reps} ("8 reps") in place of the numbers, for the phone's native part. PURE. */
export function setWordsForm(lt: LogType, units: UnitSystem, mode: LoadMode = 'one'): { w: string | null; bare: string | null } {
  const unit = weightUnitOf(units);
  switch (lt) {
    case 'reps': return { w: null, bare: '{reps}' };
    case 'weighted': return { w: `+{w} ${unit} × {r}`, bare: '{reps}' };
    case 'assisted': return { w: `{reps} with {w} ${unit} assistance`, bare: '{reps}' };
    case 'weight_reps': return { w: `{w} ${unit}${weightIsEach(mode) ? ' each' : ''} × {r}`, bare: null };
    default: return { w: null, bare: null };
  }
}
```
The end of the plan stays: "All sets done", at most 40 rows (`PLAN_MAX_ROWS`). A timed or distance row with no numbers ends the plan, as today.

**Phone, native.** New file `REST/OfflinePlan.kt`, a pure object, so that a JVM test can drive it. `OfflineTick` keeps the preferences, the clock and the cards.
- `const val PLAN_MAX_MS = 3L * 60L * 60_000L`: the limit in `OfflineTick.run` (`keptWithin`), in place of `STALE_MS`. `STALE_MS` stays 60 minutes for the one other
  place that uses it, the card after a phone restart (`RestCard.recover`). An idle hour in between is paused first and ends at the set: `WorkoutCard.settled` does this today.
- `const val FIX_MS = 45_000L`: a second Done for the same set, this soon after the first one reached the phone, corrects it. "Not saved" shows at 10 seconds, so he has time to turn the crown.
- `Step` = today's private class of `OfflineTick`, now `internal`, with one more field `entry: WatchEntry?` = `WearWire.entry(step.watch.entry)` of the tapped row.
- `find(plan, workout, exKey, setKey, tappedValues, log): Step?` = today's `OfflineTick.find`, with one change: an open row is taken only when `canSave(entry, log)`.
- `canSave(entry: WatchEntry?, log: String?): Boolean`: `log` is there, its `r` is above 0, and it has a `w` when `entry?.wNeed` is true.
- `alreadyWaiting(queue: JSONArray, step): Boolean` = today's first check in `enqueue` (the loop). The second check stays in `OfflineTick.enqueue` with its exact line
  `if (keyOf(s.workout, s.exKey, s.setKey) in takenKeys(p)) return Queued.ALREADY`, because offlineTick.test.ts reads it. `OfflineTick.keyOf` becomes `internal`.
- `queueEntry(step, at): JSONObject` = today's object in `enqueue`.
- `nextRow(step, queue: JSONArray): Next` with `doneJson: String?` and `text: String` = today's `doneJson` and `step.next.text` in `run`. When `step.next` has a `from`, the numbers of
  that set go in, from the queued entry with the same workout, the `exKey` of `step.next` and the `setKey` of `from` (`run` calls it after `enqueue`, so the set of this Done is in the queue). They fill the empty `w`
  (when `wOn` and the log has a `w`) and the empty `r` of `watch.entry`, `watch.goal` = `words(from, log)`, and `text` = `watch.set` + " · " + these words. Only when the units of entry and log are the same;
  else nothing is filled. A row with `from` has no number of its own, so nothing is ever replaced.
- `words(from, log): String`: the form `w` when the log has a weight above 0 or `bare` is null, else `bare`. {w} is written by the rule of `WearWire.numText` ("60", "62.5"; at most two decimals for kg, one for lb); {reps} is "1 rep" or "8 reps".
- `fixLog`, `corrected`, `entryOf` and `place`:
```kotlin
/**
 * He tapped Done again for the same set: the new numbers, with the Done time (`at`) of the first Done, and with its effort when he
 * picked none this time. Null = nothing to correct: the same numbers, or a number is missing in the new Done. PURE.
 */
fun fixLog(entry: WatchEntry?, old: String?, new: String?): String? {
  if (!canSave(entry, new)) return null
  val n = JSONObject(new!!)
  val o = if (old.isNullOrEmpty()) JSONObject() else JSONObject(old)
  if (!n.has("rpe") && o.has("rpe")) n.put("rpe", o.getDouble("rpe"))
  if (o.has("at")) n.put("at", o.getLong("at"))
  val same = n.optString("unit") == o.optString("unit") && listOf("w", "r", "rpe").all { n.optDouble(it, -1.0) == o.optDouble(it, -1.0) }
  return if (same) null else n.toString()
}

/** The queue with the new numbers in its newest entry, when that is this set and it came at most [FIX_MS] ago; null = this Done changes nothing. PURE. */
fun corrected(queue: JSONArray, step: Step, now: Long): JSONArray? {
  val k = queue.length() - 1
  val q = queue.optJSONObject(k) ?: return null
  if (!sameRow(q, step) || now - q.optLong("at", 0L) !in 0L..FIX_MS) return null
  val log = fixLog(step.entry, if (q.isNull("log")) null else q.optString("log"), step.log) ?: return null
  return JSONArray(queue.toString()).apply { getJSONObject(k).put("log", log) }
}

/** The boxes of a row that the plan cannot place: from the card that still names it, else from the plan; null = not known. PURE. */
fun entryOf(cardDone: String?, plan: JSONObject?, exKey: String, setKey: String): WatchEntry?

/**
 * One Done waits for the app. The first complete one stays: with no plan the phone names no next set, so a later Done for "the same
 * set" is another set. PURE.
 */
fun place(old: RestCard.PendingDone?, new: RestCard.PendingDone, entry: WatchEntry?): RestCard.PendingDone {
  if (old == null || old.open || old.workout != new.workout || new.at - old.at !in 0L..PLAN_MAX_MS) return new
  if (new.open || old.exKey != new.exKey || old.setKey != new.setKey || !canSave(entry, new.log)) return old
  // He corrects a number: his new numbers, the time of the first Done.
  if (new.at - old.at <= FIX_MS) return fixLog(entry, old.log, new.log)?.let { new.copy(at = old.at, log = it) } ?: old
  // The first one has no watch numbers, or lacks the weight: it could not be saved as he did it.
  return if (canSave(entry, old.log)) old else new
}
```
  `sameRow(q, step)` compares workout, `exKey` and `setKey`; `alreadyWaiting` uses it too. A Done for another set never takes the place, also not from a plank without watch numbers, because that plank can be saved.
- `RestCard.keepPending` saves the answer of `place` and returns it, and `RestCard.doneTapped` returns that, so the phone's note names the set that really waits. The entry comes from
  `OfflinePlan.entryOf(WorkoutCard.keptDone(ctx), WorkoutCard.plan(ctx), d.exKey, d.setKey)`; `WorkoutCard.keptDone(ctx)` is new and returns the kept text `done` (it takes no lock, as `WorkoutCard.plan`).
- A corrected set in the queue. `Queued` gets `FIXED`. `OfflineTick.enqueue` starts with `corrected`: when it is not null it writes that queue with `commit()` and answers `FIXED`. Then in `OfflineTick.run`:
```kotlin
val queued = enqueue(ctx, s, now)
when (queued) {
  Queued.ALREADY -> return true
  Queued.FULL -> return false
  Queued.ADDED, Queued.FIXED -> Unit
}
// ... nextEx to doneJson as today, from OfflinePlan.nextRow ...
if (queued == Queued.FIXED) {
  // The first Done started the rest and moved the clock already: only the numbers change, and the watch hears the next set again.
  WearSync.sendNextAgain()
  WorkoutCard.keep(ctx, str(s.next, "title") ?: "Workout in progress", next.text, str(s.next, "image"), next.doneJson)
  WorkoutCard.restore(ctx)
  return true
}
```
  `WearSync.sendNextAgain()` is new and is one line, `lastWorkout = null`: the next `workout` call goes out also when it says the same as the one before (the next set has its own numbers). One put, not two.
- `forgetTaken(taken: List<String>, plan: JSONObject): List<String>`: without the rows that a new plan of the app names. The app names only sets that are not ticked, so such a row may be
  logged again (F15). A late copy of the card between "read" and "new plan" is still refused, as today.

**Two locks, one order.** `OfflineTick` and `WorkoutCard` each have their own lock (`@Synchronized` on the object). `OfflineTick.run` holds the lock of `OfflineTick` and then takes the lock of `WorkoutCard`
(`RestCard.clear` calls `WorkoutCard.restore`). So nobody may take the lock of `OfflineTick` while he holds the lock of `WorkoutCard`: the app would freeze. `WorkoutCard.keepPlan` runs inside the lock of `WorkoutCard`
(`show` and `hide` hold it), so it must not call `OfflineTick`. The call stands in `REST/ForgeRestModule.kt`, after `show` and `hide` returned and the lock is free:
```kotlin
// Function("showWorkoutCard")
val shown = WorkoutCard.show(c, title, text, image, done, plan, clock)
OfflineTick.forgetTaken(c, plan) // after the lock of WorkoutCard: OfflineTick.run takes the two locks in the other order
shown
// Function("hideWorkoutCard")
WorkoutCard.hide(c, title, text, image, done, plan, clock)
OfflineTick.forgetTaken(c, plan)
true
```
`OfflineTick.forgetTaken(ctx, plan: String?)` is `@Synchronized`. It does nothing when `plan` is null or not JSON, and writes `taken` only when the list changes.

`REST/WearWire.kt`:
- `watchRow(doneJson, lines): String` = the rule of `WorkoutCard.keep` line 145, moved here so that a test can read it: "" when there is no row; "" when the row is open and `lines.entry?.rOn` is not
  true; else `withoutWatch(doneJson)`. `WorkoutCard.keep` calls it. `WearSync.workout`, `lastArgs`, `resendWorkout` and PART 1's `settingsChanged` carry `done` today, so a workout that is sent again has the row too (L28).
- `workoutItem(...): Map<String, Any>` = the map that `WearSync.workout` builds, moved here for the same reason.
- `parseDone`: reads `log` first; refuses `open` only when there is no `log`. So a row with nothing to save still gets "Not saved" from the phone.

**Watch.**
- `WEAR/LogScreens.kt`, next set: `val need = if (sending) null else LogMath.missing(e, w, r) ?: LogMath.onPhone(snap)`. `LogMath.onPhone(snap)` = `WatchCopy.TICK_IT_ON_YOUR_PHONE` when `snap.row` is
  blank and the entry has neither box; else null. It is true with every phone app.
- "Not saved" keeps his numbers (F9). `LogUi` gets `sentSet: HeldSet? = null`. In `SetSender.send` the first `setUi(LogFlow.sent(...))` gets
  `.copy(sentSet = held.copy(entry = if (LogMath.setKeyOf(snap.row) == held.key) snap.entry ?: e else e))`. In `LogFlow.notSaved`:
```kotlin
val back = ui.sentSet
val own = if (back?.entry == null) ui
  else ui.copy(rowKey = back.key, weight = back.weight, reps = back.reps, edited = true, baseW = back.entry.w, baseR = back.entry.r)
return own.copy(phase = LogPhase.NOT_SAVED, phaseAt = now, sentKey = if (keepKey) ui.sentKey else "", exDone = false, sentSet = null)
```
  `LogFlow.confirmed` also sets `sentSet = null` and `edited = ui.edited && ui.rowKey != ui.sentKey`; `LogFlow.closed` sets `sentSet = null`. So a late "Saved" does not leave old numbers behind.
Everything else follows by itself: `canLog` asks for the numbers, `withLog` sends the row with `open` true and `log`, and `SetSender` keeps the set.

**Phone app open, one set:** the card in JS, the row in `done`, his numbers on the watch, `/forge/act/done` with `open` true and `log`, `parseDone`, `RestActionReceiver`,
`decideRestDone` = tick, `afterTick` starts the rest at his Done time, the next item names set 2 with the hint of set 1 (now a normal row).

**Phone app closed:** the same until `RestActionReceiver`. Then `OfflineTick.run`: `OfflinePlan.find`, the queue (each set once, in order, with its own time), the rest from the
plan's `rest`, and `nextRow` for the watch and the phone's card.

| What comes next in the plan | What the watch shows |
|---|---|
| The next set of the same new exercise | "Next: set 2 of 3, 60 kg × 8" in the rest, then that set with these numbers in the boxes. He can change them. |
| The first set of another new exercise | Empty boxes and "Set weight and reps first" |
| A set with its own numbers | These numbers, as today |
| A timed or distance set with no numbers | "Log this set on your phone" over a grey Done |
| A drop set of a new exercise | Empty boxes. With the phone app open, the reps of the set above are in the box and the weight is empty. |
| Nothing | "All sets done", as today |
| The phone cannot name it: a card older than 3 hours, a plan from before the app update, or the 40th row | "Not saved" with "Log this set on your phone", 10 seconds after the set was sent, then the same set with his numbers. The same again for a second Done. The phone keeps the first Done and posts today's note, which goes after 10 minutes; the kept set waits up to 3 hours. Section 3 saves it. |

The copied numbers are the ones that he logged. With the phone app open, a Target can offer fewer reps for the next set (12 done with a goal of 10: 10). The copy knows no Target and shows 12. He logs
what he sees in both cases.

**Two sets with the phone app closed.** Both go into the queue of `OfflineTick`, which holds up to 100 sets and never replaces one (it adds at the end; the
same row twice counts once; a correction within 45 seconds changes only the numbers of the newest one). `applyQueued` saves them in that order, each at its own time.

**After a phone app update in the middle of a workout** the watch still holds the old item, and Android does not send a new one before the app opens (`WorkoutCard.restore` posts
only the phone's card). A first-time set stays grey until then, as today (F12).

## 3. A watch set that the phone reads late (R-1164)

**The fault, read in the code, not reproduced.** A set that the plan cannot place waits as `PendingDone`. When the app opens more than 10 minutes later,
`decideRestDone` returns `{ do: 'ignore' }` (`if (late && req.log)`): the numbers are thrown away without a word. A set without watch numbers (a timed set, or "Complete set" on the
watch's running rest card) opens with "The app opened more than 10 minutes after you tapped...". No phone card has a button since 5 Dec 2026, so every waiting Done comes from the watch.

**The rule (main manager, 23 Dec 2026).** A waiting watch set that is more than 10 minutes and at most 3 hours old is saved like a queued one: same open workout
(`startedAt` equal, not an edit, not a past log), the set is there and not ticked. It gets its own time `req.at`. No rest starts, because its rest is over.
- With `log`: the watch's numbers and effort. A missing number opens the set, as for a set that is not late.
- Without `log`: the numbers that the watch showed, `fillFromSignature(req.values)`, as `decideQueuedTick` does and for the same reason: the Targets start empty at each start of the app (`targetStore.ts`), so the
  hint of now can be another number. A Done that carries no numbers (`values` null, or `open`) cannot be saved: the set opens with today's sentence, with `heldLate` when the app is in the background.
Every other late case stays quiet, as today.

`JS/restDone.ts`:
```ts
// DoneStep, the tick line gets one key:
| { do: 'tick'; exKey: string; setKey: string; fill: SetFill | null; log?: WatchLog | null; late?: true }

// decideRestDone: delete the comment and the line `if (late && req.log) return { do: 'ignore' };`
// and put this in place of `if (late) return { do: 'late', ... };`
if (late && !req.log) {
  // Only the numbers that the watch showed, as for a queued tick: after a cold start the Targets are not back yet.
  const fill = fillFromSignature(req.values);
  if (!req.open && req.values != null && tickValues(ex.logType ?? 'weight_reps', s, fill).ok) {
    return { do: 'tick', exKey: ex.key, setKey: s.key, fill, late: true };
  }
  return { do: 'late', exKey: ex.key, setKey: s.key };
}
if (req.log) {
  const lt = ex.logType ?? 'weight_reps';
  // Late: only the numbers that the watch showed, as for a queued tick; the hint of now can be another one.
  const hint = late ? fillFromSignature(req.values) : fillFor(ex, s.key);
  const fill = watchFill(req.log, lt, hint);
  // tickValues and the 'open' answer stay as they are
  return { do: 'tick', exKey: ex.key, setKey: s.key, fill, log: req.log, ...(late ? { late: true as const } : {}) };
}
```
`JS/restDoneRun.ts`: `run` and `handle` get one more argument, `live`. `onRestCardChange` calls `run(true)`: the phone just told the app about a Done. The app-to-front listener, the read-back listener and the first
`run` call `run(false)`. In `handle`, before `takePendingDone()`:
```ts
// K9: a set from the watch waits with the phone until a live workout is here, as the queued ones do (applyQueued). Never for a
// Done that comes now (`live`): when the workout was just finished, he must read that nothing was saved (K10).
const waits = live ? null : peekPendingDone();
if (waits?.log) {
  if (!w.active || w.editingSessionId != null || w.pastLog) return;
  // Its workout is over and another one is open: the phone lets it go, and nothing opens.
  if (w.startedAt !== waits.workout) {
    takePendingDone();
    return;
  }
}
```
and in `case 'tick'`:
```ts
const at = step.late ? req.at : undefined;
const missing = step.log ? tickFromWatch(step.exKey, step.setKey, step.log, step.fill, at) : w.toggleDone(step.exKey, step.setKey, step.fill, at);
if (missing) { openOrNote(step.exKey, step.setKey, missing); return; }
if (step.late) return; // its rest is over: no rest, no record pop-up, as for a queued tick
deps.afterTick(step.exKey, step.setKey, step.log?.at);
```
`peekPendingDone()` is new in `JS/restCard.ts`: `parsePendingDone(N()?.peekPendingDone?.() ?? null)`, in the same try as `takePendingDone`. The new native function `peekPendingDone` in `REST/ForgeRestModule.kt` returns the same map as
`takePendingDone` and clears nothing (`RestCard.peekPending`).
`tickFromWatch` and `toggleDone` take `at` today. Both leave a pause alone that the app began after that moment (R-919 B4), so the late set
makes no pause of zero length. The words of the phone's note, "Open it within 10 min to log this set", stay: they are only too careful for a watch set.

**Finished on the phone while a watch Done is on its way (K10).** The app runs, so the Done comes as a live `done` event: `run(true)`, `takePendingDone`, `stale`. With the app in the background he reads "That rest card was out of
date, so nothing was saved.", as today, and the Done is gone, so nothing old can open in his second workout.

## 3b. Known limits

1. **A second Done with other numbers for a set that the phone app ticked already changes nothing.** It is agreed in `watch-and-phone-agree` (its scenario L2): a late copy from the watch must never write over a number that he corrected on
   the phone. What the watch shows, read in `MainActivity` (the effect on `snap.row`) and `LogFlow.confirmed`: "Saved", as soon as the item with the next set is there, and then the next set. The saved number stands in that item only when the
   next set takes the numbers of the set above (`fillForSet` rule 1): for a new exercise the "Next" line and both boxes say 60 kg × 8, so he sees that 62.5 kg was not taken (F17). It does not stand there after the final set of an exercise,
   before a drop set, or before a set with a weight of its own. There only the phone shows the saved number. The same is true for a second Done that comes more than 45 seconds later while the phone app is closed.
2. **Two sets with no rest between them inside 45 seconds** (a superset, a drop set), when the phone cannot name the next set, or when its next set has not reached the watch yet (weak link): the second Done counts as a correction. The watch still shows the first set then, with "Not saved" before it.
3. **A plank with a Target that the phone reads within 10 minutes after a cold start** opens its set and is not ticked, as today: this path compares with the hint of now. He sees the set open on the phone.

## 4. The rest screen draws once a second (R-1163)

In `WEAR/SelfDim.kt`: `toNextCountUpSecond(overAt, now) = 1000L - Math.floorMod(now - overAt, 1000L)` and `restWait(endsAt, now)`: before the end
`minOf(toNextSecond(endsAt, now) + 20L, endsAt + 300L - now)`; from the end to 300 ms after it `endsAt + 300L - now`; later 1000. `MainActivity` uses `restWait` for the bright
and the self-dimmed countdown and `toNextCountUpSecond(...) + 20L` for the count-up. The logging loop (once a second, not in step) stops while a rest runs or "Rest over"
counts, except for the effort question; without this the screen would draw twice a second. Its first line `now = System.currentTimeMillis()` stays before the stop, so that each change of
phase draws the right time at once. The dim loop with the wake lock does not change. Today the bright countdown wakes every 200 ms and the count-up every 250 ms.

## 5. Source of truth and refresh

| Fact | Owner | How the other side gets it |
|---|---|---|
| Is a set saved, and its numbers | Phone app (its database) | The workout item names the next row |
| The numbers of a set with none on the phone | The watch, until Done | `log` in the Done message |
| Sets logged while the phone app is closed | Phone (`OfflineTick` queue), until the app takes them once | The phone app reads them when it opens |
| The one set that the list cannot place | Phone (`PendingDone`), the first complete one stays | The phone app reads it when a live workout is there |
| The numbers of the set above, phone app closed | Phone (the queued log) | Copied into the next item and the phone's card |

No polling is added. The watch reads new items in its listener service and the stored items when its screen comes up.

## 6. The path file

`apps/mobile/test/fixtures/first-set-path.json` is written by hand from this table before the first run. Each step is proven from both sides: the test of the writer makes the step with the real code and
compares it, and the test of the reader uses it as input. Only part 1 edits this file (tasks.md): parts 2 and 3 put the printed JSON in their report. The tests compare parsed JSON, also inside strings (`done`, `log`), never text, check every step before they fail, and print the real JSON of each
step that differs. The first run is a try-out on lab/. When it differs in a key that this table does not name, copy the printed value into the file. When it differs in a value that this table names, stop and report.

Workout start 1764400000001, exercise `bench` "Bench Press" (weight and reps, kg, `incrementKg` 2.5, rest 90, sets `b1`, `b2`, `b3`), then `push` "Push-up" (reps only, set `p1`), "Track RPE" on, empty history. Done times: 1764400120000, 1764400260000, 1764400400000, 1764400540000.

| Step | Writer, reader | Values that count |
|---|---|---|
| `phoneCard` | JS, REST | `done`: `setKey` b1, `open` true, `values` null, `label` "Bench Press, set 1"; `watch.set` "Set 1 of 3", `watch.goal` "", `entry` `{wOn: true, rOn: true, w: null, r: null, unit: 'kg', step: 2.5, warm: false, rpe: true, rest: 90, wNeed: true}`; text "Set 1 of 3 · add reps in the app" |
| `plan` | JS, REST | 5 steps: b1, b2, b3, p1, then `exKey` null. `open` true and `rest` 90 for the first four. `from`: null; `{setKey: 'b1', w: '{w} kg × {r}', bare: null}`; the same with b2; null |
| `item1` | REST, WEAR | `title` "Bench Press", `done` = the row of b1 without `watch`, `goal` "", `eW` "", `eR` -1, `eRest` 90, `eWNeed` true |
| `message1` | WEAR, REST | the row of b1 plus `log` `{w: 60, r: 8, rpe: 8, unit: 'kg', at: 1764400120000}` |
| `tap1` | REST, JS (phone app open) | the map of `takePendingDone` for b1 with this `log`, `open` false, `values` null |
| `queue1` | REST, JS (phone app closed) | one entry: b1, `values` null, `at` 1764400120000, the same `log` |
| `item2` | REST, WEAR | `done` = the row of b2, `open` true; `set` "Set 2 of 3", `goal` "60 kg × 8", `text` "Set 2 of 3 · 60 kg × 8", `eW` "60", `eR` 8 |
| `message2` | WEAR, REST | b2 with `log` `{w: 62.5, r: 8, rpe: 8, unit: 'kg', at: 1764400260000}` |
| `item3` | REST, WEAR | b3, `goal` "62.5 kg × 8", `eW` "62.5", `eR` 8 |
| `message3` | WEAR, REST | b3 with `log` `{w: 62.5, r: 6, rpe: 9, unit: 'kg', at: 1764400400000}` |
| `item4` | REST, WEAR | `title` "Push-up", the row of p1, `set` "Set 1 of 1", `goal` "", `eWOn` false, `eROn` true, `eR` -1 |
| `message4` | WEAR, REST | p1 with `log` `{r: 12, rpe: 8, unit: 'kg', at: 1764400540000}` |
| `item5` | REST, WEAR | `done` "", `title` "", `text` "All sets done · Finish" |
| `queueAll` | REST, JS | the four entries in this order, each with its own `at` |
| `words` | JS, REST | a list of `{form, w, r, unit, out}` for all four types, kg and lb, 1 and 8 reps, weight null, 0 and 62.5, "each" and not |

## 7. Building next to f378-watch-rest-screen

That change starts only after this one is on main, and builds on this code.
Its steps come from the watch itself: no item gets a step field, so nothing is prepared for it here.

## 8. Test cases

The tasks name these lists. "Old code" = the result that the first run must say, before the fix.

**A. The fault as it is today** (tasks 1.2, 2.1, 3.1). `livePlan` has 1 step. `watchRow(phoneCard.done)` is "" and `parseDone(message1)` is null. On the watch, `todaysItem`: `item1` with an empty `done` into a `DataMap`, `WatchSync.workout`,
`LogFlow.tapWeight`, 24 crown steps, `LogFlow.tapReps`, 8 crown steps: `canLog` is false while `missing` is null. `theWatchAppOfTodayLogsAnOpenRow` (L25): the same with `item1` as it stands in the path file: `canLog` is true, and
`LogMath.withLog` with effort 8 gives `message1`. This proves that a watch app from 0.81.0 on needs no update, because its logging code is the same as the code in this run. When one of these is not so, the fault is not as we read it: stop and report.

**B. The plan** (task 1.3), `apps/mobile/test/tracker/offlineTick.test.ts`
- "stops at a row with nothing to save (the app must be opened there)" becomes two cases: "goes on behind a set that the watch can fill" (a1, then a2 open, then "All sets done"; a pull-up with no numbers gives the open row with `rest` 90, then the end) and "stops at a hold with no time" (1 step, `open` true, `rest` 0).
- New: three empty sets give three open steps with `from` null, 'a1', 'a2'. A warm-up first: the first working set has `from` null. A drop set has `from` null and the set before it has `rest` 0. A set with 50 kg typed and no reps has `from` null. A superset of two new exercises gives a1, b1, a2, b2, with a rest only after b1 and b2. More than 40 rows stay at 40.
- `setWordsForm` filled with the numbers of each line of `words` in the path file is the same text as `setInWords` for these numbers (`firstSetPath.test.ts`).
- No expectation in r638DropSet.test.ts, watchLogging.test.ts, watchNextExercise.test.ts and watchNextSet.test.ts changes.

**C. The late set** (tasks 1.2 and 1.4), `apps/mobile/test/tracker/restDone.test.ts`. `L` = `{ w: 82.5, r: 7, rpe: 8, unit: 'kg' }`. Old code: a watch set 20 minutes late gives `{ do: 'ignore' }`, and with the store `s2` stays open.
- K1, in "Done ticks, or opens the app when the row has nothing to save", with `big` and `live` as in the R-764 cases: the answer equals `{ do: 'tick', exKey: 'a', setKey: 's2', fill: { weightKg: 82.5, reps: 7 }, log: L, late: true }`. The same at exactly 3 hours. A watch set 5 minutes old has no key `late`.
- K4 "3 hours and 1 ms": `{ do: 'ignore' }`. K2 "late, and another workout, an edit, a past log, or a removed set": `ignore`, four times. K3 "late, and ticked already": `already`.
- K1 with the store, in "the request kept for the app": the clock is 5,000,000 and `at` is 3,800,000, which is 20 minutes earlier; `appState` 'active'; the request is there before the workout is read back; `beforeEach` also sets `pausedAt: null, pausedAuto: false`. `s2` has `done` true, `weightKg` 82.5, `reps` 7, `rpe` 8 and `doneAt` 3,800,000, not 5,000,000; `ticks`, `opens` and `notes` are empty; `s3` is not done; a second read changes nothing.
- K5: `log` `{ w: null, r: 7, rpe: null, unit: 'kg' }`, no `values` (an open row carries none): `s2` is not done, its weight is not 80 (the set above), `opens` equals `[['a', 's2', 'weight']]`.
- K7: `pausedAt` 3,900,000 and `pausedAuto` true: after it `s2` is done, `pausedAt` is still 3,900,000 and `pausedAuto` still true. With `at` 3,950,000: `pausedAt` is null.
- K8: a plank with a Target of 65 seconds and a previous one of 60. No `log`, `values` '0|0|65|', 20 minutes late, the Target store empty as after a cold start, so the hint of now is 60: it ticks with 65 seconds, not 60, and `doneAt` 3,800,000; `ticks` and `opens` are empty. The same with the Target back (hint 65): 65. Old code: `opens` equals `[['a', 's2', null, 'late']]`.
- K2 and K3 once more with the store: no set changes; `s1` keeps 80 kg, 8 reps and no effort; `ticks`, `opens` and `notes` are empty.
- K6, the R-764 cases: their late Done has `values` '80|8||', which the new rule saves. "a tap 10 minutes to 3 hours old..." and the two store cases ("with the app on screen", "read with the app in the background") send no `values` and keep every other expectation. In "older than 3 hours, stamped in the future, or another workout stays silent" the final comment and the final `expect` go: they forbid the new rule, and K1 replaces them.

**D. The waiting set** (task 1.5), the same file. The mock of `restCard` gets `peekPendingDone: () => real.parsePendingDone(pending)`, and the mock of `AppState.addEventListener` keeps its callback as `frontListener`.
- K9: `hydrated` false, `active` false, a waiting request with `log`. `hydrated` true: it still waits (`pending` is not null), `opens` and `notes` are empty. The workout is there and `frontListener('active')`: `s2` is saved once. The same request without `log`: taken at the read-back, as today.
- K10: `hydrated` true, `active` false, `appState` 'background', a request with `log`, `doneListener({ kind: 'done' })`: `notes` equals `[['Open MettleUp to log your set', 'That rest card was out of date, so nothing was saved.']]` and `pending` is null. Then a second workout (`startedAt` 2,000,000, `active` true), `appState` 'active' and `frontListener('active')`: `opens` is empty, `notes` still has one line, and no set is done. The first half is green with the old code too: it is a neighbour.
- K10, the waiting one: the request of K9 waits, then a second workout (`startedAt` 2,000,000) is open and `frontListener('active')`: `pending` is null, `opens` and `notes` are empty, and no set is done.
- `peekPendingDone()` is null on a phone app whose native part does not have it.

**E. The phone's rows and numbers** (task 2.2), `RESTTEST/WearWireTest.kt` and `RESTTEST/OfflinePlanTest.kt`
- An open row without `log` is refused by `parseDone` and by `find`; with 60 and 8 both take it. An open row that needs a weight, with a `log` of 8 reps alone: `parseDone` takes it, `find` refuses it.
- `watchRow`: the row for a weight and reps set and for a reps-only set with no numbers; "" for a hold with no time and for no set; the row without `watch` for a set with numbers. `lockedItem` has an empty `done`.
- `nextRow` after a log of 60 and 8: the boxes have 60 and 8, `goal` is "60 kg × 8" and `text` is "Set 2 of 3 · 60 kg × 8"; without `from` nothing changes and `text` still ends with "add reps in the app"; with other units nothing changes; a log without `w` for added weight leaves the weight box empty and says "8 reps"; `from` two steps back in a superset takes the queued log of that set, not the newest one.
- `words` for each line of `words` in the path file.

**F. How long, which one, corrected** (task 2.3), `RESTTEST/OfflinePlanTest.kt`
- `alreadyWaiting`: the same row a second time is true; another set, another exercise or another workout with the same keys is false.
- `fixLog`: 60 and 8, then 62.5 and 8: 62.5 and 8 with the first `at`. The same numbers with another `at`: null. The same numbers and no effort now: null, and the first effort stays. Other numbers and no effort now: the first effort stays. A new Done without `log`, or without the weight that the set needs: null.
- `corrected` (F16): set 1 waits with 60 and 8, a second Done 40 seconds later with 62.5 and 8: the queue has one entry with 62.5 and 8 and the first `at`, and `nextRow` then gives set 2 with 62.5 and 8. 90 seconds later: null. Exactly 45 seconds counts, 1 ms more does not. Set 1 and set 2 wait, a second Done for set 1: null.
- `place` (F14): set 4 with 65 and 6, then 40 seconds later 65 and 5: 65 and 5, `at` is the first one. 90 seconds after the first, 70 and 5: the first Done stays with 65 and 6. Exactly 45 seconds counts as a correction, 1 ms more does not. Another set of the same workout never takes the place. Another workout, a waiting Done older than 3 hours, or a clock that went back: the new one takes the place.
- `place` (F18), first new case: the first Done has 8 reps and no weight, the set needs a weight, 3 minutes later 60 and 8: the new one with its own `at`. Second new case: the first Done has no `log`, 3 minutes later 60 and 8: the new one with its own `at`. And back: a complete first Done, then one without `log`, 20 seconds or 3 minutes later: the first one stays.
- `forgetTaken` (F15): a row that the new plan names goes from the list; the others stay.

**G. Kotlin read as text** (tasks 2.3 to 2.5), new file `apps/mobile/test/tracker/firstSetNative.test.ts`: `PLAN_MAX_MS` is the same number as `LATE_MAX_AGE_MS`; `FIX_MS` is 45,000; `WearSync.restDone` keeps `if (t.open) return ""` (N12); `resendWorkout` and `settingsChanged` pass `a.done` on (L28); `WorkoutCard.keep` calls
`WearWire.watchRow` (L24); in `ForgeRestModule.kt` `OfflineTick.forgetTaken(c, plan)` stands after `WorkoutCard.show(...)` and after `WorkoutCard.hide(...)`, and `WorkoutCard.kt` does not contain the word `forgetTaken`; `takePendingDone` and `peekPendingDone` return the same keys; `RestCard.postNote` keeps `setTimeoutAfter(DONE_MAX_AGE_MS)` with 10 minutes (F14).

**H. The watch** (tasks 3.2 and 3.3)
- `WEARTEST/WatchLogRenderTest.kt`, node with tag `missing`: a hold with no time and an empty row says "Log this set on your phone"; empty boxes say "Set weight and reps first" and not the new line; 60 kg and 8 reps show no line, and the node with tag `done` can be tapped; a reps-only set with 8 reps can be logged; a set with numbers has no such node.
- `WEARTEST/FirstSetPathTest.kt`: `typedNumbersKeepRestOver` (an open row, then the same `setKey` with typed numbers: `overAt` stays; another `setKey`: `overAt` is 0; green with the old code too, it is a guard). `aSwitchChangesWhileAFirstTimeSetShows`: 60 and 8 are dialled, the phone sends the workout again with `ringThroughDnd` changed: the boxes keep 60 and 8 and `canLog` is true; the same while the set is on its way: the phase stays SENDING and `savedAt` stays 0. `anOldPhoneAppStaysAsToday`: `old` true: `canLog` false and nothing is sent.
- `WEARTEST/SetSenderTest.kt` (F9): a first-time set with 60 and 8, no answer: after `LogFlow.dismiss` the boxes show 60 and 8, not empty, and a second Done sends 60 and 8; the same after a refusal; a late answer that names set 2 with 62.5 and 6 shows 62.5 and 6, not 60 and 8; a number typed on the phone after "Not saved" wins for that box; a set with its own numbers that he changed to 62.5 keeps 62.5.
- F14 on the watch, the same file: 65 and 6, no answer, OK, 70 and 5, Done, no answer: the phase is NOT_SAVED again, and after `LogFlow.dismiss` the boxes show 70 and 5.
- F16 on the watch, the same file: 60 and 8, no answer, OK, 62.5 and 8, Done, then the item with set 2 and 62.5 and 8: `savedAt` is set and the boxes show 62.5 and 8.

**I. The path to its end** (tasks 1.6, 2.6, 3.4): every step of the path file from both sides (section 6). In `firstSetPath.test.ts`:
- Phone app open: `parsePendingDone(tap1)` with `startRestDone` and the real store: set 1 has 60 kg, 8 reps and effort 8; `afterTick` is called with the Done time; set 2 hints 60 and 8; set 2 is not ticked. Then a second Done for set 1 with 62.5 kg (F17): set 1 keeps 60 kg and `watchEntry` of set 2 still says 60 and 8.
- Phone app closed: `parseQueuedTicks(queueAll)` with the store: b1 has 60 and 8, b2 62.5 and 8, b3 62.5 and 6, p1 12 reps; each `doneAt` is its own time, in order; `afterTick` is not called; a second read of the queue changes nothing. The wrong things to test for: b2 with 60, one set missing, two sets with the same time.

**J. The other user states** (tasks 1.6, 2.6, 3.4), each with its own short list of steps in the path file (card, item, message, saved set): a warm-up 20 x 10 (no effort question; the first working set stays empty); reps only; added weight with an empty weight (saved, no weight made up); pounds 135 x 5 (stored 61.235 kg, shown 135 lb); a member with 500 workouts and one new exercise behind a known one; a set with 8 reps typed on the phone and no weight ("Set weight first" until he sets it); a machine from another routine that has no weight for this member (both boxes empty: "Set weight and reps first"); a hold of 60 s with its own time (logged as today).

**K. The real phone app, part `uf510`** (task 2.7). `apps/mobile/qa/watch_done.py` plays the watch.
- Flow `uat-rel-f510-a.yaml`, after `gate-demo.yaml` and the link `mettleup://qa-plan?day=1` (day 1 of the free month, so the watch is not locked): `sub-uat-r358-start.yaml` with COUNTING "keep" (an empty workout with Dumbbell Preacher Curl, which the demo has no history for), then "Add set" with `sub-find.yaml` until "Dumbbell Preacher Curl set 4 weight, .*" is there, as `sub-uat-r358-set.yaml` does. Then end the app as `kill_app` in `run-conditions.sh` does.
- `watch_done.py` reads `/data/data/com.mettleup.app/shared_prefs/forgeai_wear_sync.xml` with `su 0 cat`, key `outbox`, item `/forge/workout`: the real item that waits for a watch. When the outbox has no such item (Google services on this phone took it), it reads `forgeai_workout_card.xml`, key `done`, which is the same row with its boxes, and prints "item read from the card" as INFO. When the item has `locked` true it fails with "TEST FAULT: the watch is locked, the demo member has no MettleUp Plus": then the link of flow a is wrong; correct the link in the flow, never the app.
- It writes a shell file with `am broadcast -n com.mettleup.app/com.forgeai.rest.RestActionReceiver -a com.forgeai.rest.DONE` and the extras `forgeai_done_workout` (long), `forgeai_done_ex`, `forgeai_done_set`, `forgeai_done_label` and `forgeai_done_log`, in single quotes, sent with `adb push` and `su 0 sh` as `u501_push` does.
- Item 1: `done` has an open row and the boxes are empty. Open the app, Home, end it again: item 1 is the same (L28). Send 60 x 8 for set 1. Item 2 names set 2 with 60 and 8 and `goal` "60 kg × 8" (with "each" when the exercise counts one side), and the phone's rest card is up without "Complete set" (notif.py). `sleep 15`, send 57.5 x 8 for set 1 again: item 2 names set 2 again, now with 57.5 and 8 (F16). Then send 62.5 x 8 for set 2: item 3 names set 3 with 62.5 and 8.
- More than an hour: move the clock 62 minutes on (copy `clock_on` from `run-conditions.sh`, C4e). Send 62.5 x 7 for set 3: item 4 names set 4 with 62.5 and 7, and no note "Open MettleUp to save" is up (F13).
- More than 3 hours: move the clock 185 minutes on. Send 65 x 6 for set 4: the note "Open MettleUp to save" is up, and the item still names set 4. `sleep 20`, with no clock change, send 65 x 5: a correction. The script reads the phone's clock before each send, prints the seconds between the two and says "TEST FAULT" above 40. Clock 2 minutes on, send 70 x 5: not a correction. Clock 10 minutes on (F14). Android counts the note's 10 minutes on the phone's uptime, not on its clock, so this script does not check that the note goes; list G does.
- Flow `uat-rel-f510-b.yaml`: open the app: sets 1 to 4 are ticked with 57.5 x 8, 62.5 x 8, 62.5 x 7 and 65 x 5 (not 60 x 8, not 65 x 6 and not 70 x 5), and "Skip rest" is not on the screen. Pictures `rel-f510-*.png`. Set the clock back in every case, also after a fault.

**L. The watch in the cloud, check `K-first-set`** (task 3.7), `scripts/ci/watch_keep_screen_uat.sh`, after `K-done-home`
- `qaWorkout` in `WEAR/MainActivity.kt`: with `eEmpty` true the entry has `w = null`, `r = null` and `wNeed = true` (without `wNeed` the line says "Set reps first"). With `qaDial` true it waits 1,000 ms after the item; when the screen is bright then (`!selfDim && !ambient`) it calls `logActions.onTapWeight()`, `logActions.onCrown(24)`, `logActions.onTapReps()` and `logActions.onCrown(8)`; when it is dim it writes "qa-dial skipped: dim" in the diary and does nothing (a turn within 700 ms after waking is ignored, R-455).
- Push 1: `logFlow`, `eOn`, `eEmpty` true and `done` with an open row. Picture 1: empty boxes, grey Done, "Set weight and reps first".
- Wake the watch (`input keyevent KEYCODE_WAKEUP`), 2 s, then push 2 with a higher `seq` and `qaDial`. When the diary says "qa-dial skipped", wake and push it once more. Picture 2: 60 kg and 8, and Done is lit. Push 3, with `qaDone`. Picture 3: "How hard was it?" with "60 kg × 8".
- PASS when the log has no `set not sent` line and the question is on the screen.

## User states

| State | Applies? | Where |
|---|---|---|
| Brand-new member, empty history | Yes: every set of his first workout | F1, F2, F9, F10, F11 |
| Returning member, new exercise | Yes | F3 |
| Warm-up with no numbers from the previous workout | Yes | F4 |
| Reps only; added weight; assisted | Yes | F5 |
| Kilograms and pounds | Yes | F1, F6 |
| Timed and distance sets | Yes | F7, K8 |
| Superset, drop set | Yes | F8 |
| Phone app open, closed by Android, updated in the middle | Yes | F1, F10, F12, F13, K1 |
| He corrects a number after "Not saved" | Yes: phone app closed, open, and a set that the phone cannot place | F14, F16, F17 |
| Workout finished on the phone, or a second workout open | Yes | K2, K10 |
| Phone out of reach | Yes: "Not saved", own rest as in PART 1 (D7), and his numbers stay | F9 |
| Old app on one side | Yes | L25, L26, L29 |
| Locked without MettleUp Plus | Yes: no row is sent | N14 |
| Signed out, unverified, verified, paused plan, no gym | No: the link is between his own two devices and knows no account and no gym | - |

## Who sees what

| Who | What he sees | What he can do |
|---|---|---|
| Member, both apps updated | Done lights up for a first-time set; the next set has the numbers of the set above; "Not saved" keeps his numbers | Log a first-time set on the watch, phone app open or closed |
| Member, new phone app and old watch app | Done lights up for a first-time set too, and the late set is saved | The same, but "Not saved" empties the boxes, and a timed set with no time has no line, as today. A watch app from before R-674 lets him press Done with reps and no weight: the phone keeps that Done, saves nothing, and opens the set with "Add the weight first" |
| Member, old phone app and new watch app | The same as today, plus the line for a timed set, his numbers after "Not saved", and the drawing | The same as today |
| Locked member | The same lock screen | The same as today |
| Member without a watch, iPhone member, gym, HQ | Nothing new | The same as today |

## Other side

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member logs a first-time set, phone app open | His phone | The set ticked, the rest runs | Watch message | 2 seconds or less |
| Member logs a first-time set, phone app closed | His phone | The rest card, then the card with the next set's numbers; the ticked set when he opens the app | Watch message, then the queue | 2 seconds or less; 3 seconds or less after opening |
| The phone names the next set | His watch | The next set with its numbers, or empty boxes | Phone item | 2 seconds or less |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| livePlan | A normal set logged with the phone app closed | still works: a normal set with the phone app closed (N11) | offlineTick.test.ts, watchLogging.test.ts (run again; one case in offlineTick.test.ts changes, task 1.3) |
| livePlan | No rest before a drop set (R-638) | still works: no rest before a drop set (N15) | r638DropSet.test.ts (runs again); offlineTick.test.ts (new case) |
| livePlan | The next exercise shown on the watch (R-355) | still works: the next exercise shown on the watch (N18) | watchNextExercise.test.ts, watchNextSet.test.ts (run again) |
| WorkoutCard.keep | The phone's live workout card without a button | still works: the phone's live workout card has no button (N10) | liveCard.test.ts; run-device-qa.sh parts h3 and uf510 (notif.py live-back) |
| WearWire.parseDone | A set with nothing to save is refused | still works: a set with nothing to save is refused (L27) | WearWireTest (old case and new case) |
| `done` in the workout item | An old watch app | still works: an old watch app with a new phone app (L25) | FirstSetPathTest (WEAR) in the run of task 3.1, on the watch code that is live today |
| `done` in the workout item | The running rest card on the watch with "Complete set" | still works: "Complete set" on the watch's running rest card (N12) | firstSetNative.test.ts (new check: `WearSync.restDone` keeps `if (t.open) return ""`) |
| WearSync.workout | The locked watch (F56, R-730) | still works: the locked watch (N14) | WatchLockTest, WearWireTest `lockedItem` (run again) |
| Next set screen | An old phone app | still works: an old phone app with a new watch app (L26) | FirstSetPathTest (WEAR) `anOldPhoneAppStaysAsToday` |
| Next set screen | The line that says which number is missing (R-674 e) | still works: the line that says which number is missing (N16) | WatchLogRenderTest, WatchR674Test (run again) |
| `done` in the workout item | "Rest over" waits for its set (PART 1, R2) | still works: "Rest over" stays until the set is done (N19) | WatchLinkTest `restOverStaysWhenOnlyTheWeightChanges` (from PART 1, runs again); FirstSetPathTest (WEAR) `typedNumbersKeepRestOver` (a guard for an open row) |
| OfflineTick | The rest card on the phone after a set with the phone app closed | still works: the rest card on the phone after a set with the phone app closed (N17) | run-device-qa.sh part uf510 (new); watchLogging.test.ts |
| OfflineTick | The workout clock after a pause (R-731, R-919 B1) | still works: a closed-app set ends a pause of the workout clock (N13) | WorkoutClockTest (runs again); ClosedAppDoneTest (new). Part u731 logs no watch set, so it does not prove this row |
| restDone.ts decideRestDone | A late Done that carries no numbers (R-764) | still works: a late Done that carries no numbers opens its set (K6) | restDone.test.ts, the R-764 cases without `values` (task 1.4) |
| restDone.ts decideRestDone | A second Done for a ticked set (PART 1, L2) | still works: a Done for a ticked set changes nothing (F17) | firstSetPath.test.ts (new case); restDone.test.ts and watchLogging.test.ts (run again) |
| restDoneRun.ts handle | Finish on the phone while a watch Done is on its way | still works: the workout is finished on the phone while a watch Done is on its way (K10) | restDone.test.ts (new cases, task 1.5) |
| restDoneRun.ts tick | The app's own pause after an idle hour (R-919 B4) | still works: a late watch set leaves the app's own pause alone (K7) | restDone.test.ts (new case); r919PausedWords.test.ts, r731IdleEverywhere.test.ts (run again) |
| MainActivity rest loop | The dim rest countdown (R-341) | still works: the dim rest counts down (T4) | wear-build.yml job uat: watch_dim_uat.sh, watch_dim_aod_off_uat.sh |
| MainActivity rest loop | The end buzz without exact alarms | still works: the end buzz comes on time without exact alarms (T5) | RestTickTest (new); RestOnTimeTest |
| MainActivity rest loop | The effort question with its moving ring | still works: the effort ring moves smoothly (T6) | WatchLogTest (runs again); picture from watch_dim_aod_off_uat.sh |
| Shared JS on iPhone | The iPhone workout screen | none: nothing on iPhone reads the plan or a watch Done | none: ci.yml runs the same TypeScript tests |

## Cloud time

The watch run is the same as in PART 1 (run 49168349819: 1 machine for 21 minutes, then 3 machines for 28 minutes each). New checks there: about 1 minute on 1 leg
(estimate). The phone part `uf510` is new: about 9 minutes on 1 machine (estimate; its real time comes from the try-out run in task 2.7). It joins shard "5-uat-b" of
the whole run after 2 clean runs. Planned: 3 watch runs on lab/ (the old code, the fixes of parts 2 and 3, the whole branch), 1 to 2 phone try-outs, then the land/ branch. No new job type and no larger machine.

## What stays unproven in the cloud

A real phone and a real watch cannot be paired in the cloud. These stay unproven until the owner's check:
1. The Bluetooth step between the phone item and the watch, and between the watch message and the phone. The path file proves both ends of it.
2. That the crown is comfortable from an empty box to 60 kg.
3. Battery: not measured at all.

## The owner's 2-minute check (after the release, with his watch)

1. On the phone, start a blank workout and add an exercise that you never did. Look at the watch: the boxes are empty.
2. Turn the crown to a weight and to some reps. Done lights up. Tap it. The phone ticks set 1 with these numbers, and the watch shows set 2 with the same numbers.
3. Swipe MettleUp away on the phone. Log set 2 on the watch. Open MettleUp on the phone: set 2 is ticked.
