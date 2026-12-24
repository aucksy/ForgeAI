# Design: watch-numbers-carry
Short names: JS = `apps/mobile/src/tracker/services`, REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = the same path under `src/test`, WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, TEST = `apps/mobile/test/tracker`. Code read at commit e36e17283.

## 1. The causes, in the code
- **Old weight:** `livePlan` (JS/livePlan.ts) ticks a copy of the workout with the planned numbers. `OfflinePlan.withNumbersAbove` returns null as soon as the next row has a number (`!entry.isNull("w")`), so `nextRow` hands on the planned row with its `values`.
- **Second drop set:** `fromAbove` (livePlan.ts) returns null for each row with `setType === 'drop'`.
- **Older message:** `WearSync.flush` calls `outbox.takeDue()` and, later, `WearLink.next(app)` for each item. Thread A takes X1, thread B offers and takes X2 and gets number 5, A gives X1 number 6.
- **Lost set:** `OfflineTick.take` removes "ticks" with `commit()` before `applyQueued` (JS/restDoneRun.ts) has ticked anything. `RestCard.takePending` does the same for the one waiting set.
- **Ended rest:** `WatchState.skipRest` stores nothing about the rest that ended; `RestText.sameEnd` knows only a rest that ran out.

## 2. The rule for the next set
**The choice.** The app asks its own rule (`fillForSet`) a few "what if" questions for each row while it makes the plan, and writes the answers in the plan. The native part has one short rule and no knowledge of pyramids, back-offs, plans or Targets.

| Not chosen | Why |
|---|---|
| Copy `fillForSet` to Kotlin | About 300 lines that change often |
| A ready answer for each possible weight and reps | Two changed sets give too many combinations, and each post of the card would cost about 600 calls of the rule |
| Wake the app's JavaScript for each set | Seconds, and Android can refuse it (header of OfflineTick.kt) |
| Weight only, reps as planned | After 60 x 10 on a 62.5 x 6 day it would show 60 x 6 |

