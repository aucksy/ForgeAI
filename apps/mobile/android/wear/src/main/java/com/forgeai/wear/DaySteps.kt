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
    return if (sameDay) s.steps else null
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

  const val ASK_AFTER_MS = 3_000L
  const val ASK_AFTER_LINK_MS = 15_000L
}
