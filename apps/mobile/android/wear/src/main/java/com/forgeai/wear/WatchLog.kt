package com.forgeai.wear

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.roundToLong

/*
 * Watch logging (3 Nov 2026, the owner's approved design "MettleUp Watch Logging"): the member logs
 * a set on the watch. Screens: 1 Next set (weight and reps pills, the round Done), 2a/2b the crown
 * changes the tapped number, 3 optional effort (RPE, only with "Track RPE" on in the phone app),
 * 4 "Saved" then the rest timer (-15 / +15), 5 Rest is over (about 5 s), 7 Not saved. (6, "Exercise done", asked for
 * a tap before the first set of the next exercise: R-873 took it away.) Everything here is pure (no Android types):
 * WatchLogTest covers it on the JVM.
 *
 * The phone stays the owner of the data. The watch sends the row the phone named (its JSON, as
 * sent) plus the numbers shown ({w, r, rpe, unit}); the phone ticks it exactly as a tick on its own
 * screen (restDone.ts). The watch counts the set as saved only when the phone names another row
 * next ([LogMath.confirmed]); a refusal or [LogMath.CONFIRM_MS] of silence shows "Not saved".
 */

/**
 * The next set's boxes as the phone sent them (/forge/workout "e…" keys, liveCard.ts WatchEntry).
 * [w] / [r] null = the box is empty; [step] one crown step of weight in [unit]; [rest] the seconds
 * of rest after this set (the watch starts it itself if the phone does not answer).
 */
data class SetEntry(
  val wOn: Boolean,
  val rOn: Boolean,
  val w: Double?,
  val r: Int?,
  val unit: String,
  val step: Double,
  val warm: Boolean,
  val rpe: Boolean,
  val rest: Int,
  /**
   * R-674: the phone's tick needs a weight here (a weight x reps set; weighted and assisted count an empty weight
   * as 0). An older phone app does not send it: false, and Done works as before.
   */
  val wNeed: Boolean = false,
)

/** What the member is changing with the crown (screens 2a / 2b). */
enum class Adjust { NONE, WEIGHT, REPS }

/** Where the log flow is, beyond what the phone's state already says. */
enum class LogPhase { IDLE, EFFORT, SENDING, NOT_SAVED }

/** The screens of the log flow. [BETWEEN]: the older "between rests" screen (no set to log). */
enum class LogScreen { NEXT_SET, EFFORT, REST, REST_OVER, NOT_SAVED, BETWEEN }

/** R-873: the exercise the phone names now ([LogFlow.named]), for the words "New exercise" ([LogFlow.newExercise]). */
data class ExerciseNow(
  /** The start time of its workout. */
  val of: Long = 0L,
  val name: String = "",
  /** The set it was named with first: "Set 1", "Warm-up 1". */
  val first: String = "",
  /** Every exercise the phone named in this workout. */
  val seen: Set<String> = emptySet(),
  /** Named for the first time, after another exercise. */
  val isNew: Boolean = false,
)

/**
 * The watch's own part of the flow (the rest comes from the phone, or [WatchState.startLocalRest]).
 * [rowKey]: the phone row (setKey) the edits belong to; a new row drops them.
 */
data class LogUi(
  val rowKey: String = "",
  val weight: Double? = null,
  val reps: Int? = null,
  val edited: Boolean = false,
  val adjust: Adjust = Adjust.NONE,
  val adjustAt: Long = 0L,
  val phase: LogPhase = LogPhase.IDLE,
  val phaseAt: Long = 0L,
  /** The row sent (setKey) and when. */
  val sentKey: String = "",
  val sentAt: Long = 0L,
  /** When the phone confirmed the last set ("Saved" shows [LogMath.SAVED_MS]); 0 = none. */
  val savedAt: Long = 0L,
  val exercise: ExerciseNow = ExerciseNow(),
  /** R-689: what the phone had sent when the watch took its copy ([LogFlow.own]); a later phone change shows. */
  val baseW: Double? = null,
  val baseR: Int? = null,
  /** R-1160: the set he tapped Done for, kept until it is sent ([SetSender]); null = none. */
  val held: HeldSet? = null,
  /** R-1164: the set that went to the phone, until it is saved: "Not saved" gives his numbers back ([LogFlow.notSaved]). */
  val sentSet: HeldSet? = null,
  /** R-1274: they turned this number on the watch: the weight, the reps ([LogFlow.crown]). */
  val mineW: Boolean = false,
  val mineR: Boolean = false,
  /** R-1274: the unit of [weight] and [baseW] ("kg" / "lb"); "" = no copy yet. */
  val unit: String = "",
)

