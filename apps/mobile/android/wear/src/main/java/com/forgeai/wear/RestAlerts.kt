package com.forgeai.wear

import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import com.google.android.gms.wearable.Wearable

/**
 * The watch's side of a rest:
 *  - [restStarted]: an exact alarm at the end (an ALARM CLOCK alarm, the one kind Android fires on
 *    the second in Doze and never rate-limits, as the phone does) and an Ongoing Activity with a
 *    countdown, so the rest shows on the watch face and in Recents; tapping opens the app;
 *  - [restCleared]: both go;
 *  - [restOver]: a strong ~1.5 s buzz of the watch's own (not muted while the phone is in use,
 *    unlike a bridged phone alert) and a "Rest is over" card. Do Not Disturb / Bedtime silence the
 *    buzz (notification usage), as they keep the phone quiet, unless the member turned on "Ring
 *    through Do Not Disturb" in ForgeAI: then it is an alarm-usage buzz, which DND lets through.
 *    U-W1: the buzz comes also when this app's notifications are refused (only the card is lost).
 */
object RestAlerts {
  private const val TAG = "ForgeWear"
  private const val CH_LIVE = "rest-live"
  private const val CH_OVER = "rest-over"
  const val LIVE_ID = 51001
  const val OVER_ID = 51002
  const val ACTION_END = "com.forgeai.wear.REST_END"
  const val EXTRA_ENDS = "endsAt"

  /** R-674 item 11: the alert's title and its channel's name, the same two words as the screen (WatchCopy.REST_IS_OVER). */
  const val OVER_TITLE = "Rest over"

  /** "Rest is over" removes itself after this long. */
  private const val OVER_TIMEOUT_MS = 120_000L

  /** R-207 hand-off: long, pause, short (~1.2 s, full strength). Felt as "rest over", not a call. */
  private val WAVE_MS = longArrayOf(0L, 700L, 250L, 250L)
  private val WAVE_AMP = intArrayOf(0, 255, 0, 255)

  private fun nm(ctx: Context) = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun ensureChannels(ctx: Context) {
    val m = nm(ctx)
    if (m.getNotificationChannel(CH_LIVE) == null) {
      m.createNotificationChannel(
        NotificationChannel(CH_LIVE, "Rest countdown", NotificationManager.IMPORTANCE_LOW).apply {
          description = "Your rest, counting down"
          setSound(null, null)
          enableVibration(false)
          setShowBadge(false)
        },
      )
    }
    // R-674 item 11: an older install's channel is still called "Rest is over": creating it again under the same id
    // renames it and keeps whatever he set for it (Android keeps his sound and importance choices).
    if (m.getNotificationChannel(CH_OVER)?.name?.toString() != OVER_TITLE) {
      // No sound or vibration on the channel itself: [buzz] is the one buzz (no double pulse).
      m.createNotificationChannel(
        NotificationChannel(CH_OVER, OVER_TITLE, NotificationManager.IMPORTANCE_HIGH).apply {
          description = "Tells you when your rest is over"
          setSound(null, null)
          enableVibration(false)
          setShowBadge(false)
        },
      )
    }
  }

