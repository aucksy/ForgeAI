package com.forgeai.wear

import com.forgeai.wear.WorkoutStarted.Rule
import com.forgeai.wear.WorkoutStarted.Rule.Act
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R-1161 (openspec watch-and-phone-agree): the pure rules of the link. One line for each row of the tables in the
 * change's design.md: section 3 (is this item newer?) and section 4 (does this start open the watch?).
 */
class WatchLinkRuleTest {
  /** The last item applied was number 100 of install "a". */
  private fun accept(seq: Long, link: String, fresh: Boolean, lastLink: String = "a") =
    WatchLink.accept(seq, link, lastSeq = 100L, lastLink = lastLink, fresh = fresh)

  @Test
  fun theCounterAndTheInstallDecideWhatIsNewer() {
    // seq 0 (a test push): always.
    assertTrue(accept(0L, "", fresh = false))
    assertTrue(accept(0L, "b", fresh = true))
    // Higher, the same install: applied, new or read again.
    assertTrue(accept(101L, "a", fresh = true))
    assertTrue(accept(101L, "a", fresh = false))
    // Not higher, the same install: dropped, new or read again.
    assertFalse(accept(100L, "a", fresh = true))
    assertFalse(accept(100L, "a", fresh = false))
    assertFalse(accept(99L, "a", fresh = true))
    // Another install, a new delivery: applied, whatever its counter (the phone's clock went back).
    assertTrue(accept(5L, "b", fresh = true))
    assertTrue(accept(101L, "b", fresh = true))
    // Another install, read again: dropped, also with a higher counter (no way back to the old install).
    assertFalse(accept(101L, "b", fresh = false))
    assertFalse(accept(5L, "b", fresh = false))
    // An older phone app (no link): a new delivery needs a higher counter, as before.
    assertTrue(accept(101L, "", fresh = true))
    assertFalse(accept(100L, "", fresh = true))
    // The watch has no saved link yet: a higher counter is enough, also when read again.
    assertTrue(accept(101L, "a", fresh = false, lastLink = ""))
    assertTrue(accept(101L, "", fresh = false, lastLink = ""))
    assertFalse(accept(100L, "a", fresh = false, lastLink = ""))
  }

  /** R-1270 (openspec erase-clears-the-watch): the "forget" names number 100 of install "a" as the last one before the erase. */
  @Test
  fun theForgetKnowsWhatWasBefore() {
    fun before(seq: Long, link: String) = WatchLink.writtenBefore(seq, link, upTo = 100L, upToLink = "a")
    assertTrue("lower, the same install", before(99L, "a"))
    assertTrue("equal", before(100L, "a"))
    assertFalse("higher: it began after the erase", before(101L, "a"))
    // Another install has another counter: its state stays, whatever its number.
    for (seq in listOf(99L, 100L, 101L)) assertFalse("another install, $seq", before(seq, "b"))
    // An older app wrote the state with no link: its number follows the same clock.
    assertTrue(before(99L, ""))
    assertTrue(before(100L, ""))
    assertFalse(before(101L, ""))

    fun erased(seq: Long, link: String) = WatchLink.erased(seq, link, clearUpTo = 100L, clearUpToLink = "a")
    assertTrue(erased(99L, "a"))
    assertTrue(erased(100L, "a"))
    assertFalse("the next workout is read", erased(101L, "a"))
    for (seq in listOf(99L, 100L, 101L)) {
      assertFalse("another install, $seq", erased(seq, "b"))
      assertFalse("no link, $seq", erased(seq, ""))
    }
    assertFalse("number 0, a test push, is always read", erased(0L, "a"))
    assertFalse("no \"forget\" came yet", WatchLink.erased(5L, "a", clearUpTo = 0L, clearUpToLink = ""))
  }

  private val now = 1_766_500_000_000L
  private val start = now - 2_000L
  private val min = 60_000L

  private fun item(start: Long, handled: Long = 0L, handledAt: Long = 0L, switchOn: Boolean = true, alreadyOpen: Boolean = false) =
    Rule.onItem(start, now, handled, handledAt, switchOn, alreadyOpen)

  @Test
  fun anItemOpensEachWorkoutOnce() {
    // An older phone app names no start: the 10-minute rule, and its switch counts as on.
    assertEquals(Act.IGNORE, item(0L, handledAt = now - 10 * min))
    assertEquals(Act.OPEN, item(0L, handledAt = now - 10 * min - 1L))
    assertEquals(Act.IGNORE, item(start, handled = start))
    assertEquals("the same workout stays the same with the switch off", Act.IGNORE, item(start, handled = start, switchOn = false))
    assertEquals(Act.NOTE, item(start, switchOn = false))
    assertEquals(Act.NOTE, item(start, alreadyOpen = true))
    // Another workout a minute after the first one.
    assertEquals(Act.OPEN, item(start, handled = start - min, handledAt = now - min))
    // The two clocks are 15 minutes apart: an item is never too old.
    assertEquals(Act.OPEN, item(now - 15 * min))
    assertEquals(Act.OPEN, item(now + 15 * min))
  }

  private fun message(start: Long, handled: Long = 0L, handledAt: Long = 0L, itemStart: Long = 0L, itemOpen: Boolean = false) =
    Rule.onMessage(start, now, handled, handledAt, itemStart, itemOpen)

  @Test
  fun aMessageOpensOnlyAWorkoutThatCanStillBeOpen() {
    assertEquals(Act.IGNORE, message(0L))
    assertEquals(Act.IGNORE, message(start, handled = start))
    // More than 10 minutes away: the item opens it.
    assertEquals(Act.OPEN, message(now - 10 * min))
    assertEquals(Act.IGNORE, message(now - 10 * min - 1L))
    assertEquals(Act.IGNORE, message(now + 10 * min + 1L))
    // The phone named a newer workout already, or closed this one.
    assertEquals(Act.IGNORE, message(start, itemStart = start + 1L, itemOpen = true))
    assertEquals(Act.IGNORE, message(start, itemStart = start, itemOpen = false))
    assertEquals(Act.OPEN, message(start, itemStart = start, itemOpen = true))
    // An older phone app's item came first and opened the watch.
    assertEquals(Act.IGNORE, message(start, handledAt = now - 1_000L))
    assertEquals(Act.OPEN, message(start, handledAt = now - 10 * min - 1L))
    // The workout before this one is known: how long ago it opened does not matter.
    assertEquals(Act.OPEN, message(start, handled = start - min, handledAt = now - min, itemStart = start - min))
  }

  @Test
  fun noCardForAWorkoutThatWasClosedMeanwhile() {
    assertTrue("open", Rule.cardDue(openedAt = now, itemOpen = true, itemAt = now - 5L))
    assertTrue("open, a newer item", Rule.cardDue(openedAt = now, itemOpen = true, itemAt = now + 2_000L))
    assertFalse("closed after the watch tried to open", Rule.cardDue(openedAt = now, itemOpen = false, itemAt = now + 2_000L))
    assertFalse("closed at that very moment", Rule.cardDue(openedAt = now, itemOpen = false, itemAt = now))
    assertTrue("an earlier workout's closing item", Rule.cardDue(openedAt = now, itemOpen = false, itemAt = now - 86_400_000L))
    assertTrue("no item ever", Rule.cardDue(openedAt = now, itemOpen = false, itemAt = 0L))
  }
}
