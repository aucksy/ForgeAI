package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R-674 slice 1 (owner, 29 Nov 2026: "I am okay with the rest", approval item 9): the crown pick stops running
 * out on a timer, the set carries the watch's Done time, and the plain words. Each test is one "Sees / Must NOT
 * see" line of docs/designs/R-674.md. Slice 2 (the effort question that waits, Undo, the count up) adds its own.
 */
class WatchR674Test {
  private val row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"sig\":\"20|15\"}"
  private val e = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)

  // ---- a. the crown changes only the box he tapped, and that box stays picked

  @Test fun aSecondTapOnTheSameBoxKeepsItPicked() {
    var ui = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    ui = LogFlow.tapWeight(ui, e, "set-2", 500L)
    assertEquals(Adjust.WEIGHT, ui.adjust)
    ui = LogFlow.crown(ui, e, "set-2", 1, 600L)
    assertEquals(22.5, ui.weight!!, 1e-9)
    assertEquals(15, ui.reps)
  }

  @Test fun tappingTheOtherBoxMovesThePick() {
    var ui = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    ui = LogFlow.tapReps(ui, e, "set-2", 10L)
    assertEquals(Adjust.REPS, ui.adjust)
    ui = LogFlow.crown(ui, e, "set-2", 2, 20L)
    assertEquals(17, ui.reps)
    assertEquals(20.0, ui.weight!!, 1e-9)
  }

  @Test fun thePickNeverRunsOutOnATimer() {
    // Was: after 3 s untouched the pick let go and the next turn changed the reps (W2, 10 -> 1).
    val ui = LogFlow.tapWeight(LogUi(), e, "set-2", 0L)
    val later = LogFlow.crown(ui, e, "set-2", 1, 60_000L)
    assertEquals(Adjust.WEIGHT, later.adjust)
    assertEquals(22.5, later.weight!!, 1e-9)
    assertEquals(15, later.reps)
    // The idle timer itself is gone.
    val names = LogMath::class.java.declaredFields.map { it.name }
    assertFalse(names.toString(), names.contains("ADJUST_IDLE_MS"))
  }

  @Test fun doneEndsThePick() {
    val ui = LogFlow.done(LogFlow.tapWeight(LogUi(), e, "set-2", 0L), e, 10L)
    assertEquals(Adjust.NONE, ui.adjust)
  }

  @Test fun theRepsBoxIsOutlinedUntilHeTapsTheWeight() {
    // Nothing tapped: the box the crown would change (the reps) carries the outline, so he can see it.
    assertEquals(Adjust.REPS, LogMath.outlined(LogUi(), e, "set-2"))
    // A tap on the weight moves the outline there.
    assertEquals(Adjust.WEIGHT, LogMath.outlined(LogFlow.tapWeight(LogUi(), e, "set-2", 0L), e, "set-2"))
    // A pick on another row does not carry over.
    assertEquals(Adjust.REPS, LogMath.outlined(LogFlow.tapWeight(LogUi(), e, "set-1", 0L), e, "set-2"))
    // A weight-only set outlines the weight; a timed set (no number on the watch) outlines nothing.
    assertEquals(Adjust.WEIGHT, LogMath.outlined(LogUi(), e.copy(rOn = false, r = null), "set-2"))
    assertEquals(Adjust.NONE, LogMath.outlined(LogUi(), e.copy(wOn = false, rOn = false, w = null, r = null), "set-2"))
  }

  // ---- d (part). the set carries the watch's Done time, so the phone's rest starts at the same moment

  @Test fun theSetCarriesTheWatchDoneTime() {
    val out = LogMath.withLog(row, e, 22.5, 16, 8.0, at = 1_764_400_000_000L)
    assertTrue(out, out.endsWith(",\"log\":{\"w\":22.5,\"r\":16,\"rpe\":8,\"unit\":\"kg\",\"at\":1764400000000}}"))
    // Without a time the message is as before (an older phone reads it the same).
    assertFalse(LogMath.withLog(row, e, 22.5, 16, null).contains("\"at\""))
    assertFalse(LogMath.withLog(row, e, 22.5, 16, null, at = 0L).contains("\"at\""))
  }

  // ---- i. the ring matches the time; the buttons say seconds

  @Test fun theRingIsTheTimeLeftOverTheRestLength() {
    // 1:52 left of 2:00: the ring is 112/120 full (the W3 picture showed about 80%: its rest started 20 s early).
    assertEquals(112f / 120f, RestText.fractionLeft(8_000L, 0L, 120_000L), 0.0001f)
    // After +15 s the ring grows with the time, never jumps past full.
    assertEquals(127f / 135f, RestText.fractionLeft(8_000L, 0L, 135_000L), 0.0001f)
  }

  @Test fun theStepButtonsSaySeconds() {
    assertEquals("−15s", WatchCopy.MINUS_15)
    assertEquals("+15s", WatchCopy.PLUS_15)
  }

  // ---- j / k / l. plain words

  @Test fun previousSaysItIsThePreviousWorkout() {
    val c = WatchCopy.card("Bench Press", NextSet(set = "Set 3 of 4", goal = "62.5 kg × 8", last = "60 kg × 8"))
    assertEquals("Previous workout 60 kg × 8", c.previous)
  }

  // R-674 feel review (30 Nov 2026): "Rest over" names the same set as the rest line before it. Both read the one
  // card made from the phone's next row, and the rest running out does not change that row.
  @Test fun restOverNamesTheSetTheRestLineNamed() {
    val c = WatchCopy.card("Bench Press", NextSet(set = "Set 3 of 4", goal = "20 kg × 16", last = "20 kg × 15"))
    assertEquals("Next: set 3 of 4, 20 kg × 16", WatchCopy.restNext(c, warm = false))
    assertEquals("Set 3 of 4", c.setLabel)
  }

  @Test fun theWarmUpIsWrittenOut() {
    assertEquals("Warm-up", WatchCopy.WARM_UP_CHIP)
    val warm = e.copy(warm = true, rpe = false)
    assertTrue(LogMath.showsWarmChip(warm, "Set 1 of 4"))
    // The set line already says it ("Warm-up 1 of 2"): no second "Warm-up" on the same screen.
    assertFalse(LogMath.showsWarmChip(warm, "Warm-up 1 of 2"))
    // R-674 feel review (30 Nov 2026): then the set line itself is drawn as the pill; a working set is not.
    assertTrue(LogMath.warmLabelPill("Warm-up 1 of 2"))
    assertFalse(LogMath.warmLabelPill("Set 1 of 4"))
    assertFalse(LogMath.warmLabelPill(""))
    assertFalse(LogMath.showsWarmChip(e, "Set 1 of 4"))
  }

  @Test fun theRepsBoxAndDoneHaveNames() {
    assertEquals("reps", WatchCopy.REPS_LABEL)
    assertEquals("Done", WatchCopy.DONE)
  }

  // ---- code review fixes (29 Nov 2026)

  @Test fun theWatchRestFollowsThePhoneRule() {
    val now = 1_000_000L
    // Done 4 s ago, rest 120 s: the rest started then (as WearWire.restStart / watchRestStart).
    assertEquals(now - 4_000L, LogMath.restFrom(now - 4_000L, now, 120L))
    // No time, a time ahead, or one over 10 minutes old: the rest starts now.
    assertEquals(now, LogMath.restFrom(0L, now, 120L))
    assertEquals(now, LogMath.restFrom(now + 5_000L, now, 120L))
    assertEquals(now, LogMath.restFrom(now - 700_000L, now, 120L))
    // Done 3 min ago, rest 60 s: it already ran out, so no rest (the phone starts none either).
    assertEquals(null, LogMath.restFrom(now - 180_000L, now, 60L))
  }

  @Test fun theRestScreenNamesTheNextSetOnlyAfterThePhoneMovedOn() {
    // The snapshot still holds the set just sent: not known yet.
    assertFalse(LogMath.nextKnown("set-2", row))
    // The phone sent the next row: known.
    assertTrue(LogMath.nextKnown("set-2", row.replace("set-2", "set-3")))
    // Nothing waiting: known.
    assertTrue(LogMath.nextKnown("", row))
  }
}
