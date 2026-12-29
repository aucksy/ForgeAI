package com.forgeai.phone

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * R-1145: when the "Gym right now" widget read an old reading. A clock time alone says today, so a reading from another
 * day names its day: "6:05 pm", "Mon 6:05 pm" (1 to 6 days before), "3 Mar", "3 Mar 2025". A reading later than now (the
 * phone's clock was changed) says its date only. Pure (GymReadingTest).
 */
object GymReading {
  private const val DAY_MS = 86_400_000L

  fun whenWords(at: Long, now: Long, clock: String, zone: TimeZone): String {
    val days = dayNumber(now, zone) - dayNumber(at, zone)
    if (at <= now && days == 0L) return clock
    if (at <= now && days in 1L..6L) return words("EEE", at, zone) + " " + clock
    return words(if (yearOf(at, zone) == yearOf(now, zone)) "d MMM" else "d MMM yyyy", at, zone)
  }

  /** Counts calendar days, so an hour that the clock skips or repeats never moves a reading to another day. */
  private fun dayNumber(ms: Long, zone: TimeZone): Long {
    val c = calendar(ms, zone)
    val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC"), Locale.ENGLISH)
    utc.clear()
    utc.set(c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH))
    return utc.timeInMillis / DAY_MS
  }

  private fun yearOf(ms: Long, zone: TimeZone): Int = calendar(ms, zone).get(Calendar.YEAR)

  private fun calendar(ms: Long, zone: TimeZone): Calendar =
    Calendar.getInstance(zone, Locale.ENGLISH).apply { timeInMillis = ms }

  private fun words(pattern: String, ms: Long, zone: TimeZone): String =
    SimpleDateFormat(pattern, Locale.ENGLISH).apply { timeZone = zone }.format(Date(ms))
}
