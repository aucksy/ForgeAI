# Design: watch-numbers-carry
Short names: JS = `apps/mobile/src/tracker/services`, REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = the same path under `src/test`, WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, TEST = `apps/mobile/test/tracker`. Code read at commit e36e17283.

## 1. The causes, in the code
- **Old weight:** `livePlan` (JS/livePlan.ts) ticks a copy of the workout with the planned numbers. `OfflinePlan.withNumbersAbove` returns null as soon as the next row has a number (`!entry.isNull("w")`), so `nextRow` hands on the planned row with its `values`.
- **Second drop set:** `fromAbove` (livePlan.ts) returns null for each row with `setType === 'drop'`.
- **Older message:** `WearSync.flush` calls `outbox.takeDue()` and, later, `WearLink.next(app)` for each item. Thread A takes X1, thread B offers and takes X2 and gets number 5, A gives X1 number 6.
- **Old button:** in a correction (`Queued.FIXED`) `OfflineTick.run` returns before `RestCard.setDoneTarget`, so "Complete set" in the watch's rest notification (WEAR/RestAlerts.kt `showLive`) still has the first numbers. After a changed set it would have the planned ones.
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
  /** The reps this row asks for at the Target's weight; null = the reps of the set above. */
  goal: number | null;
  /** The Target's weight as the boxes show it: a lighter weight asks for more reps (`goalAtWeight`); null = no such sum. */
  target: number | null;
  /** At the weight of this row's own previous set: its goal there, and never fewer than `least`; null = no previous set. */
  own: { w: number | null; goal: number; least: number } | null;
  /** So many reps a row may ask for above what was just done, up to its plan (R-576): 2, or 0. */
  extra: number;
}
/** PlanFrom gets one more field. */  carry?: PlanCarry;
/** The app's rule for the questions: the row's hint without extra reps, how many extra reps a row may get, and the Target's weight (kg). */
export interface CarryRule { fill: RowFill; extra: (ex: DraftExercise) => number; target: (ex: DraftExercise) => number | null }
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
const HEAVY = 99_999; // heavier than any Target, so the answer is the goal at the Target's weight
function carryFrom(ex: DraftExercise, s: DraftSet, shown: ReadonlyMap<string, { w: number | null; r: number | null }>, rule: CarryRule, units: UnitSystem): PlanFrom | null {
  const lt = ex.logType ?? 'weight_reps';
  const a = hasReps(lt) ? aboveOf(ex, s) : null;
  const was = a ? shown.get(a.key) : undefined;
  if (!a || !was) return null; // ticked before this plan: the row shows its numbers already
  const box = hasWeight(lt);
  const at = (weightKg: number, reps: number) =>
    rule.fill({ ...ex, sets: ex.sets.map((x) => (x.key === a.key ? { ...x, weightKg, reps } : x)) }, s.key);
  const far = box ? HEAVY : 0;
  const other = at(far, MANY);
  if (!other || Math.abs(other.weightKg - far) > 1e-6) return null; // a weight of its own
  const goal = other.reps >= MANY ? null : Math.round(other.reps);
  const target = goal != null && lt === 'weight_reps' ? rule.target(ex) : null;
  const prev = prevForSet(ex, s.key) ?? carriedForSet(ex, s.key);
  const prevKg = box ? (prev?.weightKg ?? 0) : 0;
  const high = prev && prev.reps > 0 ? at(prevKg, MANY) : null;
  const low = high ? at(prevKg, 1) : null;
  return {
    setKey: a.key,
    ...setWordsForm(lt, units, ex.loadMode ?? 'one'),
    carry: {
      ...was,
      goal,
      target: target != null ? boxWeight(target, units) : null,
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
  target: (ex) => { const kg = rowTarget(ex)?.weightKg ?? 0; return kg > 0 ? kg : null; },
};
```
`rowTarget(ex)` = the two lines that `rowFill` has today for the Target; `rowFill` uses it too. `MAX_EXTRA_REPS` comes from `../engine/progression`. JS/workoutPresence.ts line 191 passes `rowCarry` as the last argument. Cost: at most 3 short calls for each row, only when the card is posted.

**REST/OfflinePlan.kt**
```kotlin
/** The numbers of a row after a set above that was done with other numbers than planned. */
class Numbers(val w: Double?, val r: Long)
private fun num(o: JSONObject, k: String): Double? = if (o.isNull(k)) null else o.optDouble(k).takeIf { !it.isNaN() }
/** An empty weight box is no weight: 0. */
private fun same(a: Double?, b: Double?): Boolean = Math.abs((a ?: 0.0) - (b ?: 0.0)) < 0.005
/**
 * R-1172: the row planned as [planW] x [planR], after the set above was logged as [w] x [r]; [c] = the app's answers (livePlan.ts PlanCarry).
 * Null = the row stays as planned. The same cases run through the app's rule (test/fixtures/numbers-carry.json). PURE.
 */
fun carried(c: JSONObject, planW: Double?, planR: Long, w: Double?, r: Long): Numbers? {
  val before = num(c, "w")
  val used = w ?: before
  val asPlanned = same(used, before)
  // The planned weight: nothing new, or the next step of a pyramid, which has its own weight.
  if (asPlanned && (r == c.optLong("r", -1L) || !same(planW, before))) return null
  // A row that is planned lighter than the set above it (a pyramid down) keeps its own weight.
  if ((planW ?: 0.0) < (before ?: 0.0) - 0.005) return null
  val own = c.optJSONObject("own")?.takeIf { same(num(it, "w"), used) }
  val target = num(c, "target")
  val goal = when {
    own != null -> own.getLong("goal")
    c.isNull("goal") -> r
    // goalAtWeight of the open app: less weight, more reps; never fewer than the goal.
    target != null && used != null && used > 0.0 -> maxOf(c.getLong("goal"), Math.floor(c.getLong("goal") * target / used + 1e-9).toLong())
    else -> c.getLong("goal")
  }
  var reps = minOf(goal, r)
  if (own != null) reps = maxOf(reps, own.getLong("least"))
  val top = if (own != null) planR else maxOf(planR, goal)
  if (reps < top) reps = minOf(top, reps + c.optLong("extra", 0L))
  if (asPlanned && r < c.optLong("r", 0L)) reps = minOf(reps, planR)
  return if (same(used, planW) && reps == planR) null else Numbers(used, reps)
}
```
In `withNumbersAbove`: `carry = from.optJSONObject("carry")`. The line `if (!entry.isNull("w") || !entry.isNull("r")) return null` counts only when `carry` is null. With `carry`, after the check of the units: `val n = carried(carry, num(entry, "w"), entry.optLong("r", 0L), num(log, "w"), log.optLong("r", 0L)) ?: return null`, and the numbers that go into `entry` and `words` are a JSONObject with `w` (JSON null when `n.w` is null), `r` and the `unit` of `log`. Nothing else in it changes.

`Next` becomes `class Next(val doneJson: String?, val text: String, val open: Boolean = false, val values: String? = null, val log: String? = null)`. In `nextRow`: `open = n.optBoolean("open", false) || copied != null`, `values = if (open) null else str(n, "values")`, and `log` = the text of the JSONObject with the new numbers (`w` left out when null, `r`, `unit`), only for a row with `carry`; for an empty row that copies the set above, `log` stays null.

**"Complete set" in the watch's rest notification carries the new numbers.** So nothing goes away. The watch sends the row of the button back unchanged, and `WearWire.parseDone` reads `log` already, so no watch code changes and each watch app from 0.81.0 on can do it.
- REST/RestCard.kt: `DoneTarget` gets a last field `val log: String? = null`; `setDoneTarget` writes and removes `doneLog` beside `doneValues`; `doneTarget` reads it.
- REST/WearWire.kt, new and pure; `WearSync.restDone` becomes a call of it with `RestCard.doneTarget(ctx)`, `r.next`, `r.endsAt` in its `try` of today:
```kotlin
/** The rest's Done row for the watch; "" = none: no row, or one with no numbers. R-1172: changed numbers ride along as `log`. PURE. */
fun restRow(t: RestCard.DoneTarget?, label: String?, endsAt: Long): String {
  if (t == null || (t.open && t.log == null)) return ""
  val row = JSONObject().put("workout", t.workout).put("exKey", t.exKey).put("setKey", t.setKey).put("open", t.open)
    .put("values", t.values ?: JSONObject.NULL).put("label", label ?: JSONObject.NULL).put("endsAt", endsAt)
  t.log?.let { row.put("log", JSONObject(it)) }
  return row.toString()
}
```
- REST/OfflineTick.kt `run`: the lines `nextOpen` and `nextValues` go; `target` and `allDone` are made after `next`, with `next.open`, `next.values`, `next.log`. First in the branch `Queued.FIXED`:
```kotlin
// R-1172: the rest that runs leads to the same next set: its "Complete set" gets the corrected numbers.
RestCard.load(ctx)?.takeIf { it.endsAt > now }?.let { r -> RestCard.setDoneTarget(ctx, target); WearSync.rest(ctx, r) }
```
The rest item has the start and the end of the rest that runs, so nothing starts again and nothing buzzes. When the watch had started its own countdown at the second Done, it now takes the phone's, and both end together. The app itself sends no `log`, so with the app open the button is the one of today.

**They open the phone app in that rest (N12).** The app adopts the rest and leaves the button as it is, so the `log` of the closed app stayed. Now each post of the app's card ends with `RestCard.followApp(c, done)` (`showWorkoutCard` and `hideWorkoutCard` in REST/ForgeRestModule.kt, after the lock of `WorkoutCard`). The pure `RestCard.appTarget(target, doneJson)` decides: a button with a `log`, and the app's row for the same workout, exercise and set, give the `open` and `values` of the app and no `log`; anything else gives null and nothing happens. Then `WearSync.rest` sends the rest that runs again: the same start and end, so nothing starts or buzzes. "Complete set" then saves what the row on the phone shows (a typed number wins, `decideRestDone`), or opens the set. The next post finds no `log` and sends nothing. The phone app closed never comes here: `OfflineTick` and `WorkoutCard` do not call it.

**The cases:** section 8. **The file** `test/fixtures/numbers-carry.json`: each line has `about`, `input` (exercise, Target or null, units), `done` (the sets with their numbers in the unit of the watch), `plan` (the row after them as the app planned it: `w`, `r`, `values`, `text`), `from` (`setKey`, `w`, `bare`, `carry`), `closed` (`w`, `r`, `text`), `open` (`w`, `r`) and, where the two differ, `simpler` (the reason in one sentence).

**What happens to each kind of set**

| Kind | Phone app closed | Against the open app |
|---|---|---|
| New exercise (empty rows) | As `watch-first-sets`: a copy of the set above | As there |
| Pyramid up | At the planned weight each set keeps its own weight, also with other reps (75 x 7 in place of 75 x 8: next 80 x 7). 77.5 in place of 75: the next set shows 77.5 | The same (C16 to C18). Only "72.5, then 80 as planned" gives 85 closed and 72.5 open (C19). Closed is the better answer |
| Pyramid down | Each lighter set keeps its own weight and reps | The same at the planned weight (C20). After another weight in the first set the open app hints that weight for each lighter set too (C21, C22). Closed stays as today, and that is the better answer |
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

## 3. Taken out
The part "a set stays with the phone until the app has saved it" (F515) is not in this change: card R-1175 (plan to write), proposal.md "Out of scope". `takeQueuedTicks`, `takePendingDone` and `OfflineTick.take` stay as they are.

## 4. One step for a message
**REST/WearWire.kt**, class `WearOutbox`: 
```kotlin
private val sendLock = Any()
/** R-1172: taking an item, its number and its put are one step, so newer content has the higher number. [send] only starts a put. */
fun sendDue(send: (Item) -> Unit) = synchronized(sendLock) { for (item in takeDue()) send(item) }
```
`WearSync.flush`: `for (item in outbox.takeDue()) { ... }` becomes `outbox.sendDue { item -> ... }`, with the same body. **No deadlock:** in the lock the code takes only the short locks of `WearOutbox` and `WearLink`, and these never call out. The listeners of the put run later on the main thread and take the lock of `WearOutbox`, never `sendLock`. A caller can hold the lock of `OfflineTick`, `RestCard` or `WorkoutCard`; nothing in the lock asks for one of these. `putDataItem` only starts the put; the lock is held for one small file write.

## 5. An ended rest stays ended
**WEAR/WatchState.kt:** `skipRest` keeps the start and the end: `val cur = read(ctx).rest ?: return`, and `prefs(ctx).edit().putLong("skipStart", cur.startedAt).putLong("skipEnd", cur.endsAt).commit()` before `saveRest(ctx, null)`. In `onRest`, first inside `if (endsAt > 0L)`: when `RestText.sameEnd(startedAt, endsAt, p.getLong("skipStart", 0L), p.getLong("skipEnd", 0L))`, the log line "rest item for a rest that they ended here: ignored" and `return`. `sameEnd` is true only for the same start and an end at most 7.5 seconds later. So when the message "end" is lost and they add 15 seconds on the phone, the watch counts down again. The check counts only for a rest that does not run here (`cur?.startedAt == startedAt` skips it), so a "-15" on the phone after that is taken too. A new rest has another start, so nothing needs to be cleared.

**Source of truth:** the phone app's storage for a set; the native list until the app takes it, as today. The plan is made new at each post of the live card. No polling is added. **iPhone:** `livePlan` with `carry` is made on Android only (JS/workoutPresence.ts); no iPhone screen changes.

**Known limits.** Weight: the same as the open app in each case except C19, C21 and C22 (pyramids), where the closed app keeps the planned set. Reps: 1 or 2 lower than the open app when they did less than planned (C2, C4, C8, C29), because the open app adds reps to still reach the day's target; for a bodyweight move with far fewer reps than planned the closed app keeps the plan of today (C13: 40, open 31). When the phone app opens, the watch gets the open app's numbers. A first set of a new exercise has no "Complete set" in the rest notification, as today. When the phone app opens in a rest (N12): until the watch has the new button (about 2 seconds) a tap still saves the numbers of the closed app; when the app's hint changes after its first card (the Targets come later at a cold start), or its card names another set, the button behaves as it did before this change for a changed hint: it opens the set, and a button for a set that the app's card never named keeps its numbers. Two times "-15" and then the end on the watch, all within a second: the countdown can come back for a moment until the phone has worked off the end, as before.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member, phone app closed, any watch app from 0.81.0 on | The weight that they used in the next set, on the watch and on the phone's card | Tap Done or "Complete set", or change it with the crown |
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
| OfflineTick.run, RestActionReceiver (not changed) | The app alive in the background, a routine with the rest off | still works: no closed app, or no rest (the app alive in the background; a routine with the rest off) | restDone.test.ts and the checks of offlineTick.test.ts for the receiver and for "no rest", unchanged |
| RestCard.setDoneTarget, WearSync.restDone | "Complete set" in the watch's rest notification, "+15" and "-15", the rest of the open app | still works: the rest notification ("Complete set"; "+15" and "-15"; the rest of the open app) | WearWireTest `theRestRowIsTheOneOfToday`; restDone.test.ts, unchanged |
| The plan kept on the phone; the row in the workout item | A plan from before the update; an old watch app | still works: a plan from before the update (a plan from before the update; an old watch app) | OfflinePlanTest `aPlanWithoutTheAnswersStaysAsToday`; FirstSetPathTest (WEAR), unchanged |
| WearSync.flush | The rest item, the lock of MettleUp Plus, the retry | still works: the phone or the watch is away (the rest item; the lock of MettleUp Plus; the retry) | WearWireTest (outbox cases), unchanged |
| WatchState.onRest, skipRest | "-15", "+15", the end by itself, one buzz (R-1170) | still works: the next rest ("-15"; "+15"; the end by itself; one buzz) | WatchLinkTest R1 to R8 and T3, T4 |

## 8. Test cases
**The table.** Made on 24 Dec 2026 by a script that runs the app's real functions (`fillForSet` with all it calls, cut from activeWorkoutStore.ts, and the engine) beside a copy of `carryFrom` and `carried`. A weight stands before the "x"; a number alone is reps.

A = Target 60x8; previous 60x7, 60x7, 60x7; top 12. B = Target 62.5x6; previous 60x10, 60x10, 60x10; top 12. D = Target 10x12; previous 10x11, 10x11, 10x11; top 15. L = lb: Target 135x8; previous 135x7, 135x7, 135x7; top 12. N = no Target; previous 60x8, 60x8, 60x8. X = no Target; previous 65x5; 2 sets. W = bodyweight reps, no Target; previous 65, 40. G = added weight, no Target; previous 12, 8 with no weight. U = pyramid up, Target 85x6; previous 75x8, 80x7, 85x6. R = pyramid down, Target 100x7; previous 100x7, 90x8, 80x10. S = pyramid down, Target 102.5x6; previous 100x6, 90x8, 80x10.

| Case | Done | Facts: w, r, goal, target, own (w:goal:least), extra | Today | Closed | Open app | Same? |
|---|---|---|---|---|---|---|
| C1 A | 62.5x8 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 62.5x8 | 62.5x8 | yes |
| C2 A | 57.5x8 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 57.5x8 | 57.5x9 | no: 1 rep lower |
| C3 A | 62.5x6 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 62.5x8 | 62.5x8 | yes |
| C4 A | 60x6 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 60x8 | 60x9 | no: 1 rep lower |
| C5 A | 60x10 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 60x8 | 60x8 | yes |
| C6 A | 40x12 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 40x12 | 40x12 | yes |
| C7 B | 60x10 | 62.5, 6, 6, 62.5, 60:11:10, 2 | 62.5x6 | 60x10 | 60x10 | yes |
| C8 B | 60x8 | 62.5, 6, 6, 62.5, 60:11:10, 2 | 62.5x6 | 60x10 | 60x11 | no: 1 rep lower |
| C9 B | 62.5x4 | 62.5, 6, 6, 62.5, 60:11:10, 2 | 62.5x6 | 62.5x6 | 62.5x6 | yes |
| C10 N | 57.5x10 | 60, 8, null, null, 60:9:1, 0 | 60x8 | 57.5x10 | 57.5x10 | yes |
| C11 N | 60x10 | 60, 8, null, null, 60:9:1, 0 | 60x8 | 60x9 | 60x9 | yes |
| C12 W | 66 | null, 65, 41, null, null:41:1, 0 | 40 | 41 | 41 | yes |
| C13 W | 50 | null, 65, 41, null, null:41:1, 0 | 40 | 40 | 31 | no: 9 reps higher |
| C14 A | 62.5x8, then 60x8 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 60x8 | 60x8 | yes |
| C15 X | 62.5x5 | 65, 5, null, null, null, 0 | 65x5 | 62.5x5 | 62.5x5 | yes |
| C16 U | 75x7 | 75, 8, null, null, 80:7:7, 0 | 80x7 | 80x7 | 80x7 | yes |
| C17 U | 75x9 | 75, 8, null, null, 80:7:7, 0 | 80x7 | 80x7 | 80x7 | yes |
| C18 U | 77.5x8 | 75, 8, null, null, 80:7:7, 0 | 80x7 | 77.5x8 | 77.5x8 | yes |
| C19 U | 72.5x8, then 80x7 | 80, 7, null, null, 85:6:6, 0 | 85x6 | 85x6 | 72.5x8 | no: other weight |
| C20 R | 100x6 | 100, 7, null, null, 90:8:8, 0 | 90x8 | 90x8 | 90x8 | yes |
| C21 S | 100x6 | 102.5, 6, null, null, 90:8:8, 0 | 90x8 | 90x8 | 100x6 | no: other weight |
| C22 S | 100x6, then 90x8 | 90, 8, null, null, 80:10:10, 0 | 80x10 | 80x10 | 100x6 | no: other weight |
| C23 G | 13 | null, 12, null, null, 0:9:1, 0 | 8 | 9 | 9 | yes |
| C24 G | 5x10 | null, 12, null, null, 0:9:1, 0 | 8 | 5x10 | 5x10 | yes |
| C25 D | 8x15 | 10, 12, 12, 10, 10:12:11, 2 | 10x12 | 8x15 | 8x15 | yes |
| C26 A | 65x3 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 65x5 | 65x5 | yes |
| C27 L | 140x8 | 135, 8, 8, 135, 135:8:7, 2 | 135x8 | 140x8 | 140x8 | yes |
| C28 A | 62.5x8, then as shown | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 62.5x8 | 62.5x8 | yes |
| C29 A | 62.5x7 | 60, 8, 8, 60, 60:8:7, 2 | 60x8 | 62.5x8 | 62.5x9 | no: 1 rep lower |

21 of 29 are equal to the open app, 26 have the same weight. By chance: 30,000 workouts with 2 sets done in other ways (flat, a step up, pyramids up and down, back-off, no Target, added weight), 60,000 next sets. No weight is worse than today. In 54,383 the weight is that of the open app, with 85 of 100 the same reps, 26 more than 2 reps away, at most 4. In 5,617 (all pyramids) the row stays as planned where the open app hints another weight.

**Red first.** Commit 1 has only tests that compile on the old code and are red there for their own reason. A test that calls a new Kotlin function comes with the code (commit 2).

- **T1 (N1 to N5, N8), commit 1:** the file with C1 to C29. `TEST/numbersCarry.test.ts`: for each line `livePlan` with `rowFill` and `rowCarry` (Target in `useTargets`) gives the step after `done`; its `w`, `r`, `values`, `text` equal `plan`, and its `from` equals `from`; the open app (the sets ticked, then `rowFill`) equals `open`; `closed` equals `open` or the line has `simpler`. To compile on the old code: `import * as runs from` restDoneRun, `(runs as Record<string, unknown>).rowCarry ?? null`, and `(livePlan as (...a: unknown[]) => LivePlan | null)(...)`. Red: `from` is missing. `RESTTEST/NumbersCarryTest.kt` reads the same file (as `FirstSetPathTest.kt` finds its file), builds the plan from `plan` and `from`, and `find`, `queueEntry`, `nextRow` give `closed`, read from `Next.text` and from `doneJson` (`watch.entry.w`, `watch.entry.r`, `open`, `values`), never from a new field. Red: C1 gives 60, not 62.5.
- **T2 (N2, N6), commit 1:** in the same two tests: back-off; typed weight; own drop set; warm-up: `from` is absent and the row stays as planned. Green on both.
- **T3 (N7), commit 1:** `offlineTick.test.ts`: two empty drop sets: `from` of the second names the first; drop, normal set, drop: null. Red: null for the second.
- **T4 (N8, N9), commit 1:** superset A1, B1, A2; "each"; `corrected` with 57.5, then `nextRow` gives 57.5; a hold has no `from`.
- **T5 (N11), the button:** commit 1, text checks in `offlineTick.test.ts`: the branch `Queued.FIXED` has `RestCard.setDoneTarget(ctx, target)` and `WearSync.rest(ctx, r)` before its `return true`, and `WearSync.kt` calls `WearWire.restRow(`. Red: neither is there. Commit 2: `WearWireTest.theRestRowCarriesTheChangedNumbers` (`restRow` with a `log`, then `parseDone`: 62.5 and 8, `values` null), `theRestRowIsTheOneOfToday` (with `values` and no `log`: the text of today; an open row with no `log`: ""), `RestCardNoteTest.theButtonKeepsItsNumbersWithTheRest` (`setDoneTarget` with a `log`, `doneTarget` gives it; `setDoneTarget` without one: null), and in NumbersCarryTest `Next.log` for C1 and after `corrected`.
- **T5b (N12), after the review:** `RestCardNoteTest.theOpenAppTakesTheButtonOver` (C2: the button gets `57.5|9||` and no `log`; a second post changes nothing) and `theButtonStaysWithoutARowOfTheAppForIt` (no row, the set above, another workout, a button with no `log`: nothing changes); two text checks in `offlineTick.test.ts`: both posts call `followApp` after the card, and the closed app never does. A typed number wins over the hint: `restDone.test.ts`, "numbers typed into the row still win", unchanged.
- **T6 (M1):** commit 1, a text check in `offlineTick.test.ts`: `flush` calls `outbox.sendDue` and no `takeDue`. Red: it calls `takeDue`. Commit 2: `WearWireTest.theNewerContentGetsTheHigherNumber`: two threads, the first one stopped between take and number by a latch; the numbers rise with the content, and the test ends within 5 seconds.
- **T7 (M2), commit 1:** `WatchLinkTest.anEndedRestStaysEnded`: rest, `shiftRest(-15_000)`, `skipRest`, then the phone's item with the same start and end: no rest, no buzz. Red: the rest is back. `anEndedRestThatThePhoneMadeLongerRuns`: rest, `skipRest`, then an item with the same start and an end 15 seconds later: it counts down; another start: it runs too. Green on both. After the review: `anEndedRestThatRunsAgainTakesMinus15` ("+15", then "-15" on the phone: the end of the phone counts; red on b55bc44c9) and `aLateAnswerAboutAnEndedRestLeavesTheNextRestAlone` (green on both).
- **T8, the real closed app (N1, N10):** phone part uf510, new steps after `uf510_flow_b`, in tasks.md. Red on the old app: set 6 shows 65 kg.
- The checks of the old `take` text in `offlineTick.test.ts` (the review fix with `remove("ticks")`, and `Function("takeQueuedTicks")`) stay as they are.

**User states.** New exercise: N9. Known exercise: N1. Drop set: N7. Superset, warm-up, bodyweight: N6, N8. Timed: N9. App open: N10. App closed: N1. App alive in the background, rest off: still works. App killed while it saves: card R-1175. Old watch or old phone app: "Who sees what". Paused workout: no change. Signed out, no gym: does not apply.

**Cloud time:** 2 runs of wear-build.yml, 2 of ci.yml, 2 of the phone part uf510 alone. **Unproven in the cloud:** the real Bluetooth way. **The owner's 1-minute check after the release:** close MettleUp on the phone, log a set on the watch with 2.5 kg more; the next set shows that weight.
