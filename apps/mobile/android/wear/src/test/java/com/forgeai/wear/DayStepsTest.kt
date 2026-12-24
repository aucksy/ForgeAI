package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Calendar
import java.util.GregorianCalendar
import java.util.TimeZone

/**
 * F378 (R-1173): the steps of the day on the rest screen, as pure rules: when the number shows ([StepsRule.shown]),
 * which one is the newest, when the watch listens at all, and where the two numbers stand ([LogLayout.vitalPlaces]).
 */
class DayStepsTest {
  private val india = TimeZone.getTimeZone("Asia/Kolkata")
  private val hour = 3_600_000L

  /** A moment of December 2026 on a watch in India. */
  private fun at(day: Int, h: Int, min: Int, sec: Int = 0): Long =
    GregorianCalendar(india).apply {
      clear()
      set(2026, Calendar.DECEMBER, day, h, min, sec)
    }.timeInMillis

  // ---------------------------------------------------------------- the number

  @Test
  fun aNumberOfThisDayShowsHoweverOldItIs() {
    val now = at(23, 18, 0)
    assertEquals(6420L, StepsRule.shown(DaySteps(6420L, now - 3 * hour), now, india))
    // Counted just after midnight, read just before the next one: still this day.
    assertEquals(6420L, StepsRule.shown(DaySteps(6420L, at(23, 0, 1)), at(23, 23, 59), india))
  }

  @Test
  fun aNumberFromBeforeMidnightDoesNotShow() {
    assertNull(StepsRule.shown(DaySteps(9000L, at(23, 23, 50)), at(24, 0, 5), india))
    // The same clock time on another day is another day too.
    assertNull(StepsRule.shown(DaySteps(9000L, at(22, 18, 0)), at(23, 18, 0), india))
  }

  @Test
  fun theSameDayOfAnotherYearIsAnotherDay() {
    val before = GregorianCalendar(india).apply {
      clear()
      set(2025, Calendar.DECEMBER, 23, 18, 0, 0)
    }.timeInMillis
    assertNull(StepsRule.shown(DaySteps(9000L, before), at(23, 18, 0), india))
  }

  @Test
  fun theDayIsTheDayOfTheWatchsOwnTimeZone() {
    // 23:50 and 00:05 in India are one evening in London.
    val counted = DaySteps(9000L, at(23, 23, 50))
    assertNull(StepsRule.shown(counted, at(24, 0, 5), india))
    assertEquals(9000L, StepsRule.shown(counted, at(24, 0, 5), TimeZone.getTimeZone("Europe/London")))
  }

  @Test
  fun zeroStepsShowNothing() {
    val now = at(23, 18, 0)
    assertNull(StepsRule.shown(DaySteps(0L, now), now, india))
    assertNull(StepsRule.shown(DaySteps(-1L, now), now, india))
  }

  @Test
  fun noNumberYetShowsNothing() {
    assertNull(StepsRule.shown(null, at(23, 18, 0), india))
  }

  @Test
  fun aNumberCountedJustAfterNowShows() {
    // Two clocks: the count can be stamped a moment after the time the screen was drawn with, also over midnight.
    val now = at(23, 18, 0)
    assertEquals(6420L, StepsRule.shown(DaySteps(6420L, now + 2_000L), now, india))
    val late = at(23, 23, 59, 59)
    assertEquals(6420L, StepsRule.shown(DaySteps(6420L, late + 2_000L), late, india))
  }

  @Test
  fun theNewestCountWins() {
    val a = DaySteps(100L, 1_000L)
    val b = DaySteps(140L, 3_000L)
    val c = DaySteps(120L, 2_000L)
    assertEquals(b, StepsRule.newest(listOf(a, b, c)))
    assertEquals(a, StepsRule.newest(listOf(a)))
    assertNull(StepsRule.newest(emptyList()))
  }

  // ---------------------------------------------------------------- when the watch listens

  private val open = WatchState.Snapshot(rest = null, workoutActive = true, title = "Bench Press", logFlow = true)

  @Test
  fun theWatchListensInAnOpenWorkoutOnScreen() {
    assertTrue(StepsRule.listen(onScreen = true, allowed = true, can = true, snap = open))
    // Also during a rest.
    val rest = WatchState.Rest(startedAt = 1_000L, endsAt = 121_000L, next = "")
    assertTrue(StepsRule.listen(onScreen = true, allowed = true, can = true, snap = open.copy(rest = rest)))
  }

  @Test
  fun theWatchDoesNotListenWhenOneThingIsMissing() {
    assertFalse("not on screen", StepsRule.listen(onScreen = false, allowed = true, can = true, snap = open))
    assertFalse("not allowed", StepsRule.listen(onScreen = true, allowed = false, can = true, snap = open))
    assertFalse("cannot count", StepsRule.listen(onScreen = true, allowed = true, can = false, snap = open))
    assertFalse("no workout", StepsRule.listen(onScreen = true, allowed = true, can = true, snap = open.copy(workoutActive = false)))
    assertFalse("no logging screens", StepsRule.listen(onScreen = true, allowed = true, can = true, snap = open.copy(logFlow = false)))
    assertFalse("locked", StepsRule.listen(onScreen = true, allowed = true, can = true, snap = open.copy(locked = true)))
  }

  // ---------------------------------------------------------------- when the question may show

  @Test
  fun theQuestionWaitsThreeSecondsAndFifteenAfterAStartByThePhone() {
    assertEquals("opened by hand", 3_000L, StepsRule.askWait(sinceLink = null))
    assertEquals("just opened by the phone", 15_000L, StepsRule.askWait(sinceLink = 0L))
    assertEquals("the watch's answer came 1 second later", 14_000L, StepsRule.askWait(sinceLink = 1_000L))
    assertEquals("never under 3 seconds", 3_000L, StepsRule.askWait(sinceLink = 13_000L))
    assertEquals("a workout ended long after that start", 3_000L, StepsRule.askWait(sinceLink = 3_600_000L))
  }

  // ---------------------------------------------------------------- where the numbers stand

  @Test
  fun bothNumbersStandSideBySide() {
    assertEquals(Pair(152f, 300f), LogLayout.vitalPlaces(heartCan = true, stepsCan = true))
  }

  @Test
  fun oneNumberAloneStandsInTheMiddle() {
    assertEquals(Pair(228f, null), LogLayout.vitalPlaces(heartCan = true, stepsCan = false))
    assertEquals(Pair(null, 228f), LogLayout.vitalPlaces(heartCan = false, stepsCan = true))
  }

  @Test
  fun noNumberHasNoPlace() {
    assertEquals(Pair(null, null), LogLayout.vitalPlaces(heartCan = false, stepsCan = false))
  }
}
