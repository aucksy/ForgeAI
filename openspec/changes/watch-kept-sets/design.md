# Design: watch-kept-sets
Short names: REST = `apps/mobile/modules/forge-rest/android/src/main/java/com/forgeai/rest`, RESTTEST = the same path under `src/test`, JS = `apps/mobile/src/tracker/services`, TEST = `apps/mobile/test/tracker`, WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = the same path under `src/test`. Line numbers are of commit 7c1ca1ea1.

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

**REST/OfflinePlan.kt**, two pure functions after `forgetTaken`:
```kotlin
/** R-1175: the [queue] with [entry] at its end, one entry for each row; null = the entry names no row, or [max] sets wait. PURE. */
fun kept(queue: JSONArray, entry: JSONObject, max: Int): JSONArray? {
  val exKey = str(entry, "exKey") ?: return null
  val setKey = str(entry, "setKey") ?: return null
  val workout = entry.optLong("workout", 0L)
  val out = JSONArray()
  for (k in 0 until queue.length()) {
    val q = queue.optJSONObject(k) ?: continue
    if (!isRow(q, workout, exKey, setKey)) out.put(q)
  }
  return if (out.length() >= max) null else out.put(entry)
}

/**
 * R-1175: the [queue] without the [given] sets (the same row and the same `at`) and without entries that name no row; and
 * the rows ([OfflineTick.keyOf]) of the given sets that are ticked (`done`). PURE.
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
    val row = OfflineTick.keyOf(q.optLong("workout", 0L), str(q, "exKey") ?: continue, str(q, "setKey") ?: continue)
    if ("$row|${q.optLong("at", 0L)}" !in gone) left.put(q)
  }
  return Pair(left, ticked)
}
```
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
In the head comment "the tick waits here, in order, for the app ([take])" becomes "([peek], [forget])". None of the three takes another lock, so the order "OfflineTick, then RestCard" stays.

**REST/ForgeRestModule.kt**, in place of `Function("takeQueuedTicks")` and its line in the head comment: `Function("peekQueuedTicks")` gives `OfflineTick.peek(c)` (null with no context), `Function("keepQueuedTick") { tick: String -> ... OfflineTick.keep(c, tick) }` and `Function("forgetQueuedTicks") { ticks: String -> ... OfflineTick.forget(c, ticks) }` (both false with no context). `takePendingDone` and `peekPendingDone` do not change.

