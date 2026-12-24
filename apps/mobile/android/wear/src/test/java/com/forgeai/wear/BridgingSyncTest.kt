package com.forgeai.wear

import android.Manifest
import android.app.Application
import android.app.NotificationManager
import android.content.Context
import android.content.ContextWrapper
import android.content.Intent
import android.content.ServiceConnection
import android.content.pm.PackageManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataMap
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
 * R-1171 (openspec watch-questions-wait): what MettleUp asks the watch to keep away of the phone's alerts, at the moment
 * in which a rest starts or a workout gets its lock. The real [Bridging.sync] runs, called by the app's own code; the
 * watch's service is [Watch]. BridgingTest has the rule alone. What Wear OS then does with the phone's copy needs a real
 * phone beside a real watch (design.md of that change, last section). The tests run on Android 14 (robolectric.properties).
 */
@RunWith(AndroidJUnit4::class)
class BridgingSyncTest {
  private val app: Application = ApplicationProvider.getApplicationContext()
  private val nm = app.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val watch = Watch(app)

  /** The app on a watch whose system takes the request. In a test there is no such service, and nothing would be saved. */
  private class Watch(app: Application) : ContextWrapper(app) {
    /** How often MettleUp asked the watch's system. */
    var asked = 0

    override fun getApplicationContext(): Context = this

    override fun bindService(service: Intent, conn: ServiceConnection, flags: Int): Boolean {
      if (service.action != BIND) return super.bindService(service, conn, flags)
      asked += 1
      return true
    }
  }

  @Before
  fun setUp() {
    shadowOf(app.packageManager).setSystemFeature(PackageManager.FEATURE_WATCH, true)
    for (name in listOf("forgeai_watch", UI, SAVED)) app.getSharedPreferences(name, Context.MODE_PRIVATE).edit().clear().commit()
    holding(false)
  }

  @After
  fun tearDown() {
    holding(false)
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
  }

  /** What the watch was asked to keep away, as [Bridging.sync] saved it; it saves nothing when the request failed. */
  private fun away(): String? = app.getSharedPreferences(SAVED, Context.MODE_PRIVATE).getString("applied", null)

  /** Alerts and "Alarms & reminders", both on or both off. */
  private fun allowed(on: Boolean) {
    ShadowAlarmManager.setCanScheduleExactAlarms(on)
    if (on) {
      shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
    } else {
      shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.BODY_SENSORS)
    }
    shadowOf(nm).setNotificationsEnabled(on)
    assertEquals(on, Bridging.canPost(watch))
    assertEquals(if (on) RestOnTime.Plan.ALARM else RestOnTime.Plan.BRIDGE, RestAlerts.plan(watch))
  }

  /** MettleUp is in front and holds the screen itself (MainActivity sets this in refreshSelfDim). */
  private fun holding(on: Boolean) =
    MainActivity::class.java.getDeclaredField("holding").apply { isAccessible = true }.setBoolean(null, on)

  private fun restStarts() = WatchState.startLocalRest(watch, 60)

  /** "Not now" on "Rest alerts": the two keys that MainActivity.skipAlerts saves. */
  private fun notNow() =
    WatchAsks.answered(app.getSharedPreferences(UI, Context.MODE_PRIVATE), WatchAsks.KEY_ASKED_NOTIF, "askedExact")

  private fun workout(seq: Long, locked: Boolean) = WatchSync.workout(
    watch,
    DataMap().apply {
      putBoolean("active", true)
      putString("title", "Bench Press")
      putString("set", "Set 2 of 4")
      putBoolean("locked", locked)
    },
    seq,
  )

  /** "The alerts question is still left". Red when [Bridging.tagsFor] or [Bridging.sync] forgets [WatchAsks.alertsLeft]. */
  @Test
  fun theCountdownIsKeptAwayWhileTheAlertsQuestionIsLeft() {
    allowed(false)
    restStarts()
    assertEquals("only the countdown: \"Rest is over\" still comes", "exclude:rest-card", away())
    assertEquals("the watch was asked", 1, watch.asked)
    restStarts()
    assertEquals("the same answer is not sent again", 1, watch.asked)
  }

  /** "Not now to alerts, a rest starts". Red when the answer "Not now" does not count in [WatchAsks.alertsLeft]. */
  @Test
  fun afterNotNowTheCountdownIsLetThrough() {
    allowed(false)
    restStarts()
    assertEquals("exclude:rest-card", away())
    notNow()
    restStarts()
    assertEquals("nothing is kept away", "exclude:", away())
    assertEquals(2, watch.asked)
  }

  /**
   * "MettleUp in front" and "MettleUp closed, phone near", with no permission. Red when [Bridging.sync] does not read
   * [MainActivity.holding]: then the phone's "Rest is over" would be a second buzz over the open app.
   */
  @Test
  fun restIsOverIsKeptAwayOnlyWhileMettleUpIsInFront() {
    allowed(false)
    notNow()
    holding(true)
    restStarts()
    assertEquals("in front: its own buzz only", "exclude:rest-over", away())
    holding(false)
    restStarts()
    assertEquals("closed: the phone's copy may come", "exclude:", away())
  }

  /**
   * "A member without MettleUp Plus rests". Red when [WatchState.onWorkout] does not call [Bridging.sync] for a changed
   * lock, or when [WatchAsks.alertsLeft] forgets the lock. No rest starts on this watch in a locked workout.
   */
  @Test
  fun aLockedWorkoutLetsTheCountdownThroughUntilOneOpensWithoutTheLock() {
    allowed(false)
    restStarts()
    assertEquals("a new watch, the question is left", "exclude:rest-card", away())
    workout(1L, locked = true)
    assertTrue(WatchState.lastLocked(watch))
    assertEquals("locked: the question cannot come to him", "exclude:", away())
    workout(2L, locked = false)
    assertFalse(WatchState.lastLocked(watch))
    assertEquals("no lock, the question is still left", "exclude:rest-card", away())
  }

  /** "still works: one buzz with permissions". Red when one of the two is let through although the watch does both itself. */
  @Test
  fun withAllAllowedBothAreKeptAway() {
    allowed(true)
    restStarts()
    assertEquals("exclude:rest-over,rest-card", away())
    assertEquals(1, watch.asked)
  }

  private companion object {
    const val UI = "forgeai_watch_ui"
    const val SAVED = "forgeai_watch_bridging"

    /** androidx.wear.phone.interactions BridgingManager: the request to the watch's system. */
    const val BIND = "android.support.wearable.notifications.action.BIND_BRIDGING_MANAGER"
  }
}