/** R-1274: which of the two numbers of a row the member typed on the phone for this set ([LogMath.typedOnPhone]). */
data class Typed(val weight: Boolean = false, val reps: Boolean = false)

object LogMath {
  /*
   * R-674 a: the crown's pick no longer runs out after 3 s untouched (the pick let go mid-set and the next turn
   * changed the reps). It stays on the box he tapped until he taps the other box, taps Done, or the row changes.
   */

  /** R-360: a weight or reps change this soon after a dial turn came from the dial, so it ticks once. */
  const val CROWN_TICK_MS = 500L

  /** R-360: does this change of the shown value tick? Only right after a dial turn (never at start, a tap or a phone update). PURE. */
  fun dialTicks(crownAt: Long, now: Long): Boolean = crownAt > 0L && now - crownAt in 0L until CROWN_TICK_MS

  /** The effort ring empties over this long, then the set is saved without effort. */
  const val EFFORT_MS = 4_000L

  /** "Saved" shows this long on the rest timer. */
  const val SAVED_MS = 2_000L

  /** "Rest is over" shows this long, then the next set (never a blank screen). */
  const val OVER_MS = 5_000L

  /** No word from the phone this long after Done: "Not saved". */
  const val CONFIRM_MS = 10_000L

  /** R-873: Done sleeps this long after "Saved" (ms), so a late second tap never logs the next set. */
  const val DONE_WAKE_MS = 1_000L

  /** One crown detent's worth of scroll (px); a turn moves one step per this much. */
  const val CROWN_PX = 36f

  /** The phone's effort choices (rpe.ts RPE_CHOICES; watchContract.test.ts compares them): four, then five on a line. */
  val RPE = listOf(6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0)

  /** Highest weight and reps the crown goes to (the phone's own boxes allow no more). */
  const val MAX_WEIGHT = 2000.0
  const val MAX_REPS = 999