  private fun openIntent(ctx: Context): PendingIntent {
    val i = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    return PendingIntent.getActivity(ctx, 1, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  private fun endIntent(ctx: Context, endsAt: Long): PendingIntent {
    val i = Intent(ctx, RestAlarmReceiver::class.java).setAction(ACTION_END).putExtra(EXTRA_ENDS, endsAt)
    return PendingIntent.getBroadcast(ctx, 2, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  // ------------------------------------------------------------------ the rest's life
  fun restStarted(ctx: Context, r: WatchState.Rest) {
    cancel(ctx, OVER_ID) // an old "Rest is over" goes when the next rest starts
    WorkoutStarted.cancel(ctx) // the rest's own card (and its watch-face icon) now opens the app
    arm(ctx, r.endsAt)
    showLive(ctx, r)
  }

  fun restCleared(ctx: Context) {
    disarm(ctx)
    cancel(ctx, LIVE_ID)
  }

  /** [done]: the row the phone's live card ticks next ("" = none): this "Rest is over"'s "Complete set". */
  fun restOver(ctx: Context, r: WatchState.Rest, done: String = "") {
    disarm(ctx)
    cancel(ctx, LIVE_ID)
    // U-W1 (17 Oct 2026): this app's own buzz, also with its notifications refused (the Vibrator needs
    // no notification permission). The phone's "Rest is over" is not copied here while this app buzzes
    // on time (Bridging, tag "rest-over"), so this is the one buzz; the copy was muted while the phone
    // was in use, which left a member who refused notifications with no buzz at all.
    // R-775: with no exact alarms and no workout service (RestOnTime.Plan.BRIDGE) the phone's copy is
    // the on-time buzz; this alarm, come over 10 s late, then posts its card without a second buzz,
    // but only while the phone is connected (G5 review): out of reach, no copy came, so this buzzes.
    val plan = plan(ctx)
    val late = System.currentTimeMillis() - r.endsAt
    if (RestOnTime.buzzOwn(plan, late)) {
      buzz(ctx, r.ringThroughDnd)
    } else {
      buzzIfPhoneAway(ctx.applicationContext, r, late)
    }
    if (!Bridging.canPost(ctx)) Log.i(TAG, "rest over: buzzed; notifications refused, so no card")
    postOver(ctx, r, done)
  }

  /** R-775 (G5 review): a late own end in the BRIDGE plan buzzes unless the phone (whose copy buzzed) is connected. */
  private fun buzzIfPhoneAway(app: Context, r: WatchState.Rest, late: Long) {
    val away = { why: String ->
      Log.i(TAG, "rest over ${late} ms late, $why: the watch buzzes")
      buzz(app, r.ringThroughDnd)
    }
    try {
      Wearable.getNodeClient(app).connectedNodes
        .addOnSuccessListener { nodes ->
          if (RestOnTime.buzzLate(phoneConnected = nodes.isNotEmpty())) away("no phone connected")
          else Log.i(TAG, "rest over ${late} ms late with no exact alarm or workout service: card only, the phone's copy buzzed")
        }
        .addOnFailureListener { e -> away("phone check failed: ${e.message}") }
    } catch (e: Exception) {
      away("phone check threw: ${e.message}")
    }
  }

  /** C5-9: the workout was finished or discarded on the phone: the countdown, its alarm and a "Rest is over" still up all go. */
  fun workoutEnded(ctx: Context) {
    disarm(ctx)
    cancel(ctx, LIVE_ID)
    cancel(ctx, OVER_ID)
  }

  /** "Rest over" has done its job: "Complete set" was tapped (C5-2), or [WatchState] is done with it (R-1161). */
  fun overTapped(ctx: Context) {
    cancel(ctx, OVER_ID)
  }

  // ------------------------------------------------------------------ alarm
  /** May this app set exact alarms ("Alarms & reminders")? */
  private fun exactAllowed(ctx: Context): Boolean = try {
    val am = ctx.applicationContext.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms()
  } catch (e: Exception) {
    Log.w(TAG, "exact alarm state unknown", e)
    false
  }

  /** R-775: who makes the rest's end come on time now ([RestOnTime]). */
  fun plan(ctx: Context): RestOnTime.Plan = RestOnTime.plan(exactAllowed(ctx), WorkoutService.running)

  fun arm(ctx: Context, endsAt: Long) {
    val app = ctx.applicationContext
    val am = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val pi = endIntent(app, endsAt)
    val exact = exactAllowed(app)
    // R-775: the phone's copy of "Rest is over" comes through only in the BRIDGE plan.
    Bridging.sync(app)
    // R-775 (D-66): no exact alarms, but the workout's foreground service runs: it times the rest on the
    // second; the inexact alarm below stays as a backup (WatchState.onAlarm acts once per rest).
    if (!exact && WorkoutService.timeRest(app, endsAt)) Log.i(TAG, "rest timed by the workout service")
    if (exact) {
      try {
        am.setAlarmClock(AlarmManager.AlarmClockInfo(endsAt, openIntent(app)), pi)
        return
      } catch (e: SecurityException) {
        Log.w(TAG, "alarm clock refused, trying a plain exact alarm", e)
      }
      try {
        am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, pi)
        return
      } catch (e: SecurityException) {
        Log.w(TAG, "exact alarm refused, using an inexact one", e)
      }
    }
    try {
      am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, pi)
    } catch (e: Exception) {
      Log.w(TAG, "no rest alarm could be set", e)
    }
  }

  private fun disarm(ctx: Context) {
    WorkoutService.clearRest()
    try {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      am.cancel(endIntent(ctx.applicationContext, 0L))
    } catch (e: Exception) {
      Log.w(TAG, "rest alarm not cancelled", e)
    }
  }

  // ------------------------------------------------------------------ countdown (Ongoing Activity)
  private fun showLive(ctx: Context, r: WatchState.Rest) {
    try {
      ensureChannels(ctx)
      val open = openIntent(ctx)
      val nextLine = RestText.nextLine(r.next)
      val b = NotificationCompat.Builder(ctx, CH_LIVE)
        .setSmallIcon(R.drawable.ic_stat_forge)
        .setColor(tint(ctx))
        .setContentTitle("Rest")
        .setContentText(nextLine ?: "Resting")
        .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
        .setShowWhen(true)
        .setWhen(r.endsAt)
        .setUsesChronometer(true)
        .setChronometerCountDown(true)
        .setContentIntent(open)
        .setTimeoutAfter(maxOf(1_000L, r.endsAt - System.currentTimeMillis()) + 60_000L)
      // C5-3 / C5-2: the phone's rest card is no longer copied here (Bridging), so its buttons are
      // this card's: Complete set (ticks the set the rest leads to, as the phone card's), +15s, Skip.
      // R-910: was "Done", read as "done resting", which logged a set never lifted.
      // R-1274: each button has its own picture, and the words of the rest page.
      if (r.done.isNotEmpty()) b.addAction(R.drawable.ic_card_done, RestText.COMPLETE_SET, WatchActions.pending(ctx, "done", r.done, 11))
      b.addAction(R.drawable.ic_card_plus, WatchCopy.PLUS_15, WatchActions.pending(ctx, "add", "", 12))
      b.addAction(R.drawable.ic_card_skip, WatchCopy.SKIP, WatchActions.pending(ctx, "skip", "", 13))
      // The watch face / Recents chip: "Rest 1:23", counting down to the end.
      val zero = SystemClock.elapsedRealtime() + (r.endsAt - System.currentTimeMillis())
      val status = Status.Builder()
        .addTemplate("Rest #time#")
        // A TimerPart counts DOWN to zero (a StopwatchPart counts up).
        .addPart("time", Status.TimerPart(zero))
        .build()
      OngoingActivity.Builder(ctx, LIVE_ID, b)
        .setStaticIcon(R.drawable.ic_stat_forge)
        .setTouchIntent(open)
        .setStatus(status)
        .build()
        .apply(ctx)
      nm(ctx).notify(LIVE_ID, b.build())
    } catch (e: Exception) {
      Log.w(TAG, "rest countdown not shown", e)
    }
  }

  // ------------------------------------------------------------------ the end
  /** For tests only: told of each end buzz (true = through Do Not Disturb), so a JVM test can count them. */
  internal var onBuzz: (Boolean) -> Unit = {}

  private fun buzz(ctx: Context, throughDnd: Boolean) {
    onBuzz(throughDnd)
    Log.i(TAG, "rest buzz: through Do Not Disturb ${if (throughDnd) "on" else "off"}")
    try {
      // Keep the watch awake for the buzz (the alarm's own wake lock ends with the receiver).
      val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ForgeAI:restOver").acquire(3_000L)
    } catch (e: Exception) {
      Log.w(TAG, "no wake lock for the buzz", e)
    }
    try {
      val v: Vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        (ctx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as VibratorManager).defaultVibrator
      } else {
        @Suppress("DEPRECATION")
        ctx.getSystemService(Context.VIBRATOR_SERVICE) as Vibrator
      }
      val effect = VibrationEffect.createWaveform(WAVE_MS, WAVE_AMP, -1)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        val usage = if (throughDnd) VibrationAttributes.USAGE_ALARM else VibrationAttributes.USAGE_NOTIFICATION
        v.vibrate(effect, VibrationAttributes.createForUsage(usage))
      } else {
        val usage = if (throughDnd) AudioAttributes.USAGE_ALARM else AudioAttributes.USAGE_NOTIFICATION
        @Suppress("DEPRECATION")
        v.vibrate(effect, AudioAttributes.Builder().setUsage(usage).build())
      }
    } catch (e: Exception) {
      Log.w(TAG, "rest-over buzz failed", e)
    }
  }

