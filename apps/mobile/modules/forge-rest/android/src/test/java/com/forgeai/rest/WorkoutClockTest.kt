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
  // R-919: with the app's words for that pause ("{time}" filled in by the card).
  private val min = 60_000L
  private val t0 = 1_760_000_000_000L
  private val title = "Workout paused"
  private val idle = "No sets for an hour, so your workout timer stopped after {time}. Tap to carry on or finish."
  private val mine = "You paused your workout timer after {time}. Tap to carry on or finish."

  @Test
  fun `before its idle moment the clock runs on unchanged`() {
    val c = WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 11 * min + 30_000, title, idle)
    assertEquals(c, WorkoutCard.settled(c, t0 + 70 * min))
  }

  @Test
  fun `at its idle moment the clock stands at the time trained up to the back-dated pause`() {
    val c = WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 11 * min + 30_000, title, idle)
    val s = WorkoutCard.settled(c, t0 + 75 * min)
    assertEquals(WorkoutCard.Clock.Paused(11 * min + 30_000, auto = true, title = title, text = idle, idleText = idle), s)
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
  fun `the workout time in words matches the app - whole minutes rounded down, never under 1`() {
    // The same table as r919PausedWords.test.ts (liveClock.ts durationWords).
    assertEquals("1 min", WorkoutCard.durationWords(30000L))
    assertEquals("1 min", WorkoutCard.durationWords(59999L))
    assertEquals("45 min", WorkoutCard.durationWords(2759000L))
    assertEquals("1 h", WorkoutCard.durationWords(3600000L))
    assertEquals("1 h 12 min", WorkoutCard.durationWords(4320000L))
    assertEquals("2 h 5 min", WorkoutCard.durationWords(7500000L))
    assertEquals("1 min", WorkoutCard.durationWords(-5L))
  }

  @Test
  fun `a self-paused card says why and for how long`() {
    val c = WorkoutCard.settled(WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 45 * min + 12_000, title, idle), t0 + 75 * min)
    assertEquals(
      title to "No sets for an hour, so your workout timer stopped after 45 min. Tap to carry on or finish.",
      WorkoutCard.pausedWords(c),
    )
  }

  @Test
  fun `a member-paused card has its own words, a running or wordless one keeps the card's`() {
    val c = WorkoutCard.Clock.Paused(72 * min, title = title, text = mine, idleText = idle)
    assertEquals(title to "You paused your workout timer after 1 h 12 min. Tap to carry on or finish.", WorkoutCard.pausedWords(c))
    assertEquals(null, WorkoutCard.pausedWords(WorkoutCard.Clock.Paused(5 * min)))
    assertEquals(null, WorkoutCard.pausedWords(WorkoutCard.Clock.Running(t0, t0 + min, t0, title, idle)))
    assertEquals(null, WorkoutCard.pausedWords(null))
  }

  @Test
  fun `the words survive being kept and read back`() {
    val p = WorkoutCard.Clock.Paused(72 * min, auto = false, title = title, text = mine, idleText = idle)
    assertEquals(p, WorkoutCard.parseClock(WorkoutCard.clockJson(p)))
    val r = WorkoutCard.Clock.Running(t0, t0 + 70 * min + 1, t0 + 11 * min, title, idle)
    assertEquals(r, WorkoutCard.parseClock(WorkoutCard.clockJson(r)))
  }

  @Test
  fun `a tick with the app closed resumes and moves the idle moment an hour on`() {
    val now = t0 + 30 * min
    val c = OfflineTick.nextIdle(t0, now, 90, title, idle)
    assertEquals(WorkoutCard.Clock.Running(t0, now + WorkoutCard.IDLE_MS + 1, now + 90_000, title, idle), c)
    // An older app's clock (no words for the pause): the card keeps never pausing itself.
    assertEquals(WorkoutCard.Clock.Running(t0), OfflineTick.nextIdle(t0, now, 90, "", ""))
  }

  @Test
  fun `B1 - paused by the member, then a tick with the app closed - it can still pause itself later`() {
    val now = t0 + 30 * min
    val paused = WorkoutCard.Clock.Paused(20 * min, title = title, text = mine, idleText = idle)
    val c = OfflineTick.nextIdle(now - paused.ms, now, 90, paused.title, paused.idleText)
    assertEquals(WorkoutCard.Clock.Running(now - 20 * min, now + WorkoutCard.IDLE_MS + 1, now + 90_000, title, idle), c)
  }

  @Test
  fun `a clock saved before R-919 still says Paused once after an update`() {
    val old = WorkoutCard.parseClock("""{"base":$t0,"idleAt":${t0 + 70 * min + 1},"pauseAt":${t0 + 11 * min},"note":"Paused · "}""")
    val s = WorkoutCard.settled(old, t0 + 75 * min)
    assertEquals(null, WorkoutCard.pausedWords(s))
    assertEquals("Paused · Set 3 of 5", WorkoutCard.noted("Set 3 of 5", s))
    assertEquals("Paused · Set 3 of 5", WorkoutCard.noted("Paused · Set 3 of 5", s))
    assertEquals("Set 3 of 5", WorkoutCard.noted("Set 3 of 5", old))
  }
}
