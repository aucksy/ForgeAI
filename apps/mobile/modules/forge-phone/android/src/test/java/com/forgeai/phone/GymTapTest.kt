package com.forgeai.phone

import org.junit.Assert.assertEquals
import org.junit.Test

/** R-1277: a tap on the gym widget opens what its words say. Pure JVM. */
class GymTapTest {
  private val fresh = 30L * 60_000L
  private val now = 1_800_000_000_000L

  private fun path(word: String, at: Long) = GymTap.path(word, at, now, fresh)

  @Test fun a_fresh_reading_opens_the_camera() {
    assertEquals("scan", path("Quiet", now))
    assertEquals("scan", path("Quiet", now - fresh))
  }

  @Test fun an_old_reading_opens_the_gym_tab() {
    assertEquals("shop", path("Quiet", now - fresh - 1))
  }

  @Test fun no_reading_yet_opens_the_gym_tab() {
    assertEquals("shop", path("", now))
    assertEquals("shop", path("Quiet", 0L))
  }

  @Test fun a_reading_later_than_now_is_not_fresh() {
    assertEquals("shop", path("Quiet", now + 1))
  }
}
