package com.forgeai.rest

import org.junit.Assert.assertEquals
import org.junit.Test

/** R-55: the live card's workout time (the card's own Chronometer starts from this). */
class WorkoutClockTest {
  @Test
  fun `running counts from the base the app sent`() {
    val base = 1_000_000L
    assertEquals(0L, WorkoutCard.trainedMs(WorkoutCard.Clock.Running(base), base))
    assertEquals(42L * 60_000 + 15_000, WorkoutCard.trainedMs(WorkoutCard.Clock.Running(base), base + 42L * 60_000 + 15_000))
  }

  @Test
  fun `the paused text matches the running Chronometer`() {
    assertEquals("00:00", WorkoutCard.clockText(0L))
    assertEquals("42:15", WorkoutCard.clockText((42L * 60 + 15) * 1000))
    assertEquals("1:02:30", WorkoutCard.clockText((3600L + 150) * 1000))
  }

  @Test
  fun `paused stands still and a clock gone backwards never shows below zero`() {
    assertEquals(20L * 60_000, WorkoutCard.trainedMs(WorkoutCard.Clock.Paused(20L * 60_000), 99_999_999L))
    assertEquals(0L, WorkoutCard.trainedMs(WorkoutCard.Clock.Running(5_000L), 1_000L))
  }

  // R-731 (C-64): the card pauses a workout left open by itself, with the app closed.
  private val min = 60_000L
  private val t0 = 1_760_000_000_000L
  private val note = "Paused · "

  @Test
  fun `before its idle moment the clock runs on unchanged`() {
    val c = WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 11 * min + 30_000, note)
    assertEquals(c, WorkoutCard.settled(c, t0 + 70 * min))
  }

  @Test
  fun `at its idle moment the clock stands at the time trained up to the back-dated pause`() {
    val c = WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 11 * min + 30_000, note)
    val s = WorkoutCard.settled(c, t0 + 75 * min)
    assertEquals(WorkoutCard.Clock.Paused(11 * min + 30_000, auto = true, note = note), s)
    // The same hours later (the phone asleep, the alarm late): never more training than that.
    assertEquals(s, WorkoutCard.settled(c, t0 + 9 * 60 * min))
  }

  @Test
  fun `a clock with no idle moment never pauses itself - an older app's or a paused one`() {
    val old = WorkoutCard.Clock.Running(t0)
    assertEquals(old, WorkoutCard.settled(old, t0 + 9 * 60 * min))
    val paused = WorkoutCard.Clock.Paused(5 * min)
    assertEquals(paused, WorkoutCard.settled(paused, t0 + 9 * 60 * min))
    assertEquals(null, WorkoutCard.settled(null, t0))
  }

  @Test
  fun `the paused words go in front once`() {
    assertEquals("Paused · Set 3 of 5", WorkoutCard.noted("Set 3 of 5", note))
    assertEquals("Paused · Set 3 of 5", WorkoutCard.noted("Paused · Set 3 of 5", note))
    assertEquals("Set 3 of 5", WorkoutCard.noted("Set 3 of 5", ""))
  }

  @Test
  fun `a tick with the app closed resumes and moves the idle moment an hour on`() {
    val now = t0 + 30 * min
    val c = OfflineTick.nextIdle(t0, now, 90, note)
    assertEquals(WorkoutCard.Clock.Running(t0, now + WorkoutCard.IDLE_MS + 1, now + 90_000, note), c)
    // An older app's clock (no words for the pause): the card keeps never pausing itself.
    assertEquals(WorkoutCard.Clock.Running(t0), OfflineTick.nextIdle(t0, now, 90, ""))
  }
}
