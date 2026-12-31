package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Watch logging (3 Nov 2026): the pure flow in WatchLog.kt, on the JVM. */
class WatchLogTest {
  private val row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"sig\":\"20|15\"}"
  private val e = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)

  private fun snap(kind: String = "between", logFlow: Boolean = true, entry: SetEntry? = e, title: String = "Bench Press") =
    WatchState.Snapshot(
      rest = if (kind == "rest") WatchState.Rest(0L, 60_000L, "") else null,
      workoutActive = true,
      title = title,
      overAt = if (kind == "over") 1_000L else 0L,
      logFlow = logFlow,
      entry = entry,
      row = row,
    )

  @Test fun numbersShowWithoutTrailingZeros() {
    assertEquals("20", LogMath.num(20.0))
    assertEquals("22.5", LogMath.num(22.5))
    assertEquals("1.25", LogMath.num(1.25))
    assertEquals("—", LogMath.num(null))
    assertEquals("6.5", LogMath.rpe(6.5))
  }

  @Test fun crownStepsTheWeightOnTheMembersGrid() {
    assertEquals(22.5, LogMath.stepWeight(20.0, 2.5, 1), 1e-9)
    assertEquals(17.5, LogMath.stepWeight(20.0, 2.5, -1), 1e-9)
    // Off the grid: the first step lands on it (as the phone's +/-).
    assertEquals(22.5, LogMath.stepWeight(21.0, 2.5, 1), 1e-9)
    assertEquals(20.0, LogMath.stepWeight(21.0, 2.5, -1), 1e-9)
    assertEquals(0.0, LogMath.stepWeight(0.0, 2.5, -1), 1e-9)
    assertEquals(2.5, LogMath.stepWeight(null, 2.5, 1), 1e-9)
  }

  @Test fun crownStepsRepsByOneNeverBelowOne() {
    assertEquals(16, LogMath.stepReps(15, 1))
    assertEquals(14, LogMath.stepReps(15, -1))
    assertEquals(1, LogMath.stepReps(1, -1))
    assertEquals(1, LogMath.stepReps(null, 1))
  }

  @Test fun crownScrollTurnsIntoWholeSteps() {
    val (a, carry) = LogMath.crownSteps(0f, LogMath.CROWN_PX * 2.5f)
    assertEquals(2, a)
    val (b, _) = LogMath.crownSteps(carry, LogMath.CROWN_PX * 0.6f)
    assertEquals(1, b)
    val (c, _) = LogMath.crownSteps(0f, -LogMath.CROWN_PX * 1.2f)
    assertEquals(-1, c)
  }

  @Test fun theRowsKeyIsRead() {
    assertEquals("set-2", LogMath.setKeyOf(row))
    assertEquals("", LogMath.setKeyOf(""))
  }

  @Test fun doneAddsTheNumbersShownToTheRow() {
    val out = LogMath.withLog(row, e, 22.5, 16, 8.0)
    assertTrue(out, out.endsWith(",\"log\":{\"w\":22.5,\"r\":16,\"rpe\":8,\"unit\":\"kg\"}}"))
    assertTrue(out.startsWith("{\"exKey\":\"ex-1\""))
    // No effort picked: no rpe key.
    assertFalse(LogMath.withLog(row, e, 20.0, 15, null).contains("rpe"))
    // An older phone app (no entry): the row goes back as it came.
    assertEquals(row, LogMath.withLog(row, null, 20.0, 15, null))
  }

  @Test fun repsOnlyRowSendsNoWeight() {
    val reps = e.copy(wOn = false, w = null)
    assertEquals(",\"log\":{\"r\":20,\"unit\":\"kg\"}}", LogMath.withLog(row, reps, null, 20, null).removePrefix(row.dropLast(1)))
  }

  @Test fun doneNeedsARowAndNumbers() {
    assertTrue(LogMath.canLog(row, e, 20.0, 15))
    assertFalse(LogMath.canLog("", e, 20.0, 15))
    assertFalse(LogMath.canLog(row, e, 20.0, null))
    assertFalse(LogMath.canLog(row, e, 20.0, 0))
  }

  @Test fun savedOnlyWhenThePhoneNamesAnotherRow() {
    assertFalse(LogMath.confirmed("set-2", row, true))
    assertTrue(LogMath.confirmed("set-2", row.replace("set-2", "set-3"), true))
    assertTrue(LogMath.confirmed("set-2", "", true))
    assertTrue(LogMath.confirmed("set-2", row, false))
    assertFalse(LogMath.confirmed("", row, true))
  }

  // R-674: a second tap keeps the box picked (was: it ended the change, and the next turn moved the reps).
  @Test fun tapThenCrownThenSecondTapKeepsThePick() {
    var ui = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    assertEquals(Adjust.WEIGHT, ui.adjust)
    ui = LogFlow.crown(ui, e, "set-2", 1, 10L)
    assertEquals(22.5, ui.weight!!, 1e-9)
    assertEquals(15, ui.reps)
    ui = LogFlow.tapWeight(ui, e, "set-2", 20L)
    assertEquals(Adjust.WEIGHT, ui.adjust)
    assertEquals(22.5, LogMath.weight(ui, e, "set-2")!!, 1e-9)
    // A new row from the phone drops the edits.
    assertEquals(20.0, LogMath.weight(ui, e, "set-3")!!, 1e-9)
  }

  // R-455 (owner, 12 Nov 2026): the dial works at once. Was: a turn with nothing selected did nothing.
  @Test fun crownWithNothingSelectedChangesTheReps() {
    val ui = LogFlow.crown(LogUi(), e, "set-2", 3, 0L)
    assertEquals(Adjust.REPS, ui.adjust)
    assertEquals(18, ui.reps)
    assertEquals(20.0, ui.weight!!, 1e-9)
    assertEquals(18, LogMath.repsNow(ui, e, "set-2"))
    // Turning back down goes the other way, one rep a step, never below 1.
    assertEquals(16, LogFlow.crown(ui, e, "set-2", -2, 10L).reps)
    assertEquals(1, LogFlow.crown(LogUi(), e.copy(r = 2), "set-2", -5, 0L).reps)
  }

  @Test fun crownWithNothingSelectedOnAWeightOnlySetChangesTheWeight() {
    val ui = LogFlow.crown(LogUi(), e.copy(rOn = false, r = null), "set-2", 1, 0L)
    assertEquals(Adjust.WEIGHT, ui.adjust)
    assertEquals(22.5, ui.weight!!, 1e-9)
  }

  @Test fun crownDoesNothingOnATimedSet() {
    val timed = e.copy(wOn = false, rOn = false, w = null, r = null)
    assertEquals(LogUi(), LogFlow.crown(LogUi(), timed, "set-2", 3, 0L))
    assertEquals(Adjust.NONE, LogMath.crownPick(timed))
  }

  @Test fun crownKeepsATappedWeightSelected() {
    var ui = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    ui = LogFlow.crown(ui, e, "set-2", -2, 10L)
    assertEquals(Adjust.WEIGHT, ui.adjust)
    assertEquals(15.0, ui.weight!!, 1e-9)
    assertEquals(15, ui.reps)
  }

  @Test fun aNewRowStartsWithNothingSelected() {
    // The pill left selected on the row before must not carry over (a tap would have unselected it).
    val old = LogFlow.tapReps(LogUi(), e, "set-2", 0L)
    val next = LogFlow.tapReps(old, e, "set-3", 10L)
    assertEquals(Adjust.REPS, next.adjust)
    assertEquals("set-3", next.rowKey)
  }

  @Test fun aUseIsATapOrTheFirstTurnNotEachStep() {
    val tapped = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    assertTrue(LogMath.isUse(LogUi(), tapped))
    // More turns on the same number: not a new use.
    assertFalse(LogMath.isUse(tapped, LogFlow.crown(tapped, e, "set-2", 1, 10L)))
    // A second tap on the same number (it stays picked, R-674): not a new use.
    assertFalse(LogMath.isUse(tapped, LogFlow.tapWeight(tapped, e, "set-2", 20L)))
    // Moving to the other number: a use.
    assertTrue(LogMath.isUse(tapped, LogFlow.tapReps(tapped, e, "set-2", 30L)))
    // The dial with nothing selected: a use.
    assertTrue(LogMath.isUse(LogUi(), LogFlow.crown(LogUi(), e, "set-2", 1, 0L)))
  }

  @Test fun theTipRetiresAfterThreeUsesOrTenExercises() {
    assertTrue(LogMath.tipOn(0, 0))
    assertTrue(LogMath.tipOn(2, 9))
    assertFalse(LogMath.tipOn(3, 0))
    assertFalse(LogMath.tipOn(0, 10))
  }

  @Test fun theTipShowsOnlyOnTheFirstSetWithANumberAndNothingSelected() {
    assertTrue(LogMath.firstSet("Set 1 of 4"))
    assertTrue(LogMath.firstSet("Warm-up 1 of 2"))
    assertFalse(LogMath.firstSet("Set 2 of 4"))
    assertFalse(LogMath.firstSet("Set 10 of 12"))
    assertFalse(LogMath.firstSet("Set 11 of 12"))
    assertFalse(LogMath.firstSet(""))
    assertTrue(LogMath.showsTip(true, "Set 1 of 4", e, Adjust.NONE, false))
    assertFalse(LogMath.showsTip(false, "Set 1 of 4", e, Adjust.NONE, false))
    assertFalse(LogMath.showsTip(true, "Set 2 of 4", e, Adjust.NONE, false))
    // While a number is being changed the dial's own line shows instead.
    assertFalse(LogMath.showsTip(true, "Set 1 of 4", e, Adjust.REPS, false))
    // Never on the dim screen, never on a timed set (nothing to change).
    assertFalse(LogMath.showsTip(true, "Set 1 of 4", e, Adjust.NONE, true))
    assertFalse(LogMath.showsTip(true, "Set 1 of 4", e.copy(wOn = false, rOn = false), Adjust.NONE, false))
  }

  @Test fun theTurnThatWakesTheScreenChangesNothing() {
    assertFalse(LogMath.wakeTurn(0L, 5_000L))
    assertTrue(LogMath.wakeTurn(5_000L, 5_000L))
    assertTrue(LogMath.wakeTurn(5_000L, 5_699L))
    assertFalse(LogMath.wakeTurn(5_000L, 5_700L))
    assertFalse(LogMath.wakeTurn(5_000L, 4_000L))
  }

  @Test fun effortAskedOnlyWhenTrackedAndNotForWarmUps() {
    assertEquals(LogPhase.EFFORT, LogFlow.done(LogUi(), e, 0L).phase)
    assertEquals(LogPhase.IDLE, LogFlow.done(LogUi(), e.copy(rpe = false), 0L).phase)
    assertEquals(LogPhase.IDLE, LogFlow.done(LogUi(), e.copy(warm = true), 0L).phase)
  }

  /** R-1170 (review of 24 Dec 2026): a set with no number on the watch sends no effort ([LogMath.withLog]), so nobody is asked. */
  @Test fun effortIsNotAskedForATimedSetBecauseItCannotTravel() {
    val plank = e.copy(wOn = false, rOn = false, w = null, r = null)
    assertEquals(LogPhase.IDLE, LogFlow.done(LogUi(), plank, 0L).phase)
    val row = """{"exKey":"e1","setKey":"s1"}"""
    assertEquals("the effort of such a set would be lost", row, LogMath.withLog(row, plank, null, null, 8.0, at = 5L))
    assertEquals("reps only", LogPhase.EFFORT, LogFlow.done(LogUi(), e.copy(wOn = false, w = null), 0L).phase)
    assertEquals("weight only", LogPhase.EFFORT, LogFlow.done(LogUi(), e.copy(rOn = false, r = null), 0L).phase)
  }

  // R-674 slice 1 keeps the 4 s effort ring; the question that waits comes with slice 2 (it sends the set at once).
  @Test fun effortRingEmptiesInFourSeconds() {
    val ui = LogUi(phase = LogPhase.EFFORT, phaseAt = 1_000L)
    assertEquals(1f, LogFlow.effortLeft(ui, 1_000L), 1e-6f)
    assertEquals(0.5f, LogFlow.effortLeft(ui, 3_000L), 1e-6f)
    assertEquals(0f, LogFlow.effortLeft(ui, 6_000L), 1e-6f)
  }

  @Test fun oldPhoneAppKeepsTheOldScreens() {
    assertNull(LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, snap(logFlow = false), LogUi(), 0L))
    assertNull(LogFlow.screen(WatchScreenKind.NOTHING_OPEN, snap(), LogUi(), 0L))
  }

  @Test fun screensFollowTheFlow() {
    assertEquals(LogScreen.NEXT_SET, LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, snap(), LogUi(), 0L))
    assertEquals(LogScreen.BETWEEN, LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, snap(entry = null), LogUi(), 0L))
    assertEquals(LogScreen.EFFORT, LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, snap(), LogUi(phase = LogPhase.EFFORT), 0L))
    assertEquals(LogScreen.REST, LogFlow.screen(WatchScreenKind.REST_TIMER, snap("rest"), LogUi(), 0L))
    assertEquals(LogScreen.NOT_SAVED, LogFlow.screen(WatchScreenKind.REST_TIMER, snap("rest"), LogUi(phase = LogPhase.NOT_SAVED), 0L))
    // Rest is over: about 5 s of orange, then the next set.
    assertEquals(LogScreen.REST_OVER, LogFlow.screen(WatchScreenKind.REST_IS_OVER, snap("over"), LogUi(), 3_000L))
    assertEquals(LogScreen.NEXT_SET, LogFlow.screen(WatchScreenKind.REST_IS_OVER, snap("over"), LogUi(), 6_001L))
    // Nothing left to log after it: the between-rests screen, never a blank one.
    assertEquals(LogScreen.BETWEEN, LogFlow.screen(WatchScreenKind.REST_IS_OVER, snap("over", entry = null), LogUi(), 6_001L))
  }

  /** R-873 S3 (W1, W2): whatever the numbers, the set line and the wait for the phone, a named set is at its boxes. */
  @Test fun aNamedSetIsAlwaysAtItsBoxes() {
    val wrong = mutableListOf<String>()
    var cases = 0
    for (w in listOf(null, 0.0, 22.5)) for (r in listOf(null, 8)) {
      for (line in listOf("Set 1 of 3", "Set 3 of 3", "Warm-up 1 of 2", "Set 3 of 3 · drop")) {
        for (phase in listOf(LogPhase.IDLE, LogPhase.SENDING)) {
          val a = named("Bench Press", "Set 3 of 3", "bench-3")
          val b = named("Incline Press", line, "incline-1").copy(entry = e.copy(w = w, r = r))
          val ui = LogFlow.named(LogFlow.named(LogUi(phase = phase, sentKey = "bench-3"), a), b)
          val got = LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, b, ui, 0L)
          cases += 1
          if (got != LogScreen.NEXT_SET) wrong += "$w kg, $r reps, $line, $phase: $got"
        }
      }
    }
    assertEquals(48, cases)
    assertEquals(emptyList<String>(), wrong)
  }

  /** An item of the phone: [set] is its set line, [start] the start of its workout. */
  private fun named(title: String, set: String, key: String, start: Long = 100L) =
    snap(title = title).copy(row = "{\"exKey\":\"$title\",\"setKey\":\"$key\"}", next = NextSet(set, "", ""), workoutStart = start)

  /** Does the set line say "New exercise" at each of [items], one after the other? */
  private fun newAt(vararg items: WatchState.Snapshot): List<Boolean> {
    var ui = LogUi()
    return items.map {
      ui = LogFlow.named(ui, it)
      LogFlow.newExercise(ui, it)
    }
  }

  /** N1 (W1, W3, W6): only the first set of an exercise that comes after another one. */
  @Test fun newExerciseIsSaidOnItsFirstSetOnly() {
    val b1 = named("Bench Press", "Set 1 of 2", "b1")
    val b2 = named("Bench Press", "Set 2 of 2", "b2")
    val i1 = named("Incline Press", "Set 1 of 2", "i1")
    val i2 = named("Incline Press", "Set 2 of 2", "i2")
    assertEquals(listOf(false, false, true, false), newAt(b1, b2, i1, i2))
    assertEquals("the same item two times", listOf(false, true, true), newAt(b2, i1, i1))
    assertEquals("a superset: A1, B1, A2, B2", listOf(false, true, false, false), newAt(b1, i1, b2, i2))
  }

  /** N2 (W7): the warm-up is the first set, so set 1 after it is not. */
  @Test fun aWarmUpIsTheFirstSetOfANewExercise() {
    val a = named("Bench Press", "Set 3 of 3", "b3")
    val w1 = named("Squat", "Warm-up 1 of 2", "w1")
    val w2 = named("Squat", "Warm-up 2 of 2", "w2")
    val s1 = named("Squat", "Set 1 of 3", "s1")
    assertEquals(listOf(false, true, false, false), newAt(a, w1, w2, s1))
  }

  /** N3 (W8): the first exercise of a workout is not "new", also when the watch saw another workout before it. */
  @Test fun theFirstExerciseOfAWorkoutIsNotNew() {
    val old = named("Bench Press", "Set 3 of 3", "b3", start = 100L)
    val first = named("Squat", "Set 1 of 3", "s1", start = 900L)
    val closed = WatchState.Snapshot(rest = null, workoutActive = false, title = "")
    assertEquals(listOf(false, false), newAt(old, first))
    assertEquals(listOf(false, false, false), newAt(old, closed, first))
    val again = named("Bench Press", "Set 1 of 3", "b1", start = 900L)
    assertEquals("an exercise of the workout before is new here", listOf(false, false, true), newAt(old, first, again))
  }

  /** N4 (W9): the watch app opened in the middle of a workout has seen no exercise before this one. */
  @Test fun aFreshStartOfTheAppSaysNothing() {
    assertEquals(listOf(false), newAt(named("Barbell Row", "Set 1 of 4", "r1")))
    assertFalse("nothing noted yet", LogFlow.newExercise(LogUi(), named("Barbell Row", "Set 1 of 4", "r1")))
  }

  /** N5: an item with no set has the workout's name as its title; that is no exercise. */
  @Test fun anItemWithNoSetIsNoExercise() {
    val a = named("Bench Press", "Set 3 of 3", "b3")
    val none = snap(entry = null, title = "Push day").copy(row = "", next = NextSet.NONE, workoutStart = 100L)
    val b = named("Squat", "Set 1 of 3", "s1")
    assertEquals(listOf(false, false), newAt(none, a))
    assertEquals(listOf(false, false, false), newAt(a, none, a))
    assertEquals(listOf(false, false, true), newAt(a, none, b))
  }

  /** N6: he adds a set (the count changes), or takes back a set of the exercise before. */
  @Test fun anAddedSetAndATakenBackSet() {
    val a3 = named("Bench Press", "Set 3 of 3", "b3")
    val i1 = named("Incline Press", "Set 1 of 3", "i1")
    assertEquals(listOf(false, true, true), newAt(a3, i1, named("Incline Press", "Set 1 of 4", "i1")))
    assertEquals("back to Bench Press, then on again", listOf(false, true, false, false), newAt(a3, i1, a3, i1))
  }

  @Test fun sentThenConfirmedShowsSavedForTwoSeconds() {
    var ui = LogFlow.sent(LogUi(), "set-2", 1_000L)
    assertEquals(LogPhase.SENDING, ui.phase)
    assertEquals("set-2", ui.sentKey)
    ui = LogFlow.confirmed(ui, 2_000L)
    assertEquals(LogPhase.IDLE, ui.phase)
    assertTrue(LogFlow.showSaved(ui, 3_999L))
    assertFalse(LogFlow.showSaved(ui, 4_000L))
  }

  /** R-1177 N8: the page of the boxes says "Saved" too, so it must never say it for the set after, which was not saved. */
  @Test fun savedNeverShowsAfterNotSaved() {
    var ui = LogFlow.confirmed(LogFlow.sent(LogUi(), "set-2", 500L), 1_000L)
    assertTrue(LogFlow.showSaved(ui, 1_400L))
    ui = LogFlow.sent(ui, "set-3", 1_500L)
    ui = LogFlow.notSaved(ui, 1_600L)
    assertFalse(LogFlow.showSaved(ui, 1_600L))
    ui = LogFlow.dismiss(ui, 1_700L)
    assertFalse(LogFlow.showSaved(ui, 1_700L))
  }

  @Test fun notSavedForgetsTheSetAndOkEndsIt() {
    val ns = LogFlow.notSaved(LogFlow.sent(LogUi(), "set-4", 0L), 1L)
    assertEquals(LogPhase.NOT_SAVED, ns.phase)
    assertEquals("", ns.sentKey)
    assertEquals(LogPhase.IDLE, LogFlow.dismiss(ns, 2L).phase)
  }

  @Test fun noAnswerKeepsTheKeySoALateConfirmStillCounts() {
    val ui = LogFlow.sent(LogUi(), "set-4", 0L)
    val ns = LogFlow.notSaved(ui, 1L, keepKey = true)
    assertEquals(LogPhase.NOT_SAVED, ns.phase)
    assertEquals(ui.sentKey, ns.sentKey)
    assertTrue(LogMath.confirmed(ns.sentKey, "set-5", true))
  }

  @Test fun restClockDimShowsTheRealSeconds() {
    assertEquals("1:23", LogMath.restClock(83L, false))
    assertEquals("1:23", LogMath.restClock(83L, true))
    assertEquals("0:05", LogMath.restClock(5L, true))
  }

  @Test fun memberWordsStayPlain() {
    val words = listOf(
      WatchCopy.NOT_SAVED, WatchCopy.TICK_IT_ON_YOUR_PHONE, WatchCopy.HOW_HARD, WatchCopy.EFFORT_SCALE,
      WatchCopy.TURN_THE_CROWN, WatchCopy.NEW_EXERCISE, WatchCopy.SAVED, WatchCopy.SAVED_NEXT, WatchCopy.SAVED_NEW, WatchCopy.SKIP, WatchCopy.DIAL_TIP,
      LogMath.crownHint(Adjust.WEIGHT, e), LogMath.crownHint(Adjust.REPS, e),
    )
    for (w in words) {
      val low = w.lowercase()
      assertFalse(w, low.contains("volume") || low.contains("session") || Regex("\\bpr\\b").containsMatchIn(low) || Regex("\\blast\\b").containsMatchIn(low))
    }
  }

  // R-360: one dial tick per value, only right after a dial turn.
  @Test
  fun dialTicksOnlyRightAfterADialTurn() {
    assertFalse(LogMath.dialTicks(0L, 10_000L))
    assertTrue(LogMath.dialTicks(10_000L, 10_000L))
    assertTrue(LogMath.dialTicks(10_000L, 10_499L))
    assertFalse(LogMath.dialTicks(10_000L, 10_500L))
    assertFalse(LogMath.dialTicks(10_000L, 9_000L))
  }
}