**JS/livePlan.ts**
```ts
/** R-1172: what a row with numbers does when the set above was done with other numbers. The answers of the app's own rule. */
export interface PlanCarry {
  /** The numbers that the plan ticked for the set above, as its boxes show them (null = no box, or empty). */
  w: number | null;
  r: number | null;
  /** The reps this row asks for at another weight; null = the reps of the set above. */
  goal: number | null;
  /** At the weight of this row's own previous set: its goal there, and never fewer than `least`; null = no previous set. */
  own: { w: number | null; goal: number; least: number } | null;
  /** So many reps a row may ask for above what was just done, up to its plan (R-576): 2, or 0. */
  extra: number;
}
/** PlanFrom gets one more field. */  carry?: PlanCarry;
/** The app's rule for the questions: the row's hint without extra reps, and how many extra reps a row may get. */
export interface CarryRule { fill: RowFill; extra: (ex: DraftExercise) => number }
```
`livePlan` gets a last parameter `carry: CarryRule | null = null`. Without it the plan is the one of today, so no old test changes. `shown = new Map<string, { w: number | null; r: number | null }>()` before the loop gets the `w` and `r` of `base.watch?.entry` for each step with a row (open or not), just after its `steps.push`. A known row is pushed with `...(from ? { from } : {})`, where `from = carry ? carryFrom(ex, s, shown, carry, units) : null` is worked out before the row is ticked in the copy.
```ts
/** The set above whose numbers a row takes: for a working set the nearest working set, for a drop set only a drop set right above it. PURE. */
function aboveOf(ex: DraftExercise, s: DraftSet): DraftSet | null {
  if (s.isWarmup || s.weightKg != null || s.reps != null) return null;
  for (let k = ex.sets.findIndex((x) => x.key === s.key) - 1; k >= 0; k -= 1) {
    const a = ex.sets[k];
    if (a.isWarmup) continue;
    if (s.setType === 'drop') return a.setType === 'drop' ? a : null;
    if (a.setType !== 'drop') return a;
  }
  return null;
}
const MANY = 999; // more reps than any goal
const ODD_KG = 0.123; // a weight that no set has
function carryFrom(ex: DraftExercise, s: DraftSet, shown: ReadonlyMap<string, { w: number | null; r: number | null }>, rule: CarryRule, units: UnitSystem): PlanFrom | null {
  const lt = ex.logType ?? 'weight_reps';
  const a = hasReps(lt) ? aboveOf(ex, s) : null;
  const was = a ? shown.get(a.key) : undefined;
  if (!a || !was) return null; // ticked before this plan: the row shows its numbers already
  const box = hasWeight(lt);
  const at = (weightKg: number, reps: number) =>
    rule.fill({ ...ex, sets: ex.sets.map((x) => (x.key === a.key ? { ...x, weightKg, reps } : x)) }, s.key);
  const odd = box ? (a.weightKg ?? 0) + ODD_KG : 0;
  const other = at(odd, MANY);
  if (!other || Math.abs(other.weightKg - odd) > 1e-6) return null; // a weight of its own
  const prev = prevForSet(ex, s.key);
  const prevKg = box ? (prev?.weightKg ?? 0) : 0;
  const high = prev && prev.reps > 0 ? at(prevKg, MANY) : null;
  const low = high ? at(prevKg, 1) : null;
  return {
    setKey: a.key,
    ...setWordsForm(lt, units, ex.loadMode ?? 'one'),
    carry: {
      ...was,
      goal: other.reps >= MANY ? null : Math.round(other.reps),
      own: high && low ? { w: box ? boxWeight(prevKg, units) : null, goal: Math.round(high.reps), least: Math.round(low.reps) } : null,
      extra: rule.extra(ex),
    },
  };
}
```
`fromAbove(ex, s, openKeys)` becomes: `const a = aboveOf(ex, s); return a && openKeys.has(a.key) ? a.key : null;` (this repairs the second drop set). `boxWeight(kg, units)` is new in JS/liveCard.ts, `Math.round(kgToShown(kg, units) * dp) / dp` with the `dp` of `watchEntry`, and `watchEntry` uses it.

**JS/restDoneRun.ts**
```ts
/** R-1172: the app's own rule for the plan's `carry`: the hint without the extra reps, and how many a row may get. */
export const rowCarry: CarryRule = {
  fill: (ex, key) => { const f = rowTarget(ex); return fillForSet(ex, key, f ? { ...f, beat: undefined } : null); },
  extra: (ex) => (rowTarget(ex)?.beat ? MAX_EXTRA_REPS : 0),
};
```
`rowTarget(ex)` = the two lines that `rowFill` has today for the Target; `rowFill` uses it too. `MAX_EXTRA_REPS` comes from `../engine/progression`. JS/workoutPresence.ts line 191 passes `rowCarry` as the last argument. Cost: at most 3 short calls for each row, only when the card is posted.

**REST/OfflinePlan.kt**
```kotlin
/** The numbers of a row after a set above that was done with other numbers than planned. */
class Numbers(val w: Double?, val r: Long)
private fun num(o: JSONObject, k: String): Double? = if (o.isNull(k)) null else o.optDouble(k).takeIf { !it.isNaN() }
private fun same(a: Double?, b: Double?): Boolean = if (a == null || b == null) a == b else Math.abs(a - b) < 0.005
/**
 * R-1172: the row planned as [planW] x [planR], after the set above was logged as [w] x [r]; [c] = the app's answers (livePlan.ts PlanCarry).
 * Null = the row stays as planned. Never more than planned when that set had fewer reps. The same cases run through the app's rule
 * (test/fixtures/numbers-carry.json). PURE.
 */
fun carried(c: JSONObject, planW: Double?, planR: Long, w: Double?, r: Long): Numbers? {
  val before = num(c, "w")
  val used = w ?: before
  val asPlanned = same(used, before)
  if (asPlanned && r == c.optLong("r", -1L)) return null
  val own = c.optJSONObject("own")?.takeIf { same(num(it, "w"), used) }
  val goal = if (own != null) own.getLong("goal") else if (c.isNull("goal")) r else c.getLong("goal")
  var reps = minOf(goal, r)
  if (own != null) reps = maxOf(reps, own.getLong("least"))
  if (reps < planR) reps = minOf(planR, reps + c.optLong("extra", 0L))
  if (asPlanned && r < c.optLong("r", 0L)) reps = minOf(reps, planR)
  return if (same(used, planW) && reps == planR) null else Numbers(used, reps)
}
```
In `withNumbersAbove`: `carry = from.optJSONObject("carry")`. The line `if (!entry.isNull("w") || !entry.isNull("r")) return null` counts only when `carry` is null. With `carry`, after the check of the units: `val n = carried(carry, num(entry, "w"), entry.optLong("r", 0L), num(log, "w"), log.optLong("r", 0L)) ?: return null`, and the numbers that go into `entry` and `words` are a JSONObject with `w` (JSON null when `n.w` is null), `r` and the `unit` of `log`. Nothing else in it changes.

