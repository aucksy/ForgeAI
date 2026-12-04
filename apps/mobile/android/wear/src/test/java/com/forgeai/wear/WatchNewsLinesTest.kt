package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * R-723 / R-897: the watch card's "New on your watch" lines, checked in debug AND release unit-test runs. (The checks
 * that read the debug-only probe resource live in src/testDebug/.../WatchNewsResourceTest.kt.)
 */
class WatchNewsLinesTest {
  @Test
  fun aLeftoverBackslashBeforeAPercentIsDropped() {
    // Belt and braces: should a resource compiler ever keep the backslash, the card still shows a plain %.
    assertEquals(listOf("Up to 10% more."), WatchNews.lines(listOf("Up to 10\\% more.")))
  }
}
