package com.forgeai.wear

import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAlarmManager

/**
 * R-1274 (openspec watch-small-faults-3, V15): the watch restarts, MettleUp is updated, or "Alarms & reminders" is
 * switched on while a rest is saved. The real [BootReceiver], [WatchState] and [RestAlerts] run.
 */
@RunWith(AndroidJUnit4::class)
class BootReceiverTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
  private var buzzes = 0

  /** The three messages of the watch's own system, by their names (AndroidManifest.xml). */
  private val messages = listOf(
    Intent.ACTION_BOOT_COMPLETED,
    Intent.ACTION_MY_PACKAGE_REPLACED,
    "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED",
  )

  @Before
  fun setUp() {
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
    RestAlerts.onBuzz = { buzzes += 1 }
    prefs().edit().clear().commit()
    WatchState.load(ctx)
    nm.cancelAll()
    buzzes = 0
  }

  @After
  fun tearDown() {
    RestAlerts.onBuzz = {}
  }

  private fun prefs(): SharedPreferences = ctx.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE)

  /** The watch app was stopped while this rest was saved: no card, no alarm. */
  private fun saveRest(endsAt: Long) {
    prefs().edit().putLong("startedAt", endsAt - 60_000L).putLong("endsAt", endsAt).commit()
  }

  private fun hear(action: String) {
    BootReceiver().onReceive(ctx, Intent(action))
    shadowOf(Looper.getMainLooper()).idle()
  }

  private fun shown(id: Int): Boolean = shadowOf(nm).getNotification(id) != null

  @Test
  fun aRunningRestHasItsAlarmAndItsCardAgain() {
    // Each rest ends earlier than the one before, so an alarm that was left behind is never the next one.
    for ((i, action) in messages.withIndex()) {
      val ends = System.currentTimeMillis() + 50_000L - i * 5_000L
      saveRest(ends)
      assertFalse("$action: no card before", shown(RestAlerts.LIVE_ID))
      hear(action)
      assertTrue("$action: the card is back", shown(RestAlerts.LIVE_ID))
      assertEquals("$action: the alarm is back", ends, am.nextAlarmClock?.triggerTime)
      assertEquals("$action: nothing buzzes before the end", 0, buzzes)
      assertFalse("$action: no \"Rest over\"", shown(RestAlerts.OVER_ID))
      nm.cancelAll()
    }
  }

  @Test
  fun aRestThatEndedAMinuteAgoIsQuietlyGone() {
    for (action in messages) {
      saveRest(System.currentTimeMillis() - 60_000L)
      hear(action)
      assertFalse("$action: no card", shown(RestAlerts.LIVE_ID))
      assertFalse("$action: no \"Rest over\"", shown(RestAlerts.OVER_ID))
      assertEquals("$action: no buzz", 0, buzzes)
      assertFalse("$action: the rest is deleted", prefs().contains("endsAt"))
    }
  }

  @Test
  fun anotherMessageChangesNothing() {
    val ends = System.currentTimeMillis() + 40_000L
    saveRest(ends)
    hear(Intent.ACTION_TIME_CHANGED)
    assertFalse("no card", shown(RestAlerts.LIVE_ID))
    assertEquals("the rest is still saved", ends, prefs().getLong("endsAt", 0L))
    assertEquals(0, buzzes)
  }

  @Test
  fun aSecondMessageRightAfterStillGivesOneCard() {
    saveRest(System.currentTimeMillis() + 40_000L)
    hear(Intent.ACTION_BOOT_COMPLETED)
    hear(Intent.ACTION_MY_PACKAGE_REPLACED)
    assertEquals("one card", 1, shadowOf(nm).allNotifications.size)
    assertTrue(shown(RestAlerts.LIVE_ID))
    assertEquals(0, buzzes)
  }
}
