package com.forgeai.rest

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/**
 * The live workout card (13 Oct 2026, the owner's Hevy comparison) — the ongoing notification
 * while a workout is open, replacing the quiet "Workout in progress · 4 of 14 sets done" card:
 *  - title: the exercise being trained ("Bench Press"); text: its next open set ("Set 3 of 5 ·
 *    35 kg × 11" — what a tick would save; the app works the words out);
 *  - the exercise's picture, when there is one (in the card's own view with the workout time, R-55;
 *    as the large icon on the plain card);
 *  - no buttons (owner decision, 5 Dec 2026): it had "Complete set", which saved the suggested
 *    numbers in one tap; members rarely lift exactly those, so it saved wrong numbers. A tap on the
 *    card opens the app on the workout (Android asks to unlock first). The row JSON ("done") and
 *    the plan are still kept: the Wear OS watch's own "Complete set" ticks that row through
 *    [RestActionReceiver] and, with the app stopped, [OfflineTick];
 *  - all sets done: "All sets done · Finish".
 *
 * Channel traps (read RestCard's notes first):
 *  - "workout-live" is DEFAULT importance, so the phone files it with the normal notifications,
 *    not under "Silent" — but with no sound and no vibration, and [Notification.Builder.setOnlyAlertOnce],
 *    so an update (every tick) never makes a sound or a buzz.
 *  - A Wear OS watch buzzes for a bridged DEFAULT notification even on a silent channel (that is
 *    why the rest COUNTDOWN is LOW). This card is [Notification.Builder.setLocalOnly]: it stays on
 *    the phone. The watch gets the rest countdown and "Rest is over" only.
 *  - Ongoing; the app removes it at Finish / Discard ([clear]). C5-10 (16 Oct 2026): Android 14+
 *    lets a member swipe an ongoing card away anyway. It then stayed gone until the next tick or
 *    rest, so with ForgeAI closed "Complete set" was gone too. Its delete intent now puts it back
 *    ([ACTION_GONE]); Android sends none when the app itself takes it down.
 *
 * ONE ForgeAI workout notification at a time (13 Oct 2026, device QA): with the rest card beside
 * it Android grouped both under one "ForgeAI" header, both collapsed, hiding Done / +15 s / Skip
 * and the card's own button (since removed). So while a rest card or "Rest is over" is up ([RestCard.restUp]) this card is
 * down: its words are kept ([hide], preferences, so a stopped app keeps them too) and it comes
 * back ([restore]) when the rest is skipped or settled, "Rest is over" is swiped away, or the
 * app comes back. The app also hides it itself as each rest starts (workoutPresence.ts).
 */
object WorkoutCard {
  const val ID = 41004
  const val CH = "workout-live"
  /** C5-10: the card was swiped away (Android 14+): it comes back ([restore]). */
  const val ACTION_GONE = "com.forgeai.rest.LIVE_GONE"
  /**
   * R-731 (C-64, 30 Nov 2026): a workout left open pauses itself after this much trained time with
   * no action (the app's finishCheck.IDLE_MS; a test reads both). The app works the moments out.
   */
  const val IDLE_MS = 60L * 60_000L
  /** R-919: the "{time}" slot in the app's paused words (liveClock.ts TIME_SLOT). */
  internal const val TIME_SLOT = "{time}"
  /** R-919: lines the paused sentence may take in the expanded card. */
  private const val BIG_LINES = 8
  /** R-919: the channel's line in Android's notification settings (member-words checked). */
  internal const val SETTINGS_LINE =
    "This shows your exercise, your next set, and how long you have trained during an open workout. It never makes a sound."
  /** R-731: the card's own alarm at the clock's idle moment ([settleIdle], then [restore]). */
  const val ACTION_IDLE = "com.forgeai.rest.LIVE_IDLE"
  private const val IDLE_CODE = 10
  /** The large icon's side, in pixels (Android scales it down to its slot). */
  private const val ICON_PX = 192
  /** The app's dark surface behind a drawing (the library's drawings are light lines). */
  private const val ICON_BG = 0xFF1E1A17.toInt()

  /** The card's words as last given ([show] / [hide]), so [restore] can put it back. */
  private const val PREFS = "forgeai_workout_card"

  private var iconSrc: String? = null
  private var iconBitmap: Bitmap? = null

