package com.forgeai.rest

import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * v0.37.1 (notification audit C1): "Complete set" on the live workout card, or "Done" on the rest
 * card, tapped while Android has closed ForgeAI (no JS running). Before, the tap only posted a note
 * "Open ForgeAI to save Bench Press, set 3" beside the live card: no tick, no rest.
 *
 * Now the phone does it by itself, from the app's PLAN of the sets ahead (livePlan.ts, kept with
 * the live card's words by [WorkoutCard]: each row's words, the numbers a tick saves, and the rest
 * after it):
 *  - the rest starts at once ([RestCard.show]: the rest card alone, the live card down, the alarm
 *    and "Rest is over" as for any rest), naming the next row, whose Done it carries; or, with no
 *    rest after that row (rest off, mid-superset), the live card moves straight on;
 *  - the live card's words move on to the next row, so its next "Complete set" ticks that row (a
 *    whole workout can be logged from the shade or a watch with ForgeAI closed);
 *  - the tick waits here, in order, for the app ([peek], [forget]); the app saves each one exactly once
 *    with the numbers the card showed, and never starts its rest again (restDoneRun.ts).
 *
 * Why not start the app's JS in the background (a headless task)? It needs the whole app bundle
 * loaded and the workout read back from SQLite before anything shows: seconds on a mid-range phone
 * after a tap from a locked phone or a watch, with Android's background-start rules to pass (a
 * notification's broadcast is allowed only a short window) and no way to check it here (Kotlin
 * builds only in the cloud). This path is a few preference reads: the rest card is up at once.
 *
 * A tap this plan cannot place (no plan, another workout's card, the last row it knows) returns
 * false and the receiver falls back to the old kept tap and its note (which keeps the live card
 * away while it shows: one notification at a time).
 */
object OfflineTick {
  private const val PREFS = "forgeai_offline_ticks"
  /** At most this many ticks wait for the app (more than any workout has). */
  private const val MAX_QUEUED = 100
  private const val LOG_TAG = "ForgeRest"
  /**
   * C5-11: after a phone restart a live card (words or plan) older than this is not put back ([RestCard.recover]): it
   * belongs to a forgotten workout. R-1164: only for that card; a Done may use the plan for [OfflinePlan.PLAN_MAX_MS].
   */
  const val STALE_MS = 60L * 60_000L

  private fun str(o: JSONObject, k: String): String? = OfflinePlan.str(o, k)

  /** The tapped row in the kept plan ([OfflinePlan.find]), or null when the plan cannot place it. */
  private fun find(ctx: Context, intent: Intent): OfflinePlan.Step? {
    return try {
      val workout = intent.getLongExtra(RestCard.EXTRA_DONE_WORKOUT, 0L)
      val exKey = intent.getStringExtra(RestCard.EXTRA_DONE_EX) ?: return null
      val setKey = intent.getStringExtra(RestCard.EXTRA_DONE_SET) ?: return null
      val plan = WorkoutCard.plan(ctx) ?: return null
      val tapped = intent.getStringExtra(RestCard.EXTRA_DONE_VALUES)
      OfflinePlan.find(plan, workout, exKey, setKey, tapped, intent.getStringExtra(RestCard.EXTRA_DONE_LOG))
    } catch (_: Exception) {
      null
    }
  }

  /**
   * The tap with the app closed. True when it was handled here (ticked and moved on, or already
   * waiting: a second tap, or a watch's lagging copy of the card; R-1164: a second tap soon after the
   * first corrects its numbers); false = not placed by the plan.
   */
  @Synchronized
  fun run(ctx: Context, intent: Intent): Boolean {
    // C5-11 (16 Oct 2026): a workout left open and forgotten kept its card, and a stray tap days
    // later logged a set and started a rest that rang. A card whose words and plan are over 3 hours
    // old ([OfflinePlan.PLAN_MAX_MS]; 60 minutes until R-1164) is not acted on here: the tap waits for
    // the app with the "Open ForgeAI" note. An idle hour before it is paused first ([WorkoutCard.settled]).
    // [STALE_MS], 60 minutes, is only for the card after a phone restart.
    if (!WorkoutCard.keptWithin(ctx, OfflinePlan.PLAN_MAX_MS)) {
      android.util.Log.i(LOG_TAG, "tap with the app closed on a card over ${OfflinePlan.PLAN_MAX_MS / 60_000L} min old: left for the app")
      return false
    }
    val s = find(ctx, intent) ?: return false
    val now = System.currentTimeMillis()
    val queued = enqueue(ctx, s, now)
    when (queued) {
      Queued.ALREADY -> return true
      Queued.FULL -> return false
      Queued.ADDED, Queued.FIXED -> Unit
    }
    val nextEx = str(s.next, "exKey")
    val nextSet = str(s.next, "setKey")
    val nextLabel = str(s.next, "label")
    // The live card's words move on to the next row (shown now, or when the rest is over). R-1164: this Done waits
    // already ([enqueue]), so a next set with no numbers can take the ones of the set above it. R-1172: so can a next
    // set with planned numbers, when this one was done with other numbers than planned.
    val next = OfflinePlan.nextRow(s, waiting(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)))
    val target =
      if (nextEx != null && nextSet != null) RestCard.DoneTarget(s.workout, nextEx, nextSet, next.open, next.values, next.log) else null
    val allDone = target == null
    if (queued == Queued.FIXED) {
      // R-1172: the rest that runs leads to the same next set: its "Complete set" gets the corrected numbers.
      RestCard.load(ctx)?.takeIf { it.endsAt > now }?.let { r -> RestCard.setDoneTarget(ctx, target); WearSync.rest(ctx, r) }
      // The first Done started the rest and moved the clock already: only the numbers change, and the watch hears the
      // next set again.
      WearSync.sendNextAgain()
      WorkoutCard.keep(ctx, str(s.next, "title") ?: "Workout in progress", next.text, str(s.next, "image"), next.doneJson)
      WorkoutCard.restore(ctx)
      android.util.Log.i(LOG_TAG, "second tap with the app closed: ${s.exKey}/${s.setKey} corrected for the app")
      return true
    }
    // R-55 (review): a tick while the workout was paused resumes it at the tick (the app's own rule,
    // activeWorkoutStore), so a paused clock starts running again from the time it showed.
    // R-731 (C-64): an idle hour that came before this tick is paused first (back-dated, as the app
    // will when it saves the tick: its store runs the same check at the tick's moment), and the
    // card's next idle moment is an hour of training from this tick, back-dated to its rest's end.
    val clockJson = try {
      when (val c = WorkoutCard.settled(WorkoutCard.clock(ctx), now)) {
        // R-919 (B1): a paused clock carries the self-pause words too ([WorkoutCard.Clock.Paused.idleText]),
        // so a workout the member paused, then a tick with the app closed, can still pause itself later.
        is WorkoutCard.Clock.Paused -> WorkoutCard.clockJson(nextIdle(now - c.ms, now, s.restSec, c.title, c.idleText))
        is WorkoutCard.Clock.Running -> if (c.idleAt > 0L) WorkoutCard.clockJson(nextIdle(c.base, now, s.restSec, c.title, c.text)) else null
        null -> null
      }
    } catch (e: Exception) {
      android.util.Log.w(LOG_TAG, "workout clock not resumed after an offline tick", e)
      null
    }
    WorkoutCard.keep(ctx, str(s.next, "title") ?: "Workout in progress", next.text, str(s.next, "image"), next.doneJson, clockJson)
    // R-674: a watch Done carries when he pressed it ("at"); the rest starts then, as the open app does
    // (restDone.ts watchRestStart), or not at all when it already ran out on the watch.
    val restFrom = if (s.restSec > 0) WearWire.restStart(watchAt(s.log), now, s.restSec.toLong()) else null
    if (s.restSec > 0 && restFrom != null) {
      // The rest card alone (it takes the live card down), naming the next row and ticking it.
      RestCard.setDoneTarget(ctx, target)
      RestCard.setAllDone(ctx, allDone)
      RestCard.show(ctx, restFrom, restFrom + s.restSec * 1000L, if (allDone) null else nextLabel)
    } else {
      // No rest after this row: an old rest or "Rest is over" goes, the live card is back on the next row.
      RestCard.clear(ctx, dismissOver = true)
    }
    android.util.Log.i(LOG_TAG, "tap with the app closed: ${s.exKey}/${s.setKey} ticked for the app, rest ${s.restSec} s")
    return true
  }

  /**
   * R-731: a running clock from [base] after a tick at [now] whose rest is [restSec]: it pauses
   * itself an hour of training on ([WorkoutCard.IDLE_MS]), back-dated to the rest's end. A clock
   * with no words for the pause ([title] or [text] empty: an older app's) never pauses itself. PURE.
   */
  internal fun nextIdle(base: Long, now: Long, restSec: Int, title: String, text: String): WorkoutCard.Clock.Running =
    if (title.isEmpty() || text.isEmpty()) WorkoutCard.Clock.Running(base)
    else WorkoutCard.Clock.Running(base, now + WorkoutCard.IDLE_MS + 1L, now + maxOf(0, restSec) * 1000L, title, text)

  /** R-674: the watch Done time in a set logged on the watch ([WearWire.watchLog]); 0 when there is none. */
  private fun watchAt(log: String?): Long {
    if (log.isNullOrEmpty()) return 0L
    return try {
      JSONObject(log).optLong("at", 0L)
    } catch (e: Exception) {
      // quiet: no time starts the rest now, as before.
      0L
    }
  }

  /** What [enqueue] did; FIXED (R-1164) = the set waits already and its numbers were corrected. */
  private enum class Queued { ADDED, FIXED, ALREADY, FULL }

  /** The ticks that wait for the app, oldest first; empty when there are none or they do not read back. */
  private fun waiting(p: android.content.SharedPreferences): JSONArray =
    try {
      JSONArray(p.getString("ticks", null) ?: "[]")
    } catch (_: Exception) {
      JSONArray()
    }

  /** Keeps the tick for the app, in order, once per row. Written at once (commit). */
  private fun enqueue(ctx: Context, s: OfflinePlan.Step, at: Long): Queued {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    // R-1175: the open app's own Done for this set gives way to this new one ([OfflinePlan.withoutApps]).
    val arr = OfflinePlan.withoutApps(waiting(p), s)
    // R-1164: a second Done for the newest set, soon after the first, with other numbers: he corrected them.
    val fixed = OfflinePlan.corrected(arr, s, at)
    if (fixed != null) {
      p.edit().putString("ticks", fixed.toString()).commit()
      return Queued.FIXED
    }
    if (OfflinePlan.alreadyWaiting(arr, s)) return Queued.ALREADY
    // Review fix: a row the app already took (a watch's late copy of the card, tapped after the
    // app read the queue but before it posted a new plan) is not ticked or rested a second time.
    if (keyOf(s.workout, s.exKey, s.setKey) in takenKeys(p)) return Queued.ALREADY
    if (arr.length() >= MAX_QUEUED) return Queued.FULL
    return try {
      arr.put(OfflinePlan.queueEntry(s, at))
      p.edit().putString("ticks", arr.toString()).commit()
      Queued.ADDED
    } catch (_: Exception) {
      Queued.FULL
    }
  }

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

  /**
   * R-1175: the app has saved these [ticks], or will not save them. The rows that it ticked are remembered ("taken", the
   * last [MAX_TAKEN]), so a late second tap is ignored.
   */
  @Synchronized
  fun forget(ctx: Context, ticks: String): Boolean = try {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val (left, ticked) = OfflinePlan.forget(waiting(p), JSONArray(ticks))
    val edit = p.edit()
    if (left.length() == 0) edit.remove("ticks") else edit.putString("ticks", left.toString())
    if (ticked.isNotEmpty()) edit.putString("taken", JSONArray((takenKeys(p) + ticked).takeLast(MAX_TAKEN)).toString())
    // The phone test reads this line (uf510_quick_starts).
    android.util.Log.i(LOG_TAG, "waiting sets: ${ticked.size} saved by the app, ${left.length()} left")
    edit.commit()
  } catch (e: Exception) {
    android.util.Log.w(LOG_TAG, "waiting sets not let go", e)
    false
  }

  /**
   * R-1164: the app gave a new [plan] (JSON; null = none came with this post). A set in it that the app took before was
   * unticked, so a Done for it counts again ([OfflinePlan.forgetTaken]).
   *
   * Call it with no lock of [WorkoutCard] held: [run] holds the lock of this object and then takes that one, so the
   * other order could freeze the app. That is why ForgeRestModule calls it and not the card.
   */
  @Synchronized
  fun forgetTaken(ctx: Context, plan: String?) {
    if (plan == null) return
    try {
      val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val taken = takenKeys(p)
      if (taken.isEmpty()) return
      val left = OfflinePlan.forgetTaken(taken, JSONObject(plan))
      if (left.size != taken.size) p.edit().putString("taken", JSONArray(left).toString()).commit()
    } catch (e: Exception) {
      android.util.Log.w(LOG_TAG, "taken sets not compared with the new plan", e)
    }
  }

  private const val MAX_TAKEN = 100

  internal fun keyOf(workout: Long, exKey: String, setKey: String): String = "$workout|$exKey|$setKey"

  private fun takenKeys(p: android.content.SharedPreferences): List<String> =
    try {
      val a = JSONArray(p.getString("taken", null) ?: "[]")
      (0 until a.length()).mapNotNull { a.optString(it, "").ifEmpty { null } }
    } catch (_: Exception) {
      emptyList()
    }
}
