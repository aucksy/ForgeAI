# Design: watch-kept-sets
Short names: REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = the same path under `src/test`, JS = `apps/mobile/src/tracker/services`, TEST = `apps/mobile/test/tracker`, WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`. Line numbers are of commit 7c1ca1ea1. This change is built on top of card R-1172 (branch `build/watch-questions-wait`), so the lines have moved: search by name.

## 1. The causes, in the code
- **Lost set, many sets:** with the phone app closed, `OfflineTick.run` keeps each set in "ticks". At the start `applyQueued` (JS/restDoneRun.ts:116) calls `takeQueuedTicks`; `OfflineTick.take` (:195) deletes "ticks" on the storage first. Only then does the app tick the sets, and the save of the workout (`flushDraft`) comes after that. The app ends in between: the sets are nowhere.
- **Lost set, one set:** a Done that comes while the app is open, or that the phone could not place, waits in one place (`RestCard.keepPending`). `handle` (:150) calls `takePendingDone`, which deletes it before the tick is saved. The same hole.
- **Heart line:** each reading (about one a second) makes a new `HeartHold` with a new time and writes it to the state of the screen (MainActivity.kt:291). The screen is worked out again also when the number is the same, on the app's own dim screen too.
- **Question:** `heldRead` is true from the first opening on, and `WatchAsks.wait` gives 0 with no link. So at a second opening of a kept screen a question shows at once, while a new workout can still be on its way.
- **Repaired already, nothing to build:** the countdown and the count-up wake once a second (MainActivity.kt:448 and :497, `SelfDim.toNextCountUpSecond` and `restWait`, SelfDim.kt:265 and :272, from R-1161 and R-1163; the check `T-draws` measures it). A waiting set of a closed workout is let go when a new workout starts (`letOldGo`, restDoneRun.ts:203 and :217, from R-1170, X7); a note that has no waiting set goes when the app comes to the front (`takePending`, RestCard.kt:808), and a workout starts only there.

## 2. A set stays with the phone until the app has saved it
**The rule.** The list "ticks" on the phone's storage is the only place that waits for a save. A set leaves it when the save is done, when they untick it, or at once when the app does not save it.

**The three points of the critic (review of `watch-numbers-carry`, find 6):**
| Point | Answer |
|---|---|
| Forget a set at once unless the answer is "tick" or "already" | `applyQueued` lets each other set go in the same run |
| No hold in `letOldGo` and on the way of an old workout | Both only call `takePendingDone`, as today. Only a Done that the app ticks goes into the list |
| `decideQueuedTick` checks no hint and no age | A Done goes into the list only after `decideRestDone` has said "tick", so its hint and its age are checked. It goes in with the numbers of that answer, so the next start saves the same numbers |

**REST/OfflinePlan.kt**, three pure functions after `forgetTaken`:
```kotlin
/**
 * R-1175: the [queue] with the open app's Done [entry] at its end, marked `byApp` (the phone started no rest for it), one entry for each
 * row; null = the entry names no row, or [max] sets wait. PURE.
 */
fun kept(queue: JSONArray, entry: JSONObject, max: Int): JSONArray? {
  val exKey = str(entry, "exKey") ?: return null
  val setKey = str(entry, "setKey") ?: return null
  val workout = entry.optLong("workout", 0L)
  val out = JSONArray()
  for (k in 0 until queue.length()) {
    val q = queue.optJSONObject(k) ?: continue
    if (!isRow(q, workout, exKey, setKey)) out.put(q)
  }
  return if (out.length() >= max) null else out.put(entry.put("byApp", true))
}

/**
 * R-1175: the [queue] without the open app's own Done for the row of [step]: that app ended before its save, the watch said "Not saved",
 * and they tap Done again. So this Done is a new one, with its numbers, its rest and the next set. PURE.
 */
fun withoutApps(queue: JSONArray, step: Step): JSONArray {
  val out = JSONArray()
  for (k in 0 until queue.length()) {
    val q = queue.optJSONObject(k) ?: continue
    if (!(q.optBoolean("byApp", false) && sameRow(q, step))) out.put(q)
  }
  return out
}

/**
 * R-1175: the [queue] without the [given] sets (the same row and the same `at`) and without entries that the app cannot
 * read (no row, no workout); and the rows ([OfflineTick.keyOf]) of the given sets that are ticked (`done`). PURE.
 */