  private fun ensureChannel(ctx: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val m = RestCard.nm(ctx)
    // R-919 (review B1): an existing channel gets the new settings line (creating it again with the
    // same id updates its description; sound and importance stay as the member set them).
    m.getNotificationChannel(CH)?.let {
      if (it.description != SETTINGS_LINE) {
        it.description = SETTINGS_LINE
        m.createNotificationChannel(it)
      }
      return
    }
    m.createNotificationChannel(
      NotificationChannel(CH, "Live workout", NotificationManager.IMPORTANCE_DEFAULT).apply {
        // R-919: names no button (the card has none since 5 Dec 2026).
        description = SETTINGS_LINE
        setSound(null, null)
        enableVibration(false)
        enableLights(false)
        setShowBadge(false)
        lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      },
    )
  }

  /** The row the watch's "Complete set" ticks, from the app's JSON (null = nothing to save, or no set). */
  private fun doneOf(json: String?): Pair<RestCard.DoneTarget, String?>? {
    if (json.isNullOrEmpty()) return null
    return try {
      val o = JSONObject(json)
      val workout = o.optDouble("workout", 0.0).toLong()
      val ex = o.optString("exKey", "")
      val set = o.optString("setKey", "")
      if (workout <= 0L || ex.isEmpty() || set.isEmpty()) return null
      val values = if (o.isNull("values")) null else o.optString("values", "").ifEmpty { null }
      val label = if (o.isNull("label")) null else o.optString("label", "").ifEmpty { null }
      Pair(RestCard.DoneTarget(workout, ex, set, o.optBoolean("open", false), values), label)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * The card's words for [restore] (also written by [OfflineTick] after a tap with the app closed).
   * C5-2: the watch gets them too (its "Complete set" names and ticks this row); C5-11: when.
   */
  internal fun keep(ctx: Context, title: String, text: String, image: String?, doneJson: String?, clockJson: String? = null) {
    val e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("title", title)
      .putString("text", text)
      .putString("image", image)
      .putString("done", doneJson)
      .putLong("at", System.currentTimeMillis())
    // R-55: the workout clock, when the app gives one ([OfflineTick]'s keep has none: the old stays).
    if (clockJson != null) e.putString("clock", clockJson)
    e.apply()
    // R-731: the card's own pause follows the clock just kept (a resumed or new clock moves it on).
    if (clockJson != null) armIdle(ctx)
    val done = doneOf(doneJson)
    // R-166: the next set's lines for the watch ride in the row JSON; the watch gets them apart.
    val lines = WearWire.watchLines(doneJson)
    val row = if (done != null && !done.first.open) WearWire.withoutWatch(doneJson.orEmpty()) else ""
    // R-355: the workout's name never goes as the next set's exercise (no set named: "").
    WearSync.workout(ctx, true, WearWire.watchTitle(title, lines, row), text, row, lines)
  }

  /**
   * C5-11: were the card's words or the plan given within [ms]? A workout left open and forgotten
   * is not: a stray tap on its card days later must not log a set and ring a rest.
   */
  internal fun keptWithin(ctx: Context, ms: Long): Boolean {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val at = maxOf(p.getLong("at", 0L), p.getLong("planAt", 0L))
    return at > 0L && System.currentTimeMillis() - at <= ms
  }

  /**
   * v0.37.1 (C1): the app's plan of the sets ahead (JSON, livePlan.ts): each row's words, what a
   * tick saves and the rest after it, so a "Complete set" tapped with the app closed can start the
   * rest and move this card on by itself ([OfflineTick]). Null = keep the plan already kept.
   */
  private fun keepPlan(ctx: Context, plan: String?) {
    if (plan == null) return
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("plan", plan)
      .putLong("planAt", System.currentTimeMillis())
      .apply()
  }

  /** The plan last kept ([keepPlan]); null when none or unreadable. */
  internal fun plan(ctx: Context): JSONObject? {
    val raw = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("plan", null) ?: return null
    return try {
      JSONObject(raw)
    } catch (_: Exception) {
      null
    }
  }

  /**
   * Post or update the card — or, while a rest card or "Rest is over" is up, only keep its words
   * for later (one at a time). False when it could not be posted (the app then uses its old card).
   */
  @Synchronized
  fun show(ctx: Context, title: String, text: String, image: String?, doneJson: String?, plan: String? = null, clockJson: String? = null): Boolean {
    keep(ctx, title, text, image, doneJson, clockJson) // also tells the watch (v0.46 heart rate, C5-2 Complete set)
    keepPlan(ctx, plan)
    if (RestCard.restUp(ctx)) {
      cancel(ctx)
      return true
    }
    return post(ctx, title, text, image, doneJson)
  }

  /** A rest started: down it goes (the app's words kept when given, for [restore]). */
  @Synchronized
  fun hide(ctx: Context, title: String? = null, text: String? = null, image: String? = null, doneJson: String? = null, plan: String? = null, clockJson: String? = null) {
    // The app's own hide (a rest started) carries the words (keep also tells the watch);
    // RestCard's bare hides do not.
    if (title != null && text != null) keep(ctx, title, text, image, doneJson, clockJson)
    keepPlan(ctx, plan)
    // C5 review: the app's own hide while the running rest's card was swiped away / cleared
    // (C5-15): the live card stays up with the new words instead of going down again.
    if (title != null && text != null && RestCard.restCardGone(ctx)) {
      post(ctx, title, text, image, doneJson)
      return
    }
    cancel(ctx)
  }

  /** The rest and "Rest is over" are gone: the card is back with its kept words (none kept: nothing). */
  @Synchronized
  fun restore(ctx: Context) {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val title = p.getString("title", null) ?: return
    val text = p.getString("text", null) ?: return
    if (RestCard.restUp(ctx)) return
    post(ctx, title, text, p.getString("image", null), p.getString("done", null))
  }

  private fun cancel(ctx: Context) {
    try {
      RestCard.nm(ctx).cancel(ID)
    } catch (_: Exception) {
      // ignore
    }
  }

  @Suppress("DEPRECATION")
  private fun post(ctx: Context, title: String, text: String, image: String?, doneJson: String?): Boolean {
    return try {
      ensureChannel(ctx)
      val icon = RestCard.iconRes(ctx)
      val b = RestCard.builder(ctx, CH)
        .setSmallIcon(icon)
        .setColor(RestCard.color(ctx)) // D5: the gym's accent, else ForgeAI orange
        .setContentTitle(title)
        .setContentText(text)
        .setOnlyAlertOnce(true)
        .setOngoing(true)
        .setAutoCancel(false)
        .setLocalOnly(true)
        .setShowWhen(false)
        .setCategory("workout") // Notification.CATEGORY_WORKOUT (Android 12+); older ones ignore it
        .setVisibility(Notification.VISIBILITY_PUBLIC)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
        b.setPriority(Notification.PRIORITY_DEFAULT).setSound(null).setVibrate(null)
      }
      // R-731: a workout left open an hour pauses itself here too, back-dated (the app has the say
      // when it next runs, with "Count it").
      // R-919: a paused card says why and for how long ("Workout paused" + the app's sentence, with
      // the time trained filled in); the next set's words are kept for when it runs again.
      val c = settleIdleNow(ctx)
      val words = pausedWords(c)
      val shownTitle = words?.first ?: title
      val shown = words?.second ?: noted(text, c)
      b.setContentTitle(shownTitle)
      b.setContentText(shown)
      armIdle(ctx)
      // R-55: the workout time, drawn in the card's own view (liveView); else the plain card.
      val pic = bitmap(ctx, image)
      val view = liveView(ctx, shownTitle, shown, pic, c, words != null, 1)
      if (view != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
        b.setStyle(Notification.DecoratedCustomViewStyle())
        b.setCustomContentView(view)
        // R-919: folded, Android 12+ fits one line; opened, the whole sentence shows.
        if (words != null) liveView(ctx, shownTitle, shown, pic, c, true, BIG_LINES)?.let { b.setCustomBigContentView(it) }
      } else {
        pic?.let { b.setLargeIcon(it) }
        if (words != null) b.setStyle(Notification.BigTextStyle().bigText(shown))
      }
      // Owner decision (5 Dec 2026): no "Complete set" (or any button) here; a tap opens the app.
      RestCard.openIntent(ctx)?.let { b.setContentIntent(it) }
      // C5-10: swiped away (Android 14+ allows it): back it comes. Not sent when the app cancels.
      b.setDeleteIntent(RestCard.actionIntent(ctx, ACTION_GONE, 9))
      RestCard.nm(ctx).notify(ID, b.build())
      true
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "live workout card not posted", e)
      false
    }
  }

