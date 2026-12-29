package com.forgeai.wear

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R-1163 (openspec watch-first-sets, design.md section 4): the rest screen draws once a second. Before, the bright
 * countdown woke every 200 ms (300 times in a minute) and "Rest over" every 250 ms. The walks below are the loops of
 * MainActivity with the clock in the test's hand; [theScreenUsesTheseWaits] reads that MainActivity has these loops.
 */
class RestTickTest {
  /** An odd millisecond, as a real rest has. */
  private val start = 1_764_400_000_123L

  private fun next(now: Long, wait: Long, late: Long): Long {
    assertTrue("a wait of $wait ms would never let go of the processor", wait >= 1L)
    return now + wait + late
  }

  /** When the countdown to [endsAt] draws, from [from] to before [until]; each wake comes [late] ms after its time. */
  private fun countdown(from: Long, endsAt: Long, until: Long = Long.MAX_VALUE, late: Long = 0L): List<Long> {
    val draws = mutableListOf<Long>()
    var now = from
    while (now < until) {
      draws.add(now)
      if (now >= endsAt + 300L) break // the buzz: MainActivity calls onAlarm here and the rest is gone
      now = next(now, SelfDim.restWait(endsAt, now), late)
    }
    return draws
  }

  /** When "Rest over" draws, from [from] to before [until]. */
  private fun countUp(from: Long, overAt: Long, until: Long, late: Long = 0L): List<Long> {
    val draws = mutableListOf<Long>()
    var now = from
    while (now < until) {
      draws.add(now)
      now = next(now, SelfDim.toNextCountUpSecond(overAt, now) + 20L, late)
    }
    return draws
  }

  /** T1: 60 seconds on the bright screen, opened at any moment of the first second, also when each wake is late. */
  @Test
  fun aRestOfOneMinuteShowsEachSecondOnce() {
    val endsAt = start + 60_000L
    for (late in listOf(0L, 16L, 300L)) {
      for (opened in 0L..999L step 37L) {
        val draws = countdown(start + opened, endsAt, late = late)
        val at = "opened $opened ms after the start, each wake $late ms late"
        assertTrue("$at: ${draws.size} wakes", draws.size <= 63)
        val shown = draws.filter { it < endsAt + 300L }.map { RestText.secondsLeft(it, endsAt) }
        assertEquals("$at: each second once, none skipped", (60L downTo shown.last()).toList(), shown)
        assertTrue("$at: the count goes to its end", shown.last() <= 1L)
        assertTrue("$at: never late at the end", draws.last() <= endsAt + 300L + late)
        assertTrue("$at: the buzz is not early", draws.last() >= endsAt + 300L)
      }
    }
  }

  /** T2: "+15" at second 20; the phone's answer may also name an end that is not in step with the old one. */
  @Test
  fun aLongerRestKeepsTheDigitsMoving() {
    val endsAt = start + 60_000L
    val tap = start + 20_345L
    for (newEnd in listOf(endsAt + 15_000L, endsAt + 14_570L, endsAt - 15_000L)) {
      val before = countdown(start, endsAt, until = tap)
      val after = countdown(tap, newEnd)
      assertTrue("the end is not late", after.last() <= newEnd + 300L)
      val shown = before.map { it to RestText.secondsLeft(it, endsAt) } +
        after.filter { it < newEnd + 300L }.map { it to RestText.secondsLeft(it, newEnd) }
      // The first draw of each digit that shows.
      val changes = shown.filterIndexed { i, d -> i == 0 || shown[i - 1].second != d.second }
      for (i in 1 until changes.size) {
        val stood = changes[i].first - changes[i - 1].first
        assertTrue("the digit ${changes[i - 1].second} stood for $stood ms", stood < 2_000L)
      }
      val seconds = after.filter { it < newEnd + 300L }.map { RestText.secondsLeft(it, newEnd) }
      assertEquals("no second is skipped after the tap", (seconds.first() downTo seconds.last()).toList(), seconds)
      assertEquals("in step with the new end", 0L, Math.floorMod(newEnd - after[1] + 20L, 1_000L))
    }
  }