fun forget(queue: JSONArray, given: JSONArray): Pair<JSONArray, List<String>> {
  val gone = HashSet<String>()
  val ticked = ArrayList<String>()
  for (k in 0 until given.length()) {
    val g = given.optJSONObject(k) ?: continue
    val row = OfflineTick.keyOf(g.optLong("workout", 0L), str(g, "exKey") ?: continue, str(g, "setKey") ?: continue)
    gone.add("$row|${g.optLong("at", 0L)}")
    if (g.optBoolean("done", false)) ticked.add(row)
  }
  val left = JSONArray()
  for (k in 0 until queue.length()) {
    val q = queue.optJSONObject(k) ?: continue
    val workout = q.optLong("workout", 0L)
    val row = OfflineTick.keyOf(workout, str(q, "exKey") ?: continue, str(q, "setKey") ?: continue)
    if (workout > 0L && "$row|${q.optLong("at", 0L)}" !in gone) left.put(q)
  }
  return Pair(left, ticked)
}
```
In `fixLog` two lines ask for a value, not only for the field (an empty effort would throw in `getDouble`, and nothing catches it there): `if (n.isNull("rpe") && !o.isNull("rpe")) n.put("rpe", o.getDouble("rpe"))` and `if (!o.isNull("at")) n.put("at", o.getLong("at"))`.

**REST/OfflineTick.kt**, in place of `take`:
```kotlin
/** R-1175: the ticks that wait (a JSON array, oldest first), only looked at; null = none. They go with [forget]. */
@Synchronized
fun peek(ctx: Context): String? = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("ticks", null)

/** R-1175: a Done that the open app ticks now stands in the list first, so it outlives an app that ends before its save. */
@Synchronized
fun keep(ctx: Context, tick: String): Boolean = try {
  val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  val list = OfflinePlan.kept(waiting(p), JSONObject(tick), MAX_QUEUED)
  list != null && p.edit().putString("ticks", list.toString()).commit()
} catch (e: Exception) {
  android.util.Log.w(LOG_TAG, "a set was not kept until its save", e)
  false
}

