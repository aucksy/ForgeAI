package com.forgeai.phone

import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.SystemClock

/**
 * R-775 (D-66, 1 Dec 2026): a finished Google Play download installs by itself once MettleUp has been
 * away from the screen for 15 minutes. Before, a JS timer waited 60 s for this, and Android pauses
 * JS timers with the app in the background, so it almost never fired.
 *
 * JS books it when the app leaves the screen ([arm] true: a Play copy, no workout open) and calls it
 * off when the app comes back ([arm] false). Android's own alarm (inexact, so it costs no battery and
 * needs no permission) wakes [QuietInstallReceiver], which asks Play and decides with [decide]:
 *  - 15 minutes, not 60 s (G2 A3): a member paying in a UPI app or taking a photo for MettleUp must
 *    never see the app restart under them;
 *  - never while MettleUp is in front, or while a workout notification is showing (a workout started
 *    on the watch shows one too);
 *  - a download still running books the alarm again, at most [MAX_TRIES] times.
 * Not on iPhone: the App Store updates apps itself (docs/ios/PARITY.yaml app-updates).
 */
object QuietInstall {
  const val DELAY_MS = 15 * 60 * 1000L
  const val MAX_TRIES = 8
  const val ACTION = "com.forgeai.phone.QUIET_INSTALL"
  private const val PREFS = "forge_quiet_install"
  private const val KEY_ARMED = "armed"
  private const val KEY_TRIES = "tries"
  private const val CODE = 41775

  /** forge-rest's workout notifications (RestCard 41001 / 41002, WorkoutCard 41004) and the JS one. */
  private val WORKOUT_IDS = setOf(41001, 41002, 41004)
  private val WORKOUT_CHANNELS = setOf("workout-ongoing", "workout-live")

  enum class Act { INSTALL, LATER, STOP }

  /** What to do when the alarm fires. [status] is PlayUpdate.statusName's word. PURE. */
  fun decide(allowed: Boolean, inFront: Boolean, workoutShowing: Boolean, status: String, tries: Int): Act {
    if (!allowed || inFront) return Act.STOP
    val again = if (tries < MAX_TRIES) Act.LATER else Act.STOP
    return when (status) {
      "downloaded" -> if (workoutShowing) again else Act.INSTALL
      "downloading", "pending" -> again
      else -> Act.STOP
    }
  }

  /** A workout is open somewhere if one of its notifications is up. PURE. */
  fun workoutShowing(shown: List<Pair<Int, String?>>): Boolean =
    shown.any { (id, channel) -> id in WORKOUT_IDS || channel in WORKOUT_CHANNELS }

  private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun pending(c: Context): PendingIntent {
    val i = Intent(c, QuietInstallReceiver::class.java).setAction(ACTION)
    return PendingIntent.getBroadcast(c, CODE, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** true: install 15 minutes from now (a fresh count of tries); false: call it off. */
  fun arm(c: Context, allowed: Boolean): Boolean = try {
    val am = c.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    if (allowed) {
      prefs(c).edit().putBoolean(KEY_ARMED, true).putInt(KEY_TRIES, 0).apply()
      book(c, am)
    } else {
      prefs(c).edit().putBoolean(KEY_ARMED, false).putInt(KEY_TRIES, 0).apply()
      am.cancel(pending(c))
    }
    true
  } catch (e: Throwable) {
    android.util.Log.w("ForgeErr", "quiet install: could not book the alarm", e)
    false
  }

  private fun book(c: Context, am: AlarmManager) {
    // Inexact on purpose: no exact-alarm permission, and a few minutes late is fine for an install.
    am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + DELAY_MS, pending(c))
  }

  /** The receiver's work: ask Play, then install, book again or stop. Calls [done] when finished. */
  fun fire(c: Context, done: () -> Unit) {
    val p = prefs(c)
    val armed = p.getBoolean(KEY_ARMED, false)
    val tries = p.getInt(KEY_TRIES, 0)
    if (!armed) {
      done()
      return
    }
    try {
      val m = com.google.android.play.core.appupdate.AppUpdateManagerFactory.create(c.applicationContext)
      m.appUpdateInfo
        .addOnSuccessListener { info ->
          try {
            val act = decide(armed, inFront(), workoutShowing(c), PlayUpdate.statusName(info.installStatus()), tries)
            android.util.Log.i("ForgeUpdate", "quiet install: $act (tries $tries)")
            when (act) {
              Act.INSTALL -> {
                p.edit().putBoolean(KEY_ARMED, false).apply()
                m.completeUpdate().addOnFailureListener { e -> android.util.Log.w("ForgeErr", "quiet install: Play refused", e) }
              }
              Act.LATER -> {
                p.edit().putInt(KEY_TRIES, tries + 1).apply()
                book(c, c.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
              }
              Act.STOP -> p.edit().putBoolean(KEY_ARMED, false).apply()
            }
          } catch (e: Throwable) {
            android.util.Log.w("ForgeErr", "quiet install: failed", e)
          }
          done()
        }
        .addOnFailureListener { e ->
          android.util.Log.w("ForgeErr", "quiet install: Play could not say", e)
          done()
        }
    } catch (e: Throwable) {
      android.util.Log.w("ForgeErr", "quiet install: Play could not be asked", e)
      done()
    }
  }

  /** MettleUp on screen right now (a running receiver or a foreground service does not count). */
  private fun inFront(): Boolean {
    val info = ActivityManager.RunningAppProcessInfo()
    ActivityManager.getMyMemoryState(info)
    return info.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
  }

  private fun workoutShowing(c: Context): Boolean = try {
    val nm = c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val channels = android.os.Build.VERSION.SDK_INT >= 26
    workoutShowing(nm.activeNotifications.map { it.id to (if (channels) it.notification.channelId else null) })
  } catch (e: Throwable) {
    // Cannot tell: assume a workout, so nothing restarts under the member.
    android.util.Log.w("ForgeErr", "quiet install: notifications could not be read", e)
    true
  }
}