  /**
   * R-55 (owner backlog "Workout time on the notification card", 22 Oct 2026): how long the workout
   * has run, counting up on the right of the exercise's line ("Bench Press ... 42:15"). The app sends
   * `{"base": ms}` while the timer runs (the moment the clock would read 0:00, paused time left out,
   * liveClock.ts): the card's own Chronometer ticks it every second with the app closed and no
   * updates from us. Paused, `{"paused": ms}`: the time stands still (the text says "Paused").
   * Not the header's chronometer (review, 22 Oct): that needs `when` = the workout's start, and
   * Android ranks a card by `when`, so it sank below every newer notification on the lock screen.
   */
  internal sealed class Clock {
    /**
     * R-731: [idleAt] = when the card pauses itself if nothing happens first (0 = never: an older
     * app, or no live workout), [pauseAt] = the moment that pause is back-dated to.
     * R-919: [title] and [text] = the app's words for that self-pause ([text] holds "{time}").
     */
    data class Running(
      val base: Long,
      val idleAt: Long = 0L,
      val pauseAt: Long = 0L,
      val title: String = "",
      val text: String = "",
      /** Before R-919: the words a self-paused card's text started with ("Paused · "); kept for a clock saved then. */
      val note: String = "",
    ) : Clock()
    /**
     * [auto] = the card paused itself ([settled]). R-919: [title] and [text] = the words shown now
     * ("{time}" filled with [ms]); [idleText] = the self-pause words, for a running clock again
     * after a tick with the app closed (OfflineTick.nextIdle, B1).
     */
    data class Paused(
      val ms: Long,
      val auto: Boolean = false,
      val title: String = "",
      val text: String = "",
      val idleText: String = "",
      /** Before R-919 (see [Running.note]). */
      val note: String = "",
    ) : Clock()
  }