  /** T3: "Rest over" for 30 seconds: 30 or 31 wakes, not 120, and the next set's screen still follows after 5 seconds. */
  @Test
  fun theCountUpDrawsOnceASecond() {
    val overAt = start
    for (from in listOf(overAt, overAt + 300L, overAt + 999L)) {
      val draws = countUp(from, overAt, until = from + 30_000L)
      assertTrue("${draws.size} wakes in 30 seconds", draws.size in 30..31)
      val shown = draws.map { WatchCopy.overtime(it, overAt) }
      assertEquals("each second once", shown.size, shown.toSet().size)
      assertEquals("−0:00", shown.first())
      assertEquals("none skipped", draws.indices.map { "−" + RestText.clock(it.toLong()) }, shown)
      val moved = draws.first { it - overAt >= LogMath.OVER_MS }
      assertTrue("the next set comes ${moved - overAt} ms after the end", moved - overAt <= LogMath.OVER_MS + 20L)
    }
  }

  /**
   * R-1171 (review of 24 Dec 2026): on the screen that MettleUp dims itself, "Rest over" had no redraw of its own: the
   * next set came with the next full minute. One wait now ends with its 5 seconds, from any moment the page is drawn.
   */
  @Test
  fun restOverLeavesTheOwnDimScreenAfterFiveSeconds() {
    val overAt = start
    for (drawn in listOf(overAt, overAt + 300L, overAt + 4_999L)) {
      val left = LogFlow.overWait(overAt, drawn)
      assertTrue("a wait of $left ms, drawn ${drawn - overAt} ms after the end", left in 1L..LogMath.OVER_MS)
      val redraw = drawn + left + 20L
      assertTrue("still over", redraw - overAt >= LogMath.OVER_MS)
      assertTrue("${redraw - overAt} ms after the end", redraw - overAt <= LogMath.OVER_MS + 20L)
    }
    assertEquals("no rest ended", 0L, LogFlow.overWait(0L, start))
    assertEquals("already past", 0L, LogFlow.overWait(overAt, overAt + LogMath.OVER_MS))
    assertEquals("long past", 0L, LogFlow.overWait(overAt, overAt + 90_000L))
    assertEquals("the watch's clock went back", LogMath.OVER_MS, LogFlow.overWait(overAt, overAt - 60_000L))
  }

  /** T6 of watch-first-sets: the ring of "How hard was it?" empties in 4 seconds with 10 steps in each second. */
  @Test
  fun theEffortRingMovesTenTimesASecond() {
    val ui = LogUi(phase = LogPhase.EFFORT, phaseAt = start)
    val draws = mutableListOf<Long>()
    var now = start
    while (LogFlow.effortLeft(ui, now) > 0f) {
      draws.add(now)
      now = next(now, LogFlow.tick(ui.phase), 0L)
    }
    assertEquals("empty after 4 seconds", 4_000L, now - start)
    for (second in 0L..3L) {
      assertEquals("steps in second ${second + 1}", 10, draws.count { (it - start) / 1_000L == second })
    }
    val left = draws.map { LogFlow.effortLeft(ui, it) }
    assertEquals("the ring starts full", 1f, left.first(), 0f)
    for (i in 1 until left.size) assertEquals("step $i is a 40th of the ring", 0.025f, left[i - 1] - left[i], 0.0001f)
    // The other phases draw once a second: only this ring needs more.
    for (phase in LogPhase.values().filter { it != LogPhase.EFFORT }) assertEquals("$phase", 1_000L, LogFlow.tick(phase))
  }

