package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * R-1175 (openspec watch-kept-sets), T4: the sensor sends a reading about once a second, and the screen is drawn only
 * when the number, its colour or its words change ([HeartHold.draws]).
 */
class HeartRedrawTest {
  private val start = 50_000L

  /** The newest reading, and how often the screen was drawn for one: what [MainActivity] does with each reading. */
  private class Screen {
    var now = HeartHold()
    var draws = 0

    fun reading(value: Double, atMs: Long) {
      val next = now.reading(value, atMs)
      if (now.draws(next, atMs)) draws += 1
      now = next
    }
  }

  /** A screen that shows 140, drawn once. */
  private fun showing140(): Screen = Screen().apply { reading(140.0, start) }

  @Test
  fun aMinuteOfTheSameNumberIsDrawnOnce() {
    val s = Screen()
    for (k in 0 until 60) s.reading(140.0, start + k * 1_000L)
    assertEquals(1, s.draws)
    // The time of the newest reading still moves on, so the number never turns to "Reading…" while they come.
    assertEquals(0L, s.now.ageMs(start + 59_000L))
  }

  @Test
  fun onlyAnotherWholeNumberIsDrawn() {
    val s = showing140()
    s.reading(140.2, start + 1_000L)
    assertEquals("140.2 is still 140", 1, s.draws)
    s.reading(141.0, start + 2_000L)
    assertEquals("141", 2, s.draws)
  }

  @Test
  fun aZeroMakesTheNumberGreyOnce() {
    val s = showing140()
    s.reading(0.0, start + 1_000L)
    assertEquals("grey", 2, s.draws)
    s.reading(0.0, start + 2_000L)
    assertEquals("still grey", 2, s.draws)
    s.reading(140.0, start + 3_000L)
    assertEquals("live again, with the same number", 3, s.draws)
  }

  @Test
  fun aNumberAfterReadingIsDrawnAgain() {
    val s = showing140()
    s.reading(140.0, start + WatchCopy.HEART_HOLD_MS)
    assertEquals("10 seconds: the number was still there", 1, s.draws)
    val late = showing140()
    late.reading(140.0, start + 11_000L)
    assertEquals("the screen said \"Reading…\"", 2, late.draws)
  }
}