  private fun postOver(ctx: Context, r: WatchState.Rest, done: String) {
    try {
      ensureChannels(ctx)
      val b = NotificationCompat.Builder(ctx, CH_OVER)
        .setSmallIcon(R.drawable.ic_stat_forge)
        .setColor(tint(ctx))
        .setContentTitle(OVER_TITLE)
        .setContentText(RestText.nextLine(r.next) ?: "Time for your next set")
        // As the phone: an alarm only with "Ring through Do Not Disturb", else a reminder DND holds.
        .setCategory(if (r.ringThroughDnd) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_REMINDER)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setAutoCancel(true)
        .setShowWhen(true)
        .setWhen(r.endsAt)
        .setContentIntent(openIntent(ctx))
        .setTimeoutAfter(OVER_TIMEOUT_MS)
      // R-207 (30 Oct 2026): no "Complete set" here any more. The owner made the watch glance-only (the Ring
      // design): sets are logged on the phone. `done` stays in the message so an older phone keeps working.
      nm(ctx).notify(OVER_ID, b.build())
    } catch (e: Exception) {
      // Notifications refused: the buzz above still happened.
      Log.w(TAG, "Rest is over not posted", e)
    }
  }

  private fun cancel(ctx: Context, id: Int) {
    try {
      nm(ctx).cancel(id)
    } catch (e: Exception) {
      Log.w(TAG, "notification $id not cancelled", e)
    }
  }

  /** ForgeAI's ember orange. */
  const val EMBER = 0xFFF26B2A.toInt()

  /** The cards' tint: the gym's colour the phone sent ([BrandColour]), else ember orange. */
  private fun tint(ctx: Context): Int =
    BrandColour.accentFor(ctx.applicationContext.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE).getString("accent", "")) ?: EMBER
}