  /** "20", "22.5", "137.8"; "—" for an empty box. */
  fun num(v: Double?): String {
    if (v == null || v.isNaN()) return "—"
    if (abs(v - v.roundToLong()) < 1e-9) return v.roundToLong().toString()
    return BigDecimal(v).setScale(2, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
  }

  fun reps(v: Int?): String = v?.toString() ?: "—"

  /** "6.5", "10". */
  fun rpe(v: Double): String = num(v)

  /** One crown step from [base] on the [step] grid, as the phone's +/- does (setEntry.ts stepOnGrid). */
  fun stepWeight(base: Double?, step: Double, dir: Int): Double {
    val b = base ?: 0.0
    if (!(step > 0.0)) return b
    val q = b / step
    val r = Math.round(q).toDouble()
    val onGrid = abs(q - r) < 1e-6
    val k = if (onGrid) r + dir else if (dir > 0) ceil(q) else floor(q)
    val next = Math.round(maxOf(0.0, k * step) * 1000.0) / 1000.0
    return next.coerceAtMost(MAX_WEIGHT)
  }

  /** One rep up or down; never below 1 (as the phone's box). */
  fun stepReps(base: Int?, dir: Int): Int {
    val b = base ?: 0
    val next = (b + dir).coerceIn(1, MAX_REPS)
    return if (dir < 0 && next >= b && b > 0) b else next
  }

  /** The line under the set while the crown is live: "Turn the crown" (R-674 item 11: the step size went). */
  @Suppress("UNUSED_PARAMETER")
  fun crownHint(adjust: Adjust, e: SetEntry): String = when (adjust) {
    Adjust.WEIGHT, Adjust.REPS -> WatchCopy.TURN_THE_CROWN
    Adjust.NONE -> ""
  }

  /**
   * R-674 a: the box that carries the outline, so he can see what the crown changes: the box he tapped (or the
   * dial picked) on this row, else the one a turn would pick ([crownPick]: the reps, the weight on a weight-only
   * set, nothing on a timed set). PURE.
   */
  fun outlined(ui: LogUi, e: SetEntry, rowKey: String): Adjust =
    if (ui.rowKey == rowKey && ui.adjust != Adjust.NONE) ui.adjust else crownPick(e)

  /**
   * R-674 e: the line under a grey Done that says what is missing, by the same rule as [canLog] (and the phone's
   * tick): "Set weight and reps first", "Set reps first", "Set weight first"; null when Done works. PURE.
   */
  fun missing(e: SetEntry, w: Double?, r: Int?): String? {
    val noReps = e.rOn && (r == null || r <= 0)
    val noWeight = e.wOn && w == null && (e.wNeed || !e.rOn)
    return when {
      noReps && noWeight -> "Set weight and reps first"
      noReps -> "Set reps first"
      noWeight -> "Set weight first"
      else -> null
    }
  }

  /**
   * R-1164: the line over a grey Done for a set that the watch has no box for (a hold with no time, a distance with no
   * number): the phone names no row for it, so it is logged there. True with every phone app; null for any other set. PURE.
   */
  fun onPhone(snap: WatchState.Snapshot): String? {
    val e = snap.entry ?: return null
    return if (snap.row.isBlank() && !e.wOn && !e.rOn) WatchCopy.TICK_IT_ON_YOUR_PHONE else null
  }

  /** R-674 feel review: does the phone's label name a warm-up ("Warm-up 1 of 2")? The page then shows the "Warm-up" pill. PURE. */
  fun warmLabelPill(setLabel: String): Boolean = setLabel.trim().startsWith(WatchCopy.WARM_UP_CHIP, ignoreCase = true)

  /*
   * R-455 (owner, 12 Nov 2026: "it's not that clearly apparent ... that someone can actually tap the numbers and
   * change it using the dial ... keep it minimalistic"). The dial now works at once (a turn with nothing tapped
   * changes the reps, [crownPick]), the pills carry a thin outline and the dial's arc shows dim at rest
   * (LogScreens), and a one-time tip replaces "Previous" on the first set of each exercise ([showsTip]).
   */

  /** R-455: the tip goes for good once the member has changed a number (a tap on a pill or the dial) this often. */
  const val TIP_USES = 3

  /**
   * R-455: ... or once it has shown on this many exercises: a member who never uses the dial gets "Previous"
   * back on the first set instead of the tip forever.
   */
  const val TIP_EXERCISES = 10

  /**
   * R-455: a dial turn this soon after the screen woke only wakes it. The dial changes the reps with nothing
   * tapped now, so the turn that brightens a dim screen must not also change a number.
   */
  const val WAKE_TURN_MS = 700L

  /** R-455: is the one-time tip still on ([uses] number changes made, [shown] exercises it showed on)? PURE. */
  fun tipOn(uses: Int, shown: Int): Boolean = uses < TIP_USES && shown < TIP_EXERCISES

  private val FIRST_SET = Regex("^(Set|Warm-up) +1 +of +[0-9]+")

  /** R-455: "Set 1 of 4" or "Warm-up 1 of 2": the first set the watch shows for an exercise. PURE. */
  fun firstSet(label: String): Boolean = FIRST_SET.containsMatchIn(label.trim())

  /** R-873: "Set 1" of "Set 1 of 4", which is the same set when he adds one ("Set 1 of 5"). PURE. */
  fun setName(label: String): String = label.substringBefore(" of ").trim()

  /**
   * R-455: the tip ([WatchCopy.dialTip]) in place of "Previous ..." on the Next set screen: tip
   * still [on], the first set of the exercise, a number to change, nothing being changed now (then the dial's own
   * "Turn the dial · ..." shows), never on the dim screen (nothing can be tapped there). PURE.
   */
  fun showsTip(on: Boolean, setLabel: String, e: SetEntry, adjust: Adjust, ambient: Boolean): Boolean =
    on && !ambient && adjust == Adjust.NONE && (e.wOn || e.rOn) && firstSet(setLabel)

  /** R-455: what a dial turn with nothing tapped changes: the reps (the number that changes most), else the weight. */
  fun crownPick(e: SetEntry): Adjust = when {
    e.rOn -> Adjust.REPS
    e.wOn -> Adjust.WEIGHT
    else -> Adjust.NONE
  }

  /** R-455: did this step start changing a number (a pill tapped, or the first dial turn)? Counts toward [TIP_USES]. PURE. */
  fun isUse(before: LogUi, after: LogUi): Boolean =
    after.adjust != Adjust.NONE && (after.adjust != before.adjust || after.rowKey != before.rowKey)

  /** R-455: a dial turn [now] within [WAKE_TURN_MS] of the screen waking at [wokeAt] (0 = never) only wakes it. PURE. */
  fun wakeTurn(wokeAt: Long, now: Long): Boolean = wokeAt > 0L && now - wokeAt in 0L until WAKE_TURN_MS

  /** R-1274: the phone changed between kilos and pounds since the watch took its copy: 60 kg must never stand there as 60 lb. PURE. */
  fun otherUnit(ui: LogUi, e: SetEntry): Boolean = ui.unit.isNotEmpty() && ui.unit != e.unit

  /** The weight and reps shown now: the member's changes for this row, else what the phone sent. */
  fun weight(ui: LogUi, e: SetEntry, rowKey: String): Double? =
    if (ui.edited && ui.rowKey == rowKey && !otherUnit(ui, e)) ui.weight else e.w

  fun repsNow(ui: LogUi, e: SetEntry, rowKey: String): Int? = if (ui.edited && ui.rowKey == rowKey) ui.reps else e.r

  /** "20 kg × 16" (the effort screen's line); a missing half is left out. */
  fun setLine(w: Double?, r: Int?, e: SetEntry): String {
    val parts = mutableListOf<String>()
    if (e.wOn && w != null) parts.add("${num(w)} ${e.unit}")
    if (e.rOn && r != null) parts.add(r.toString())
    return parts.joinToString(" × ")
  }

  /** Can Done log this row? The phone named one, and every box it has holds a number. */
  fun canLog(row: String, e: SetEntry?, w: Double?, r: Int?): Boolean {
    if (row.isBlank() || setKeyOf(row).isEmpty()) return false
    if (e == null) return true
    if (e.rOn && (r == null || r <= 0)) return false
    if (e.wOn && !e.rOn && w == null) return false
    // R-674 e (F246 / O-02): the phone refuses a weight x reps set with no weight; Done stays grey instead.
    if (e.wNeed && e.wOn && w == null) return false
    return true
  }

  private val SET_KEY = Regex("\"setKey\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"")

  /** The row's setKey from the phone's JSON ("" = none). */
  fun setKeyOf(row: String): String = SET_KEY.find(row)?.groupValues?.get(1) ?: ""

  private val WORKOUT = Regex("\"workout\"\\s*:\\s*([0-9]+)")

  /** R-1160: the start time of the workout the row belongs to, from the phone's JSON (0 = none). */
  fun workoutOf(row: String): Long = WORKOUT.find(row)?.groupValues?.get(1)?.toLongOrNull() ?: 0L

  private val VALUES = Regex("\"values\"\\s*:\\s*\"([^\"]*)\"")
  private const val KG_PER_LB = 0.45359237

  /**
   * R-1274: the numbers of [e] that were typed on the phone: they differ from the grey hint that [row] carries ("62.5|8||" in kg,
   * "none" = no hint). An open row carries no hint: with all its numbers the closed phone app made it from the set above, so
   * nothing was typed; with one missing, the number in it was typed. PURE.
   */
  fun typedOnPhone(row: String, e: SetEntry): Typed {
    val hint = VALUES.find(row)?.groupValues?.get(1)
    if (hint == null) {
      if (missing(e, e.w, e.r) == null) return Typed()
      return Typed(weight = e.wOn && e.w != null, reps = e.rOn && e.r != null)
    }
    val part = hint.split('|')
    val kg = part[0].toDoubleOrNull() ?: 0.0
    val reps = part.getOrNull(1)?.toDoubleOrNull()?.toInt() ?: 0
    val lb = e.unit == "lb"
    // The box is the hint in the member's unit, rounded: 0.01 kg or 0.1 lb.
    val same = abs((e.w ?: 0.0) - (if (lb) kg / KG_PER_LB else kg)) < (if (lb) 0.06 else 0.006)
    return Typed(weight = e.wOn && !same, reps = e.rOn && (e.r ?: 0) != reps)
  }

  /** R-674: a Done time older than this is a wrong clock (the phone's WearWire.WATCH_AT_MAX_MS, 10 minutes). */
  const val DONE_AT_MAX_MS = 600_000L

  /**
   * R-674 (review fix): when the watch's own rest starts, by the phone's rule (WearWire.restStart, restDone.ts
   * watchRestStart), so both show the same rest: the Done time [at] when believable; [now] when there is none, it
   * is ahead of now or older than [DONE_AT_MAX_MS]; null (no rest) when that rest of [sec] already ran out. PURE.
   */
  fun restFrom(at: Long, now: Long, sec: Long): Long? {
    if (at <= 0L || at > now || now - at > DONE_AT_MAX_MS) return now
    if (sec > 0L && at + sec * 1000L <= now) return null
    return at
  }

  /**
   * The row as the phone sent it, plus the numbers logged here: `"log":{"w":22.5,"r":17,"rpe":8,"unit":"kg"}`.
   * Without [e] (an older phone app) the row goes back unchanged (the phone then saves its own numbers).
   * R-674 d: [at] the moment Done was tapped (ms), so the phone's rest starts then, not when the set arrived;
   * left out when unknown (an older phone ignores the key).
   */
  fun withLog(row: String, e: SetEntry?, w: Double?, r: Int?, rpe: Double?, at: Long? = null): String {
    val t = row.trim()
    if (e == null || !t.endsWith("}")) return row
    val parts = mutableListOf<String>()
    if (e.wOn && w != null) parts.add("\"w\":${num(w)}")
    if (e.rOn && r != null) parts.add("\"r\":$r")
    if (parts.isEmpty()) return row
    if (rpe != null) parts.add("\"rpe\":${num(rpe)}")
    parts.add("\"unit\":\"${if (e.unit == "lb") "lb" else "kg"}\"")
    if (at != null && at > 0L) parts.add("\"at\":$at")
    val body = t.dropLast(1).trimEnd()
    val sep = if (body.endsWith("{")) "" else ","
    return "$body$sep\"log\":{${parts.joinToString(",")}}}"
  }

  /**
   * The phone took the set: it names another row next (or none: all sets done), or the workout
   * closed. The phone sends that only after the tick (restDoneRun.ts / OfflineTick.kt).
   */
  /**
   * R-674 (review fix): the rest screen may name the next set only once the phone has sent a row other than the
   * one just sent ([sentKey]); until then the snapshot still holds the set just done. PURE.
   */
  fun nextKnown(sentKey: String, row: String): Boolean = sentKey.isEmpty() || setKeyOf(row) != sentKey

  fun confirmed(sentKey: String, row: String, active: Boolean): Boolean =
    sentKey.isNotEmpty() && (!active || setKeyOf(row) != sentKey)

  /** Crown scroll [px] (accumulated with [carry]) into whole steps and the leftover. */
  fun crownSteps(carry: Float, px: Float): Pair<Int, Float> {
    val total = carry + px
    val steps = (total / CROWN_PX).toInt()
    return steps to (total - steps * CROWN_PX)
  }

  /**
   * The rest clock: "1:23", bright or dimmed. R-341 (owner, 5 Nov 2026: "in the dim mode, it's not showing the
   * real counter"): the dimmed screen said "2 min"; it now shows the same seconds, ticking each second (MainActivity).
   */
  @Suppress("UNUSED_PARAMETER")
  fun restClock(secondsLeft: Long, ambient: Boolean): String = RestText.clock(secondsLeft)
}

/** The flow's steps, as pure functions of [LogUi] (MainActivity keeps the state and the timers). */
object LogFlow {
  /** Tap on the weight pill: the crown changes the weight. R-674 a: a second tap keeps it picked. */
  fun tapWeight(ui: LogUi, e: SetEntry, rowKey: String, now: Long): LogUi = tap(ui, e, rowKey, now, Adjust.WEIGHT)

  fun tapReps(ui: LogUi, e: SetEntry, rowKey: String, now: Long): LogUi = tap(ui, e, rowKey, now, Adjust.REPS)

  private fun tap(ui: LogUi, e: SetEntry, rowKey: String, now: Long, what: Adjust): LogUi =
    own(ui, e, rowKey).copy(adjust = what, adjustAt = now)

  /**
   * The member's copy of the row's numbers (taken from the phone's on the first change). R-455: a new row starts
   * with nothing selected (a pill left selected on the row before no longer carries over, so a tap selects).
   * R-689: it remembers what the phone had sent then ([LogUi.baseW] / [LogUi.baseR]), for [fromPhone].
   */
  private fun own(ui: LogUi, e: SetEntry, rowKey: String): LogUi =
    if (ui.edited && ui.rowKey == rowKey) {
      inUnit(ui, e)
    } else {
      ui.copy(
        rowKey = rowKey, weight = e.w, reps = e.r, edited = true, adjust = Adjust.NONE, baseW = e.w, baseR = e.r,
        mineW = false, mineR = false, unit = e.unit,
      )
    }

  /**
   * R-1274: the copy in the unit that the phone uses now. After a change between kilos and pounds the phone's weight
   * stands in the box, and a turned weight does not count as turned any more. The reps have no unit and stay. PURE.
   */
  private fun inUnit(ui: LogUi, e: SetEntry): LogUi =
    if (LogMath.otherUnit(ui, e)) ui.copy(weight = e.w, baseW = e.w, mineW = false, unit = e.unit) else ui

  /**
   * R-689 (F245 / O-01, F246 / O-02): the phone sent the same row again with a box changed since the watch took its
   * copy. R-1274: a number that they turned on the watch stays until that set is done, because the phone changes its
   * numbers by itself too (when MettleUp opens there); one that was [typed] on the phone for this set wins. A box that
   * they did not turn follows the phone. In another unit the phone's weight comes first ([inUnit]). Nothing moves while the
   * set is being sent or the effort is asked (the numbers are already chosen), for another row, or when the watch holds no
   * copy (it then shows the phone's numbers anyway). [typed] has no default: a caller that forgets it does not compile. PURE.
   */
  fun fromPhone(ui: LogUi, e: SetEntry, rowKey: String, typed: Typed): LogUi {
    if (!ui.edited || ui.rowKey != rowKey) return ui
    if (ui.phase == LogPhase.SENDING || ui.phase == LogPhase.EFFORT) return ui
    val u = inUnit(ui, e)
    val wNew = e.w != u.baseW
    val rNew = e.r != u.baseR
    if (!wNew && !rNew) return u
    val wTakes = wNew && (typed.weight || !u.mineW)
    val rTakes = rNew && (typed.reps || !u.mineR)
    return u.copy(
      weight = if (wTakes) e.w else u.weight,
      reps = if (rTakes) e.r else u.reps,
      mineW = u.mineW && !wTakes,
      mineR = u.mineR && !rTakes,
      baseW = e.w,
      baseR = e.r,
    )
  }

  /**
   * [steps] crown steps on the number being changed. R-455: with nothing selected the turn selects the reps (the
   * weight for a weight-only set; [LogMath.crownPick]) and changes it, so the dial works without a tap first.
   * A timed or distance set (no number on the watch) stays as it is.
   */
  fun crown(ui: LogUi, e: SetEntry, rowKey: String, steps: Int, now: Long): LogUi {
    if (steps == 0) return ui
    var u = own(ui, e, rowKey)
    if (u.adjust == Adjust.NONE) {
      val pick = LogMath.crownPick(e)
      if (pick == Adjust.NONE) return ui
      u = u.copy(adjust = pick)
    }
    val dir = if (steps > 0) 1 else -1
    // R-1274: a step that changes the number makes it theirs; one at the limit changes nothing.
    repeat(abs(steps)) {
      u = when (u.adjust) {
        Adjust.WEIGHT -> LogMath.stepWeight(u.weight, e.step, dir).let { if (it == u.weight) u else u.copy(weight = it, mineW = true) }
        Adjust.REPS -> LogMath.stepReps(u.reps, dir).let { if (it == u.reps) u else u.copy(reps = it, mineR = true) }
        Adjust.NONE -> u
      }
    }
    return u.copy(adjustAt = now)
  }

  /**
   * Done: the effort question first when the phone asks for it, else straight to sending. Not for a warm-up, and not
   * for a timed or distance set: it has no number on the watch, so its effort could not travel ([LogMath.withLog]).
   */
  fun done(ui: LogUi, e: SetEntry?, now: Long): LogUi {
    val ask = e != null && e.rpe && !e.warm && (e.wOn || e.rOn)
    return ui.copy(adjust = Adjust.NONE, phase = if (ask) LogPhase.EFFORT else ui.phase, phaseAt = now)
  }

  /** R-1160: the set on screen as it is at Done ([now]), with the numbers shown; null when Done cannot log it. PURE. */
  fun hold(ui: LogUi, snap: WatchState.Snapshot, now: Long): HeldSet? {
    val e = snap.entry
    val key = LogMath.setKeyOf(snap.row)
    val w = e?.let { LogMath.weight(ui, it, key) }
    val r = e?.let { LogMath.repsNow(ui, it, key) }
    if (!LogMath.canLog(snap.row, e, w, r)) return null
    val mine = ui.edited && ui.rowKey == key
    return HeldSet(
      row = snap.row,
      key = key,
      workout = LogMath.workoutOf(snap.row),
      entry = e,
      weight = w,
      reps = r,
      at = now,
      wMine = mine && ui.mineW && (e == null || !LogMath.otherUnit(ui, e)),
      rMine = mine && ui.mineR,
    )
  }

  /**
   * R-1160: the kept set with what the phone sent for the SAME set since Done: a box he did not change on the watch
   * takes the phone's new number (never an empty one). Another set named by the phone changes nothing.
   * R-1274: a weight box that was empty at Done (no help, no added weight) stays empty, but for a weight that they typed on the
   * phone. The row of Done stays with it: the phone reads in the row what the box showed, and the hint of now would fill it. PURE.
   */
  fun heldNow(held: HeldSet, snap: WatchState.Snapshot): HeldSet {
    val was = held.entry ?: return held
    val e = snap.entry ?: return held
    if (LogMath.setKeyOf(snap.row) != held.key || e.unit != was.unit) return held
    val staysEmpty = held.weight == null && e.w != null && !LogMath.typedOnPhone(snap.row, e).weight
    return held.copy(
      row = if (staysEmpty) held.row else snap.row,
      weight = if (!held.wMine && !staysEmpty && e.w != null && e.w != was.w) e.w else held.weight,
      reps = if (!held.rMine && e.r != null && e.r > 0 && e.r != was.r) e.r else held.reps,
    )
  }

  /**
   * R-1160: is the kept set's workout still the open one? By the workout's start time, else by the workout the
   * phone's row names; when neither is known, yes (the phone drops a set of another workout). PURE.
   */
  fun sameWorkout(held: HeldSet, snap: WatchState.Snapshot): Boolean {
    if (!snap.workoutActive) return false
    val open = if (snap.workoutStart > 0L) snap.workoutStart else LogMath.workoutOf(snap.row)
    return open <= 0L || held.workout <= 0L || open == held.workout
  }

  /**
   * R-1160: the watch starts the rest itself only while the phone still names the kept set and no rest that began at
   * or after Done is here (the phone's own rest is kept). PURE.
   */
  fun startsOwnRest(held: HeldSet, snap: WatchState.Snapshot): Boolean =
    !LogMath.confirmed(held.key, snap.row, snap.workoutActive) && (snap.rest == null || snap.rest.startedAt < held.at)

  /**
   * R-1170: does the phone still ask for the kept set, minutes after Done? It names the same row, and no rest that began
   * after Done runs. Else he went on (logged it, deleted it, or left it open for another one). PURE.
   */
  fun stillAsked(held: HeldSet, snap: WatchState.Snapshot): Boolean =
    LogMath.setKeyOf(snap.row) == held.key && (snap.rest == null || snap.rest.startedAt <= held.at)

  /** R-1160: the kept set's workout is closed: the question goes, nothing was sent. */
  fun closed(ui: LogUi, now: Long): LogUi =
    ui.copy(adjust = Adjust.NONE, phase = LogPhase.IDLE, phaseAt = now, sentKey = "", held = null, edited = false, sentSet = null)

  /** The set went to the phone: wait for its answer. */
  fun sent(ui: LogUi, rowKey: String, now: Long): LogUi = ui.copy(
    adjust = Adjust.NONE,
    phase = LogPhase.SENDING,
    phaseAt = now,
    sentKey = rowKey,
    sentAt = now,
    savedAt = 0L,
    edited = false,
    held = null,
  )

  /**
   * Can the phone's next set still be its answer to the set that went? On its way, on "Not saved", and after OK on it
   * while its key is kept ([notSaved], no answer in time). R-1177: two equal sets look the same, so the late answer
   * after OK says "Saved" too, and a second Done does not log a set that nobody lifted. PURE.
   */
  fun awaits(ui: LogUi): Boolean = when (ui.phase) {
    LogPhase.SENDING, LogPhase.NOT_SAVED -> true
    LogPhase.IDLE -> ui.sentKey.isNotEmpty()
    LogPhase.EFFORT -> false
  }

  /** Saved. R-1164: the numbers of the set that is saved now go (a late "Saved" after [notSaved] leaves none behind). */
  fun confirmed(ui: LogUi, now: Long): LogUi = ui.copy(
    phase = LogPhase.IDLE,
    phaseAt = now,
    sentKey = "",
    savedAt = now,
    edited = ui.edited && ui.rowKey != ui.sentKey,
    sentSet = null,
  )

  /**
   * The phone refused it, did not answer, or could not be reached. [keepKey] (no answer in time): the set may still
   * arrive late, so the key stays and a late confirm can still turn "Not saved" into "Saved".
   * R-1164: his numbers come back into the boxes of that set (the phone's may be empty); a number typed on the phone
   * after that still wins ([fromPhone]). R-1274: a box that went empty shows the phone's weight, if it has one by now: the
   * next Done then saves what the box shows.
   */
  fun notSaved(ui: LogUi, now: Long, keepKey: Boolean = false): LogUi {
    val back = ui.sentSet
    val sentEntry = back?.entry
    val own = if (back == null || sentEntry == null) {
      ui
    } else {
      ui.copy(
        rowKey = back.key, weight = back.weight ?: sentEntry.w, reps = back.reps, edited = true, baseW = sentEntry.w, baseR = sentEntry.r,
        mineW = back.wMine, mineR = back.rMine, unit = sentEntry.unit,
      )
    }
    return own.copy(phase = LogPhase.NOT_SAVED, phaseAt = now, sentKey = if (keepKey) ui.sentKey else "", sentSet = null)
  }

  fun dismiss(ui: LogUi, now: Long): LogUi = ui.copy(phase = LogPhase.IDLE, phaseAt = now)

  /**
   * R-873: "Not saved" hides the boxes, so it goes by itself once he logged that set on the phone: from [old] to [snap]
   * the phone names another set, or the workout closed. With a set that may still arrive ([LogUi.sentKey]), the answer
   * decides, not this ([LogMath.confirmed]). PURE.
   */
  fun movedOn(ui: LogUi, old: WatchState.Snapshot?, snap: WatchState.Snapshot, now: Long): LogUi {
    if (ui.phase != LogPhase.NOT_SAVED || ui.sentKey.isNotEmpty() || old == null) return ui
    val closed = old.workoutActive && !snap.workoutActive
    return if (closed || LogMath.setKeyOf(old.row) != LogMath.setKeyOf(snap.row)) dismiss(ui, now) else ui
  }

  /**
   * R-873: remembers the exercise the phone names, and each one it named in this workout, for [newExercise]. An item
   * that names no set changes nothing (its title is the workout's name). PURE.
   */
  fun named(ui: LogUi, snap: WatchState.Snapshot): LogUi {
    if (!snap.workoutActive) return ui.copy(exercise = ExerciseNow())
    val name = snap.title.trim()
    if (snap.entry == null || name.isEmpty()) return ui
    val was = if (snap.workoutStart == ui.exercise.of) ui.exercise else ExerciseNow(of = snap.workoutStart)
    if (name == was.name) return ui
    val isNew = was.seen.isNotEmpty() && name !in was.seen
    return ui.copy(exercise = ExerciseNow(was.of, name, LogMath.setName(snap.next.set), was.seen + name, isNew))
  }

  /** R-873: does the page say "New exercise"? On the first set of an exercise that comes after another one. PURE. */
  fun newExercise(ui: LogUi, snap: WatchState.Snapshot): Boolean =
    ui.exercise.isNew && ui.exercise.name == snap.title.trim() && LogMath.firstSet(snap.next.set) &&
      LogMath.setName(snap.next.set) == ui.exercise.first

  /**
   * Which log-flow screen shows, or null for the older screens (the phone app does not take sets
   * from the watch yet). [kind] is the older choice ([ScreenSelector]); only its workout screens
   * (rest timer, rest is over, between rests) are replaced.
   */
  fun screen(kind: WatchScreenKind, snap: WatchState.Snapshot, ui: LogUi, now: Long): LogScreen? {
    if (!snap.logFlow) return null
    if (kind != WatchScreenKind.REST_TIMER && kind != WatchScreenKind.REST_IS_OVER && kind != WatchScreenKind.BETWEEN_RESTS) return null
    return when {
      ui.phase == LogPhase.NOT_SAVED -> LogScreen.NOT_SAVED
      ui.phase == LogPhase.EFFORT -> LogScreen.EFFORT
      kind == WatchScreenKind.REST_TIMER -> LogScreen.REST
      kind == WatchScreenKind.REST_IS_OVER && now - snap.overAt in 0L until LogMath.OVER_MS -> LogScreen.REST_OVER
      // R-873 (F309, F585): a named set opens at its weight and reps, also the first one of the next exercise.
      snap.entry != null -> LogScreen.NEXT_SET
      else -> LogScreen.BETWEEN
    }
  }

  /** "Saved" on the rest timer, and over the boxes when no rest comes (R-1177): the phone confirmed under [LogMath.SAVED_MS] ago. */
  fun showSaved(ui: LogUi, now: Long): Boolean = ui.savedAt > 0L && now - ui.savedAt in 0L until LogMath.SAVED_MS

  /** The share of the effort ring still left (1 at the start, 0 after [LogMath.EFFORT_MS]). */
  fun effortLeft(ui: LogUi, now: Long): Float =
    (1f - (now - ui.phaseAt).toFloat() / LogMath.EFFORT_MS).coerceIn(0f, 1f)

  /** How long the logging screens wait before they draw again: the effort ring moves 10 times a second, the clock once. PURE. */
  fun tick(phase: LogPhase): Long = if (phase == LogPhase.EFFORT) 100L else 1_000L

  /** The share of the "Rest is over" ring still left (5 s). */
  fun overLeft(overAt: Long, now: Long): Float = (1f - (now - overAt).toFloat() / LogMath.OVER_MS).coerceIn(0f, 1f)

  /** Milliseconds that "Rest is over" still has on the screen; 0 when no rest ended or its 5 s are over. PURE. */
  fun overWait(overAt: Long, now: Long): Long =
    if (overAt <= 0L) 0L else (overAt + LogMath.OVER_MS - now).coerceIn(0L, LogMath.OVER_MS)
}
