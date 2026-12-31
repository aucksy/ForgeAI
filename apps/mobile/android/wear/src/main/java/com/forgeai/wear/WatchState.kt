package com.forgeai.wear

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * What the watch knows, as the phone last published it (Data Layer, [WatchSync]):
 *  - /forge/rest     {startedAt, endsAt, next, ringThroughDnd, done, seq} while a rest runs;
 *                    {endsAt: 0, ended, seq} when it is skipped / cleared (ended = false) or ran out
 *                    on the phone (ended = true);
 *  - /forge/workout  {active, title, text, done, set, last, goal, seq} (R-166: set / last / goal,
 *                    the next set's lines, [NextSet]).
 *
 * `done` (C5-2, 16 Oct 2026): the row a tap ticks, as the phone's JSON, or "" when no tap can save
 * one. The watch never reads it: the countdown card's Done sends it back to the phone unchanged
 * ([WatchActions]). R-207: the screen has no "Complete set" any more (glance-only); `done` also
 * tells when the set after a finished rest was logged on the phone ([Snapshot.overAt]).
 *
 * Kept in preferences (the listener service and the alarm receiver run without the screen) and
 * mirrored into Compose state for the screen. Every change goes through here, under one lock,
 * and drives the alarm / countdown / buzz in [RestAlerts]. A message older than the last one
 * applied is ignored ([WatchLink]), so a re-delivered item never undoes a newer one.
 *
 * R-1161: the phone's two switches are kept as settings of their own (s_ringThroughDnd, s_openOnWatch), apart from any
 * rest: the end of a rest does not delete them, and an item without them changes nothing.
 */
object WatchState {
  private const val TAG = "ForgeWear"
  private const val PREFS = "forgeai_watch"

  /**
   * [ringThroughDnd]: the phone's "Ring through Do Not Disturb" (the buzz then uses alarm usage).
   * [done]: the row the countdown's Done ticks ("" = no Done).
   */
  data class Rest(
    val startedAt: Long,
    val endsAt: Long,
    val next: String,
    val ringThroughDnd: Boolean = false,
    val done: String = "",
  )

  /**
   * [text]: the live card's set line; [next]: R-166, the same set in lines (where, last time's
   * numbers, what a tick saves).
   * [overAt] (R-207): when a rest ran out and the set after it is not logged on the phone yet, that
   * rest's end (the "Rest is over" screen counts up from it); 0 otherwise.
   */
  data class Snapshot(
    val rest: Rest?,
    val workoutActive: Boolean,
    val title: String,
    val text: String = "",
    val next: NextSet = NextSet.NONE,
    val overAt: Long = 0L,
    /** The gym's colour, readable on black ([BrandColour]); null = MettleUp orange (no gym, older phone app). */
    val accent: Int? = null,
    /** R-269: when the phone's "workout saved" reached the watch (0 = none); [WorkoutSaved]. */
    val savedAt: Long = 0L,
    /** Watch logging (3 Nov 2026): the phone app takes sets logged here (its logging screens show). */
    val logFlow: Boolean = false,
    /** Watch logging: the next set's boxes (weight, reps, step); null = none (no set named). */
    val entry: SetEntry? = null,
    /** The row the phone's live card ticks next, as its JSON ("" = none); Done sends it back. */
    val row: String = "",
    /**
     * R-730: the phone's workout is open but the watch is a MettleUp Plus feature this member does not have
     * (the phone's lock item, WearSync.workoutLocked): the "needs MettleUp Plus" screen, and no workout work.
     */
    val locked: Boolean = false,
    /** R-1160: when the open workout started on the phone (its identity); 0 = unknown (an older phone app). */
    val workoutStart: Long = 0L,
    /**
     * R-1171: the newest workout that the phone opened was locked. It stays after that workout, until one opens without
     * the lock: a member who cannot use the watch app is asked nothing. false = no workout seen yet.
     */
    val lastLocked: Boolean = false,
  )

  private val main = Handler(Looper.getMainLooper())

  /** The screen's copy (main thread). */
  var snapshot by mutableStateOf(Snapshot(null, false, ""))
    private set

  private fun prefs(ctx: Context) = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** The rest as it is saved, however long ago it ended (R-1171: a late alarm still finds it, [onAlarm]); null = none. */
  private fun savedRest(p: android.content.SharedPreferences): Rest? {
    val ends = p.getLong("endsAt", 0L)
    if (ends <= 0L) return null
    return Rest(
      p.getLong("startedAt", ends),
      ends,
      p.getString("next", "") ?: "",
      p.getBoolean("ringThroughDnd", false),
      p.getString("restDone", "") ?: "",
    )
  }

  private fun read(ctx: Context): Snapshot {
    val p = prefs(ctx)
    val now = System.currentTimeMillis()
    // A rest whose end passed over a minute ago is over, alarm or not (the watch was restarted or
    // the app force-stopped mid-rest, so its alarm was lost): never a countdown stuck at 0:00.
    val rest = savedRest(p)?.takeIf { it.endsAt >= now - STALE_MS }
    val next = NextSet(p.getString("set", "") ?: "", p.getString("last", "") ?: "", p.getString("goal", "") ?: "")
    val open = WorkoutLive.openOnScreen(p.getBoolean("active", false), p.getLong("workoutAt", 0L), now)
    // R-730: a locked workout is no workout on the watch (same freshness cap, so a silent phone lets it go too).
    val locked = p.getBoolean("locked", false)
    return Snapshot(
      rest,
      open && !locked,
      p.getString("title", "") ?: "",
      p.getString("text", "") ?: "",
      next,
      p.getLong("overAt", 0L),
      BrandColour.accentFor(p.getString("accent", "")),
      p.getLong("savedAt", 0L),
      p.getBoolean("logFlow", false),
      readEntry(p),
      p.getString("done", "") ?: "",
      locked = open && locked,
      workoutStart = p.getLong("workoutStart", 0L),
      lastLocked = p.getBoolean("lastLocked", false),
    )
  }

  /** Watch logging: the saved entry (keys "e…", as [onWorkout] keeps them); null = none. */
  private fun readEntry(p: android.content.SharedPreferences): SetEntry? {
    if (!p.getBoolean("eOn", false)) return null
    return SetEntry(
      wOn = p.getBoolean("eWOn", false),
      rOn = p.getBoolean("eROn", false),
      w = p.getString("eW", "")?.toDoubleOrNull(),
      r = p.getLong("eR", -1L).let { if (it < 0L) null else it.toInt() },
      unit = p.getString("eUnit", "kg") ?: "kg",
      step = p.getString("eStep", "")?.toDoubleOrNull()?.takeIf { it > 0.0 } ?: 2.5,
      warm = p.getBoolean("eWarm", false),
      rpe = p.getBoolean("eRpe", false),
      rest = p.getLong("eRest", 0L).toInt(),
      wNeed = p.getBoolean("eWNeed", false),
    )
  }

  private fun publish(ctx: Context) {
    val s = read(ctx)
    main.post { snapshot = s }
  }

  /** The screen came up: show what is saved (and set a lost alarm again, [recover]). */
  fun load(ctx: Context) {
    recover(ctx)
    // R-236: after an app update or a reboot the workout's Ongoing Activity is gone: put it back.
    // Only for a workout the phone spoke of in the last WorkoutLive.CAP_MS: a phone that died, was reset
    // or lost MettleUp never sends "ended", and the watch must not keep the notice forever.
    WorkoutLive.sync(ctx, workoutOpen(ctx))
    publish(ctx)
  }

  /**
   * R-297: a workout is open and the phone spoke of it under [WorkoutLive.CAP_MS] ago (what keeps the
   * workout's Ongoing Activity and its foreground service, [WorkoutService], up).
   */
  fun workoutOpen(ctx: Context): Boolean {
    val p = prefs(ctx)
    // R-730: the phone's lock item (MettleUp Plus needed) keeps no workout service, notice or screen hold.
    return p.getBoolean("active", false) && !p.getBoolean("locked", false) &&
      WorkoutLive.fresh(p.getLong("workoutAt", 0L), System.currentTimeMillis())
  }

  /** R-1171: as [Snapshot.lastLocked], also with no screen up: was the newest workout that the phone opened locked? */
  fun lastLocked(ctx: Context): Boolean = prefs(ctx).getBoolean("lastLocked", false)

  /** R-297: when the phone last spoke of the open workout (epoch ms; 0 = never). */
  fun workoutAt(ctx: Context): Long = prefs(ctx).getLong("workoutAt", 0L)

  /**
   * R-1161: the start time (its identity) of the workout that the phone's newest item opened, changed or closed; 0 =
   * unknown (an older phone app). No lock here: [WorkoutStarted] reads it while it holds its own.
   */
  fun workoutStart(ctx: Context): Long = prefs(ctx).getLong("workoutStart", 0L)

  /** R-1161: did the phone's newest item leave a workout open here? (A locked one is none on the watch, R-730.) */
  internal fun itemOpen(ctx: Context): Boolean {
    val p = prefs(ctx)
    return p.getBoolean("active", false) && !p.getBoolean("locked", false)
  }

  /**
   * R-444: the saved set line ("Paused · ..." while the phone's workout timer is paused), read now. [snapshot]
   * catches up a moment later (posted to the main thread), too late for the first screen-hold check on opening.
   */
  fun setLine(ctx: Context): String = prefs(ctx).getString("text", "") ?: ""

  /**
   * After a reboot, an app update or a force-stop the rest's alarm and countdown are gone: a rest
   * still in the future gets them back; one that ended up to [RestText.LATE_MS] ago buzzes once now (R-1162); an
   * older one is dropped (no late buzz).
   */
  @Synchronized
  fun recover(ctx: Context) {
    val p = prefs(ctx)
    val ends = p.getLong("endsAt", 0L)
    if (ends <= 0L) return
    val now = System.currentTimeMillis()
    if (ends < now - RestText.LATE_MS) {
      // Its alarm should have gone off by now: it was lost (or already handled). Quietly over.
      saveRest(ctx, null)
      RestAlerts.restCleared(ctx)
      publish(ctx)
      Log.i(TAG, "lost rest dropped (ended ${now - ends} ms ago)")
      return
    }
    val r = read(ctx).rest ?: return
    if (r.endsAt > now) {
      RestAlerts.restStarted(ctx, r) // alarm + countdown set again (idempotent)
      return
    }
    // R-1162: it ended a moment ago and nobody told him: one buzz now. The rest goes first, so a late alarm for it
    // ([onAlarm]) or a second start finds none.
    saveRest(ctx, null)
    Log.i(TAG, "rest ended ${now - r.endsAt} ms before the restart: one buzz")
    restOver(ctx, r)
    publish(ctx)
  }

  /** The saved rest, if one runs (or has not been alerted yet). */
  @Synchronized
  fun rest(ctx: Context): Rest? = read(ctx).rest

  /** The row the live card's "Complete set" ticks now ("" = none), for "Rest is over". */
  private fun workoutDone(ctx: Context): String = prefs(ctx).getString("done", "") ?: ""

  /**
   * R-207: which set the "Rest is over" screen waits for: the row a tick on the phone logs next,
   * else (an older phone app) its "Set 3 of 5". The phone naming another row means it was logged.
   * R-1161: the row's own key, not the whole row: that holds the weight and reps too, and a changed number is no other set.
   */
  private fun setKey(done: String, set: String): String = LogMath.setKeyOf(done).ifEmpty { done.ifEmpty { set } }

  /** The rest ran out and the watch buzzed: "Rest is over" until the phone logs the set or starts a rest. */
  private fun restOver(ctx: Context, r: Rest) {
    val p = prefs(ctx)
    p.edit()
      .putLong("overAt", r.endsAt)
      .putLong("overStart", r.startedAt) // R-1170: which rest it was ([RestText.sameEnd])
      .putString("overKey", setKey(p.getString("done", "") ?: "", p.getString("set", "") ?: ""))
      .commit()
    RestAlerts.restOver(ctx, r, workoutDone(ctx))
  }

  /** "Rest over" is done with. R-1161: its card and its screen always go together. */
  private fun clearOver(ctx: Context) {
    val p = prefs(ctx)
    val wasUp = p.getLong("overAt", 0L) > 0L
    p.edit().remove("overAt").remove("overStart").remove("overKey").commit()
    RestAlerts.overTapped(ctx)
    if (wasUp) Log.i(TAG, "rest over card removed")
  }

  private fun saveRest(ctx: Context, r: Rest?) {
    val e = prefs(ctx).edit()
    if (r == null) {
      e.remove("startedAt").remove("endsAt").remove("next").remove("ringThroughDnd").remove("restDone")
    } else {
      e.putLong("startedAt", r.startedAt).putLong("endsAt", r.endsAt).putString("next", r.next)
        .putBoolean("ringThroughDnd", r.ringThroughDnd).putString("restDone", r.done)
    }
    e.commit()
  }

  /** A /forge/rest item from the phone. */
  @Synchronized
  fun onRest(
    ctx: Context,
    startedAt: Long,
    endsAt: Long,
    next: String,
    ended: Boolean,
    ringThroughDnd: Boolean,
    seq: Long,
    done: String = "",
    link: String = "",
    fresh: Boolean = true,
  ) {
    val p = prefs(ctx)
    if (!WatchLink.accept(seq, link, p.getLong("restSeq", 0L), p.getString("restLink", "") ?: "", fresh)) {
      Log.i(TAG, "phone item dropped: ${WatchSync.PATH_REST} seq $seq is not newer")
      return
    }
    // R-1270: only an item that STARTS a rest; one that ends a rest is always read, or an old rest would run on in a new workout.
    if (endsAt > 0L && erased(p, seq, link)) {
      Log.i(TAG, "rest item dropped: seq $seq is from before the erase")
      return
    }
    val mark = p.edit().putLong("restSeq", seq).putString("restLink", link)
    // R-1161: a phone app that sends the switch only with a rest: kept as the setting too.
    if (endsAt > 0L) mark.putBoolean("s_ringThroughDnd", ringThroughDnd)
    mark.commit()
    val now = System.currentTimeMillis()
    val cur = read(ctx).rest
    if (endsAt > 0L) {
      // R-1170: "-15" near the end: both sides end the rest "in a second" from their own now, and the phone's comes last.
      if (RestText.sameEnd(startedAt, endsAt, p.getLong("overStart", 0L), p.getLong("overAt", 0L))) {
        Log.i(TAG, "rest item for a rest that ended here already: no second buzz")
        return
      }
      // R-1172: they ended this rest here, and the phone's answer to an earlier "-15" comes after it. A later end ("+15"
      // on the phone) or another start is a rest to count down, and one that runs here again takes each new end ("-15").
      val runsHere = cur?.startedAt == startedAt
      if (!runsHere && RestText.sameEnd(startedAt, endsAt, p.getLong("skipStart", 0L), p.getLong("skipEnd", 0L))) {
        Log.i(TAG, "rest item for a rest that they ended here: ignored")
        return
      }
      val r = Rest(if (startedAt in 1L..endsAt) startedAt else now, endsAt, next, ringThroughDnd, done)
      if (endsAt <= now) {
        // Reached the watch already over (it was out of range).
        saveRest(ctx, null)
        RestAlerts.restCleared(ctx)
        if (RestText.buzzOnLateArrival(now, endsAt)) restOver(ctx, r)
        Log.i(TAG, "rest arrived ${now - endsAt} ms after its end")
      } else {
        saveRest(ctx, r)
        clearOver(ctx) // a new rest: the last one's "Rest is over" is done with
        RestAlerts.restStarted(ctx, r)
        Log.i(TAG, "rest until $endsAt (${endsAt - now} ms)")
      }
    } else {
      saveRest(ctx, null)
      RestAlerts.restCleared(ctx)
      if (ended && cur != null && RestText.buzzOnPhoneEnd(now, cur.endsAt)) {
        // The phone's end came before the watch's own alarm: buzz now, once.
        restOver(ctx, cur)
        Log.i(TAG, "rest ended on the phone first")
      } else {
        Log.i(TAG, "rest cleared (ended=$ended)")
      }
    }
    publish(ctx)
  }

  /** A /forge/workout item from the phone. */
  @Synchronized
  fun onWorkout(
    ctx: Context,
    active: Boolean,
    title: String,
    seq: Long,
    text: String = "",
    done: String = "",
    next: NextSet = NextSet.NONE,
    accent: String = "",
    saved: Boolean = false,
    logFlow: Boolean = false,
    entry: SetEntry? = null,
    locked: Boolean = false,
    link: String = "",
    fresh: Boolean = true,
    /** When the workout that this item opens, changes or closes started on the phone; 0 = an older phone app. */
    workoutStart: Long = 0L,
    /** The phone's switches; null = not in this item: the last value stays. */
    openOnWatch: Boolean? = null,
    ringThroughDnd: Boolean? = null,
  ) {
    val p = prefs(ctx)
    if (!WatchLink.accept(seq, link, p.getLong("workoutSeq", 0L), p.getString("workoutLink", "") ?: "", fresh)) {
      Log.i(TAG, "phone item dropped: ${WatchSync.PATH_WORKOUT} seq $seq is not newer")
      return
    }
    // R-1270: only an open workout; the closing item is read, it holds no name, no time and no colour (WearSync.clearWatch).
    if (active && erased(p, seq, link)) {
      Log.i(TAG, "workout item dropped: seq $seq is from before the erase")
      return
    }
    // R-269: Finish on the phone (saved = true) for a workout the watch had open: "Workout saved".
    // R-730: a locked item (MettleUp Plus needed) ran no workout here: it is "none open" for these two.
    val wasOpen = p.getBoolean("active", false) && !p.getBoolean("locked", false)
    val justSaved = WorkoutSaved.justSaved(active, saved, wasOpen)
    // R-237: a workout the watch did not know of yet (none open, or the last one went silent over
    // WorkoutLive.CAP_MS ago): open the app, for when the phone's /forge/open was lost.
    // An open workout with no workoutAt was saved by an older watch app (before 0.63.0): known, no buzz.
    val at = p.getLong("workoutAt", 0L)
    val began = active && !locked && !(wasOpen && (at == 0L || WorkoutLive.fresh(at, System.currentTimeMillis())))
    // R-1161: another workout than the one the watch knows, also when the item that closed the last one never came.
    val knownStart = p.getLong("workoutStart", 0L)
    val fresher = active && !locked && workoutStart > 0L && workoutStart != knownStart
    // The phone app was updated in the middle of a workout: the start time is new here, the workout is not.
    val alreadyOpen = wasOpen && knownStart == 0L && workoutStart > 0L && !began
    val switchOn = openOnWatch ?: p.getBoolean("s_openOnWatch", true)
    // R-207: "Rest is over" waits for the set after the rest; the phone naming another row (the set
    // was logged) or closing the workout moves the screen on.
    if (p.getLong("overAt", 0L) > 0L && (!active || setKey(done, next.set) != (p.getString("overKey", "") ?: ""))) {
      clearOver(ctx)
    }
    val lockChanged = active && locked != lastLocked(ctx)
    val edit = p.edit()
    // R-269: a new workout ends the last one's "Workout saved"; a later closed item leaves it to its timer.
    if (justSaved) edit.putLong("savedAt", System.currentTimeMillis()) else if (active) edit.remove("savedAt")
    // R-1161: which workout this item speaks of, open or closed. An older phone app names none: then the start time
    // of an earlier one must not stand for this workout (SetSender would hold its sets back as another workout's).
    if (workoutStart > 0L) edit.putLong("workoutStart", workoutStart) else edit.remove("workoutStart")
    // R-1171: an open item only, so the item that closes a locked workout leaves it ([Snapshot.lastLocked]).
    if (active) edit.putBoolean("lastLocked", locked)
    if (openOnWatch != null) edit.putBoolean("s_openOnWatch", openOnWatch)
    if (ringThroughDnd != null) {
      edit.putBoolean("s_ringThroughDnd", ringThroughDnd)
      // A rest that runs follows the switch too.
      if (p.getLong("endsAt", 0L) > 0L) edit.putBoolean("ringThroughDnd", ringThroughDnd)
    }
    edit
      .putLong("workoutSeq", seq)
      .putString("workoutLink", link)
      .putBoolean("active", active)
      .putLong("workoutAt", System.currentTimeMillis())
      .putString("title", title)
      .putString("text", if (active) text else "")
      .putString("done", if (active) done else "")
      .putString("set", if (active) next.set else "")
      .putString("last", if (active) next.last else "")
      .putString("goal", if (active) next.goal else "")
      // The gym's colour ("" = none, or an older phone app: MettleUp orange). Kept after the
      // workout too, so the next screen is already in the gym's colour.
      .putString("accent", accent)
      // Watch logging (3 Nov 2026): the phone takes sets logged here, and the next set's boxes.
      .putBoolean("logFlow", logFlow)
      .putBoolean("eOn", active && entry != null)
      .putBoolean("eWOn", entry?.wOn ?: false)
      .putBoolean("eROn", entry?.rOn ?: false)
      .putString("eW", entry?.w?.toString() ?: "")
      .putLong("eR", entry?.r?.toLong() ?: -1L)
      .putString("eUnit", entry?.unit ?: "kg")
      .putString("eStep", entry?.step?.toString() ?: "")
      .putBoolean("eWarm", entry?.warm ?: false)
      .putBoolean("eRpe", entry?.rpe ?: false)
      .putLong("eRest", (entry?.rest ?: 0).toLong())
      .putBoolean("eWNeed", entry?.wNeed ?: false)
      // R-730: every item says whether it is the lock (absent = an older phone app, or not locked).
      .putBoolean("locked", active && locked)
      .commit()
    // R-1171: the lock decides whether the phone's countdown is copied here ([WatchAsks.alertsLeft]).
    if (lockChanged) Bridging.sync(ctx)
    if (!active || locked) WorkoutStarted.cancel(ctx)
    // R-236: the whole workout keeps the app on the watch (dim, bright on a wrist raise).
    // R-730: a locked workout keeps nothing up (no service, notice, heart rate or screen hold).
    WorkoutLive.sync(ctx, active && !locked)
    if (began || fresher) {
      // R-437: the screen's self-heal starts over for each workout.
      if (!alreadyOpen) AmbientDiag.newWorkout()
      // R-1171: the watch's own Allow box would stay over the first set. After the save above, so that a tap on Allow
      // in this moment sees the workout or is seen here ([MainActivity.boxOpen]).
      MainActivity.closeBox(ctx)
      WorkoutStarted.onWorkoutBegan(ctx, workoutStart, switchOn, alreadyOpen)
    }
    if (!active) {
      // Workout finished or discarded: no rest may buzz after it, and (C5-9) a "Rest is over ·
      // Next: …" still up goes too (it stayed until its 2-minute timeout).
      // R-1171: also one that ended over a minute ago, or its late alarm could still buzz after Finish.
      if (savedRest(p) != null) saveRest(ctx, null)
      RestAlerts.workoutEnded(ctx)
    }
    publish(ctx)
  }

  // ------------------------------------------------------------------ R-1270: the data on the phone was erased
  /**
   * R-1270: what stays at a "forget": which items were read already (an older one must not come back), that the phone app is
   * there, and whether the newest workout was locked (a member without MettleUp Plus is asked nothing, R-1171).
   */
  private val KEPT_AT_CLEAR = setOf("workoutSeq", "workoutLink", "restSeq", "restLink", "phoneAppSeen", "phoneAppDeclared", "lastLocked")

  /** The keys of a rest, as [saveRest] writes them. */
  private val REST_KEYS = setOf("startedAt", "endsAt", "next", "ringThroughDnd", "restDone")

  /**
   * R-1270: the member erased the data on the phone. [upTo], [upToLink]: the phone's last number before it, and the install
   * that gave it; [at]: when. A workout or a rest that they began after that stays, whatever comes first, and so does an
   * open workout or a rest of another install ([WatchLink.writtenBefore]).
   */
  @Synchronized
  fun onClear(ctx: Context, seq: Long, link: String, upTo: Long, upToLink: String, at: Long, fresh: Boolean = true) {
    val p = prefs(ctx)
    if (!WatchLink.accept(seq, link, p.getLong("clearSeq", 0L), p.getString("clearLink", "") ?: "", fresh)) {
      Log.i(TAG, "phone item dropped: ${WatchSync.PATH_CLEAR} seq $seq is not newer")
      return
    }
    fun before(seqKey: String, linkKey: String): Boolean =
      WatchLink.writtenBefore(p.getLong(seqKey, 0L), p.getString(linkKey, "") ?: "", upTo, upToLink)
    // Saved LAST in both ways: when the app ends in the middle, the same "forget" is read and obeyed again.
    fun obeyed(e: android.content.SharedPreferences.Editor) {
      e.putLong("clearSeq", seq).putString("clearLink", link).putLong("clearUpTo", upTo).putString("clearUpToLink", upToLink).commit()
    }
    AmbientDiag.forget(ctx)
    if (p.getBoolean("active", false) && !before("workoutSeq", "workoutLink")) {
      val held = HeldStore.read(ctx, System.currentTimeMillis())
      if (held != null && !LogFlow.sameWorkout(held, read(ctx))) HeldStore.drop(ctx)
      obeyed(p.edit())
      Log.i(TAG, "forget from the phone: a workout that it does not mean is open and stays")
      return
    }
    // The rest of a new workout can come before the workout itself.
    val newerRest = p.getLong("endsAt", 0L) > 0L && !before("restSeq", "restLink")
    val keep = if (newerRest) KEPT_AT_CLEAR + REST_KEYS else KEPT_AT_CLEAR
    HeldStore.drop(ctx)
    WorkoutStarted.forget(ctx, at)
    val e = p.edit()
    for (key in p.all.keys) if (key !in keep) e.remove(key)
    obeyed(e)
    WorkoutLive.sync(ctx, false)
    if (!newerRest) {
      RestAlerts.restCleared(ctx)
      RestAlerts.workoutEnded(ctx)
    }
    RestAlerts.overTapped(ctx)
    publish(ctx)
    Log.i(TAG, "forget from the phone: the watch's copy is gone")
  }

  /** R-1270: an item from before the erase, read after its "forget". */
  private fun erased(p: android.content.SharedPreferences, seq: Long, link: String): Boolean =
    WatchLink.erased(seq, link, p.getLong("clearUpTo", 0L), p.getString("clearUpToLink", "") ?: "")

  /**
   * Watch logging (3 Nov 2026): a set logged here starts its rest at once on the watch ([sec] long),
   * so the rest timer shows straight away and still runs if the phone cannot be reached ("Not
   * saved": the rest timer still starts). The phone's own rest, when it comes, replaces it (its seq
   * is untouched here, so nothing of the phone's is ever dropped for this one).
   * R-674: [startedAt] is when he pressed Done (the effort question can take a few seconds); a time in the future,
   * or one so old the rest would already be over, starts it now.
   */
  @Synchronized
  fun startLocalRest(ctx: Context, sec: Int, next: String = "", startedAt: Long = 0L) {
    if (sec <= 0) return
    val now = System.currentTimeMillis()
    val from = LogMath.restFrom(startedAt, now, sec.toLong()) ?: return
    // R-1161: the switch as a setting: the end of the rest before this one deleted that rest's own copy.
    val p = prefs(ctx)
    val dnd = p.getBoolean("s_ringThroughDnd", p.getBoolean("ringThroughDnd", false))
    val r = Rest(from, from + sec * 1000L, next, dnd)
    saveRest(ctx, r)
    clearOver(ctx)
    RestAlerts.restStarted(ctx, r)
    publish(ctx)
  }

  /**
   * Watch logging: −15 / +15 on the watch's rest timer, shown at once (the phone is told too and its
   * answer replaces this). −15 never ends the rest sooner than a second from now.
   */
  @Synchronized
  fun shiftRest(ctx: Context, deltaMs: Long) {
    val cur = read(ctx).rest ?: return
    val now = System.currentTimeMillis()
    val ends = if (deltaMs >= 0L) maxOf(cur.endsAt, now) + deltaMs else maxOf(now + 1_000L, cur.endsAt + deltaMs)
    val r = cur.copy(endsAt = ends, startedAt = minOf(cur.startedAt, ends))
    saveRest(ctx, r)
    RestAlerts.restStarted(ctx, r)
    publish(ctx)
  }

  /** Watch logging: Skip on the watch's rest timer (the phone is told too). R-1172: which rest it was stays known ([onRest]). */
  @Synchronized
  fun skipRest(ctx: Context) {
    val cur = read(ctx).rest ?: return
    prefs(ctx).edit().putLong("skipStart", cur.startedAt).putLong("skipEnd", cur.endsAt).commit()
    saveRest(ctx, null)
    RestAlerts.restCleared(ctx)
    publish(ctx)
  }

  /**
   * The rest's alarm went off for [expected]. R-1171: with "Alarms & reminders" off, MettleUp closed and the phone away
   * this can be minutes late, and it is his only buzz: it counts up to [RestText.LATE_ALARM_MS] after the end.
   */
  @Synchronized
  fun onAlarm(ctx: Context, expected: Long) {
    val cur = savedRest(prefs(ctx))
    if (cur == null || cur.endsAt != expected) {
      Log.i(TAG, "alarm for $expected: no such rest now")
      return
    }
    val now = System.currentTimeMillis()
    if (now < expected - EARLY_MS) {
      RestAlerts.arm(ctx, expected)
      Log.i(TAG, "alarm ${expected - now} ms early, armed again")
      return
    }
    if (now - expected > RestText.LATE_ALARM_MS) {
      saveRest(ctx, null)
      RestAlerts.restCleared(ctx)
      publish(ctx)
      Log.i(TAG, "alarm ${now - expected} ms late: too old, no buzz")
      return
    }
    saveRest(ctx, null)
    restOver(ctx, cur)
    publish(ctx)
  }

  /**
   * R-269: has this phone ever sent this watch a workout or a rest? A phone app older than the
   * "mettleup_phone_app" capability declares none, so this keeps its members off "Get MettleUp on
   * your phone" ([PhoneApp.missing]).
   */
  fun phoneAppSeen(ctx: Context): Boolean = prefs(ctx).getBoolean("phoneAppSeen", false)

  fun markPhoneAppSeen(ctx: Context) {
    val p = prefs(ctx)
    if (!p.getBoolean("phoneAppSeen", false)) p.edit().putBoolean("phoneAppSeen", true).apply()
  }

  /**
   * R-1161: did a check see the phone app's capability after the phone's last new item? Then an empty answer means that
   * the app was removed ([PhoneApp.missing]). A new item or a start message clears it: the app is there, so an empty
   * answer after it is wrong, until a check sees the capability again.
   */
  fun phoneAppDeclared(ctx: Context): Boolean = prefs(ctx).getBoolean("phoneAppDeclared", false)

  fun markPhoneAppDeclared(ctx: Context) {
    val p = prefs(ctx)
    if (!p.getBoolean("phoneAppDeclared", false)) p.edit().putBoolean("phoneAppDeclared", true).apply()
  }

  fun clearPhoneAppDeclared(ctx: Context) {
    val p = prefs(ctx)
    if (p.contains("phoneAppDeclared")) p.edit().remove("phoneAppDeclared").apply()
  }

  /** A saved rest this far past its end reads as none (only its own late alarm still finds it, [onAlarm]). */
  private const val STALE_MS = 60_000L

  /** An alarm that fires this much early is set again instead. */
  private const val EARLY_MS = 1_500L
}