`Next` gets `val open: Boolean` and `val values: String?`. In `nextRow`: `open = n.optBoolean("open", false) || copied != null`, `values = if (open) null else str(n, "values")`. **REST/OfflineTick.kt** `run`: the lines `nextOpen` and `nextValues` go; `target` is made after `next` with `next.open` and `next.values`. So the rest item for the watch has no Done of its own (`WearSync.restDone` gives "" for an open row), and no button can save the planned numbers.

**The cases** (`test/fixtures/numbers-carry.json`; both sides run the same lines). Plan A = Target 60 kg x 8, 8, 8, previous workout 60 x 7, 7, 7, top of the range 12. Plan B = Target 62.5 x 6, 6, 6, previous 60 x 10, 10, 10, top 12. Worked out with a script that copies the rule, not yet with the real code.

| Case | Done in set 1 | Closed | Open app | Same? |
|---|---|---|---|---|
| C1 A | 62.5 x 8 | 62.5 x 8 | 62.5 x 8 | yes |
| C2 A | 57.5 x 8 | 57.5 x 8 | 57.5 x 9 | one rep lower: the extra reps |
| C3 A | 62.5 x 6 | 62.5 x 8 | 62.5 x 8 | yes |
| C4 A | 60 x 6 (or 7) | 60 x 8 | 60 x 9 | one rep lower: the extra reps |
| C5 A | 60 x 10 | 60 x 8 | 60 x 8 | yes |
| C6 A | 40 x 12 | 40 x 8 | 40 x 12 | no: a much lighter weight keeps the goal |
| C7 B | 60 x 10 | 60 x 10 | 60 x 10 | yes |
| C8 B | 60 x 8 | 60 x 10 | 60 x 11 | one rep lower: the extra reps |
| C9 B | 62.5 x 4 | 62.5 x 6 | 62.5 x 6 | yes |
| C10 | no Target, previous 60 x 8, 8, 8: 57.5 x 10 | 57.5 x 10 | 57.5 x 10 | yes |
| C11 | the same: 60 x 10 | 60 x 9 | 60 x 9 | yes |
| C12 | bodyweight, no Target, previous 65, 40: 66 | 41 | 41 | yes |
| C13 | the same: 50 | 40 | 31 | no: the app scales the whole workout |
| C14 | set 1 62.5 x 8, set 2 60 x 8 (plan A) | 60 x 8 | 60 x 8 or 9 | weight yes |
| C15 | extra set past the previous workout, no Target: 65 x 5 planned, 62.5 x 5 | 62.5 x 5 | 62.5 x 5 | yes |

Each line of the file has `about`, `input` (exercise, Target or null, units), `done` (the sets with their numbers in the unit of the watch), `closed` (`w`, `r`, `text`), `open` (`w`, `r`) and, where the two differ, `simpler` (the reason in one sentence).

**What happens to each kind of set**

