package com.forgeai.wear

import android.content.Context
import android.util.Log
import org.json.JSONException
import org.json.JSONObject

/** The set as it was when he tapped Done. */
data class HeldSet(
  val row: String,
  val key: String,
  val workout: Long,
  val entry: SetEntry?,
  val weight: Double?,
  val reps: Int?,
  /** When he tapped Done (ms): the set carries it and the rest starts from it, not from the effort's end (R-674). */
  val at: Long,
  /** He changed this box on the watch: a number typed on the phone later does not replace it. */
  val wMine: Boolean = false,
  val rMine: Boolean = false,
)

/**
 * R-1170 (openspec watch-small-faults): the set of a Done with the effort question, on the watch's storage until it has
 * reached the phone, he taps OK on "Not saved", or [LogMath.DONE_AT_MAX_MS] are over. One set, the newest: when the
 * system ends the app during the question (an update, a crash), the next start sends it ([SetSender.resume]).
 */
internal object HeldStore {
  private const val PREFS = "forgeai_watch_done"
  private const val KEY = "held"

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** On the storage when this returns (commit): the app can be ended right after it. */
  fun save(ctx: Context, held: HeldSet) {
    val e = held.entry ?: return // the question is asked only for a set with boxes
    val j = JSONObject()
      .put("row", held.row)
      .put("at", held.at)
      .put("wMine", held.wMine)
      .put("rMine", held.rMine)
      .put("eWOn", e.wOn)
      .put("eROn", e.rOn)
      .put("eUnit", e.unit)
      .put("eStep", e.step)
      .put("eWarm", e.warm)
      .put("eRpe", e.rpe)
      .put("eRest", e.rest)
      .put("eWNeed", e.wNeed)
    held.weight?.let { j.put("w", it) }
    held.reps?.let { j.put("r", it) }
    e.w?.let { j.put("eW", it) }
    e.r?.let { j.put("eR", it) }
    prefs(ctx).edit().putString(KEY, j.toString()).commit()
  }

  /** A Done this far after now is a watch clock that was set back a little: it counts as now ([SetSender.send]). */
  private const val AHEAD_MS = 60_000L

  /**
   * The kept set; null = none. Deleted: a text that does not read back, a Done more than [AHEAD_MS] after [now], and one
   * that is too old.
   */
  fun read(ctx: Context, now: Long): HeldSet? {
    val text = prefs(ctx).getString(KEY, null) ?: return null
    val held = try {
      parse(JSONObject(text))
    } catch (e: JSONException) {
      null
    }
    if (held != null && held.key.isNotEmpty() && now - held.at in -AHEAD_MS..LogMath.DONE_AT_MAX_MS) return held
    drop(ctx)
    return null
  }

  private fun parse(j: JSONObject): HeldSet {
    val row = j.getString("row")
    return HeldSet(
      row = row,
      key = LogMath.setKeyOf(row),
      workout = LogMath.workoutOf(row),
      entry = SetEntry(
        wOn = j.getBoolean("eWOn"),
        rOn = j.getBoolean("eROn"),
        w = if (j.has("eW")) j.getDouble("eW") else null,
        r = if (j.has("eR")) j.getInt("eR") else null,
        unit = j.getString("eUnit"),
        step = j.getDouble("eStep"),
        warm = j.getBoolean("eWarm"),
        rpe = j.getBoolean("eRpe"),
        rest = j.getInt("eRest"),
        wNeed = j.getBoolean("eWNeed"),
      ),
      weight = if (j.has("w")) j.getDouble("w") else null,
      reps = if (j.has("r")) j.getInt("r") else null,
      at = j.getLong("at"),
      wMine = j.getBoolean("wMine"),
      rMine = j.getBoolean("rMine"),
    )
  }

  /** Lets the kept set go: only the one with the Done time [at], so a late answer never deletes the next set; null = any. */
  fun drop(ctx: Context, at: Long? = null) {
    val p = prefs(ctx)
    if (at != null) {
      val kept = try {
        JSONObject(p.getString(KEY, null) ?: return).getLong("at")
      } catch (e: JSONException) {
        return // [read] deletes a text that does not read back
      }
      if (kept != at) return
    }
    p.edit().remove(KEY).commit()
  }
}

/**
 * Sends a set logged on the watch. No screen in here, so a JVM test drives it with a fake phone (SetSenderTest).
 *
 * R-1160: Done keeps the set it was tapped for ([LogUi.held]). Before, the end of the effort question read the newest
 * row again: when the phone had ticked the set in those 4 seconds, the watch sent the NEXT set as done.
 */