/** R-1175: the app has saved these [ticks], or will not save them. The rows that it ticked are remembered ("taken"). */
@Synchronized
fun forget(ctx: Context, ticks: String): Boolean = try {
  val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
  val (left, ticked) = OfflinePlan.forget(waiting(p), JSONArray(ticks))
  val e = p.edit()
  if (left.length() == 0) e.remove("ticks") else e.putString("ticks", left.toString())
  if (ticked.isNotEmpty()) e.putString("taken", JSONArray((takenKeys(p) + ticked).takeLast(MAX_TAKEN)).toString())
  android.util.Log.i(LOG_TAG, "waiting sets: ${ticked.size} saved by the app, ${left.length()} left")
  e.commit()
} catch (e: Exception) {
  android.util.Log.w(LOG_TAG, "waiting sets not let go", e)
  false
}
```
In the head comment "the tick waits here, in order, for the app ([take])" becomes "([peek], [forget])". None of the three takes another lock or calls WearSync, so the order "OfflineTick, then RestCard" and the lock of `WearOutbox.sendDue` (R-1172) stay as they are.

In `enqueue` one line changes: `val arr = OfflinePlan.withoutApps(waiting(p), s)`. The old entry goes and the new Done comes in with the same `commit()`; on "already" and "full" nothing is written, so the old entry stays. After it `run` goes on as for each first Done (`Queued.ADDED`): the rest, `nextRow`, `DoneTarget` with `log`. `run` itself, with its branch `Queued.FIXED` from R-1172, does not change: an entry that the closed phone made has no `byApp`, so a second Done for it corrects the numbers or does nothing, as today.

**REST/ForgeRestModule.kt**, in place of `Function("takeQueuedTicks")` and its line in the head comment: `Function("peekQueuedTicks")` gives `OfflineTick.peek(c)` (null with no context), `Function("keepQueuedTick") { tick: String -> ... OfflineTick.keep(c, tick) }` and `Function("forgetQueuedTicks") { ticks: String -> ... OfflineTick.forget(c, ticks) }` (both false with no context). `takePendingDone` and `peekPendingDone` do not change.

**JS/restCard.ts** (only added): in the interface of the native part `peekQueuedTicks?(): string | null;`, `keepQueuedTick?(tick: string): boolean;`, `forgetQueuedTicks?(ticks: string): boolean;`, and at the end of the part with `takeQueuedTicks`:
```ts
/** R-1175: the sets that wait with the phone, only looked at; `forgetQueuedTicks` lets them go. Empty when none. */
export function peekQueuedTicks(): QueuedTick[] {
  try {
    const raw: unknown = JSON.parse(N()?.peekQueuedTicks?.() ?? '[]');
    const list: unknown[] = Array.isArray(raw) ? raw : [];
    return list.flatMap((x) => parseQueuedTicks([x]).map((q) => ((x as { byApp?: unknown }).byApp === true ? { ...q, byApp: true as const } : q)));
  } catch {
    // quiet: a phone part that cannot answer keeps its sets; the next look asks again.
    return [];
  }
}
/** R-1175: a Done that the app ticks now waits with the phone until it is saved. False = the phone did not keep it. */
export function keepQueuedTick(q: QueuedTick): boolean {
  try {
    const { log, ...row } = q;
    // No empty fields (an effort that they skipped): the phone reads a field that is there as a number.
    const full = log ? Object.fromEntries(Object.entries(log).filter(([, v]) => v != null)) : null;
    return N()?.keepQueuedTick?.(JSON.stringify(full ? { ...row, log: JSON.stringify(full) } : row)) === true;
  } catch {
    // quiet: the set is ticked and saved all the same, as before R-1175.
    return false;
  }
}
/** R-1175: the phone lets these sets go. `done`: the set is ticked in the app. False = they are still there. */
export function forgetQueuedTicks(list: (Pick<QueuedTick, 'workout' | 'exKey' | 'setKey' | 'at'> & { done: boolean })[]): boolean {
  try {
    return N()?.forgetQueuedTicks?.(JSON.stringify(list)) === true;
  } catch {
    // quiet: they stay with the phone; the app asks again after its next save.
    return false;
  }
}
```
`takeQueuedTicks` stays in the file (it belongs to the other team), nothing calls it, and with no native part behind it it gives an empty list.

**JS/restDone.ts:** `QueuedTick` gets a last field `/** R-1175: the open app put it there (restDoneRun.ts `keepFirst`): the phone started no rest for it. */ byApp?: true;`.

**JS/restDoneRun.ts.** Imports: `onWriteFailed`, `writeQueueIdle` from '@/db/writeQueue'; `flushDraft` from the store; `peekQueuedTicks`, `keepQueuedTick`, `forgetQueuedTicks` in place of `takeQueuedTicks`; `hintSignature`, types `DoneRequest`, `QueuedTick` from './restDone'; `tickValues` from './setTick'; `reportCaught` from '@/lib/reportCaught'. Inside `startRestDone`, before `applyQueued`:
```ts
/** R-1175: the sets that the phone still keeps and that are ticked in the app, one for each row, until they are saved. */
const handed = new Map<string, QueuedTick>();
/** The ones whose tick went wrong (an error): they stay with the phone, and the next look of the app tries again. */
const failed = new Map<string, QueuedTick>();
const rowOf = (q: QueuedTick | DoneRequest): string => `${q.workout}|${q.exKey}|${q.setKey}`;
const tickedNow = (q: QueuedTick): boolean => {
  const w = useActiveWorkout.getState();
  return w.startedAt === q.workout && w.exercises.find((e) => e.key === q.exKey)?.sets.find((s) => s.key === q.setKey)?.done === true;
};
const letGo = (list: QueuedTick[]): void => {
  if (list.length === 0) return;
  const gone = forgetQueuedTicks(list.map((q) => ({ workout: q.workout, exKey: q.exKey, setKey: q.setKey, at: q.at, done: tickedNow(q) })));
  // Not gone: it stays in `handed`, so this app never ticks it again, and the next save or change asks again.
  if (gone) for (const q of list) if (handed.get(rowOf(q)) === q) handed.delete(rowOf(q));
};
/** After a try to tick [q]: ticked = it waits for the save; the try went `wrong` = the phone keeps it for the next look; else it goes now. */
const noted = (q: QueuedTick, wrong: boolean): void => {
  const row = rowOf(q);
  failed.delete(row);
  if (tickedNow(q)) handed.set(row, q);
  else if (wrong) failed.set(row, q);
  else letGo([q]);
};
/** At each change of the workout. Unticked, deleted, or its workout is closed: the phone forgets the set now, before that change is saved. */
const followRows = (): void => {
  // The app could not tick it and they ticked it by hand: from now on it goes the way of the others.
  for (const [row, q] of failed) {
    if (!tickedNow(q)) continue;
    failed.delete(row);
    handed.set(row, q);
  }
  if (handed.size > 0) letGo([...handed.values()].filter((q) => !tickedNow(q)));
};
/** After the save: the phone lets the saved sets go, and its broadcast ends (`settleDone`). */
const settle = (): void => {
  const batch = [...handed.values()];
  let bad = false;
  const off = onWriteFailed(() => {
    bad = true;
  });
  // What an earlier failed save left is written now, so "the queue is idle" means "it is saved".
  if (batch.length > 0) void flushDraft();
  void writeQueueIdle().then(() => {
    off();
    settleDone();
    if (!bad) letGo(batch.filter((q) => handed.get(rowOf(q)) === q));
  });
};
/** This Done will be ticked: it stands in the phone's list before `takePendingDone` deletes it. Null = it will not, or it was not kept. */
const keepFirst = (req: DoneRequest, w: ActiveWorkoutState, now: number): QueuedTick | null => {
  const step = decideRestDone(req, w, rowFill, now);
  if (step.do !== 'tick') return null;
  const ex = w.exercises.find((e) => e.key === req.exKey);
  const s = ex?.sets.find((x) => x.key === req.setKey);
  if (!ex || !s) return null;
  const lt = ex.logType ?? 'weight_reps';
  // The numbers that this tick saves: a typed box counts, not only the grey hint.
  const out = tickValues(lt, { ...s, ...(step.log ? watchPatch(step.log, lt) : {}) }, step.fill);
  if (!out.ok) return null;
  const q: QueuedTick = {
    workout: req.workout, exKey: req.exKey, setKey: req.setKey, at: req.at, label: req.label,
    values: hintSignature({ weightKg: out.weightKg ?? 0, reps: out.reps ?? 0, durationSec: out.durationSec, distanceM: out.distanceM }),
    ...(req.log ? { log: req.log } : {}),
  };
  if (keepQueuedTick(q)) return q;
  // The storage is full. The phone's memory can have the set all the same, and an untick would not reach it there.
  letGo([q]);
  return null;
};
```
- `applyQueued`: the first lines (no live workout: return) stay. Then:
```ts
const again = peekPendingDone();
for (const q of peekQueuedTicks()) {
  const here = handed.get(rowOf(q));
  if (here) {
    // The same set a second time (a watch's late copy of the card): the first one counts.
    if (here.at !== q.at) letGo([q]);
    continue;
  }
  const w = useActiveWorkout.getState();
  let wrong = true;
  try {
    // Done again after "Not saved", while the app was opening: `handle` puts the new Done in its place and starts its rest.
    if (q.byApp && again && again.at > q.at && rowOf(again) === rowOf(q) && decideRestDone(again, w, rowFill, Date.now()).do === 'tick') continue;
    const step = decideQueuedTick(q, w);
    // ... the two branches of today ('tick' and 'open'), not changed ...
    wrong = false;
  } catch (e) {
    // One set that cannot be ticked never stops the other sets or the start of the app.
    reportCaught('watch set', e);
  }
  noted(q, wrong);
}
```
  `noted` comes after the tick, because the tick itself changes the store, and `followRows` would see the set not ticked yet.
- `handle`: first `const now = Date.now(); const first = peekPendingDone(); const waits = live ? null : first;`, then the block of `waits?.log` as it is, then:
```ts
const kept = first ? keepFirst(first, w, now) : null;
const req = takePendingDone();
if (!req) return;
let wrong = true;
try {
  act(req, w, now);
  wrong = false;
} finally {
  if (kept) noted(kept, wrong);
}
```
  `act(req, w, now)` is a new function right above it: the rest of the old `handle`, from `const step = decideRestDone(...)` to the end, not changed, only with `now` in place of `Date.now()`.
- `run`: between `try` and `finally` comes `catch (e) { reportCaught('watch set', e); }`, so a set that goes wrong never stops `startWorkoutPresence`. The `finally` calls `settle();` in place of its line of today. `offStore`: first line `followRows();`.
- `letOldGo` does not change. The head comment gets: "R-1175: a set stays in the phone's list until the workout with its tick is saved."

**What happens, moment by moment**
| Moment | Result |
|---|---|
| App open, a Done comes | In the list, then taken, then ticked, saved, let go. Three small writes in place of one |
| The app ends before the tick or before its save | The set is in the list. The next start ticks it, with its numbers, its effort and the time of Done. No rest starts and no record note comes, as for each set of the closed app |
| It ends between "in the list" and "taken" | Both are there. The list ticks it; the other one is "already" and says nothing |
| It ends after the save, before the phone lets go | "Already": nothing changes, then it goes |
| Two starts quickly after each other | The second one finds the same list. One set |
| The save fails (storage full) | Nothing is let go; the store saves again by itself, and the next look of the app lets it go |
| They untick, delete the set, finish or throw away the workout | The phone forgets the set at that moment, before the change itself is saved. A later start cannot tick it again. When they tick it on the watch again, it counts |
| The watch says "Not saved" after an end of the app, and they tap Done again with the phone app closed | The new Done takes the place of the app's entry in one write (`withoutApps`). It is a first Done for the phone, as today: its numbers, its rest, the next set |
| The same while the phone app is just opening | The app leaves the old entry, `keepFirst` puts the new Done in its place (one entry for each row), and it is ticked with its rest |
| The closed phone took the first Done itself, and they tap again | As today: other numbers within 45 seconds correct it, else nothing happens. No second rest |
| One set cannot be ticked (an error in the app) | One line in the log; the set stays in the list; the others are saved and the app starts. Each later look tries again. It leaves the list when they tick it by hand (after that save), when they delete the set, or at the next look with another workout open: `decideQueuedTick` says "stale" before anything that can go wrong. An open workout has no limit in hours today, so the list needs none: the set still belongs to it |
| The storage is full, so the phone did not keep a Done | It goes out of the phone's memory at once. The app ticks it, as today |
| The same set stands two times in the list with another time | The first one counts, the other one goes in the same run |
| The next Done comes while the first is not saved yet | The one waiting place is free (as today), so both are kept |
| Closed by the system, sets logged on the watch | As today: all in the list, in order |
| A set of an older workout | `decideQueuedTick` gives "stale": let go at once, never saved |
| No live workout, an edit or a past workout open | The list waits, as today |
| No watch, or the phone's own card | A Done of the card goes the same way |
| Old watch app, flight mode on the phone or the watch | The message of the watch does not change. Nothing here needs a network |
| App update with sets in the list | The form of an entry does not change |

## 3. The heart line redraws only for a new number
**WEAR/WatchLayout.kt**, in `HeartHold`:
```kotlin
/**
 * R-1175: does the screen change with [next], which came at [nowMs]? Another number, a 0 after a number (grey) or a good
 * reading after it, or a number again after "Reading…". The same number again draws nothing. PURE.
 */
