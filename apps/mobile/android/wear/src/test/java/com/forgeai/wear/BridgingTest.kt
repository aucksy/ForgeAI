package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * U-W1 / U-W5 (UAT, 17 Oct 2026): which phone notifications Wear OS may copy to the watch. The tags
 * must match the phone's RestCard.BRIDGE_TAG_OVER / BRIDGE_TAG_CARD (checked from source by the
 * phone's vitest, test/tracker/watchBridge.test.ts).
 */
class BridgingTest {
  @Test
  fun restIsOverIsNeverCopiedSoTheWatchBuzzesOnce() {
    // This app always buzzes at the rest's end itself: the phone's copy would be a second buzz
    // (or, muted while the phone is in use, the only one, and missing).
    assertEquals(true, Bridging.excludedTags(true).contains("rest-over"))
    assertEquals(true, Bridging.excludedTags(false).contains("rest-over"))
  }

  @Test
  fun theCountdownIsCopiedOnlyWhenThisAppCannotShowItsOwn() {
    assertEquals(listOf("rest-over", "rest-card"), Bridging.excludedTags(true))
    // Notifications refused: no countdown or buttons of our own, so the phone's card comes through.
    assertEquals(listOf("rest-over"), Bridging.excludedTags(false))
  }

  @Test
  fun restIsOverComesThroughOnlyWhenTheWatchCannotBeOnTime() {
    // R-775: no exact alarms and no workout service: the phone's "Rest is over" is the on-time buzz.
    assertEquals(listOf("rest-card"), Bridging.excludedTags(canPost = true, ownOnTime = false))
    assertEquals(emptyList<String>(), Bridging.excludedTags(canPost = false, ownOnTime = false))
    assertEquals(listOf("rest-over", "rest-card"), Bridging.excludedTags(canPost = true, ownOnTime = true))
  }

  /** R-1171, T11: the two new reasons to keep a copy away, and what stays when neither is there. */
  @Test
  fun theCountdownStaysAwayUntilTheAlertsQuestionIsAnswered() {
    val both = listOf("rest-over", "rest-card")
    assertEquals("question left, MettleUp holds the screen", both, Bridging.tagsFor(false, true, false, true))
    assertEquals("question left, MettleUp closed: \"Rest is over\" still comes", listOf("rest-card"), Bridging.tagsFor(false, true, false, false))
    // Negative: "Not now" and closed: both copies come, as before.
    assertEquals(emptyList<String>(), Bridging.tagsFor(false, false, false, false))
    assertEquals("\"Not now\", MettleUp holds the screen", listOf("rest-over"), Bridging.tagsFor(false, false, false, true))
    assertEquals("all allowed, as before", both, Bridging.tagsFor(true, false, true, false))
  }

  @Test
  fun tagsMatchThePhone() {
    assertEquals("rest-over", Bridging.TAG_OVER)
    assertEquals("rest-card", Bridging.TAG_CARD)
  }
}