internal class SetSender(
  private val snapshot: () -> WatchState.Snapshot,
  private val ui: () -> LogUi,
  private val setUi: (LogUi) -> Unit,
  private val now: () -> Long,
  private val startRest: (sec: Int, startedAt: Long) -> Unit,
  private val transmit: (row: String, onSent: (Boolean) -> Unit) -> Unit,
  private val notSaved: (why: String, keepKey: Boolean) -> Unit,
  /** true: keep the CPU awake until the set is sent; false: let it go. */
  private val awake: (Boolean) -> Unit,
  /** R-1170: Done with the effort question: the set goes to the storage too ([HeldStore]), so it outlives the app. */
  private val keep: (HeldSet) -> Unit = {},
  /** R-1170: the set with this Done time reached the phone, or its workout is closed: the storage lets it go. */
  private val drop: (Long) -> Unit = {},
) {
  /**
   * Done on "Next set": the effort question when the phone asks for it, else the set goes now. R-873: a late second tap,
   * in the first [LogMath.DONE_WAKE_MS] after "Saved", does nothing: with no rest the next set is there already.
   */
  fun doneTapped() {
    val u = ui()
    if (u.phase == LogPhase.SENDING || u.phase == LogPhase.EFFORT) return
    val t = now()
    if (u.savedAt > 0L && t - u.savedAt in 0L until LogMath.DONE_WAKE_MS) return
    val held = LogFlow.hold(u, snapshot(), t) ?: return
    setUi(LogFlow.done(u, held.entry, held.at).copy(held = held))
    if (ui().phase == LogPhase.EFFORT) {
      keep(held)
      awake(true)
    } else {
      send(null)
    }
  }

  /**
   * R-1170: the app was ended during the effort question: the set kept on the storage goes now, without an effort. Up to
   * 10 minutes have passed since Done, so it goes only while the phone still asks for it ([LogFlow.stillAsked]).
   */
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

  /** The screen goes away: the set goes now. A rebuild of the screen keeps the question. */
  fun onStop(rebuild: Boolean) {
    if (rebuild || ui().phase != LogPhase.EFFORT) return
    Log.i(TAG, "set sent without effort: the screen closed")
    send(null)
  }

  /**
   * The kept set goes to the phone ([LogMath.withLog]), whatever set the phone names by now; the rest starts here at
   * once when the phone has not started one (it still runs if the phone does not answer). [rpe]: the effort picked, or
   * null. Nothing kept (it went already): nothing happens.
   */
  fun send(rpe: Double?) {
    val snap = snapshot()
    val held = LogFlow.heldNow(ui().held ?: return, snap)
    val t = now()
    if (!LogFlow.sameWorkout(held, snap)) {
      Log.i(TAG, "set not sent: its workout is closed")
      LogBus.waiting = false
      setUi(LogFlow.closed(ui(), t))
      drop(held.at)
      awake(false)
      return
    }
    val e = held.entry
    val at = if (held.at in 1L..t) held.at else t
    // R-1164: the set stays known until it is saved, so that "Not saved" gives his numbers back.
    // R-1274: with the unit that its weight has: after a change between kilos and pounds the entry of Done stays.
    val newest = snap.entry?.takeIf { LogMath.setKeyOf(snap.row) == held.key && (e == null || it.unit == e.unit) }
    val sentSet = held.copy(entry = newest ?: e)
    setUi(LogFlow.sent(ui(), held.key, t).copy(sentSet = sentSet))
    LogBus.waiting = true
    if (e != null && LogFlow.startsOwnRest(held, snap)) startRest(e.rest, at)
    if (LogMath.confirmed(held.key, snap.row, true)) {
      // The phone named another set before this one went: no later row can confirm it, so it counts as taken now.
      Log.i(TAG, "set kept from Done sent: the phone named another set first")
      LogBus.waiting = false
      setUi(LogFlow.confirmed(ui(), t))
    }
    transmit(LogMath.withLog(held.row, e, held.weight, held.reps, rpe, at = at)) { ok ->
      // R-1170: no phone is an answer too (ok = false): then the set stays on the storage for the next start.
      if (ok) drop(held.at)
      awake(false)
      if (!ok && ui().phase == LogPhase.SENDING && ui().sentAt == t) notSaved("not sent", false)
    }
  }

  /**
   * R-1160: [LogMath.CONFIRM_MS] after the set went at [sentAt]. With the screen away this can run before the screen has
   * drawn the phone's newest row, so that row is read here: the phone took the set = Saved, else "Not saved".
   */
  fun timeUp(sentAt: Long) {
    val u = ui()
    if (u.phase != LogPhase.SENDING || u.sentAt != sentAt) return
    val snap = snapshot()
    if (LogMath.confirmed(u.sentKey, snap.row, snap.workoutActive)) {
      LogBus.waiting = false
      setUi(LogFlow.confirmed(u, now()))
    } else {
      notSaved("no answer from the phone", true)
    }
  }

  private companion object {
    const val TAG = "ForgeWear"
  }
}
