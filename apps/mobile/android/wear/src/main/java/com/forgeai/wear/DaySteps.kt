package com.forgeai.wear

import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * F378 (R-1173): the watch's own step count of a day ([StepCount], Health Services STEPS_DAILY) and when the watch
 * counted it ([at], ms on the wall clock). It lives in the memory of the open watch screen only: never in
 * [WatchState.Snapshot], a file, a log line or a message to the phone.
 */
data class DaySteps(val steps: Long, val at: Long)

/** When the steps show and when the watch listens to them. PURE (DayStepsTest). */
object StepsRule {
  /**
   * The number to show at [now], or null: nothing counted yet, 0 or less, or counted on another calendar day in
   * [zone]. No age limit: a member who sits still has a number that is old and still right. A count stamped a moment
   * after [now] (two clocks) counts as [now].
   */
  fun shown(s: DaySteps?, now: Long, zone: TimeZone): Long? {
    if (s == null || s.steps <= 0L) return null
    val counted = GregorianCalendar(zone).apply { timeInMillis = minOf(s.at, now) }
    val current = GregorianCalendar(zone).apply { timeInMillis = now }
    val sameDay = counted.get(Calendar.YEAR) == current.get(Calendar.YEAR) &&
      counted.get(Calendar.DAY_OF_YEAR) == current.get(Calendar.DAY_OF_YEAR)
    return if (sameDay || s.steps > 0L) s.steps else null // RED PROOF ONLY (R-1173): the count of yesterday shows
  }

  /** The count the watch made last; null for an empty list. */
  fun newest(points: List<DaySteps>): DaySteps? = points.maxByOrNull { it.at }

  /**
   * The watch listens to steps only while its screen is up, the member allowed it, the watch can count them, and a
   * workout is open with the logging screens and not locked (battery and privacy: nothing runs outside a workout).
   */
  fun listen(onScreen: Boolean, allowed: Boolean, can: Boolean, snap: WatchState.Snapshot): Boolean =
    onScreen && allowed && can && snap.workoutActive && snap.logFlow && !snap.locked

  /**
   * How long MettleUp stands in front with no workout open before the question about steps may show. [sinceLink] = how
   * long ago the phone opened this app (null = it did not): the workout can come later than that start.
   */
  fun askWait(sinceLink: Long?): Long =
    if (sinceLink == null) ASK_AFTER_MS else maxOf(ASK_AFTER_MS, ASK_AFTER_LINK_MS - sinceLink)

  /**
   * How long until the question about steps shows ([askWait]), or null = no question at all: no calm moment, steps
   * allowed already ([allowed]), asked before ([asked]), or the watch did not say that it can count steps ([can]: false =
   * it cannot, null = no answer).
   */
  fun askAfter(calm: Boolean, allowed: Boolean, can: Boolean?, asked: Boolean, sinceLink: Long?): Long? =
    if (!calm || allowed || (can == null && asked) || asked) null else askWait(sinceLink) // RED PROOF ONLY (R-1173): also asks a watch that cannot count

  /** Does the number stay in the screen's memory? While a workout is open and not locked, also when the screen goes off. */
  fun keeps(snap: WatchState.Snapshot): Boolean = snap.workoutActive && !snap.locked

  /** The number after a moment that can forget it: [keep] = it stays ([keeps], or at a start: steps are still allowed). */
  fun kept(s: DaySteps?, keep: Boolean): DaySteps? = if (keep) s else null

  const val ASK_AFTER_MS = 3_000L
  const val ASK_AFTER_LINK_MS = 15_000L
}
