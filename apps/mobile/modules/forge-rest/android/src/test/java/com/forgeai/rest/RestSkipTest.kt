package com.forgeai.rest

import android.app.NotificationManager
import android.content.Context
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/**
 * F378 (openspec f378-watch-rest-screen), scenarios "Tap on the next line" and "still works: the phone's rest ends with
 * the watch", the phone's native part: the watch's message /forge/act/skip becomes the phone's own Skip. The real
 * [WearSync.actionIntent], [RestActionReceiver] and [RestCard] run on Android 14. The watch's half is
 * RestCardActionsTest in the wear app.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class RestSkipTest {
  private val ctx: Context = RuntimeEnvironment.getApplication()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  @Before
  fun noWearOs() {
    RestCard.listener = null
    // As in OfflineTickKeepTest: the link is paused, so nothing goes to Google Play services.
    WearSync::class.java.getDeclaredField("unavailableUntil").apply { isAccessible = true }
      .setLong(null, System.currentTimeMillis() + 3_600_000L)
  }

  @After
  fun noApp() {
    RestCard.listener = null
  }

  /** By its number alone, as in ClosedAppDoneTest: "Rest is over" is posted with a tag. */
  private fun shown(id: Int) = nm.activeNotifications.firstOrNull { it.id == id }?.notification

  /**
   * With the app closed ([app] false) and open, the rest and its card end, and the end that was planned rings nothing.
   * The rest ends 1 second from now: [RestCard.fireEnd] takes an end up to 1.5 seconds early, so with a Skip that does
   * nothing it posts "Rest is over", and this test is red.
   */
  private fun endedOnTheWatch(app: Boolean) {
    val told = mutableListOf<String>()
    if (app) RestCard.listener = { kind, _, _ -> told.add(kind) }
    val now = System.currentTimeMillis()
    val ends = now + 1_000L
    RestCard.show(ctx, now - 1_000L, ends, "Bench Press, set 3")
    assertNotNull("the rest runs", RestCard.load(ctx))
    assertNotNull("its card shows", shown(RestCard.CARD_ID))

    val skip = WearSync.actionIntent(ctx, "/forge/act/skip", ByteArray(0))
    assertNotNull("the phone knows the message", skip)
    RestActionReceiver().onReceive(ctx, skip!!)

    assertNull("the rest ended", RestCard.load(ctx))
    assertNull("its card is gone", shown(RestCard.CARD_ID))
    assertEquals("the open app stops its own timer", if (app) listOf("skip") else emptyList<String>(), told)
    // The alarm of that rest, if it still comes.
    RestCard.fireEnd(ctx, ends)
    assertNull("no \"Rest is over\", so no bell", shown(RestCard.OVER_ID))
    assertEquals("the app hears of no end", if (app) 1 else 0, told.size)
  }

  @Test
  fun aRestEndedOnTheWatchEndsOnThePhoneWithTheAppClosed() = endedOnTheWatch(app = false)

  @Test
  fun aRestEndedOnTheWatchEndsOnThePhoneWithTheAppOpen() = endedOnTheWatch(app = true)
}