  /** [json] as a [Clock]; null when none or unreadable. PURE (but for org.json). */
  internal fun parseClock(json: String?): Clock? {
    if (json.isNullOrEmpty()) return null
    return try {
      val o = JSONObject(json)
      when {
        o.has("base") -> o.optDouble("base", 0.0).toLong().takeIf { it > 0L }?.let {
          Clock.Running(
            it,
            o.optDouble("idleAt", 0.0).toLong(),
            o.optDouble("pauseAt", 0.0).toLong(),
            o.optString("title", ""),
            o.optString("text", ""),
            o.optString("note", ""),
          )
        }
        o.has("paused") -> Clock.Paused(
          maxOf(0L, o.optDouble("paused", 0.0).toLong()),
          o.optBoolean("auto", false),
          o.optString("title", ""),
          o.optString("text", ""),
          o.optString("idleText", ""),
          o.optString("note", ""),
        )
        else -> null
      }
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "workout clock unreadable", e)
      null
    }
  }

  /** [c] as the JSON kept in the preferences (the app's own shape). */
  internal fun clockJson(c: Clock): String = when (c) {
    is Clock.Running -> JSONObject().put("base", c.base).apply {
      if (c.idleAt > 0L) put("idleAt", c.idleAt).put("pauseAt", c.pauseAt)
      if (c.title.isNotEmpty()) put("title", c.title).put("text", c.text)
      if (c.note.isNotEmpty()) put("note", c.note)
    }.toString()
    is Clock.Paused -> JSONObject().put("paused", c.ms).apply {
      if (c.auto) put("auto", true)
      if (c.title.isNotEmpty()) put("title", c.title).put("text", c.text).put("idleText", c.idleText)
      if (c.note.isNotEmpty()) put("note", c.note)
    }.toString()
  }

  /** The clock as last given ([keep]); null when none or unreadable (the card then shows no time). */
  internal fun clock(ctx: Context): Clock? =
    parseClock(ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("clock", null))

  /**
   * R-731: [c] at wall time [now]: a running clock whose idle moment has come is paused, standing at
   * the time trained up to its back-dated moment ([Clock.Running.pauseAt], never later than [now]).
   * Anything else is unchanged. PURE.
   */
  internal fun settled(c: Clock?, now: Long): Clock? {
    if (c !is Clock.Running || c.idleAt <= 0L || c.pauseAt <= 0L || now < c.idleAt) return c
    return Clock.Paused(maxOf(0L, minOf(c.pauseAt, now) - c.base), auto = true, title = c.title, text = c.text, idleText = c.text, note = c.note)
  }

  /**
   * R-919: the time trained in words, as the app writes it (liveClock.ts durationWords): whole
   * minutes, rounded down, never under 1; "1 h", "1 h 12 min". PURE.
   */
  internal fun durationWords(ms: Long): String {
    val min = maxOf(1L, maxOf(0L, ms) / 60_000L)
    if (min < 60L) return "$min min"
    val h = min / 60L
    val m = min % 60L
    return if (m > 0L) "$h h $m min" else "$h h"
  }

  /**
   * Review B2: a clock saved before R-919 (only a [Clock.Paused.note]) that paused itself after an
   * update still shows [text] with that note in front, once, as it did. PURE.
   */
  internal fun noted(text: String, c: Clock?): String =
    if (c !is Clock.Paused || !c.auto || c.title.isNotEmpty() || c.note.isEmpty() || text.startsWith(c.note)) text else c.note + text

  /** R-919: [template] with every "{time}" filled with [ms] in words. PURE. */
  internal fun fillTime(template: String, ms: Long): String = template.replace(TIME_SLOT, durationWords(ms))

  /**
   * R-919: the paused card's title and body (the app's words, time filled in); null when the clock
   * runs, or the words are missing (an older app's clock: the card keeps its own words). PURE.
   */
  internal fun pausedWords(c: Clock?): Pair<String, String>? {
    if (c !is Clock.Paused || c.title.isEmpty() || c.text.isEmpty()) return null
    return c.title to fillTime(c.text, c.ms)
  }

  /**
   * R-731: the kept clock settled now ([settled]); a self-pause is written back to the clock alone.
   * Never the kept "at" (C5-11's forgotten-card guard must keep seeing the last real action).
   */
  private fun settleIdleNow(ctx: Context): Clock? {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val c = clock(ctx)
    val s = settled(c, System.currentTimeMillis())
    if (s != null && s != c) {
      p.edit().putString("clock", clockJson(s)).apply()
      android.util.Log.i("ForgeRest", "live card: workout left open, paused itself")
    }
    return s
  }

  /** R-731: the idle alarm went off ([ACTION_IDLE]): settle the clock (the receiver then [restore]s). */
  @Synchronized
  fun settleIdle(ctx: Context) {
    try {
      settleIdleNow(ctx)
      armIdle(ctx)
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "live card idle pause not settled", e)
    }
  }

  /**
   * R-731: the alarm for the kept clock's idle moment, set only when that moment is still ahead (a
   * moment already past is settled at the next post, never re-fired). Inexact: Android may run it a
   * little late with the phone asleep, and the pause is back-dated anyway. Else the alarm goes.
   */
  private fun armIdle(ctx: Context) {
    try {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
      val pi = RestCard.actionIntent(ctx, ACTION_IDLE, IDLE_CODE)
      val c = clock(ctx)
      if (c is Clock.Running && c.idleAt > System.currentTimeMillis()) {
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, c.idleAt, pi)
      } else {
        am.cancel(pi)
      }
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "live card idle alarm not set", e)
    }
  }

  private fun cancelIdle(ctx: Context) {
    try {
      (ctx.getSystemService(Context.ALARM_SERVICE) as? AlarmManager)?.cancel(RestCard.actionIntent(ctx, ACTION_IDLE, IDLE_CODE))
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "live card idle alarm not cancelled", e)
    }
  }

  /** "42:15", or "1:02:30" past an hour (as the running Chronometer shows it). PURE. */
  internal fun clockText(ms: Long): String {
    val s = maxOf(0L, ms) / 1000
    val h = s / 3600
    val m = (s % 3600) / 60
    val sec = s % 60
    return if (h > 0) String.format(java.util.Locale.US, "%d:%02d:%02d", h, m, sec)
    else String.format(java.util.Locale.US, "%02d:%02d", m, sec)
  }

  /** Time trained so far by [c] at wall time [now] (never below 0). PURE. */
  internal fun trainedMs(c: Clock, now: Long): Long = when (c) {
    is Clock.Running -> maxOf(0L, now - c.base)
    is Clock.Paused -> c.ms
  }

  /**
   * The card's own view (res/layout/forge_live_card.xml): the exercise and the workout time, the
   * next set, the picture. Null (the plain card, no time) without a clock, before Android 7, or
   * when the layout is missing.
   */
  private fun liveView(
    ctx: Context,
    title: String,
    text: String,
    pic: Bitmap?,
    c: Clock?,
    /** R-919: paused with its words: the sentence says the time, so the clock is hidden. */
    hideTime: Boolean = false,
    /** R-919: lines the body may take (1 folded; more in the expanded view). */
    lines: Int = 1,
  ): RemoteViews? {
    if (c == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return null
    return try {
      val res = ctx.resources
      val pkg = ctx.packageName
      val layout = res.getIdentifier("forge_live_card", "layout", pkg)
      val picId = res.getIdentifier("forge_live_pic", "id", pkg)
      val titleId = res.getIdentifier("forge_live_title", "id", pkg)
      val timeId = res.getIdentifier("forge_live_time", "id", pkg)
      val textId = res.getIdentifier("forge_live_text", "id", pkg)
      if (layout == 0 || picId == 0 || titleId == 0 || timeId == 0 || textId == 0) return null
      val v = RemoteViews(pkg, layout)
      v.setTextViewText(titleId, title)
      v.setTextViewText(textId, text)
      if (pic != null) {
        v.setImageViewBitmap(picId, pic)
        v.setViewVisibility(picId, View.VISIBLE)
      }
      val base = SystemClock.elapsedRealtime() - trainedMs(c, System.currentTimeMillis())
      v.setChronometer(timeId, base, null, c is Clock.Running)
      // Review of R-55: a stopped Chronometer works its text out again from the base on every redraw
      // (dark mode, a font change), so a paused 42:15 could come back as 58:40. Its text is fixed here.
      if (c is Clock.Paused) v.setTextViewText(timeId, clockText(c.ms))
      if (hideTime) v.setViewVisibility(timeId, View.GONE)
      v.setInt(textId, "setMaxLines", maxOf(1, lines))
      v
    } catch (e: Exception) {
      android.util.Log.w("ForgeRest", "live card view not made; the plain card instead", e)
      null
    }
  }

  /**
   * The workout ended: the card goes, and its kept words with it (nothing to restore).
   * R-269: [saved] = it ended with Finish (the watch says "Workout saved"); false = discarded.
   */
  @Synchronized
  fun clear(ctx: Context, saved: Boolean = false) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    cancelIdle(ctx) // R-731: no workout, no pause to make
    cancel(ctx)
    WearSync.workout(ctx, false, "", saved = saved)
  }

  /**
   * The large icon from the app's picture: a member's photo (a file or content uri) or a library
   * drawing (in a release build, a drawable named by the app's bundler). Drawn centred on the app's
   * dark surface, so the light-lined drawings show on a light shade too. Kept while it is the same
   * picture (every tick re-posts the card). Null when there is none or it cannot be read.
   */
  @Synchronized
  private fun bitmap(ctx: Context, src: String?): Bitmap? {
    if (src.isNullOrEmpty()) return null
    if (src == iconSrc) return iconBitmap
    val out = try {
      decode(ctx, src)?.let { onSurface(it) }
    } catch (_: Throwable) {
      null
    }
    iconSrc = src
    iconBitmap = out
    return out
  }

  private fun decode(ctx: Context, src: String): Bitmap? {
    val opts = BitmapFactory.Options().apply { inSampleSize = 1 }
    return when {
      src.startsWith("file://") || src.startsWith("/") -> {
        val path = if (src.startsWith("file://")) Uri.parse(src).path ?: return null else src
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        opts.inSampleSize = sample(bounds.outWidth, bounds.outHeight)
        BitmapFactory.decodeFile(path, opts)
      }
      src.startsWith("content://") -> {
        val uri = Uri.parse(src)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
        opts.inSampleSize = sample(bounds.outWidth, bounds.outHeight)
        ctx.contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) }
      }
      src.contains("://") -> null // a development server's address: no picture
      else -> {
        val id = ctx.resources.getIdentifier(src, "drawable", ctx.packageName)
        if (id == 0) null else BitmapFactory.decodeResource(ctx.resources, id, opts)
      }
    }
  }

  /** The power of two that brings a big photo near the icon's size. */
  private fun sample(w: Int, h: Int): Int {
    var s = 1
    while (w > 0 && h > 0 && w / (s * 2) >= ICON_PX && h / (s * 2) >= ICON_PX) s *= 2
    return s
  }

  private fun onSurface(src: Bitmap): Bitmap {
    val out = Bitmap.createBitmap(ICON_PX, ICON_PX, Bitmap.Config.ARGB_8888)
    val c = Canvas(out)
    c.drawColor(ICON_BG)
    val scale = minOf(ICON_PX.toFloat() / src.width, ICON_PX.toFloat() / src.height)
    val w = (src.width * scale).toInt()
    val h = (src.height * scale).toInt()
    val left = (ICON_PX - w) / 2
    val top = (ICON_PX - h) / 2
    c.drawBitmap(src, null, Rect(left, top, left + w, top + h), Paint(Paint.FILTER_BITMAP_FLAG))
    return out
  }
}