| Kind | Phone app closed | Against the open app |
|---|---|---|
| New exercise (empty rows) | As `watch-first-sets`: a copy of the set above | As there |
| Pyramid | A set done as planned changes nothing. 77.5 in place of 75: the next set shows 77.5 with the goal of that weight | The same; only "77.5, then 80 as planned" gives 85 closed and 77.5 open. Closed is the better answer |
| Planned steps, back-off, heavy top set | Own weight stays: the app's rule gives no pointer | The same |
| First drop set | Own previous drop, or empty | The same |
| Second drop set | Own previous drop, or the drop set right above | The same; drop, normal set, drop stays empty |
| Warm-up | Never changes, and gives nothing on | The same |
| Superset | From the same exercise, also with the partner in between | The same |
| Bodyweight, added weight, assisted | Reps only; or the added weight or the assistance used | The same rule |
| lb | Compared and shown in lb (135 stays 135) | The same |
| Two dumbbells, one side | The number as shown for each; the words keep "each" | The same |
| Timed or distance | Has no boxes on the watch, so nothing changes | The same |
| Weight changed for one set only | The set after that one follows the nearest set above | The same |
| A number typed on the phone for this set | Stays as it is | Only reps typed: the open app moves the weight. Rare |

## 3. A set stays with the phone until it is saved
**REST/OfflineTick.kt**, in place of `take`:
- `@Synchronized fun peek(ctx): String?` = the text of "ticks"; it changes nothing.
- `@Synchronized fun forget(ctx, given: String)`: `given` = a JSON array of `{workout, exKey, setKey, at, done}`. The pure part is `OfflinePlan.forget(queue: JSONArray, given: JSONArray): Pair<JSONArray, List<String>>`: the queue without the entries with the same row and the same `at`, and the keys (`keyOf`) of the given ones with `done` true. Both the queue and `taken` (the last `MAX_TAKEN`) are written in one `commit()`. A set that they unticked in between has `done` false: it is not in `taken`, so the watch can log it again.
- `@Synchronized fun hold(ctx, d: RestCard.PendingDone)`: when `!d.open` and it has a `log` or `values`, and the row does not wait already, an entry like `queueEntry` with `d.at` goes to the end of "ticks". So the one waiting set is safe in the same list.

**REST/ForgeRestModule.kt:** `peekQueuedTicks()` and `forgetQueuedTicks(json)` in place of `takeQueuedTicks()`. `takePendingDone`, after `captureDoneIntent` as today: first `RestCard.peekPending(c)?.let { OfflineTick.hold(c, it) }`, then `RestCard.takePending(c)`. The two calls stand side by side and never one in the other: `OfflineTick.run` holds its lock and then takes the lock of `RestCard`, so the other order would freeze the app.

**JS/restCard.ts:** `peekQueuedTicks(): QueuedTick[]` and `forgetQueuedTicks(given)`, in the same `try` form as `takeQueuedTicks`, which goes.

**JS/restDoneRun.ts**, inside `startRestDone`:
```ts
/** R-1172: the sets that the app has read and the phone still keeps, by row and time. */
const handed = new Map<string, { workout: number; exKey: string; setKey: string; at: number }>();
const settle = async (): Promise<void> => {
  let failed = false;
  const off = onWriteFailed(() => { failed = true; });
  const batch = [...handed];
  void flushDraft(); // also a change that an earlier failed save left
  await writeQueueIdle();
  off();
  settleDone();
  if (failed || batch.length === 0) return; // the phone keeps them; the next look tries again
  forgetQueuedTicks(batch.map(([, q]) => ({ ...q, done: ticked(q) })));
  for (const [k] of batch) handed.delete(k);
};
```
`ticked(q)` = the set is `done` in the store now and `startedAt` is `q.workout`. `applyQueued` reads `peekQueuedTicks()`, skips an entry that is in `handed` (so an unticked set is not ticked again), puts it in and then does what it does today. `handle` puts `req` in `handed` right after `takePendingDone()`. The `finally` of `run` calls `void settle()` in place of its last line; two runs at once are harmless, because a set is forgotten only by row and time.

