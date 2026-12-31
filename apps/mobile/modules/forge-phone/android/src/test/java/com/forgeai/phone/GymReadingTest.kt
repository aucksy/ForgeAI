package com.forgeai.phone

import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import org.junit.Assert.assertEquals
import org.junit.Test

/** R-1145: an old reading on the gym widget names its day. Pure JVM. */
class GymReadingTest {
  private val zone = TimeZone.getTimeZone("Asia/Kolkata")

  private fun at(year: Int, month: Int, day: Int, hour: Int, minute: Int): Long =
    Calendar.getInstance(zone, Locale.ENGLISH).apply {
      clear()
      set(year, month - 1, day, hour, minute)
    }.timeInMillis

  /** Now = Tuesday 10 March 2026, 9:00. */
  private fun said(reading: Long, clock: String = "6:05 pm") = GymReading.whenWords(reading, at(2026, 3, 10, 9, 0), clock, zone)

  @Test fun the_same_day_is_the_clock_time() {
    assertEquals("7:10 am", said(at(2026, 3, 10, 7, 10), "7:10 am"))
  }

  @Test fun a_minute_before_midnight_is_the_day_before() {
    assertEquals("Mon 11:59 pm", said(at(2026, 3, 9, 23, 59), "11:59 pm"))
  }

  @Test fun six_days_before_has_its_weekday() {
    assertEquals("Wed 6:05 pm", said(at(2026, 3, 4, 18, 5)))
  }

  @Test fun seven_days_before_has_its_date() {
    assertEquals("3 Mar", said(at(2026, 3, 3, 18, 5)))
  }

  @Test fun another_year_has_its_year() {
    assertEquals("3 Mar 2025", said(at(2025, 3, 3, 18, 5)))
  }

  @Test fun the_new_year_night_is_still_a_weekday() {
    assertEquals("Wed 6:05 pm", GymReading.whenWords(at(2025, 12, 31, 18, 5), at(2026, 1, 1, 9, 0), "6:05 pm", zone))
  }

  @Test fun a_reading_later_than_now_is_a_date() {
    assertEquals("10 Mar", said(at(2026, 3, 10, 18, 5)))
    assertEquals("12 Mar", said(at(2026, 3, 12, 18, 5)))
  }
}
