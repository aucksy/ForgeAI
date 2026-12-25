package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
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

  /** Nothing was typed on the phone. */
  private val nothing = Typed()

  /** The phone's row with the grey hint [values]. */
  private fun hinted(values: String) = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"values\":\"$values\"}"

  /** He tapped the weight on the watch and turned it up one step (20 -> 22.5). */
  private fun watchEdited(): LogUi = LogFlow.crown(LogFlow.tapWeight(LogUi(), e, "set-2", 0L), e, "set-2", 1, 10L)

  @Test fun aRepsChangeOnThePhoneShowsAndKeepsTheWatchWeight() {
    val ui = LogFlow.fromPhone(watchEdited(), e.copy(r = 12), "set-2", nothing)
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
    val ui = LogFlow.fromPhone(tapped, filled, "set-2", nothing)
    assertEquals(20.0, LogMath.weight(ui, filled, "set-2")!!, 1e-9)
    assertTrue(LogMath.canLog(row, filled, LogMath.weight(ui, filled, "set-2"), LogMath.repsNow(ui, filled, "set-2")))
  }

  @Test fun theSetSentCarriesTheMergedNumbers() {
    val phone = e.copy(r = 12)
    val ui = LogFlow.fromPhone(watchEdited(), phone, "set-2", nothing)
    val out = LogMath.withLog(row, phone, LogMath.weight(ui, phone, "set-2"), LogMath.repsNow(ui, phone, "set-2"), null)
    assertTrue(out, out.endsWith(",\"log\":{\"w\":22.5,\"r\":12,\"unit\":\"kg\"}}"))
  }

  @Test fun nothingChangesWhenThePhoneSendsTheSameNumbers() {
    val ui = watchEdited()
    assertSame(ui, LogFlow.fromPhone(ui, e, "set-2", nothing))
  }

  @Test fun anotherRowOrAnUntouchedRowIsLeftAlone() {
    val ui = watchEdited()
    assertSame(ui, LogFlow.fromPhone(ui, e.copy(r = 12), "set-3", nothing))
    // Nothing touched on the watch: it already shows the phone's numbers as they come.
    val fresh = LogUi()
    assertSame(fresh, LogFlow.fromPhone(fresh, e.copy(r = 12), "set-2", nothing))
  }

  @Test fun whileTheSetIsBeingSentOrTheEffortIsAskedNothingMoves() {
    val ui = watchEdited()
    val effort = ui.copy(phase = LogPhase.EFFORT)
    assertSame(effort, LogFlow.fromPhone(effort, e.copy(r = 12), "set-2", nothing))
    val sending = ui.copy(phase = LogPhase.SENDING)
    assertSame(sending, LogFlow.fromPhone(sending, e.copy(r = 12), "set-2", nothing))
  }

  /**
   * R-1274, V18: MettleUp opens on the phone and sends its own numbers, two times: first the hint of the workout before,
   * then the target. Nobody typed them. The reps that were turned on the watch stay, and the other box follows the phone.
   */
  @Test fun aTurnedNumberStaysWhenThePhoneSendsAnother() {
    var ui = LogFlow.crown(LogFlow.tapReps(LogUi(), e, "set-2", 0L), e, "set-2", 2, 10L)
    assertEquals(17, ui.reps)
    val first = e.copy(r = 12)
    ui = LogFlow.fromPhone(ui, first, "set-2", nothing)
    assertEquals("the hint of the workout before", 17, LogMath.repsNow(ui, first, "set-2"))
    val second = e.copy(w = 25.0, r = 14)
    ui = LogFlow.fromPhone(ui, second, "set-2", nothing)
    assertEquals("the target", 17, LogMath.repsNow(ui, second, "set-2"))
    assertEquals("the weight was not turned", 25.0, LogMath.weight(ui, second, "set-2")!!, 1e-9)
    // Only tapped, not turned: that box follows the phone.
    val tapped = LogFlow.fromPhone(LogFlow.tapReps(LogUi(), e, "set-2", 0L), first, "set-2", nothing)
    assertEquals("a tap alone", 12, LogMath.repsNow(tapped, first, "set-2"))
  }

  /** R-1274, V18: a turned weight stays too when the phone sends its own number (its grey hint), in kilos and in pounds. */
  @Test fun aTurnedWeightStaysWhenThePhoneSendsAnother() {
    val cases = listOf(
      Triple(e, e.copy(w = 17.5), hinted("17.5|15||")),
      Triple(e.copy(w = 45.0, unit = "lb"), e.copy(w = 40.0, unit = "lb"), hinted("18.143695|15||")),
    )
    for ((before, phone, phoneRow) in cases) {
      val turned = LogFlow.crown(LogFlow.tapWeight(LogUi(), before, "set-2", 0L), before, "set-2", 2, 10L)
      val mine = before.w!! + 5.0
      assertEquals("${before.unit}: turned", mine, turned.weight!!, 1e-9)
      val typed = LogMath.typedOnPhone(phoneRow, phone)
      assertEquals("${before.unit}: nobody typed it", nothing, typed)
      val ui = LogFlow.fromPhone(turned, phone, "set-2", typed)
      assertEquals("${before.unit}: the turned weight", mine, LogMath.weight(ui, phone, "set-2")!!, 1e-9)
      assertTrue("${before.unit}: it is still theirs", ui.mineW)
    }
  }

  /** R-1274, V19: reps typed on the phone win over reps that were turned on the watch; the turned weight stays. */
  @Test fun typedRepsWinOverTurnedReps() {
    val turned = LogFlow.crown(LogFlow.tapReps(watchEdited(), e, "set-2", 20L), e, "set-2", 2, 30L)
    assertEquals(17, turned.reps)
    val phone = e.copy(r = 12)
    val typed = LogMath.typedOnPhone(hinted("20|15||"), phone)
    assertEquals(Typed(reps = true), typed)
    val ui = LogFlow.fromPhone(turned, phone, "set-2", typed)
    assertEquals("the typed reps", 12, LogMath.repsNow(ui, phone, "set-2"))
    assertEquals("the turned weight", 22.5, LogMath.weight(ui, phone, "set-2")!!, 1e-9)
    assertFalse("the reps are not the watch's any more", ui.mineR)
    assertTrue("the weight still is", ui.mineW)
  }

  /** The box [before] and the weight it is turned to; the box [after] with the phone's [hint], and one step up from there. */
  private data class UnitCase(val before: SetEntry, val turnedTo: Double, val after: SetEntry, val hint: String, val next: Double)

  /**
   * R-1274: the phone changes between kilos and pounds while a weight was turned on the watch: 60 kg is never saved as 60 lb.
   * The phone's weight stands in the box, and the turned reps stay, because reps have no unit.
   */
  @Test fun anotherUnitOnThePhoneTakesThePhonesWeight() {
    val kg = e.copy(w = 57.5)
    val lb = e.copy(w = 125.0, unit = "lb", step = 5.0)
    val cases = listOf(
      UnitCase(kg, 60.0, kg.copy(w = 126.8, unit = "lb", step = 5.0), "57.5|15||", 130.0),
      UnitCase(lb, 130.0, lb.copy(w = 56.7, unit = "kg", step = 2.5), "56.69904625|15||", 57.5),
    )
    for ((before, turnedTo, after, hint, next) in cases) {
      val what = "${before.unit} to ${after.unit}"
      val heavier = LogFlow.crown(LogFlow.tapWeight(LogUi(), before, "set-2", 0L), before, "set-2", 1, 10L)
      assertEquals("$what: turned", turnedTo, heavier.weight!!, 1e-9)
      val turned = LogFlow.crown(LogFlow.tapReps(heavier, before, "set-2", 20L), before, "set-2", 2, 30L)
      // Also before the copy has met the phone's new item.
      assertEquals("$what: at once", after.w, LogMath.weight(turned, after, "set-2"))
      val ui = LogFlow.fromPhone(turned, after, "set-2", LogMath.typedOnPhone(hinted(hint), after))
      assertEquals("$what: the phone's weight", after.w, LogMath.weight(ui, after, "set-2"))
      assertEquals("$what: the turned reps", 17, LogMath.repsNow(ui, after, "set-2"))
      assertFalse("$what: the weight is not the watch's any more", ui.mineW)
      assertTrue("$what: the reps still are", ui.mineR)
      val out = LogMath.withLog(row, after, LogMath.weight(ui, after, "set-2"), LogMath.repsNow(ui, after, "set-2"), null)
      assertTrue(out, out.endsWith(",\"log\":{\"w\":${after.w},\"r\":17,\"unit\":\"${after.unit}\"}}"))
      // A turn after that starts from the phone's weight, and is theirs again.
      val again = LogFlow.crown(LogFlow.tapWeight(ui, after, "set-2", 40L), after, "set-2", 1, 50L)
      assertEquals("$what: one step more", next, again.weight!!, 1e-9)
      assertTrue("$what: turned again", again.mineW)
    }
    // Help or added weight that the phone's row does not have: the box is empty, never the old number in the new unit.
    val help = e.copy(w = null)
    val turned = LogFlow.crown(LogFlow.tapWeight(LogUi(), help, "set-2", 0L), help, "set-2", 4, 10L)
    assertEquals(10.0, turned.weight!!, 1e-9)
    val pounds = help.copy(unit = "lb", step = 5.0)
    assertNull(LogMath.weight(LogFlow.fromPhone(turned, pounds, "set-2", nothing), pounds, "set-2"))
  }

  /** R-1274, V19: a number that is not the grey hint of the row was typed on the phone. */
  @Test fun typedOnPhone() {
    fun typed(values: String, box: SetEntry) = LogMath.typedOnPhone(hinted(values), box)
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
