package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * R-723 (F301): when the watch shows its one-time "New on your watch" card (WatchNews.kt), on the plain JVM.
 * Tests first (change-360 G3): each test expects an AssertionError until the build; the build makes them plain.
 */
class WatchNewsTest {
  private val two = listOf("Turn the dial to pick the reps.", "Bigger -15 and +15 buttons.")

  @Test(expected = AssertionError::class)
  fun anUpdateWithLinesShowsTheCardOnce() {
    assertEquals(WatchNews.Decision.SHOW, WatchNews.decide("0.82.0", "0.81.0", updated = true, newsVersion = "0.82.0", lines = two))
    // Seen: never again for this version.
    assertEquals(WatchNews.Decision.NONE, WatchNews.decide("0.82.0", "0.82.0", updated = true, newsVersion = "0.82.0", lines = two))
  }

  @Test(expected = AssertionError::class)
  fun aFirstInstallNeverShowsItButRemembersTheVersion() {
    assertEquals(WatchNews.Decision.MARK_SEEN, WatchNews.decide("0.82.0", null, updated = false, newsVersion = "0.82.0", lines = two))
  }

  @Test(expected = AssertionError::class)
  fun noLinesMeansNoCard() {
    assertEquals(WatchNews.Decision.MARK_SEEN, WatchNews.decide("0.82.0", "0.81.0", updated = true, newsVersion = "0.82.0", lines = emptyList()))
  }

  @Test(expected = AssertionError::class)
  fun linesWrittenForAnotherVersionAreNeverShown() {
    // A build that kept old lines (or a dry run named differently) must not show them as this version's news.
    assertEquals(WatchNews.Decision.MARK_SEEN, WatchNews.decide("0.82.0", "0.81.0", updated = true, newsVersion = "0.81.0", lines = two))
    assertEquals(WatchNews.Decision.MARK_SEEN, WatchNews.decide("0.82.0", "0.81.0", updated = true, newsVersion = "", lines = two))
  }

  @Test(expected = AssertionError::class)
  fun anUpdateWithNoSeenVersionYetStillShows() {
    // The first update after this feature ships: nothing stored yet, but the app was updated, not installed.
    assertEquals(WatchNews.Decision.SHOW, WatchNews.decide("0.82.0", null, updated = true, newsVersion = "0.82.0", lines = two))
  }

  @Test(expected = AssertionError::class)
  fun atMostTwoLinesWithBlanksDropped() {
    assertEquals(two, WatchNews.lines(listOf("  Turn the dial to pick the reps. ", "", "Bigger -15  and +15 buttons.", "A third.")))
    assertEquals(2, WatchNews.MAX_LINES)
  }
}