| Moment | What happens |
|---|---|
| The app ends before the save | Nothing is forgotten; the next start ticks them again from the saved draft. A set that was saved is "already" |
| They untick a set before the forget, then the app ends too | The next start ticks it again. Some milliseconds; accepted |
| A set comes between the read and the forget | With the app running it goes to the app. One from just before stays: another row or time |
| A late second Done | Waits already, or stands in `taken`: no second set or rest |
| Old native part with new JavaScript | Not possible: one app |

## 4. One step for a message
**REST/WearWire.kt**, class `WearOutbox`: 
```kotlin
private val sendLock = Any()
/** R-1172: taking an item, its number and its put are one step, so newer content has the higher number. [send] only starts a put. */
fun sendDue(send: (Item) -> Unit) = synchronized(sendLock) { for (item in takeDue()) send(item) }
```
`WearSync.flush`: `for (item in outbox.takeDue()) { ... }` becomes `outbox.sendDue { item -> ... }`, with the same body. **No deadlock:** in the lock the code takes only the short locks of `WearOutbox` and `WearLink`, and these never call out. The listeners of the put run later on the main thread and take the lock of `WearOutbox`, never `sendLock`. A caller can hold the lock of `OfflineTick`, `RestCard` or `WorkoutCard`; nothing in the lock asks for one of these. `putDataItem` only starts the put; the lock is held for one small file write.

## 5. An ended rest stays ended
**WEAR/WatchState.kt:** `skipRest` keeps the start: `val cur = read(ctx).rest ?: return`, and `prefs(ctx).edit().putLong("skipStart", cur.startedAt).commit()` before `saveRest(ctx, null)`. In `onRest`, first inside `if (endsAt > 0L)`: when `startedAt > 0L && startedAt == p.getLong("skipStart", 0L)`, the log line "rest item for a rest that they ended here: ignored" and `return`. A new rest has another start, so nothing needs to be cleared.

**Source of truth:** the phone app's storage for a set; the native list only until it is saved. The plan is made new at each post of the live card. No polling is added. **iPhone:** `livePlan` with `carry` is made on Android only (JS/workoutPresence.ts); no iPhone screen changes.

**Known limits:** reps can be one lower than in the open app (C2, C4, C8), and more for C6 and C13. On the rest screen the watch has no Done for a set with changed numbers, as for a first set today; the next set page has it.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member, phone app closed, any watch app from 0.81.0 on | The weight that they used in the next set, on the watch and on the phone's card | Tap Done, or change it with the crown |
| Member, phone app open | The same as today | The same as today |
| Member, new watch app and old phone app | The old weight, as today; an ended rest stays ended | The same as today |
| iPhone member; member without MettleUp Plus on the watch; gym; HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member logs 62.5 kg on the watch, phone app closed | Their watch and the phone's card | The next set with 62.5 kg | The workout item of today, one field of the plan more inside the phone | 2 seconds |
| Member opens the phone app | Their watch | The numbers of the open app | The workout item of today | 2 seconds |
| Member ends a rest on the watch | Their phone | The rest is over | The message of today | 1 second |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| livePlan, watchEntry | The live card, the rest after each set, the lines for the watch | still works: a set as planned (the live card; the rest after each set; the lines for the watch) | offlineTick, watchLogging, watchNextSet, watchNextExercise and r638DropSet tests, unchanged |
| OfflinePlan.nextRow, OfflineTick.run | New exercises, corrections within 45 seconds, the end of the workout | still works: the first sets of a new exercise (new exercises; corrections within 45 seconds; the end of the workout) | firstSetPath.test.ts, FirstSetPathTest, OfflinePlanTest, unchanged; steps 1 to 4 of phone part uf510 |
| The plan kept on the phone; the row in the workout item | A plan from before the update; an old watch app | still works: a plan from before the update (a plan from before the update; an old watch app) | OfflinePlanTest `aPlanWithoutTheAnswersStaysAsToday`; FirstSetPathTest (WEAR), unchanged |
| takeQueuedTicks, takePendingDone | The late set, the note "Open MettleUp to save", a new workout after an old set | still works: a second Done and an old workout (the late set; the note "Open MettleUp to save"; a new workout after an old set) | restDone.test.ts K1 to K10 and X7, offlineTick.test.ts |
| WearSync.flush | The rest item, the lock of MettleUp Plus, the retry | still works: the phone or the watch is away (the rest item; the lock of MettleUp Plus; the retry) | WearWireTest (outbox cases), unchanged |
| WatchState.onRest, skipRest | "-15", "+15", the end by itself, one buzz (R-1170) | still works: the next rest ("-15"; "+15"; the end by itself; one buzz) | WatchLinkTest R1 to R8 and T3, T4 |