fun draws(next: HeartHold, nowMs: Long): Boolean =
  RestText.bpm(bpm) != RestText.bpm(next.bpm) || zero != next.zero || (ageMs(nowMs) ?: 0L) > WatchCopy.HEART_HOLD_MS
```
**WEAR/MainActivity.kt:**
- Beside `heartHold`: `/** R-1175: the newest reading, with its time. [heartHold] is what the screen was drawn with; it changes only when the number does ([HeartHold.draws]). */ private var heartNow = HeartHold()`.
- The reader: `val t = SystemClock.elapsedRealtime(); val next = heartNow.reading(it, t); val draw = heartNow.draws(next, t); heartNow = next; if (draw) heartHold = next`, then the line of `hrStatus` as it is.
- `private fun forgetHeart() { heartNow = HeartHold(); heartHold = heartNow }`, called at the two places that write `heartHold = HeartHold()` (:349 and :962).
- `bpmAgeMs` (:583) reads `heartNow.ageMs(...)`.
- The effect of `heldAt` (:407 to :412) becomes:
```kotlin
LaunchedEffect(heartHold) {
  // The newest reading says when the hold ends: each reading of the same number moves it on, with no redraw.
  while (true) {
    delay(heartNow.wakeInMs(SystemClock.elapsedRealtime()) ?: break)
    if (heartNow.wakeInMs(SystemClock.elapsedRealtime()) == null) heartWake = SystemClock.elapsedRealtime()
  }
}
```
Not touched: the countdown, the count-up, the dim countdown, the buzz, the check for the phone every 3 seconds (it draws nothing, and the watch is awake then), and all that is left of R-824.

## 4. A question waits 3 seconds at a second opening
**WEAR/WatchAsks.kt:** `fun wait(sinceLink: Long?, again: Boolean = false): Long = maxOf(if (again) StepsRule.ASK_AFTER_MS else 0L, if (sinceLink == null) 0L else StepsRule.ASK_AFTER_LINK_MS - sinceLink)`; the comment gets "[again]: MettleUp was opened again on a screen that was kept: 3 seconds, as for the question about steps, because a new workout can still be on its way."
**WEAR/MainActivity.kt:** two fields beside `frontAt`: `/** R-1175: [onStart] ran before on this screen. */ private var opened = false` and `/** R-1175: opened a second time on a kept screen, and not back from the watch's own Allow box or from its settings for a question. */ private var again = false`. In `onStart`, right after `super.onStart()`:
```kotlin
// Here [boxOpen] still says that the watch's own box stood over MettleUp: its answer and [onResume] come after this.
again = WatchAsks.reopened(opened, boxOpen, WatchAsks.sentKey(prefs())) // opened && !boxOpen && sentKey == null
opened = true
```
In the effect of `askNow` (:384) the line `delay(...)` becomes:
```kotlin
val wait = WatchAsks.wait(if (linkAt > 0L) SystemClock.elapsedRealtime() - linkAt else null, again)
Log.i("ForgeWear", "questions wait $wait ms") // the checks K-ask-wait and K-ask-allow read it
delay(wait)
```
So question 2 comes at once after "Allow" or "Don't allow" in the watch's box. A first opening asks at once, as today. The question about steps waits 3 seconds already.

**Source of truth:** the phone app's saved workout for the sets; the list on the phone only until that save. **Android and iPhone:** the list exists only on Android; on an iPhone `peekQueuedTicks` is empty and `keepQueuedTick` is false, so all goes as today.

**Known limits:** (1) A set that is ticked again at the next start starts no rest. (2) When a corrected number comes in the same thousandths of a second in which the app takes the first one, and the app then also ends before its save, the first number is saved. (3) A workout message that needs more than 3 seconds to reach the watch can still find a question on the screen; the set then takes its place, as today. (4) How much battery part 3 saves is not measured. (5) While the storage is full nothing can be saved. When the app then ends, the last saved state counts: a number that they typed or corrected in that time comes back as it was before, and an untick is lost too (as today: the phone cannot write it down). (6) A second Done after "Not saved" counts with its own effort; the effort of the first one is not taken over (today it is lost too).

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member with a watch, new phone app | A set from the watch is there after the phone app ended in the wrong moment | Nothing to do |
| Member with an old watch app | The same: this part is on the phone | The same as today |
| Member with the new watch app | The same heart line; at a second opening a question comes after 3 seconds | Answer it as today |
| Member without a watch, iPhone member, gym, HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Done on the watch, the phone app ends before its save | His phone | The set ticked, at the next start | The list on the phone | With the read-back, 2 seconds |
| Member unticks a set on the phone | His watch | That set again, as today | The item of today | 2 seconds |
| Member starts a workout on the phone while MettleUp opens on the watch | His watch | The set, no question before it | The item of today | 2 seconds |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `enqueue`, `fixLog`, `kept` in the native part | "Not saved" on the watch and the second Done; the correction and the changed numbers of "Complete set" in the watch's rest notification (R-1172) | still works: a second Done for a set that waits already ("Not saved"; corrected within 45 seconds; "Complete set") | OfflinePlanTest, offlineTick.test.ts, numbersCarry.test.ts, phone part uf510 |
| `applyQueued`, OfflineTick "ticks" and "taken" | Sets logged with the phone app closed; a late second Done; a corrected set | still works: sets logged with the phone app closed (a corrected set; a late second Done) | offlineTick.test.ts, OfflinePlanTest, phone part uf510 |
| `handle`, `run`, `offStore` in restDoneRun.ts | A Done with the app open, the late set (K1 to K10), a new workout after an old set (X7), "Add reps first" | still works: a Done with the phone app open (the late set; a new workout after an old set; "Add reps first") | restDone.test.ts and firstSetPath.test.ts (run again) |
| HeartHold, MainActivity | "Reading…" after 10 seconds, the grey number, the dim screen | still works: the heart line ("Reading…" after 10 seconds; the grey number; the dim screen) | WatchLayoutTest (the cases of `heartLine`), check D-dim-heart |
| The effects of MainActivity.kt | Countdown, "Rest over", buzz, dim countdown | still works: the rest screen and its buzz (countdown; "Rest over"; dim countdown) | RestTickTest, checks T-draws, R-tick, R-end, D-rest-end |
| WatchAsks.wait | The first questions on a new watch; the phone's link | still works: the questions on a new watch (the first questions; the phone's link) | WatchAsksTest, checks K-ask-first, K-ask-middle, K-ask-reopen, K-ask-allow, K-ask-link, K-steps-link |

## Test cases
- **T1 (S1, S2, S3), red on the old code:** `restDone.test.ts`, a new block "R-1175: a set stays with the phone until it is saved". The stand-in phone has one text `list` behind `takeQueuedTicks` (gives and clears, as the old phone), `peekQueuedTicks`, `keepQueuedTick` (adds `byApp`, one entry for each row) and `forgetQueuedTicks` (same row and `at`), so the same tests run on the old and the new code. `setMeta` of the mock of '@/db' becomes a `vi.fn` that can reject. "The app ends": `stop()` first, then the store back to the draft (`hydrated: false`, set 2 not ticked), then `start()` and `hydrated: true`, all with no `await` in between. Cases: two sets in the list; one Done with the app open; one late Done of 20 minutes. Each time: after the first start the list still has the set, and after the second start each set is ticked once, with its numbers, effort and time.
- **T2 (S4, S5), with the code:** the same block. After `await vi.advanceTimersByTimeAsync(0)` the list is empty. A save that fails: the list keeps the set; the next `frontListener('active')` lets it go. Unticked before the save: the list is empty at once, `done` false, and a new start with the draft of either moment ticks nothing. Deleted, finished, thrown away: empty at once. `forgetQueuedTicks` gives false: not ticked again in this app. The row of another workout, an open row, a missing weight: let go in the same run, `done` false. A second Done for another set before the save: both in the list. A Done whose hint changed, one of 3 hours and 1 ms, and the one of an older workout never come into the list. A box with a typed 85 over the hint 80: the entry has "85|8||", and a start with the draft from before the typing ticks 85.
  - **Storage full:** the stand-in puts the set in `list` and gives false. After the Done `list` is empty; after an untick the next look ticks nothing.
  - **Done again (S7):** `list` has the app's entry (60 x 8, `byApp`), and the waiting place has a newer Done of the same row (62.5 x 8). After the read-back the set has 62.5 x 8, `afterTick` ran once, and after the save the list is empty. Negative: the same without `byApp` gives 60 x 8 and no `afterTick`, as today.
  - **One bad set (S8):** three sets wait, and `setBeforeActivity` of the store throws for the time of the first one. `startRestDone` returns, sets 2 and 3 are ticked, and after the save only set 1 is in the list. Then each on its own: the check no longer throws and the next look ticks it; ticked by hand, then unticked: the list is empty and a new start ticks nothing; another workout: let go. The same for a Done with the app open: `run` does not throw, and the set stays in the list.
  - **The older test in `offlineTick.test.ts` with the same row two times** ("saves each tick once, in order"): the first time counts, and the list is empty after the save.
  - **The form for the phone,** in `firstSetPath.test.ts`, which runs the real restCard.ts: a Done with no effort reaches the native `keepQueuedTick` with no field `rpe` in `log`, and `peekQueuedTicks` gives the same set back with `byApp`.
- **T3 (S1, S5), with the code:** `OfflinePlanTest.kt`: `aKeptDoneStandsOnceAtTheEnd` (marked `byApp`), `aFullListKeepsNoMore`, `forgetTakesOnlyTheGivenOnes` (another `at` stays), `anUntickedSetMayBeLoggedAgain` (not in the second list), `anEntryWithNoRowGoes` (nor one with no workout). For S7: `aNewDoneTakesThePlaceOfTheAppsOwn` (`withoutApps` takes out only the entry with `byApp` of that row; another set and an entry of the closed phone stay) and `anEmptyEffortIsNoEffort` (`fixLog` and `corrected` with `"rpe":null` in the first Done: no error, the new numbers). `offlineTick.test.ts`, text checks in place of the two that name `remove("ticks").putString("taken"` and `Function("takeQueuedTicks")`: `enqueue` begins with `OfflinePlan.withoutApps(waiting(p), s)`; the module calls `OfflineTick.peek`, `keep` and `forget`; `peek` writes nothing; `keep` and `forget` end with `.commit()`; no `fun take(` in OfflineTick.kt; `keepFirst(` stands before `const req = takePendingDone()` in `handle`; `letOldGo` names no `keep`.
- **T4 (H1):** new `WEARTEST/HeartRedrawTest.kt`: 60 readings of 140 in a minute: 1 draw; 140.2 after 140: none; 141: one; 0: one, and a second 0: none; 140 after the 0: one; 140 after 11 seconds with nothing: one. `watchContract.test.ts`, red on the old code: in MainActivity.kt `heartHold = next` stands only behind `if (draw)`, and `HeartHold()` is written to the screen only in `forgetHeart`.
- **T5 (Q1):** `WatchAsksTest.aSecondOpeningWaitsThreeSeconds`: `wait(null, true)` 3000, `wait(4_000, true)` 11000, `wait(3_600_000, true)` 3000, and without `again` the numbers of today. `watchContract.test.ts`, red on the old code: `onStart` sets `again` from `opened`, `boxOpen` and `sentKey` before it sets `frontAt`, and the effect of `askNow` hands on `again`. On the watch (`scripts/ci/watch_feel.sh`), two new checks that read the app's line "questions wait N ms", so no look has to come at the right moment:
```bash
e_waited() { # how long the questions wait at this opening, in the app's own words after the newest mark; "" = no line
  d_log | grep -oE 'questions wait [0-9]+ ms' | tail -1 | grep -oE '[0-9]+'
}
e_ask_allow() { # K-ask-allow: "Allow" in the watch's own box, then question 2 with no 3 seconds of waiting (R-1175)
  local i n
  if [ "$E_GOT" != "hr" ]; then result K-ask-allow INFO "not decided: question 1 was not on screen after the workout"; return; fi
  for i in 1 2 3; do tapw e-allow '^allow$' || true; d_wait 8 e_box && break; done
  if ! e_box; then result K-ask-allow INFO "not decided: the watch's own box was not seen"; return; fi
  d_mark
  for i in 1 2 3 4; do e_box || break; tapw e-allow-box '^(allow|while using (the )?app|allow all the time)$' || true; sleep 1; done
  if e_box; then result K-ask-allow INFO "not decided: the box of $E_BOX did not close after Allow"; return; fi
  e_until 20 e-allow-next alerts alarms || true
  e_pic e-allow-next
  n="$(e_waited)" || true
  case "$E_IS" in
    alerts|alarms)
      if [ "${n:-0}" -ge 3000 ]; then result K-ask-allow FAIL "after Allow question 2 waited $n ms, with an empty waiting page in between"
      else result K-ask-allow PASS "Allow in the box of $E_BOX, then question 2 with no wait (${n:-no new opening})"; fi ;;
    *) result K-ask-allow INFO "not decided: question 2 was not read after Allow ($E_IS)" ;;
  esac
}
```
  In the list of calls `e_ask_dialog` becomes `E_GOT=""; e_ask_dialog; e_ask_allow` (question 1 stands there again at its end, so no new install). In `e_ask_reopen` (`local` gets `n t e bad=0`), right after `e_pic e-question-2-reopen`:
```bash
  n="$(e_waited)" || true
  D_COPY="$(d_log)"; t="$(d_ms 'diag .* resume ')"; e="$(d_ms "look-$D_LOOK-end-")"
  case "$E_IS" in hr|alerts|alarms) if [ "$t" != "0" ] && [ "$e" != "0" ] && [ $((e - t)) -lt 2000 ]; then bad=1; fi ;; esac
  if [ "$bad" = "1" ]; then result K-ask-wait FAIL "opened again, and a question was there after $((e - t)) ms (it waits 3 seconds for a workout)"
  elif [ -z "$n" ]; then result K-ask-wait INFO "not decided: the app did not say how long the questions wait"
  elif [ "$n" -lt 3000 ]; then result K-ask-wait FAIL "opened again, and the questions wait only $n ms (want 3000)"
  else result K-ask-wait PASS "opened again: the questions waited $n ms, none was read in the first 2 seconds"; fi
