package com.forgeai.wear

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.util.Log
import androidx.core.app.ServiceCompat

/**
 * R-297 (3 Nov 2026, owner): "during a workout the watch must never go back to the watch face; like
 * the Pixel Watch's own workouts it goes dim and lights up when I look", also with the watch's
 * "Always-on screen" off.
 *
 * A foreground service of type health that runs only while the phone has a workout open, and posts
 * the workout's Ongoing Activity ([WorkoutLive.build], same id) as its foreground notice. This is the
 * shape Google documents for a workout app on Wear OS: the Ongoing Activity keeps the app visible
 * instead of the watch face ("Prevent returning to the watch face", always-on guide), and Health
 * Services' "App structure" puts it in a foreground service for the whole workout because the screen
 * may turn off and the activity stop. Otherwise the watch sleeps as normal; only the process is kept.
 * R-775 (D-66): the one exception: with "Alarms & reminders" off it times each rest's end itself
 * ([timeRest]), holding a partial wake lock for that rest's length + 5 s only, so the end buzz comes on
 * time with the screen off or another watch app up (the inexact alarm could be minutes late).
 *
 * Started only while MettleUp's screen is up ([WorkoutLive.KeepAlive]: Android refuses a foreground
 * service started from the background) with startService, so a refused start never crashes the app
 * (no startForegroundService promise to keep). Stopped by [WorkoutLive.sync] when the workout ends,
 * or by itself when the phone has said nothing about it for [WorkoutLive.CAP_MS].
 */
class WorkoutService : Service() {
  private val main = Handler(Looper.getMainLooper())

  /** The phone went silent for WorkoutLive.CAP_MS: it died, was reset or lost MettleUp; end it here. */
  private val capCheck = object : Runnable {
    override fun run() {
      val wait = WorkoutLive.KeepAlive.recheckIn(WatchState.workoutAt(this@WorkoutService), System.currentTimeMillis())
      if (wait > 0L && WatchState.workoutOpen(this@WorkoutService)) {
        main.postDelayed(this, wait)
      } else {
        Log.i(TAG, "workout over or silent: foreground service stops")
        WorkoutLive.sync(this@WorkoutService, false)
      }
    }
  }

  /** R-775: the rest this service times ([timeRest]); 0 = none. Main thread only. */
  private var restEnds = 0L
  private var restLock: PowerManager.WakeLock? = null

  private val restEnd = Runnable {
    val ends = restEnds
    restEnds = 0L
    if (ends > 0L) {
      Log.i(TAG, "rest end timed by the workout service (${System.currentTimeMillis() - ends} ms after)")
      WatchState.onAlarm(applicationContext, ends)
    }
    releaseRestLock()
  }

  private fun timeRestHere(endsAt: Long) {
    if (self !== this) return // posted just before the service stopped: the backup alarm has it
    main.removeCallbacks(restEnd)
    releaseRestLock()
    val wait = endsAt - System.currentTimeMillis()
    restEnds = endsAt
    if (wait > 0L) {
      // The CPU sleeps with the screen off and a Handler's clock stops with it: a partial wake lock for
      // the rest's length + 5 s keeps it going (only with exact alarms off, only during a workout).
      try {
        restLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
          .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mettleup:rest-on-time")
          .apply {
            setReferenceCounted(false)
            acquire(wait + 5_000L)
          }
      } catch (e: Exception) {
        Log.w(TAG, "no wake lock for the rest", e)
      }
    }
    main.postDelayed(restEnd, maxOf(0L, wait))
  }

  private fun clearRestHere() {
    main.removeCallbacks(restEnd)
    restEnds = 0L
    releaseRestLock()
  }

  private fun releaseRestLock() {
    try {
      restLock?.let { if (it.isHeld) it.release() }
    } catch (e: Exception) {
      Log.w(TAG, "rest wake lock not released", e)
    }
    restLock = null
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!WatchState.workoutOpen(this)) {
      stopSelf()
      return START_NOT_STICKY
    }
    val n = WorkoutLive.build(this)
    if (n == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      val type = if (Build.VERSION.SDK_INT >= WorkoutLive.KeepAlive.HEALTH_TYPE_SDK) ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH else 0
      ServiceCompat.startForeground(this, WorkoutLive.ID, n, type)
      val was = running
      running = true
      self = this
      if (!was) {
        // R-775: the watch can now time a rest itself; the phone's "Rest is over" copy stays off, and a
        // rest already running is timed here from now on.
        Bridging.sync(this)
        WatchState.rest(this)?.let { r -> if (r.endsAt > System.currentTimeMillis()) RestAlerts.arm(this, r.endsAt) }
      }
    } catch (e: Exception) {
      // Heart rate refused (the health type needs it on Android 14+) or a background start refused:
      // the plain notice WorkoutLive posted stays, as before R-297.
      Log.w(TAG, "workout foreground service refused", e)
      running = false
      stopSelf()
      return START_NOT_STICKY
    }
    main.removeCallbacks(capCheck)
    main.postDelayed(capCheck, maxOf(1_000L, WorkoutLive.KeepAlive.recheckIn(WatchState.workoutAt(this), System.currentTimeMillis())))
    // Not restarted after the system kills it: that restart would be a background start, which fails.
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    main.removeCallbacks(capCheck)
    // R-775: a rest timed here falls back to its inexact alarm (always set as the backup), and the
    // phone's "Rest is over" copy is let through again if the watch cannot be on time now.
    clearRestHere()
    if (self === this) self = null
    if (running) {
      running = false
      Bridging.sync(this)
      // DETACH, not REMOVE: a workout still open keeps its notice (and watch-face icon) without the
      // service; WorkoutLive.sync(false) cancels it when the workout really ends.
      try {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_DETACH)
      } catch (e: Exception) {
        Log.w(TAG, "workout foreground service not detached", e)
      }
    }
    super.onDestroy()
  }

  companion object {
    private const val TAG = "ForgeWear"

    /** The service holds the workout's notice in the foreground now. */
    @Volatile
    var running = false
      private set

    /** The running service, for [timeRest]. */
    @Volatile
    private var self: WorkoutService? = null

    /**
     * R-775 (D-66): time a rest's end on the second while the workout's foreground service runs (with
     * "Alarms & reminders" off the end alarm is inexact and can come minutes late). A new rest replaces
     * the last. False = no service running: the caller keeps the alarm alone.
     */
    fun timeRest(ctx: Context, endsAt: Long): Boolean {
      val s = self ?: return false
      if (!running) return false
      s.main.post { s.timeRestHere(endsAt) }
      return true
    }

    /** R-775: the rest ended, was skipped or cleared: no timed end, no wake lock. */
    fun clearRest() {
      val s = self ?: return
      s.main.post { s.clearRestHere() }
    }

    fun start(ctx: Context) {
      try {
        ctx.applicationContext.startService(Intent(ctx.applicationContext, WorkoutService::class.java))
      } catch (e: Exception) {
        // IllegalStateException: the app is in the background. The notice alone stays.
        Log.w(TAG, "workout foreground service not started", e)
      }
    }

    fun stop(ctx: Context) {
      try {
        ctx.applicationContext.stopService(Intent(ctx.applicationContext, WorkoutService::class.java))
      } catch (e: Exception) {
        Log.w(TAG, "workout foreground service not stopped", e)
      }
    }
  }
}
