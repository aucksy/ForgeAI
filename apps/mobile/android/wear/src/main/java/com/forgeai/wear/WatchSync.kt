package com.forgeai.wear

import android.content.Context
import android.util.Log
import com.google.android.gms.wearable.DataItem
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.Wearable

/** Reads the phone's /forge items into [WatchState]. Paths and keys match the phone's WearSync.kt. */
object WatchSync {
  private const val TAG = "ForgeWear"
  const val PATH_REST = "/forge/rest"
  const val PATH_WORKOUT = "/forge/workout"

  /** R-1270: the data on the phone was erased: the watch forgets its copy ([WatchState.onClear]). */
  const val PATH_CLEAR = "/forge/clear"

  /** A message: the member just started a workout on the phone ([WorkoutStarted]). */
  const val PATH_OPEN = "/forge/open"

  /** [fresh]: the phone's item was just delivered; false = a stored one read again ([refresh], [WatchLink]). */
  fun apply(ctx: Context, item: DataItem, fresh: Boolean) {
    try {
      val path = item.uri.path ?: return
      if (path != PATH_REST && path != PATH_WORKOUT && path != PATH_CLEAR) return
      val m = DataMapItem.fromDataItem(item).dataMap
      // R-269: an item from MettleUp on the phone: the app is there (older phone apps declare no capability).
      WatchState.markPhoneAppSeen(ctx)
      // R-1161: only a NEW item proves that it is there now: a removed phone app may leave its stored items behind.
      if (fresh) WatchState.clearPhoneAppDeclared(ctx)
      val seq = m.getLong("seq", 0L)
      when (path) {
        PATH_REST -> rest(ctx, m, seq, fresh)
        PATH_WORKOUT -> workout(ctx, m, seq, fresh)
        else -> clear(ctx, m, seq, fresh)
      }
    } catch (e: Exception) {
      Log.w(TAG, "phone item not read", e)
    }
  }

  /** R-1270: a /forge/clear item: the phone's data was erased. */
  internal fun clear(ctx: Context, m: com.google.android.gms.wearable.DataMap, seq: Long, fresh: Boolean = true) {
    WatchState.onClear(
      ctx,
      seq,
      m.getString("link", "") ?: "",
      m.getLong("upTo", 0L),
      m.getString("upToLink", "") ?: "",
      m.getLong("at", 0L),
      fresh,
    )
  }

  /** A /forge/rest item's keys into [WatchState.onRest] (R-1160: its own function, as [workout]). */
  internal fun rest(ctx: Context, m: com.google.android.gms.wearable.DataMap, seq: Long, fresh: Boolean = true) {
    WatchState.onRest(
      ctx,
      m.getLong("startedAt", 0L),
      m.getLong("endsAt", 0L),
      m.getString("next", "") ?: "",
      m.getBoolean("ended", false),
      m.getBoolean("ringThroughDnd", false),
      seq,
      // C5-2: the row the countdown's Done ticks ("" = none; an older phone app sends none).
      m.getString("done", "") ?: "",
      // R-1161: which install of the phone app sent it (an older phone app sends none).
      link = m.getString("link", "") ?: "",
      fresh = fresh,
    )
  }

  /** A /forge/workout item's keys into [WatchState.onWorkout] (R-730: its own function, so a JVM test reads a real item). */
  internal fun workout(ctx: Context, m: com.google.android.gms.wearable.DataMap, seq: Long, fresh: Boolean = true) {
    WatchState.onWorkout(
      ctx,
      m.getBoolean("active", false),
      m.getString("title", "") ?: "",
      seq,
      // C5-2: the live card's set line and the row its "Complete set" ticks.
      m.getString("text", "") ?: "",
      m.getString("done", "") ?: "",
      // R-166: the next set's lines (an older phone app sends none: the screen uses text).
      NextSet(m.getString("set", "") ?: "", m.getString("last", "") ?: "", m.getString("goal", "") ?: ""),
      // The gym's colour, "#RRGGBB" (an older phone app sends none: MettleUp orange).
      m.getString("accent", "") ?: "",
      // R-269: the phone closed the workout with Finish (an older phone app sends none).
      m.getBoolean("saved", false),
      // Watch logging (3 Nov 2026): the phone takes sets logged here, and the next set's boxes.
      m.getBoolean("logFlow", false),
      entry(m),
      // R-730: the phone's lock item (MettleUp Plus needed); an older phone app sends none (a workout as before).
      locked = m.getBoolean("locked", false),
      // R-1161: which install of the phone app sent it, and which workout it is (an older phone app sends neither).
      link = m.getString("link", "") ?: "",
      fresh = fresh,
      workoutStart = m.getLong("workoutStart", 0L),
      // R-1161: the phone's two switches; null = not in this item (the watch keeps what it knows).
      openOnWatch = if (m.containsKey("openOnWatch")) m.getBoolean("openOnWatch", true) else null,
      ringThroughDnd = if (m.containsKey("ringThroughDnd")) m.getBoolean("ringThroughDnd", false) else null,
    )
  }

  /** Watch logging: the next set's boxes from the item's "e…" keys; null = none (older phone app). */
  private fun entry(m: com.google.android.gms.wearable.DataMap): SetEntry? {
    if (!m.getBoolean("eOn", false)) return null
    return SetEntry(
      wOn = m.getBoolean("eWOn", false),
      rOn = m.getBoolean("eROn", false),
      w = (m.getString("eW", "") ?: "").toDoubleOrNull(),
      r = m.getLong("eR", -1L).let { if (it < 0L) null else it.toInt() },
      unit = if (m.getString("eUnit", "kg") == "lb") "lb" else "kg",
      step = (m.getString("eStep", "") ?: "").toDoubleOrNull()?.takeIf { it > 0.0 } ?: 2.5,
      warm = m.getBoolean("eWarm", false),
      rpe = m.getBoolean("eRpe", false),
      rest = m.getLong("eRest", 0L).toInt(),
      // R-674: the phone refuses a weight x reps set with no weight; an older phone app sends nothing (false).
      wNeed = m.getBoolean("eWNeed", false),
    )
  }

  /**
   * The screen came up: read the items the phone already holds, so a watch app installed (or
   * reinstalled) mid-workout catches up without waiting for the next change. Items already
   * applied, and items of an older install of the phone app, are dropped ([WatchLink]).
   * R-1170: [onDone] runs once, after the items were read, or could not be.
   */
  fun refresh(ctx: Context, onDone: () -> Unit = {}) {
    val app = ctx.applicationContext
    try {
      Wearable.getDataClient(app).dataItems
        .addOnSuccessListener { buf ->
          try {
            for (item in buf) apply(app, item, fresh = false)
          } finally {
            buf.release()
          }
          onDone()
        }
        .addOnFailureListener { e ->
          Log.w(TAG, "phone items not read", e)
          onDone()
        }
    } catch (e: Exception) {
      Log.w(TAG, "Data Layer not available", e)
      onDone()
    }
  }
}
