package com.forgeai.wear

import android.content.Context
import com.google.android.gms.wearable.DataMap
import org.json.JSONObject

/**
 * R-1160: plays the phone for the watch's JVM tests (Robolectric). Its items hold exactly the keys that the phone's
 * WearSync.workout, WearSync.rest and WearSync.restGone write, and go to the watch through [WatchSync] as the Data
 * Layer hands them over. Like the real phone, it ignores a Done for a set that is ticked already.
 *
 * [old]: a phone app from before the change watch-and-phone-agree (no link, workoutStart, openOnWatch, and no
 * ringThroughDnd in the workout item), which also names no row for a set with an empty box (R-1164). [link]: which
 * install of the phone app this is.
 */
internal class FakePhone(
  private val ctx: Context,
  private val old: Boolean = false,
  var link: String = "install-a",
  /** The open workout's start time; each row names it as "workout". */
  var workoutStart: Long = System.currentTimeMillis() - 600_000L,
) {
  /** One set in the phone's workout. [w] / [r] null = that box is empty. [effort]: saved with the set. */
  class PhoneSet(
    val setKey: String,
    val exercise: String,
    val label: String,
    var w: Double?,
    var r: Int?,
    val warm: Boolean = false,
    val rpe: Boolean = true,
    val rest: Int = 60,
    var ticked: Boolean = false,
    var effort: Double? = null,
  )

  var sets: List<PhoneSet> = emptyList()

  /** Every row the watch sent, in order. */
  val sent = mutableListOf<String>()

  /** The rows of [sent] that changed nothing here (a ticked set, or another workout). */
  val ignored = mutableListOf<String>()

  var openOnWatch = true
  var ringThroughDnd = false

  /** The counter in the next item; a test may move it. */
  var seq = 0L

  fun set(setKey: String): PhoneSet = sets.first { it.setKey == setKey }

  // ---- the items

  /** /forge/workout, the keys of WearSync.workout. */
  fun workout(
    active: Boolean = true,
    title: String = "",
    text: String = "",
    done: String = "",
    lines: NextSet = NextSet.NONE,
    entry: SetEntry? = null,
    saved: Boolean = false,
  ) {
    val m = DataMap()
    m.putBoolean("active", active)
    m.putString("title", if (active) title else "")
    m.putString("text", if (active) text else "")
    m.putString("done", if (active) done else "")
    m.putString("set", if (active) lines.set else "")
    m.putString("last", if (active) lines.last else "")
    m.putString("goal", if (active) lines.goal else "")
    m.putString("accent", "")
    m.putBoolean("saved", !active && saved)
    m.putBoolean("logFlow", true)
    val e = if (active) entry else null
    m.putBoolean("eOn", e != null)
    if (e != null) {
      m.putBoolean("eWOn", e.wOn)
      m.putBoolean("eROn", e.rOn)
      m.putString("eW", e.w?.let { LogMath.num(it) } ?: "")
      m.putLong("eR", e.r?.toLong() ?: -1L)
      m.putString("eUnit", e.unit)
      m.putString("eStep", LogMath.num(e.step))
      m.putBoolean("eWarm", e.warm)
      m.putBoolean("eRpe", e.rpe)
      m.putLong("eRest", e.rest.toLong())
      m.putBoolean("eWNeed", e.wNeed)
    }
    if (!old) {
      m.putLong("workoutStart", workoutStart)
      m.putBoolean("openOnWatch", openOnWatch)
      m.putBoolean("ringThroughDnd", ringThroughDnd)
    }
    WatchSync.workout(ctx, m, stamp(m))
  }

  /** /forge/rest while a rest runs, the keys of WearSync.rest. */
  fun rest(startedAt: Long, endsAt: Long, next: String = "", done: String = "") {
    val m = DataMap()
    m.putLong("startedAt", startedAt)
    m.putLong("endsAt", endsAt)
    m.putString("next", next)
    m.putBoolean("ended", false)
    m.putBoolean("ringThroughDnd", ringThroughDnd)
    m.putString("done", done)
    WatchSync.rest(ctx, m, stamp(m))
  }

  /** /forge/rest when the rest is gone, the keys of WearSync.restGone. [ended]: it ran out on the phone. */
  fun restGone(ended: Boolean) {
    val m = DataMap()
    m.putLong("startedAt", 0L)
    m.putLong("endsAt", 0L)
    m.putString("next", "")
    m.putBoolean("ended", ended)
    m.putString("done", "")
    WatchSync.rest(ctx, m, stamp(m))
  }

  /** The counter (and which install it is from), as WearSync.flush adds them to every item. */
  private fun stamp(m: DataMap): Long {
    seq += 1L
    m.putLong("seq", seq)
    if (!old) m.putString("link", link)
    return seq
  }

  // ---- what the member does on the phone

  /** The phone names its first open set to the watch (none: "All sets done"). */
  fun name() {
    val s = sets.firstOrNull { !it.ticked }
    if (s == null) {
      workout(title = "", text = "All sets done · Finish")
      return
    }
    val entry = SetEntry(wOn = true, rOn = true, w = s.w, r = s.r, unit = "kg", step = 2.5, warm = s.warm, rpe = s.rpe, rest = s.rest, wNeed = true)
    val goal = LogMath.setLine(s.w, s.r, entry)
    // R-1164: a set with an empty box has its row too, with "open" true. A phone app from before that names none.
    val named = if (old && isOpen(s)) "" else row(s)
    workout(title = s.exercise, text = "${s.label} · $goal", done = named, lines = NextSet(s.label, "", goal), entry = entry)
  }

  /** The phone's own tick cannot save [s] yet: a box is empty. */
  private fun isOpen(s: PhoneSet): Boolean = s.w == null || s.r == null

  /** The row of [s] as the phone writes it (restCard.ts rowJson): with an empty box "open" is true, "values" null. */
  fun row(s: PhoneSet): String = JSONObject()
    .put("workout", workoutStart)
    .put("exKey", s.exercise)
    .put("setKey", s.setKey)
    .put("open", isOpen(s))
    .put("values", if (isOpen(s)) JSONObject.NULL else "${s.w}|${s.r}")
    .put("label", s.label)
    .toString()

  /** The set is ticked (here, or by a Done from the watch); the next open one is named. */
  fun tick(setKey: String) {
    set(setKey).ticked = true
    name()
  }

  fun untick(setKey: String) {
    set(setKey).ticked = false
    name()
  }

  /** A new workout is open. */
  fun start(startedAt: Long, newSets: List<PhoneSet>) {
    workoutStart = startedAt
    sets = newSets
    name()
  }

  /** The workout is finished ([saved]) or thrown away. */
  fun close(saved: Boolean = false) = workout(active = false, saved = saved)

  /** A Done from the watch: it ticks an open set of the open workout with the watch's numbers, else nothing changes. */
  fun receive(row: String) {
    sent.add(row)
    val o = JSONObject(row)
    val s = sets.firstOrNull { it.setKey == o.getString("setKey") }
    if (s == null || s.ticked || o.getLong("workout") != workoutStart) {
      ignored.add(row)
      return
    }
    val log = o.optJSONObject("log")
    if (log != null) {
      if (log.has("w")) s.w = log.getDouble("w")
      if (log.has("r")) s.r = log.getInt("r")
      if (log.has("rpe")) s.effort = log.getDouble("rpe")
    }
    tick(s.setKey)
  }
}
