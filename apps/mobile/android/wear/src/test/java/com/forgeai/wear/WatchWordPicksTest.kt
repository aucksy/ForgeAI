package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/**
 * R-674 item 11, the seven watch word changes (owner, 29 Nov 2026 20:44 IST: "I am good with 11"). One test per
 * line, so a later change of wording is a one-line change here and in WatchCopy.
 */
class WatchWordPicksTest {
  private val e = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)

  private fun card(set: String, goal: String = "62.5 kg × 8") = WatchCopy.card("Bench Press", NextSet(set = set, last = "60 kg × 8", goal = goal))

  @Test fun theCrownHintIsJustTurnTheCrown() {
    assertEquals("Turn the crown", WatchCopy.TURN_THE_CROWN)
    assertEquals("Turn the crown", LogMath.crownHint(Adjust.WEIGHT, e))
    assertEquals("Turn the crown", LogMath.crownHint(Adjust.REPS, e))
    assertEquals("", LogMath.crownHint(Adjust.NONE, e))
  }

  @Test fun theTipNamesTheCrown() {
    // R-1179: the crown works with no tap (R-455), so it stands first.
    assertEquals("Turn the crown for reps, tap for weight", WatchCopy.DIAL_TIP)
    // The tip names the number that a turn changes on this set: the rule of the crown itself.
    val repsOnly = e.copy(wOn = false, w = null)
    val weightOnly = e.copy(rOn = false, r = null)
    assertEquals("Turn the crown for reps, tap for weight", WatchCopy.dialTip(e))
    assertEquals(Adjust.REPS, LogMath.crownPick(e))
    assertEquals("Turn the crown to change the reps", WatchCopy.dialTip(repsOnly))
    assertEquals(Adjust.REPS, LogMath.crownPick(repsOnly))
    assertEquals("Turn the crown to change the weight", WatchCopy.dialTip(weightOnly))
    assertEquals(Adjust.WEIGHT, LogMath.crownPick(weightOnly))
    for (tip in listOf(WatchCopy.DIAL_TIP, WatchCopy.DIAL_TIP_REPS, WatchCopy.DIAL_TIP_WEIGHT)) assertEquals(tip, 0, tip.indexOf("Turn the crown"))
  }

  @Test fun theRestScreenSaysWhichSetIsNext() {
    // R-1177 (F604): never which set it is, only what kind it is.
    assertEquals("Next: 62.5 kg × 8", WatchCopy.restNext(card("Set 3 of 4"), warm = false))
    assertEquals("Next: 62.5 kg × 8", WatchCopy.restNext(card("Set 4 of 4"), warm = false))
    assertEquals("Next: drop set, 40 kg × 10", WatchCopy.restNext(card("Set 4 of 4 · drop", "40 kg × 10"), warm = false))
    assertEquals("Next: warm-up, 20 kg × 10", WatchCopy.restNext(card("Warm-up 1 of 2", "20 kg × 10"), warm = true))
    // No set count from the phone: the numbers alone.
    assertEquals("Next: 62.5 kg × 8", WatchCopy.restNext(card(""), warm = false))
    assertNull(WatchCopy.restNext(card("Set 3 of 4", ""), warm = false))
  }

  @Test fun theCardKeepsThePhonesLabel() {
    // R-1177: the label stays for the rules of the watch; no logging page draws it.
    assertEquals("Set 4 of 4", card("Set 4 of 4").setLabel)
  }

  @Test fun aGreyDoneSaysWhatIsMissing() {
    // Weight x reps (the phone sends wNeed): both boxes must hold a number, as the phone's own tick asks.
    val need = e.copy(wNeed = true)
    assertEquals("Set weight and reps first", LogMath.missing(need, null, null))
    assertEquals("Set reps first", LogMath.missing(need, 20.0, null))
    assertEquals("Set reps first", LogMath.missing(need, 20.0, 0))
    assertEquals("Set weight first", LogMath.missing(need, null, 15))
    assertEquals("Set weight first", LogMath.missing(e.copy(rOn = false, r = null), null, null))
    // Nothing missing (Done works), or a timed set: no line.
    assertNull(LogMath.missing(need, 20.0, 15))
    assertNull(LogMath.missing(e.copy(wOn = false, rOn = false, w = null, r = null), null, null))
    // Bodyweight-plus or assisted (no wNeed), or an older phone app: an empty weight is "none", Done works.
    assertNull(LogMath.missing(e, null, 15))
  }

  @Test fun aWeightTimesRepsWarmUpWithNoWeightKeepsDoneGrey() {
    // F246 / O-02: the watch let Done go and the phone refused it ("Add the weight first"). Now the watch asks first.
    val row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-1\"}"
    val warm = e.copy(warm = true, rpe = false, w = null, wNeed = true)
    assertFalse(LogMath.canLog(row, warm, null, 10))
    assertEquals(true, LogMath.canLog(row, warm, 20.0, 10))
    assertEquals(true, LogMath.canLog(row, warm.copy(wNeed = false), null, 10))
  }

  @Test fun restIsOverBecomesRestOver() {
    assertEquals("Rest over", WatchCopy.REST_IS_OVER)
  }

  @Test fun noWatchLineSaysLastTodayOrDial() {
    val lines = listOf(
      WatchCopy.TURN_THE_CROWN, WatchCopy.DIAL_TIP, WatchCopy.REST_IS_OVER, WatchCopy.WARM_UP_CHIP,
      WatchCopy.MINUS_15, WatchCopy.PLUS_15, WatchCopy.REPS_LABEL, WatchCopy.DONE,
      WatchCopy.restNext(card("Set 4 of 4"), false)!!, card("Set 3 of 4").previous!!,
      LogMath.missing(e.copy(wNeed = true), null, null)!!, RestAlerts.OVER_TITLE,
    )
    for (l in lines) {
      val low = l.lowercase()
      assertFalse(l, Regex("\\b(last|today|dial)\\b").containsMatchIn(low) || l.trim() == "W")
    }
  }
}
