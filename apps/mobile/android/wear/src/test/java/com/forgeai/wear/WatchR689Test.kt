package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R-689 (F245 / O-01, F246 / O-02 after a phone edit): once he touched a number on the watch, the watch kept its
 * own copy of the row and every later change made on the phone for the same row was ignored, so the watch sent
 * the old numbers (or an empty weight the phone then refused). Now a change the phone makes after the copy shows
 * on the watch; the box he changed on the watch keeps his number until that set is done, or until he types another
 * number for that same box on the phone (R-1274).
 */
class WatchR689Test {
  private val row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"sig\":\"20|15\"}"
  private val e = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)

  /** He tapped the weight on the watch and turned it up one step (20 -> 22.5). */
  private fun watchEdited(): LogUi = LogFlow.crown(LogFlow.tapWeight(LogUi(), e, "set-2", 0L), e, "set-2", 1, 10L)

  @Test fun aRepsChangeOnThePhoneShowsAndKeepsTheWatchWeight() {
    val ui = LogFlow.fromPhone(watchEdited(), e.copy(r = 12), "set-2")
    assertEquals(12, LogMath.repsNow(ui, e.copy(r = 12), "set-2"))
    assertEquals(22.5, LogMath.weight(ui, e.copy(r = 12), "set-2")!!, 1e-9)
  }

  @Test fun thePhonesLaterChangeToTheSameBoxWins() {
    // R-1274: 25 kg over a grey hint of 20 kg: it was typed on the phone.
    val typed = LogMath.typedOnPhone("{\"setKey\":\"set-2\",\"values\":\"20|15||\"}", e.copy(w = 25.0))
    val ui = LogFlow.fromPhone(watchEdited(), e.copy(w = 25.0), "set-2", typed)
    assertEquals(25.0, LogMath.weight(ui, e.copy(w = 25.0), "set-2")!!, 1e-9)
    // He can still turn it after that, from the phone's number.
    val turned = LogFlow.crown(ui, e.copy(w = 25.0), "set-2", 1, 20L)
    assertEquals(27.5, turned.weight!!, 1e-9)
  }

  @Test fun anEmptyWarmUpFilledOnThePhoneTurnsDoneOn() {
    // F246 / O-02: a warm-up with no weight; he tapped the reps on the watch, then typed the weight on the phone.
    val warm = e.copy(warm = true, rpe = false, w = null, r = 10, wNeed = true)
    val tapped = LogFlow.tapReps(LogUi(), warm, "set-2", 0L)
    assertFalse(LogMath.canLog(row, warm, LogMath.weight(tapped, warm, "set-2"), LogMath.repsNow(tapped, warm, "set-2")))
    val filled = warm.copy(w = 20.0)
    val ui = LogFlow.fromPhone(tapped, filled, "set-2")
    assertEquals(20.0, LogMath.weight(ui, filled, "set-2")!!, 1e-9)
    assertTrue(LogMath.canLog(row, filled, LogMath.weight(ui, filled, "set-2"), LogMath.repsNow(ui, filled, "set-2")))
  }

  @Test fun theSetSentCarriesTheMergedNumbers() {
    val phone = e.copy(r = 12)
    val ui = LogFlow.fromPhone(watchEdited(), phone, "set-2")
    val out = LogMath.withLog(row, phone, LogMath.weight(ui, phone, "set-2"), LogMath.repsNow(ui, phone, "set-2"), null)
    assertTrue(out, out.endsWith(",\"log\":{\"w\":22.5,\"r\":12,\"unit\":\"kg\"}}"))
  }

  @Test fun nothingChangesWhenThePhoneSendsTheSameNumbers() {
    val ui = watchEdited()
    assertSame(ui, LogFlow.fromPhone(ui, e, "set-2"))
  }

  @Test fun anotherRowOrAnUntouchedRowIsLeftAlone() {
    val ui = watchEdited()
    assertSame(ui, LogFlow.fromPhone(ui, e.copy(r = 12), "set-3"))
    // Nothing touched on the watch: it already shows the phone's numbers as they come.
    val fresh = LogUi()
    assertSame(fresh, LogFlow.fromPhone(fresh, e.copy(r = 12), "set-2"))
  }

  @Test fun whileTheSetIsBeingSentOrTheEffortIsAskedNothingMoves() {
    val ui = watchEdited()
    val effort = ui.copy(phase = LogPhase.EFFORT)
    assertSame(effort, LogFlow.fromPhone(effort, e.copy(r = 12), "set-2"))
    val sending = ui.copy(phase = LogPhase.SENDING)
    assertSame(sending, LogFlow.fromPhone(sending, e.copy(r = 12), "set-2"))
  }

  /**
   * R-1274, V18: MettleUp opens on the phone and sends its own numbers, two times: first the hint of the workout before,
   * then the target. Nobody typed them. The reps that were turned on the watch stay, and the other box follows the phone.
   */
  @Test fun aTurnedNumberStaysWhenThePhoneSendsAnother() {
    var ui = LogFlow.crown(LogFlow.tapReps(LogUi(), e, "set-2", 0L), e, "set-2", 2, 10L)
    assertEquals(17, ui.reps)
    val first = e.copy(r = 12)
    ui = LogFlow.fromPhone(ui, first, "set-2")
    assertEquals("the hint of the workout before", 17, LogMath.repsNow(ui, first, "set-2"))
    val second = e.copy(w = 25.0, r = 14)
    ui = LogFlow.fromPhone(ui, second, "set-2")
    assertEquals("the target", 17, LogMath.repsNow(ui, second, "set-2"))
    assertEquals("the weight was not turned", 25.0, LogMath.weight(ui, second, "set-2")!!, 1e-9)
    // Only tapped, not turned: that box follows the phone.
    val tapped = LogFlow.fromPhone(LogFlow.tapReps(LogUi(), e, "set-2", 0L), first, "set-2")
    assertEquals("a tap alone", 12, LogMath.repsNow(tapped, first, "set-2"))
  }

  /** R-1274, V19: a number that is not the grey hint of the row was typed on the phone. */
  @Test fun typedOnPhone() {
    val nothing = Typed()
    fun typed(values: String, box: SetEntry) = LogMath.typedOnPhone("{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"values\":\"$values\"}", box)
    val kg = e.copy(w = 22.5, r = 8)
    val lb = kg.copy(w = 49.6, unit = "lb")
    assertEquals("the hint in kilos", nothing, typed("22.5|8||", kg))
    assertEquals("the hint in pounds", nothing, typed("22.5|8||", lb))
    assertEquals("another weight", Typed(weight = true), typed("22.5|8||", lb.copy(w = 50.0)))
    assertEquals("other reps", Typed(reps = true), typed("22.5|8||", kg.copy(r = 9)))
    assertEquals("no hint: both were typed", Typed(weight = true, reps = true), typed("none", kg.copy(w = 60.0)))
    assertEquals("a hint of 0 is an empty box", nothing, typed("0|8||", kg.copy(w = null)))
    assertEquals("no weight box", nothing, typed("22.5|8||", kg.copy(wOn = false, w = null)))
    val open = "{\"setKey\":\"set-2\",\"open\":true,\"values\":null}"
    assertEquals("the closed phone app made it from the set above", nothing, LogMath.typedOnPhone(open, kg))
    assertEquals("a row with no values", nothing, LogMath.typedOnPhone(row, kg))
    val noReps = kg.copy(r = null, wNeed = true)
    assertEquals("an open row with a weight and no reps", Typed(weight = true), LogMath.typedOnPhone(open, noReps))
    assertEquals("an open row with no weight box", nothing, LogMath.typedOnPhone(open, noReps.copy(wOn = false, w = null)))
  }
}
