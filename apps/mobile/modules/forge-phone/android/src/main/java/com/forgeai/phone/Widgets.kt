package com.forgeai.phone

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Home-screen widgets (v0.27.0, tracker plan Phase 5): "Today" (today's workout from the plan)
 * and "This week" (workouts done, day by day). The app writes what they show (`save`) whenever
 * it changes: on launch, on return, after a workout, after a plan change.
 *
 * Audit Phase 6:
 *  - PH-02: the app writes the next 7 days ("days", each with its own date, Today and week) and
 *    what stands after them ("later"). The widget picks the entry for the phone's date itself,
 *    so the morning after, and every Monday, it shows the right workout without the app being
 *    opened. Only data older than all of that falls back to "Open ForgeAI".
 *  - PH-09: "Start" opens forgeai://workout/start?routine=ID (the app starts that routine, or
 *    resumes the open workout); during a workout ("live") the widget says "Resume".
 *  - PH-10: the day marks share the row (they shrink to fit the smallest size) and TalkBack
 *    reads each as "Monday, trained".
 *
 * Review fixes:
 *  - the app's data carries the widget's own key ("token"); every Start / Resume link carries it
 *    as `t=`, and only a link with it starts a workout by itself;
 *  - redrawn just after midnight (a plain alarm, not exact, re-armed on every redraw; no
 *    permission needed) and when the clock or time zone is changed (TIME_SET and
 *    TIMEZONE_CHANGED, which Android still delivers to a receiver in the manifest), so the new
 *    day's entry shows at once instead of up to 30 minutes later.
 *
 * Gym branding (v0.37): the app's data carries its accent ("accent", "#RRGGBB") and the ink that
 * reads on it ("onAccent"). The labels, the action and the day marks wear them — a member of a
 * branded gym sees the gym's colour on the home screen too. Missing or damaged: ForgeAI's orange.
 * The app writes the data again whenever its look changes. Each day mark's shape is an image
 * tinted with a colour filter (the layout puts the letter on top), which every Android version
 * can do on a home-screen widget.
 *
 * R-320 (owner, 4 Nov 2026: "Widget - Lets go with A"):
 *  - Today shows what to beat under the routine: up to two lines the app wrote ("beats" on the
 *    entry, e.g. "Bench Press 60 kg × 8 last time · try 62.5 × 8"). No lines: the views are gone.
 *  - A third widget, "Gym right now" ([GymWidget]): how busy the gym is ("gym" in the data: name,
 *    word, line, and "at", when it was read). Within 30 minutes of "at" it shows the word and
 *    "as of 18:05"; older, it never claims "now": "Last checked 18:05" (with its day when it is not
 *    from today: GymReading) and asks to open the app.
 *    The 30-minute update redraws it, so the switch happens without the app. Tap: the check-in
 *    scanner (forgeai://scan); a phone in no gym ("gym": null) opens the Gym tab to join.
 */
object Widgets {
  private const val PREFS = "forgeai_widgets"
  private const val KEY = "data"
  private const val ACCENT = 0xFFFF7A3B.toInt()
  private const val MUTED = 0xFFA0A4AE.toInt()
  private const val INK = 0xFF07080C.toInt()
  private val HEX = Regex("^#[0-9A-Fa-f]{6}$")
  /** The just-after-midnight redraw (an explicit broadcast to [TodayWidget]). */
  const val ACTION_TICK = "com.forgeai.phone.WIDGET_TICK"
  /** How long after midnight the redraw is asked for, and how late Android may run it. */
  private const val AFTER_MIDNIGHT_MS = 5_000L
  private const val TICK_WINDOW_MS = 10L * 60_000L
  private val DAY_NAMES = arrayOf("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
  /** R-320: how long a gym reading may be called "now" (the app's GYM_BUSY_STALE_MS). */
  private const val GYM_FRESH_MS = 30L * 60_000L

  fun save(ctx: Context, json: String) {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, json).apply()
    refreshAll(ctx)
  }

  private fun data(ctx: Context): JSONObject? = try {
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)?.let { JSONObject(it) }
  } catch (_: Exception) {
    null
  }

  /** A colour the app wrote ("#RRGGBB"), or `fallback` when it is missing or damaged. */
  private fun colourOf(d: JSONObject?, key: String, fallback: Int): Int {
    val s = d?.optString(key, "") ?: ""
    if (!HEX.matches(s)) return fallback
    return try {
      Color.parseColor(s)
    } catch (_: Exception) {
      fallback
    }
  }

  fun todayISO(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

  /** Today's place in the week, 0 = Monday ... 6 = Sunday. */
  private fun todayIndexNow(): Int {
    val dow = Calendar.getInstance().get(Calendar.DAY_OF_WEEK) // 1 = Sunday ... 7 = Saturday
    return (dow + 5) % 7
  }

  /** The entry the app wrote for this date, or null. */
  private fun entryFor(d: JSONObject?, day: String): JSONObject? {
    val days = d?.optJSONArray("days") ?: return null
    for (i in 0 until days.length()) {
      val e = days.optJSONObject(i) ?: continue
      if (e.optString("dateISO", "") == day) return e
    }
    return null
  }

  /** True when this date is after the last of the days the app wrote ("later" applies). */
  private fun pastLast(d: JSONObject?, day: String): Boolean {
    val days = d?.optJSONArray("days") ?: return false
    if (days.length() == 0) return false
    val last = days.optJSONObject(days.length() - 1)?.optString("dateISO", "") ?: ""
    return last.isNotEmpty() && day > last
  }

  fun refreshAll(ctx: Context) {
    val m = AppWidgetManager.getInstance(ctx)
    for (id in m.getAppWidgetIds(ComponentName(ctx, TodayWidget::class.java))) m.updateAppWidget(id, today(ctx))
    for (id in m.getAppWidgetIds(ComponentName(ctx, WeekWidget::class.java))) m.updateAppWidget(id, week(ctx))
    for (id in m.getAppWidgetIds(ComponentName(ctx, GymWidget::class.java))) m.updateAppWidget(id, gym(ctx))
    armMidnight(ctx)
  }

  private fun tickIntent(ctx: Context): PendingIntent {
    val i = Intent(ctx, TodayWidget::class.java).setAction(ACTION_TICK)
    return PendingIntent.getBroadcast(ctx, 24, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** Epoch ms of the next local midnight. */
  private fun nextMidnight(): Long {
    val c = Calendar.getInstance()
    c.add(Calendar.DAY_OF_YEAR, 1)
    c.set(Calendar.HOUR_OF_DAY, 0)
    c.set(Calendar.MINUTE, 0)
    c.set(Calendar.SECOND, 0)
    c.set(Calendar.MILLISECOND, 0)
    return c.timeInMillis
  }

  /**
   * A redraw just after the next local midnight, while a widget is on the home screen. A window
   * alarm (not exact: no permission), RTC (it never wakes the phone; a sleeping phone gets it as
   * it wakes, before anyone looks). Setting it again replaces the one already set.
   */
  fun armMidnight(ctx: Context) {
    try {
      val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
      val pi = tickIntent(ctx.applicationContext)
      if (count(ctx) == 0) {
        am.cancel(pi)
        return
      }
      am.setWindow(AlarmManager.RTC, nextMidnight() + AFTER_MIDNIGHT_MS, TICK_WINDOW_MS, pi)
    } catch (_: Exception) {
      // No alarm: the 30-minute update still redraws it.
    }
  }

  fun count(ctx: Context): Int = countOf(ctx, "today") + countOf(ctx, "week") + countOf(ctx, "gym")

  /** R-320: widgets of one kind on the home screen ("today", "week" or "gym"). */
  fun countOf(ctx: Context, kind: String): Int {
    val m = AppWidgetManager.getInstance(ctx)
    return m.getAppWidgetIds(ComponentName(ctx, classOf(kind))).size
  }

  private fun classOf(kind: String): Class<out AppWidgetProvider> = when (kind) {
    "week" -> WeekWidget::class.java
    "gym" -> GymWidget::class.java
    else -> TodayWidget::class.java
  }

  /** Ask the home screen to add a widget ("today" or "week"). False when it cannot. */
  fun pin(ctx: Context, kind: String): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    val m = AppWidgetManager.getInstance(ctx)
    if (!m.isRequestPinAppWidgetSupported) return false
    return m.requestPinAppWidget(ComponentName(ctx, classOf(kind)), null, null)
  }

  private fun open(ctx: Context, path: String, code: Int): PendingIntent {
    val i = Intent(Intent.ACTION_VIEW, Uri.parse("forgeai://$path")).setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(ctx, code, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  fun today(ctx: Context): RemoteViews {
    val v = RemoteViews(ctx.packageName, R.layout.forge_widget_today)
    val d = data(ctx)
    val day = todayISO()
    val live = d?.optJSONObject("live")
    val fromDays = entryFor(d, day)?.optJSONObject("today")
    val fromLater = if (fromDays == null && pastLast(d, day)) d?.optJSONObject("later")?.optJSONObject("today") else null
    val t = live ?: fromDays ?: fromLater
    val accent = colourOf(d, "accent", ACCENT)
    v.setTextColor(R.id.forge_today_label, accent)
    v.setTextColor(R.id.forge_today_action, accent)
    var path = "workout"
    // R-320: what to beat (up to two lines); none = both gone.
    val beats = t?.optJSONArray("beats")
    beat(v, R.id.forge_today_beat1, beats?.optString(0, "") ?: "")
    beat(v, R.id.forge_today_beat2, beats?.optString(1, "") ?: "")
    if (t == null) {
      v.setTextViewText(R.id.forge_today_title, "MettleUp")
      v.setTextViewText(R.id.forge_today_line, "Open MettleUp to see your workout")
      v.setTextViewText(R.id.forge_today_action, "Open")
      v.setContentDescription(R.id.forge_today_root, "MettleUp. Open MettleUp to see your workout")
    } else {
      val title = t.optString("title", "MettleUp")
      val line = t.optString("line", "")
      val action = t.optString("action", "Open")
      v.setTextViewText(R.id.forge_today_title, title)
      v.setTextViewText(R.id.forge_today_line, line)
      v.setTextViewText(R.id.forge_today_action, action)
      val said = listOfNotNull(beats?.optString(0, ""), beats?.optString(1, "")).filter { it.isNotEmpty() }.joinToString(". ")
      v.setContentDescription(R.id.forge_today_root, if (said.isEmpty()) "Workout: $title. $line. $action" else "Workout: $title. $line. $said. $action")
      val routineId = t.optString("routineId", "")
      // The widget's own key: only a link that carries it starts a workout by itself.
      val token = d?.optString("token", "") ?: ""
      val key = if (token.isNotEmpty()) "t=" + Uri.encode(token) else ""
      if (live != null) {
        path = if (key.isNotEmpty()) "workout/start?$key" else "workout/start"
      } else if (action == "Start" && routineId.isNotEmpty()) {
        path = "workout/start?routine=" + Uri.encode(routineId) + (if (key.isNotEmpty()) "&$key" else "")
      }
    }
    v.setOnClickPendingIntent(R.id.forge_today_root, open(ctx, path, 21))
    return v
  }

  /** One what-to-beat line: shown with its words, or gone when there are none. */
  private fun beat(v: RemoteViews, id: Int, text: String) {
    v.setTextViewText(id, text)
    v.setViewVisibility(id, if (text.isEmpty()) View.GONE else View.VISIBLE)
  }

  /** "18:05" or "6:05 pm", as the phone writes the time. */
  private fun clockOf(ctx: Context, ms: Long): String = try {
    android.text.format.DateFormat.getTimeFormat(ctx).format(Date(ms))
  } catch (_: Exception) {
    SimpleDateFormat("HH:mm", Locale.US).format(Date(ms))
  }

  /**
   * R-320: "Gym right now". The app wrote "gym": absent = an older app (open it), null = in no gym,
   * else the gym's name and the last reading with the time it was read ("at", ms).
   */
  fun gym(ctx: Context): RemoteViews {
    val v = RemoteViews(ctx.packageName, R.layout.forge_widget_gym)
    val d = data(ctx)
    val accent = colourOf(d, "accent", ACCENT)
    v.setTextColor(R.id.forge_gym_label, accent)
    v.setTextColor(R.id.forge_gym_action, accent)
    if (d == null || !d.has("gym")) {
      v.setTextViewText(R.id.forge_gym_name, "MettleUp")
      v.setTextViewText(R.id.forge_gym_word, "Open MettleUp")
      v.setTextViewText(R.id.forge_gym_line, "Open the app once to see how busy your gym is")
      v.setTextViewText(R.id.forge_gym_time, "")
      v.setTextViewText(R.id.forge_gym_action, "Open")
      v.setContentDescription(R.id.forge_gym_root, "Gym right now. Open the app once to see how busy your gym is")
      v.setOnClickPendingIntent(R.id.forge_gym_root, open(ctx, "shop", 23))
      // A launcher can keep the view of before: these words must not keep the tap of "Check in" (R-1277).
      v.setOnClickPendingIntent(R.id.forge_gym_action, open(ctx, "shop", 25))
      return v
    }
    val g = d.optJSONObject("gym")
    if (g == null) {
      v.setTextViewText(R.id.forge_gym_name, "MettleUp")
      v.setTextViewText(R.id.forge_gym_word, "No gym yet")
      v.setTextViewText(R.id.forge_gym_line, "Join your gym in the app to see how busy it is")
      v.setTextViewText(R.id.forge_gym_time, "")
      v.setTextViewText(R.id.forge_gym_action, "Join your gym")
      v.setContentDescription(R.id.forge_gym_root, "Gym right now. Join your gym in the app to see how busy it is")
      v.setOnClickPendingIntent(R.id.forge_gym_root, open(ctx, "shop", 23))
      v.setOnClickPendingIntent(R.id.forge_gym_action, open(ctx, "shop", 25))
      return v
    }
    val name = g.optString("name", "Your gym")
    val word = g.optString("word", "")
    val line = g.optString("line", "")
    val at = g.optLong("at", 0L)
    val now = System.currentTimeMillis()
    val age = now - at
    // R-1277: the whole widget opens what its words say: the camera with a fresh reading, else the Gym tab.
    val tap = GymTap.path(word, at, now, GYM_FRESH_MS)
    val word2: String
    val line2: String
    val time: String
    if (word.isEmpty() || at <= 0L) {
      word2 = "Not known yet"
      line2 = "Open the Gym tab in MettleUp to see how busy it is"
      time = ""
    } else if (age in 0L..GYM_FRESH_MS) {
      word2 = word
      line2 = line
      time = "as of " + clockOf(ctx, at)
    } else {
      // Never claim "now" with an old reading.
      word2 = "Check again"
      line2 = "Open MettleUp to see how busy it is now"
      time = "Last checked " + GymReading.whenWords(at, System.currentTimeMillis(), clockOf(ctx, at), TimeZone.getDefault())
    }
    v.setTextViewText(R.id.forge_gym_name, name)
    v.setTextViewText(R.id.forge_gym_word, word2)
    v.setTextViewText(R.id.forge_gym_line, line2)
    v.setTextViewText(R.id.forge_gym_time, time)
    v.setTextViewText(R.id.forge_gym_action, "Check in")
    val does = if (tap == "scan") "Tap to check in" else "Tap to open the Gym tab"
    v.setContentDescription(R.id.forge_gym_root, "$name right now: $word2. $line2. $time. $does")
    v.setOnClickPendingIntent(R.id.forge_gym_root, open(ctx, tap, 23))
    v.setOnClickPendingIntent(R.id.forge_gym_action, open(ctx, "scan", 25))
    return v
  }

  private val DAY_IDS = intArrayOf(
    R.id.forge_week_d0, R.id.forge_week_d1, R.id.forge_week_d2, R.id.forge_week_d3,
    R.id.forge_week_d4, R.id.forge_week_d5, R.id.forge_week_d6,
  )

  /** Each day mark's shape (an image under the letter, tinted with the accent). */
  private val MARK_IDS = intArrayOf(
    R.id.forge_week_m0, R.id.forge_week_m1, R.id.forge_week_m2, R.id.forge_week_m3,
    R.id.forge_week_m4, R.id.forge_week_m5, R.id.forge_week_m6,
  )

  /**
   * The seven day marks. `known` = false: nothing to say about them (no data yet). `accent` fills
   * a trained day and rings today; `onAccent` is the letter on a filled one. An open day keeps its
   * own grey ring (a fully see-through filter leaves the shape as drawn).
   */
  private fun paintDays(v: RemoteViews, done: BooleanArray, todayIndex: Int, known: Boolean, accent: Int, onAccent: Int) {
    for (i in 0 until 7) {
      val bg = when {
        done[i] -> R.drawable.forge_day_done
        i == todayIndex -> R.drawable.forge_day_today
        else -> R.drawable.forge_day_open
      }
      v.setImageViewResource(MARK_IDS[i], bg)
      v.setInt(MARK_IDS[i], "setColorFilter", if (done[i] || i == todayIndex) accent else Color.TRANSPARENT)
      v.setTextColor(DAY_IDS[i], if (done[i]) onAccent else if (i == todayIndex) accent else MUTED)
      val said = when {
        !known -> DAY_NAMES[i]
        done[i] -> DAY_NAMES[i] + ", trained"
        i == todayIndex -> DAY_NAMES[i] + ", today"
        todayIndex >= 0 && i < todayIndex -> DAY_NAMES[i] + ", not trained"
        else -> DAY_NAMES[i]
      }
      v.setContentDescription(DAY_IDS[i], said)
    }
  }

  fun week(ctx: Context): RemoteViews {
    val v = RemoteViews(ctx.packageName, R.layout.forge_widget_week)
    val d = data(ctx)
    val day = todayISO()
    val w = entryFor(d, day)?.optJSONObject("week")
    val days = w?.optJSONArray("days")
    val later = if (w == null && pastLast(d, day)) d?.optJSONObject("later")?.optJSONObject("week") else null
    val accent = colourOf(d, "accent", ACCENT)
    val onAccent = colourOf(d, "onAccent", INK)
    v.setTextColor(R.id.forge_week_label, accent)
    if (w != null && days != null && days.length() == 7) {
      v.setTextViewText(R.id.forge_week_count, w.optString("count", ""))
      v.setTextViewText(R.id.forge_week_line, w.optString("line", ""))
      val done = BooleanArray(7) { days.optBoolean(it, false) }
      paintDays(v, done, w.optInt("todayIndex", -1), true, accent, onAccent)
    } else if (later != null) {
      // A week the app has not seen yet: nothing done in it so far.
      v.setTextViewText(R.id.forge_week_count, later.optString("count", ""))
      v.setTextViewText(R.id.forge_week_line, later.optString("line", ""))
      paintDays(v, BooleanArray(7), todayIndexNow(), true, accent, onAccent)
    } else {
      v.setTextViewText(R.id.forge_week_count, "MettleUp")
      v.setTextViewText(R.id.forge_week_line, "Open MettleUp to update")
      paintDays(v, BooleanArray(7), -1, false, accent, onAccent)
    }
    // Redesign R1: the week opens the Profile (its chart and workouts); History is no longer a tab.
    v.setOnClickPendingIntent(R.id.forge_week_root, open(ctx, "profile", 22))
    return v
  }
}

class TodayWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, Widgets.today(context))
    Widgets.armMidnight(context) // after a restart the alarm is gone: set it again
  }

  /**
   * Review fix: the just-after-midnight redraw, and a clock or time-zone change (the manifest
   * lists TIME_SET and TIMEZONE_CHANGED for this receiver only, so both widgets redraw once).
   */
  override fun onReceive(context: Context, intent: Intent) {
    super.onReceive(context, intent)
    when (intent.action) {
      Widgets.ACTION_TICK, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED -> Widgets.refreshAll(context)
    }
  }
}

class WeekWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, Widgets.week(context))
    Widgets.armMidnight(context)
  }
}

/** R-320: "Gym right now". Its 30-minute update redraws it, so an old reading stops saying "now". */
class GymWidget : AppWidgetProvider() {
  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) manager.updateAppWidget(id, Widgets.gym(context))
    Widgets.armMidnight(context)
  }
}