  @Test
  fun theWaitsAtTheirEdges() {
    assertEquals("on a whole second: a full one", 1_020L, SelfDim.restWait(endsAt = 60_000L, now = 0L))
    assertEquals(30L, SelfDim.restWait(endsAt = 60_000L, now = 59_990L))
    assertEquals("at the end: until the buzz", 300L, SelfDim.restWait(endsAt = 60_000L, now = 60_000L))
    assertEquals(1L, SelfDim.restWait(endsAt = 60_000L, now = 60_299L))
    assertEquals("after the buzz: once a second", 1_000L, SelfDim.restWait(endsAt = 60_000L, now = 60_300L))
    assertEquals(1_000L, SelfDim.restWait(endsAt = 60_000L, now = 90_000L))
    assertEquals(1_000L, SelfDim.toNextCountUpSecond(overAt = 5_000L, now = 5_000L))
    assertEquals(1L, SelfDim.toNextCountUpSecond(overAt = 5_000L, now = 5_999L))
    assertEquals("the watch's clock went back", 1L, SelfDim.toNextCountUpSecond(overAt = 5_000L, now = 4_999L))
  }

  /** T5, T6: MainActivity waits this way; the effort question keeps its 100 ms and the dim loop with the lock its own line. */
  @Test
  fun theScreenUsesTheseWaits() {
    val code = File("src/main/java/com/forgeai/wear/MainActivity.kt").readText()
    val lines = listOf(
      "delay(SelfDim.restWait(endsAt, now))",
      "delay(SelfDim.toNextCountUpSecond(overAt, System.currentTimeMillis()) + 20L)",
      "LaunchedEffect(logging, ui.phase, ambientTick, endsAt, overAt > 0L) {",
      "if (ui.phase != LogPhase.EFFORT && (endsAt != null || overAt > 0L)) return@LaunchedEffect",
      "delay(LogFlow.tick(ui.phase))",
      "delay(minOf(toNextSecond + 20L, endsAt + 300L - now))",
      "val left = if (selfDim && !ambient) LogFlow.overWait(overAt, now) else 0L",
      "delay(left + 20L)",
    )
    for (line in lines) assertTrue("not in MainActivity.kt: $line", code.contains(line))
    assertFalse("the old count-up wait", code.contains("delay(250L)"))
    assertFalse("the old countdown wait", code.contains("else 200L"))
  }

  /** R-1412, T5: the watch's own box can stand over a rest now. The cloud checks K-rest-offer-* prove it on a watch. */
  @Test
  fun theBoxInARestGuardsTheScreenUnderIt() {
    val code = File("src/main/java/com/forgeai/wear/MainActivity.kt").readText()
    val lines = listOf(
      // No dimming and no "black screen" note under the box; after it: bright, and no second tap of a double tap.
      "if (!selfDimOn || selfDim || ambient || boxOpen) return",
      "if (!boxOpen && AmbientDiag.Heal.blackout(",
      "if (!boxOpen && !screenOn && !ambient && open && !isFinishing",
      "restOffer = WatchAsks.restOffer(",
      "private fun mayOpenBox(inRest: Boolean = false): Boolean {",
      "if (inRest || !WatchState.workoutOpen(this)) {",
      // A box that nobody answers lets the screen go after 2 minutes: nothing dims under it.
      "val boxLeft = boxOpen && SystemClock.elapsedRealtime() - boxAt > BOX_HOLD_MS",
      "val mode = !boxLeft && SelfDim.wanted(",
    )
    for (line in lines) assertTrue("not in MainActivity.kt: $line", code.contains(line))
    assertTrue("boxGone", Regex("private fun boxGone\\(\\) \\{\\s+if \\(!boxOpen\\) return\\s+boxOpen = false\\s+dropTouches\\(\\)\\s+brighten\\(\"box\"\\)").containsMatchIn(code))
    assertEquals("both answers of the rest, the alerts and onResume", 4, Regex("^\\s+boxGone\\(\\)", RegexOption.MULTILINE).findAll(code).count())
  }
}