```
- **T6 (S1, S3), the real app:** phone part uf510, new `uf510_quick_starts` right before the first `uf510_flow_b` (R-1172 has a second flow after it), called as `uf510_quick_starts || true`. Two kinds of round, each opened with `monkey` as in `uf510_open_app`, and each one writes one line to `uf510-steps.txt`:
```bash
uf510_quick_starts() {  # R-1175 (T6): the app is ended before it has read the waiting sets, and again right after it has saved them
  local kind i pid line early="NOT PROVEN" late="NOT PROVEN"
  for kind in early early late; do
    [ "$kind" = early ] && [ "$early" = "PROVEN" ] && continue
    adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1 || true
    pid=""; line=""
    for i in $(seq 1 180); do
      [ -n "$pid" ] || pid=$(adb shell pidof "$PKG" | tr -d '\r')
      [ -n "$pid" ] && [ "$kind" = early ] && break
      [ -n "$pid" ] && line=$(adb logcat -d --pid="${pid%% *}" -s ForgeRest 2>/dev/null | grep -oE "waiting sets: [0-9]+ saved by the app, [0-9]+ left" | tail -1)
      [ -n "$line" ] && break
      sleep 0.5
    done
    adb shell am force-stop "$PKG" >/dev/null 2>&1 || true
    sleep 1
    [ -z "$pid" ] || line=$(adb logcat -d --pid="${pid%% *}" -s ForgeRest 2>/dev/null | grep -oE "waiting sets: [0-9]+ saved by the app, [0-9]+ left" | tail -1)
    if [ -n "$pid" ] && [ "$kind" = early ] && [ -z "$line" ]; then early="PROVEN"; fi
    if [ "$kind" = late ] && [ -n "$line" ]; then late="PROVEN"; fi
    echo "[uf510 quick start $kind] ended; the app's line before it: ${line:-none}" >> "$OUT/uf510-steps.txt"
  done
  echo "[uf510 quick starts] ended before the read: $early; ended right after the save: $late" >> "$OUT/uf510-steps.txt"
  sleep 2
}
```
  Then the flow of today checks the 4 sets, each once, with their numbers: only this can make the part red. A round that did not hit its moment says "NOT PROVEN" and is no fault. **Not proven on a phone:** an end in the short moment between the read and the save. Nothing outside the app can hit it for sure; the cases of T1 carry it. So T6 is no red proof for the old app.
- **T7 (S2, S7), the real app:** `uf510_ended_app`, the last steps of phone part uf510. `watch_done.py cut` sends a Done with the app open and ends the app as soon as the phone's list holds that set. It says PROVEN when the list still held the set after the app was gone, and NOT PROVEN when the app was faster. Flow `uat-rel-f510-d.yaml` then reads sets 6 and 7, each one time with their numbers, and only a lost, double or wrong set makes the part red for the app.

**User states.** App open, closed by the system, ended during the save, second start: S1 to S3, S6. "Not saved" and Done again: S7. Save fails: S4. A set that cannot be ticked: S8. Unticked, finished, thrown away: S5. Older workout, edit, past workout: S6, still works. No watch, older watch app, flight mode: the table in 2. Paused workout: as today. Locked, signed out, no gym: does not apply, the watch names no set there.

**Cloud time:** 2 runs of ci.yml (red tests, then all), 1 of wear-build.yml, 1 of the phone part uf510 alone. **Unproven in the cloud:** the real Bluetooth way; the battery; an end of the real app exactly between the read and the save (T6). **The owner's 1-minute check after the release:** close MettleUp on the phone, log 2 sets on the watch, open MettleUp on the phone and swipe it away at once, open it again: both sets are there, once.