**JS/restCard.ts** (only added): in the interface of the native part `peekQueuedTicks?(): string | null;`, `keepQueuedTick?(tick: string): boolean;`, `forgetQueuedTicks?(ticks: string): boolean;`, and at the end of the part with `takeQueuedTicks`:
```ts
/** R-1175: the sets that wait with the phone, only looked at; `forgetQueuedTicks` lets them go. Empty when none. */
export function peekQueuedTicks(): QueuedTick[] {
  try {
    return parseQueuedTicks(N()?.peekQueuedTicks?.() ?? null);
  } catch {
    // quiet: a phone part that cannot answer keeps its sets; the next look asks again.
    return [];
  }
}
/** R-1175: a Done that the app ticks now waits with the phone until it is saved. False = the phone did not keep it. */
export function keepQueuedTick(q: QueuedTick): boolean {
  try {
    return N()?.keepQueuedTick?.(JSON.stringify({ ...q, log: q.log ? JSON.stringify(q.log) : undefined })) === true;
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

**JS/restDoneRun.ts.** Imports: `onWriteFailed`, `writeQueueIdle` from '@/db/writeQueue'; `flushDraft` from the store; `peekQueuedTicks`, `keepQueuedTick`, `forgetQueuedTicks` in place of `takeQueuedTicks`; `hintSignature`, types `DoneRequest`, `QueuedTick` from './restDone'. Inside `startRestDone`, before `applyQueued`:
```ts
/** R-1175: the sets that the app has ticked and the phone still keeps, one for each row, until they are saved. */
const handed = new Map<string, QueuedTick>();
const rowOf = (q: QueuedTick): string => `${q.workout}|${q.exKey}|${q.setKey}`;
const tickedNow = (q: QueuedTick): boolean => {
  const w = useActiveWorkout.getState();
  return w.startedAt === q.workout && w.exercises.find((e) => e.key === q.exKey)?.sets.find((s) => s.key === q.setKey)?.done === true;
};
const letGo = (list: QueuedTick[]): void => {
  if (list.length === 0) return;
  const gone = forgetQueuedTicks(list.map((q) => ({ workout: q.workout, exKey: q.exKey, setKey: q.setKey, at: q.at, done: tickedNow(q) })));
  // Not gone: it stays in `handed`, so this app never ticks it again, and the next save or change asks again.
  if (gone) for (const q of list) handed.delete(rowOf(q));
};
/** Unticked, deleted, or its workout is closed: the phone forgets the set now, before that change is saved. */
const letUntickedGo = (): void => {
  if (handed.size > 0) letGo([...handed.values()].filter((q) => !tickedNow(q)));
};
/** After the save: the phone lets the saved sets go, and its broadcast ends (`settleDone`). */
const settle = (): void => {
  const batch = [...handed.values()];
  let failed = false;
  const off = onWriteFailed(() => {
    failed = true;
  });
  // What an earlier failed save left is written now, so "the queue is idle" means "it is saved".
  if (batch.length > 0) void flushDraft();
  void writeQueueIdle().then(() => {
    off();
    settleDone();
    if (!failed) letGo(batch.filter((q) => handed.get(rowOf(q)) === q));
  });
};
/** This Done will be ticked: it stands in the phone's list before `takePendingDone` deletes it. Null = it will not, or it was not kept. */
const keepFirst = (req: DoneRequest, w: ActiveWorkoutState, now: number): QueuedTick | null => {
  const step = decideRestDone(req, w, rowFill, now);
  if (step.do !== 'tick') return null;
  const q: QueuedTick = {
    workout: req.workout, exKey: req.exKey, setKey: req.setKey, at: req.at, label: req.label,
    values: hintSignature(step.fill), ...(req.log ? { log: req.log } : {}),
  };
  return keepQueuedTick(q) ? q : null;
};
```
- `applyQueued`: `const off: QueuedTick[] = [];` and `for (const q of peekQueuedTicks()) { if (handed.has(rowOf(q))) continue; ... }`. The two branches stay. `let saves = step.do === 'already';`, and in the branch "tick" `saves = !missing;`. At the end of each round: `if (saves) handed.set(rowOf(q), q); else off.push(q);`. After the loop: `letGo(off);`. `handed.set` comes after the tick, because the tick itself changes the store and `letUntickedGo` would see the set not ticked yet.
- `handle`: first `const now = Date.now(); const first = peekPendingDone(); const waits = live ? null : first;`, then the block of `waits?.log` as it is, then `const kept = first ? keepFirst(first, w, now) : null;` just before `const req = takePendingDone();`. `decideRestDone` gets `now`. After it: `if (kept && step.do !== 'tick') letGo([kept]);`. In `case 'tick'`: `if (missing) { if (kept) letGo([kept]); openOrNote(...); return; }`, then `if (kept) handed.set(rowOf(kept), kept);`.
- `run`: its `finally` calls `settle();` in place of the last line. `offStore`: first line `letUntickedGo();`.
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
**WEAR/MainActivity.kt:** `private var starts = 0`, `starts += 1` as the second line of `onStart`, and in the effect of `askNow` (:384) the second argument `again = starts > 1 && WatchAsks.sentKey(prefs()) == null` (back from the watch's settings for a question: no wait). A first opening asks at once, as today. The question about steps waits 3 seconds already.

**Source of truth:** the phone app's saved workout for the sets; the list on the phone only until that save. **Android and iPhone:** the list exists only on Android; on an iPhone `peekQueuedTicks` is empty and `keepQueuedTick` is false, so all goes as today.

**Known limits:** (1) A set that is ticked again at the next start starts no rest. (2) When a corrected number comes in the same thousandths of a second in which the app takes the first one, and the app then also ends before its save, the first number is saved. (3) A workout message that needs more than 3 seconds to reach the watch can still find a question on the screen; the set then takes its place, as today. (4) How much battery part 3 saves is not measured.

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
| `applyQueued`, OfflineTick "ticks" and "taken" | Sets logged with the phone app closed; a late second Done; a corrected set | still works: sets logged with the phone app closed (a corrected set; a late second Done) | offlineTick.test.ts, OfflinePlanTest, phone part uf510 |
| `handle`, `run`, `offStore` in restDoneRun.ts | A Done with the app open, the late set (K1 to K10), a new workout after an old set (X7), "Add reps first" | still works: a Done with the phone app open (the late set; a new workout after an old set; "Add reps first") | restDone.test.ts and firstSetPath.test.ts (run again) |
| HeartHold, MainActivity | "Reading…" after 10 seconds, the grey number, the dim screen | still works: the heart line ("Reading…" after 10 seconds; the grey number; the dim screen) | WatchLayoutTest (the cases of `heartLine`), check D-dim-heart |
| The effects of MainActivity.kt | Countdown, "Rest over", buzz, dim countdown | still works: the rest screen and its buzz (countdown; "Rest over"; dim countdown) | RestTickTest, checks T-draws, R-tick, R-end, D-rest-end |
| WatchAsks.wait | The first questions on a new watch; the phone's link | still works: the questions on a new watch (the first questions; the phone's link) | WatchAsksTest, checks K-ask-first, K-ask-middle, K-steps-link |

## Test cases
- **T1 (S1, S2, S3), red on the old code:** `restDone.test.ts`, a new block "R-1175: a set stays with the phone until it is saved". The stand-in phone has one text `list` behind `takeQueuedTicks` (gives and clears, as the old phone), `peekQueuedTicks`, `keepQueuedTick` and `forgetQueuedTicks` (same row and `at`), so the same tests run on the old and the new code. `setMeta` of the mock of '@/db' becomes a `vi.fn` that can reject. "The app ends": `stop()` first, then the store back to the draft (`hydrated: false`, set 2 not ticked), then `start()` and `hydrated: true`, all with no `await` in between. Cases: two sets in the list; one Done with the app open; one late Done of 20 minutes. Each time: after the first start the list still has the set, and after the second start each set is ticked once, with its numbers, effort and time.
- **T2 (S4, S5), with the code:** the same block. After `await vi.advanceTimersByTimeAsync(0)` the list is empty. A save that fails: the list keeps the set; the next `frontListener('active')` lets it go. Unticked before the save: the list is empty at once, `done` false, and a new start with the draft of either moment ticks nothing. Deleted, finished, thrown away: empty at once. `forgetQueuedTicks` gives false: not ticked again in this app. The row of another workout, an open row, a missing weight: let go in the same run, `done` false. A second Done for another set before the save: both in the list. A Done whose hint changed, one of 3 hours and 1 ms, and the one of an older workout never come into the list.
- **T3 (S1, S5), with the code:** `OfflinePlanTest.kt`: `aKeptDoneStandsOnceAtTheEnd`, `aFullListKeepsNoMore`, `forgetTakesOnlyTheGivenOnes` (another `at` stays), `anUntickedSetMayBeLoggedAgain` (not in the second list), `anEntryWithNoRowGoes`. `offlineTick.test.ts`, text checks in place of :351 and :372: the module calls `OfflineTick.peek`, `keep` and `forget`; `peek` writes nothing; `keep` and `forget` end with `.commit()`; no `fun take(` in OfflineTick.kt; `keepFirst(` stands before `takePendingDone()` in `handle`; `letOldGo` names no `keep`.
- **T4 (H1):** new `WEARTEST/HeartRedrawTest.kt`: 60 readings of 140 in a minute: 1 draw; 140.2 after 140: none; 141: one; 0: one, and a second 0: none; 140 after the 0: one; 140 after 11 seconds with nothing: one. `watchContract.test.ts`, red on the old code: in MainActivity.kt `heartHold = next` stands only behind `if (draw)`, and `HeartHold()` is written to the screen only in `forgetHeart`.
- **T5 (Q1):** `WatchAsksTest.aSecondOpeningWaitsThreeSeconds`: `wait(null, true)` 3000, `wait(4_000, true)` 11000, `wait(3_600_000, true)` 3000, and without `again` the numbers of today. `watchContract.test.ts`, red on the old code: `onStart` counts `starts`, and the effect of `askNow` hands on `again`.
- **T6 (S1, S6), the real app:** phone part uf510, new `uf510_quick_starts` before `uf510_flow_b`: 4 times: open the app with `monkey` as in `uf510_open_app`, wait 2, 4, 6 and 8 seconds, `am force-stop`. Then the flow of today: the 4 sets, each once, with their numbers. It must pass at any moment of the end, so the moment needs no luck. It is no red proof: the old app loses a set only when the end falls into the small gap.

**User states.** App open, closed by the system, ended during the save, second start: S1 to S3, S6. Save fails: S4. Unticked, finished, thrown away: S5. Older workout, edit, past workout: S6, still works. No watch, older watch app, flight mode: the table in 2. Paused workout: as today. Locked, signed out, no gym: does not apply, the watch names no set there.

**Cloud time:** 2 runs of ci.yml (red tests, then all), 1 of wear-build.yml, 1 of the phone part uf510 alone. **Unproven in the cloud:** the real Bluetooth way; the battery. **The owner's 1-minute check after the release:** close MettleUp on the phone, log 2 sets on the watch, open MettleUp on the phone and swipe it away at once, open it again: both sets are there, once.
