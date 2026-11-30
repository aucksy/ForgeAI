package com.forgeai.wear

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test
import org.junit.runner.RunWith

/**
 * R-723 (review risk B3, 30 Nov 2026): the release build writes the watch's "New on your watch" lines as an Android
 * resource (scripts/ci/watch_news.py escape_res: % becomes \%, so the resource compiler never reads a format
 * placeholder). This reads lines written the same way (src/debug/res/values/watch_news_probe.xml) back through the
 * real resource compiler and checks the watch shows them with no backslash.
 */
@RunWith(AndroidJUnit4::class)
class WatchNewsResourceTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()

  private val shown = listOf(
    "Lift up to 10% more, 50% of the time.",
    "Say \"hi\" & it's <ok>",
    "@home and a back\\slash",
  )

  @Test
  fun aPercentSignReadsBackWithNoBackslash() {
    val raw = ctx.resources.getStringArray(R.array.watch_news_probe).toList()
    assertEquals(shown, raw)
    assertFalse(raw[0].contains("\\"))
  }

  @Test
  fun theCardShowsThePercentSignPlain() {
    val lines = WatchNews.lines(ctx.resources.getStringArray(R.array.watch_news_probe).toList())
    assertEquals(shown.take(WatchNews.MAX_LINES), lines)
  }

  @Test
  fun aLeftoverBackslashBeforeAPercentIsDropped() {
    // Belt and braces: should a resource compiler ever keep the backslash, the card still shows a plain %.
    assertEquals(listOf("Up to 10% more."), WatchNews.lines(listOf("Up to 10\\% more.")))
  }
}