## 8. Test cases
- **T1 (N1 to N5, N8):** new `TEST/numbersCarry.test.ts` with the file of cases. For each line: `livePlan` with `rowFill` and `rowCarry` (Target in `useTargets`) gives the step after `done`, and its `from` equals the `from` in the file; the open app (the sets ticked, then `rowFill`) equals `open`; `closed` equals `open` or the line has `simpler`, and `closed.w` equals `open.w` always. New `RESTTEST/NumbersCarryTest.kt` reads the same file (as `FirstSetPathTest.kt` finds its file): `find`, `queueEntry`, `nextRow` give `closed`; `open` is true and `values` null; `text` and `goal` say the same numbers as the boxes. Red on the old code: C1 gives 60 kg, not 62.5.
- **T2 (N2, N6):** in the same two tests: set 2 back at the plan; pyramid as planned and with 77.5; back-off; typed weight; own drop set; warm-up: `from` is absent or the row stays as planned.
- **T3 (N7):** `offlineTick.test.ts`: two empty drop sets: `from` of the second names the first; drop, normal set, drop: null. Red on the old code.
- **T4 (N8, N9):** superset A1, B1, A2; 135 lb; "each"; added weight left empty; `corrected` with 57.5, then `nextRow`; a hold has no `from`.
- **T5 (S1 to S5):** `restDone.test.ts` with a stand-in phone that keeps its list until `forgetQueuedTicks`: read, tick, app ends before the save (a new `startRestDone` with the old draft): each set once; a save that fails (`enqueueWrite` rejects): nothing is forgotten, the next look forgets; unticked in between: stays unticked, `done` false; another set in between stays; the one waiting set too. Red on the old code: the list is empty after the read. `OfflinePlanTest`: `forgetTakesOnlyTheGivenOnes`, `anUntickedSetMayBeLoggedAgain`, `aHeldDoneWaitsOnce`.
- **T6 (M1):** `WearWireTest.theNewerContentGetsTheHigherNumber`: two threads, the first one stopped between take and number by a latch; the numbers rise with the content, and the test ends within 5 seconds. A text check in `offlineTick.test.ts`: `flush` calls `outbox.sendDue` and no `takeDue`. Red on the old code: the text check.
- **T7 (M2):** `WatchLinkTest.anEndedRestStaysEnded`: rest, `shiftRest(-15_000)`, `skipRest`, then the phone's item with the same start: no rest, no buzz; another start: it runs. Red on the old code.
- **T8, the real closed app (N1, N10, S1):** phone part uf510, new steps after `uf510_flow_b`, in tasks.md 5.1. Red on the old app: set 6 shows 65 kg.

**User states.** New exercise: N9. Known exercise: N1. Drop set: N7. Superset, warm-up, bodyweight: N6, N8. Timed: N9. App open: N10. App closed: N1. App killed while it saves: S1, S5. Two sets waiting: S1, S4. Old watch or old phone app: "Who sees what". Paused workout: no change. Signed out, no gym: does not apply.

**Cloud time:** 2 runs of wear-build.yml, 2 of ci.yml, 2 of the phone part uf510 alone. **Unproven in the cloud:** the real Bluetooth way. **The owner's 1-minute check after the release:** close MettleUp on the phone, log a set on the watch with 2.5 kg more; the next set shows that weight.
