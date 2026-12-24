package com.forgeai.rest

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.DataMap
import com.google.android.gms.wearable.DataMapItem
import com.google.android.gms.wearable.PutDataMapRequest
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable

/**
 * v0.46: tells the ForgeAI watch app (apps/mobile/android/wear) about the rest and the open
 * workout, as Wear Data Layer items. The watch keeps its own alarm and countdown from these, so it
 * buzzes even when the phone's bridged alert is muted (Pixel Watch mutes those while the phone is
 * in use).
 *
 *  - /forge/rest     {startedAt, endsAt, next, ringThroughDnd, done, seq} when a rest starts or is
 *                    extended ([RestCard.show] / [RestCard.add]); {endsAt: 0, ended, seq} when it
 *                    goes — ended = false: skipped / cleared / settled quietly; ended = true: it ran
 *                    out here ([RestCard.fireEnd]), so a watch whose own alarm has not gone off yet
 *                    buzzes now.
 *  - /forge/workout  {active, title, text, done, set, last, goal, accent, saved, seq} from [WorkoutCard]
 *                    (its words as kept) and [WorkoutCard.clear] (R-269: saved = closed with Finish). R-166: set / last / goal are the next set's
 *                    lines (WearWire.WatchLines); a watch app older than R-166 ignores them.
 *
 * C5-2 (16 Oct 2026): `done` is the row a tap ticks, as JSON ({workout, exKey, setKey, open, values,
 * label}, plus endsAt for a rest's Done), or "" when there is no row a tap can save
 * (R-1164: a workout's row with no numbers goes too when the watch can fill it, [WearWire.watchRow]). The watch never
 * reads it: it shows its Done / "Complete set" only when it is there, and sends it back unchanged in
 * a message (/forge/act/done, [WearActionService]) that the phone handles as a tap on its own card.
 *
 * seq only ever grows (the clock, or one more than the last SAVED one, [WearLink]), so the watch can drop
 * a re-delivered older item. R-1161: each item also carries `link` (this install's own text), and the
 * workout item the two switches and the workout's start time ([settings]).
 * Every put is urgent and fire-and-forget: nothing waits for it, nothing here throws,
 * and a phone without Google Play services (or without the Wear OS app) only logs. After the API
 * says it is not on this phone, the calls pause for [RETRY_MS] (C5-7: it was the whole process, so
 * one hiccup while Play services updated left the watch out of step until ForgeAI restarted).
 *
 * U-W2 (UAT, 17 Oct 2026): a state counts as sent only once its put SUCCEEDS. Until then the latest
 * one per path waits in [outbox] (also saved in preferences, for a restart of the app) and goes
 * again on the next call after the pause, or by itself when the pause ends ([scheduleRetry]); a
 * newer state replaces it. Before, the workout was marked as sent before the put, so a Finish, a
 * new rest or a Skip during the pause or after a failed put never reached the watch.
 */
object WearSync {
  private const val TAG = "ForgeWear"
  const val PATH_REST = "/forge/rest"
  const val PATH_WORKOUT = "/forge/workout"
  /** C5-2: the watch app's buttons ([WearActionService]). */
  const val PATH_ACT = "/forge/act"
  /** C5-3: the capability the ForgeAI watch app declares (wear/src/main/res/values/wear.xml). */
  const val CAP_WATCH_APP = "forgeai_watch_app"
  /** The watch app's "a workout just started" message (wear WorkoutStarted.kt). */
  const val PATH_OPEN = "/forge/open"
  /** The link the watch app's screen answers to (wear AndroidManifest.xml, VIEW + BROWSABLE). */
  const val WATCH_OPEN_URI = "mettleup-watch://workout"

  /** C5-7: after "not on this phone", ask again after this long. */
  private const val RETRY_MS = 5L * 60_000L
  /** C5-3: how often the watch question is asked again (it is asked at most per rest). */
  private const val PROBE_EVERY_MS = 60_000L
  private const val PREFS = "forgeai_wear_sync"
  /** R-1161: "Open MettleUp on my watch" as last chosen; absent until the app has read the saved choice. */
  private const val KEY_OPEN_ON_WATCH = "openOnWatch"
  /** R-1161: when the newest live workout started (ms): its identity on the watch, as in [PATH_OPEN]. */
  private const val KEY_WORKOUT_START = "workoutStart"

  /** Until when the Data Layer is taken as missing (0 = not missing). */
  @Volatile private var unavailableUntil = 0L

  @Volatile private var lastProbe = 0L

  /**
   * The workout as last OFFERED (active, title, text, done), so a tick that changes nothing sends
   * nothing. U-W2: an offered state stays in [outbox] until its put succeeds, so skipping a repeat
   * of it never loses it.
   */
  @Volatile private var lastWorkout: List<Any>? = null

  /**
   * R-633 (A7): the arguments of the last [workout] call, kept in memory (the process lives while a workout
   * runs), so a change of the MettleUp Plus lock can send the same workout again at once ([resendWorkout]).
   */
  private data class WorkoutArgs(
    val active: Boolean,
    val title: String,
    val text: String,
    val done: String,
    val lines: WatchLines,
    val saved: Boolean,
  )
  @Volatile private var lastArgs: WorkoutArgs? = null

  /** U-W2: the latest state per path not yet put successfully. */
  private val outbox = WearOutbox()
  @Volatile private var restored = false
  private val main = Handler(Looper.getMainLooper())
  @Volatile private var retryCtx: Context? = null
  @Volatile private var retryArmed = false
  /** Timed retries in a row without a success (bounded: a phone without Wear OS stops asking). */
  @Volatile private var retries = 0
  private const val MAX_RETRIES = 6
  /** After a failed put that is not "Data Layer missing": try again this soon. */
  private const val FAIL_RETRY_MS = 30_000L
  /** A saved outbox older than this is dropped at a restart (the watch has moved on). */
  private const val OUTBOX_MAX_AGE_MS = 6L * 60L * 60_000L

  private fun unavailable(): Boolean = System.currentTimeMillis() < unavailableUntil

  /** The rest's Done row for the watch ("" = none): the rest card's own Done ([RestCard.doneTarget]). */
  private fun restDone(ctx: Context, r: RestCard.Rest): String {
    return try {
      WearWire.restRow(RestCard.doneTarget(ctx), r.next, r.endsAt)
    } catch (e: Exception) {
      Log.w(TAG, "rest row not written for the watch", e)
      ""
    }
  }

  /** A rest started or changed. */
  fun rest(ctx: Context, r: RestCard.Rest) {
    // F56 (R-461): on the free part the watch gets no rest (no buzz); the phone's own rest timer stays free.
    if (lock(ctx) != null) return
    val next = if (r.allDone) "All sets done" else r.next.orEmpty()
    val done = restDone(ctx, r)
    put(
      ctx,
      PATH_REST,
      linkedMapOf(
        "startedAt" to r.startedAt,
        "endsAt" to r.endsAt,
        "next" to next,
        "ended" to false,
        // The phone's "Ring through Do Not Disturb": the watch's buzz gets through DND only then.
        "ringThroughDnd" to RestCard.ringThroughDnd(ctx),
        "done" to done,
      ),
    )
  }

  /** The rest is gone: [ended] = it ran out on the phone (not skipped or settled). */
  fun restGone(ctx: Context, ended: Boolean) {
    put(
      ctx,
      PATH_REST,
      linkedMapOf("startedAt" to 0L, "endsAt" to 0L, "next" to "", "ended" to ended, "done" to ""),
    )
  }

  /**
   * The workout is open ([active], [title] = the exercise the live card names, [text] = its set
   * line, [done] = the row "Complete set" ticks, "" = none) or over.
   */
  internal fun workout(
    ctx: Context,
    active: Boolean,
    title: String,
    text: String = "",
    done: String = "",
    lines: WatchLines = WatchLines.NONE,
    saved: Boolean = false,
  ) {
    lastArgs = WorkoutArgs(active, title, text, done, lines, saved)
    // F56 (R-461): on the free part the watch shows "needs MettleUp Plus" in place of the workout: no sets,
    // no "Complete set", no logging on the watch. The words come from the app (src/plan/planWords.ts).
    val locked = if (active) lock(ctx) else null
    if (locked != null) {
      workoutLocked(ctx, locked.first, locked.second)
      return
    }
    // R-166: + the next set's lines (set, last time's numbers, what a tick saves); "" = none.
    val l = if (active) lines else WatchLines.NONE
    // 29 Oct 2026: + the gym's colour ("#RRGGBB", "" = MettleUp orange); an older watch app ignores it.
    val accent = accent(ctx)
    // R-269: + saved (closed with Finish, not a discard): the watch shows "Workout saved" for ~4 s.
    // An older watch app ignores it.
    val closedSaved = !active && saved
    val now = if (active) listOf<Any>(true, title, text, done, l.set, l.last, l.goal, accent, false) else listOf<Any>(false, "", "", "", "", "", "", accent, closedSaved)
    // Watch logging (3 Nov 2026): + the row's boxes (the watch's own Done and crown); compared too.
    val entry = if (active) l.entry else null
    // R-1161: + the two switches and the workout's start time; an older watch app ignores them.
    val settings = settings(ctx)
    val key = now + listOf<Any>(entry?.toString() ?: "", settings)
    if (key == lastWorkout) {
      flush(ctx) // nothing new, but a state still waiting goes now if it can
      return
    }
    lastWorkout = key
    // R-355: what the watch is told the next set is, one line per change (the UAT reads it from logcat,
    // since the cloud emulator has no watch): "watch next: <exercise> | <set> | <text>".
    Log.i(TAG, "watch next: ${now[1]} | ${now[4]} | ${now[2]}")
    // The same values as in `now`: a closed workout names no set.
    val item =
      if (active) WearWire.workoutItem(true, title, text, done, l, accent, false)
      else WearWire.workoutItem(false, "", "", "", l, accent, closedSaved)
    val values = LinkedHashMap<String, Any>(item)
    values.putAll(settings)
    put(ctx, PATH_WORKOUT, values)
  }

  /**
   * R-1164: the next [workout] call goes to the watch also when it says the same as the one before: a corrected set
   * must be answered, and the next set can have numbers of its own that did not change. Sends nothing by itself.
   */
  fun sendNextAgain() {
    lastWorkout = null
  }

  /** F56: the workout as a locked watch sees it (same item, only the words; an older watch app shows them too). */
  private fun workoutLocked(ctx: Context, title: String, text: String) {
    val accent = accent(ctx)
    val settings = settings(ctx)
    val key = listOf<Any>(true, title, text, "", "", "", "", accent, false, "locked", settings)
    if (key == lastWorkout) {
      flush(ctx)
      return
    }
    lastWorkout = key
    Log.i(TAG, "watch next: locked")
    put(ctx, PATH_WORKOUT, WearWire.lockedItem(title, text, accent) + settings)
  }

  // ------------------------------------------------------------------ R-1161: the switches and the workout's identity
  /**
   * R-1161: what every workout item carries beside the set: `ringThroughDnd` always, `openOnWatch` only once the
   * app has read the saved choice (so the watch never gets "on" for a member who chose "off"), and `workoutStart`,
   * the start time of the workout that the item opens, changes or closes. The watch keeps them as settings.
   */
  private fun settings(ctx: Context): Map<String, Any> {
    val out = linkedMapOf<String, Any>("ringThroughDnd" to RestCard.ringThroughDnd(ctx))
    try {
      val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (p.contains(KEY_OPEN_ON_WATCH)) out["openOnWatch"] = p.getBoolean(KEY_OPEN_ON_WATCH, true)
      val start = p.getLong(KEY_WORKOUT_START, 0L)
      if (start > 0L) out["workoutStart"] = start
    } catch (e: Exception) {
      Log.w(TAG, "watch settings not read", e)
    }
    return out
  }

  /** R-1161: Settings: "Open MettleUp on my watch". Saved; during a workout a change goes to the watch at once. */
  fun setOpenOnWatch(ctx: Context, on: Boolean) {
    try {
      val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (p.contains(KEY_OPEN_ON_WATCH) && p.getBoolean(KEY_OPEN_ON_WATCH, true) == on) return
      p.edit().putBoolean(KEY_OPEN_ON_WATCH, on).apply()
    } catch (e: Exception) {
      Log.w(TAG, "watch open switch not saved", e)
      return
    }
    settingsChanged(ctx)
  }

  /**
   * R-1161: the live workout's start time, saved just before its card is posted, so every item about it names it
   * (also one sent by [OfflineTick] with the app closed, and the one that closes it). Sends nothing by itself.
   */
  fun setWorkoutStart(ctx: Context, startedAt: Long) {
    try {
      ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putLong(KEY_WORKOUT_START, startedAt).apply()
    } catch (e: Exception) {
      Log.w(TAG, "workout start not saved for the watch", e)
    }
  }

  /**
   * R-1161: one of the two switches changed: the open workout goes to the watch again with the new value ([settings]
   * is part of the "same as last time" key, so it is sent). Nothing when no workout is open: the next item has it.
   */
  fun settingsChanged(ctx: Context) {
    val a = lastArgs ?: return
    if (!a.active) return
    try {
      Log.i(TAG, "watch switch changed: workout sent again")
      workout(ctx, a.active, a.title, a.text, a.done, a.lines, a.saved)
    } catch (e: Exception) {
      Log.w(TAG, "workout not sent again after a switch changed", e)
    }
  }

  // ------------------------------------------------------------------ R-1270: the data on this phone was erased
  /**
   * R-1270: the member erased the data on this phone: the watch forgets its copy too. An item, not a message, so a watch
   * that is away gets it later. The closed rest and the closed workout go first, without the start time and the gym's
   * colour: they take the place of anything older that still waits. Then the counter gives one more number, `upTo`: every
   * state up to it is from before the erase, and what comes after it is new, however late this item is sent. `upToLink`:
   * the install whose counter gave that number; a "forget" that a backup brings to a new install is sent with the new
   * install's `link`, and its number says nothing about the new install's states. Also for a locked watch. An older
   * watch app does not know the path and ignores it.
   */
  fun clearWatch(ctx: Context) {
    ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .remove(KEY_WORKOUT_START).remove("accent").commit()
    restGone(ctx, false)
    sendNextAgain()
    workout(ctx, false, "")
    val s = WearLink.next(ctx)
    put(ctx, WearWire.PATH_CLEAR, linkedMapOf<String, Any>("upTo" to s.seq, "upToLink" to s.id, "at" to System.currentTimeMillis()))
    // The phone's own copy of the screen diary ("Add my watch's screen log"): the next person on this phone must not send it.
    try {
      val uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(WearWire.PATH_WATCH_DIAG).build()
      Wearable.getDataClient(ctx.applicationContext).deleteDataItems(uri)
        .addOnFailureListener { e -> Log.w(TAG, "watch diary copy not deleted", e) }
    } catch (e: Exception) {
      Log.w(TAG, "watch diary copy not deleted", e)
    }
    Log.i(TAG, "watch told to forget its copy")
  }

  // ------------------------------------------------------------------ the free part (F56, R-461)
  /**
   * The words the watch shows on the free part of MettleUp Plus ([title], [text]); null / "" = open (as before).
   * Kept in preferences so the rest card's own calls (app in the background) see it too.
   */
  fun setLock(ctx: Context, title: String?, text: String?) {
    try {
      ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString("lockTitle", title.orEmpty()).putString("lockText", text.orEmpty()).apply()
    } catch (e: Exception) {
      Log.w(TAG, "watch lock not saved", e)
    }
  }

  /**
   * R-633 (A7, FN-L5-phone-tracker-services-2-01): after the lock changed ([setLock]), the last workout goes to
   * the watch again at once, past the "same as last time" check, so the watch switches between "needs MettleUp
   * Plus" and the workout now instead of at the next set. Nothing when there was no workout in this process, or
   * the last one is closed (a closed workout looks the same locked or not; sending it again would show "Workout
   * saved" a second time). Ticks from the watch are untouched: a set ticked on the watch is always saved.
   */
  fun resendWorkout(ctx: Context) {
    val a = lastArgs ?: return
    if (!a.active) return
    try {
      lastWorkout = null
      Log.i(TAG, "watch lock changed: workout sent again")
      workout(ctx, a.active, a.title, a.text, a.done, a.lines, a.saved)
    } catch (e: Exception) {
      Log.w(TAG, "workout not sent again after the lock changed", e)
    }
  }

  private fun lock(ctx: Context): Pair<String, String>? = try {
    val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val t = p.getString("lockTitle", "").orEmpty()
    if (t.isEmpty()) null else Pair(t, p.getString("lockText", "").orEmpty())
  } catch (e: Exception) {
    Log.w(TAG, "watch lock not read", e)
    null
  }

  // ------------------------------------------------------------------ the gym's colour
  /**
   * 29 Oct 2026 ("Watch in the gym's colour"): the gym's accent the app is painted in ("#RRGGBB"),
   * or null / "" with no gym (the watch stays MettleUp orange). Sent with the next /forge/workout.
   */
  fun setAccent(ctx: Context, hex: String?) {
    try {
      ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString("accent", WearWire.watchAccent(hex)).apply()
    } catch (e: Exception) {
      Log.w(TAG, "watch colour not saved", e)
    }
  }

  private fun accent(ctx: Context): String = try {
    ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("accent", "") ?: ""
  } catch (e: Exception) {
    Log.w(TAG, "watch colour not read", e)
    ""
  }

  // ------------------------------------------------------------------ open the watch app
  /**
   * 29 Oct 2026 ("Watch opens when a workout starts"): called once when the member STARTS a workout
   * (never on a resume; the app decides, restCard.ts openWatchApp). For every reachable watch with the
   * MettleUp watch app:
   *  1. Wear OS is asked to open its screen (RemoteActivityHelper: the system starts it, which the
   *     watch app could not do itself from the background);
   *  2. the message /forge/open {startedAt} goes too: if the screen is not up a few seconds later
   *     (watch locked, off the wrist, Wear OS refused), the watch shows a "Workout started" card with
   *     an icon on the watch face, and one tap opens the app (WorkoutStarted.kt).
   * Fire and forget: failures are only logged.
   *
   * R-1161: the capability's watches are asked at once, as before. Then every signal is read (WatchSignalRead, up
   * to [FIRST_READ_MS]), and a connected watch that only the read finds (an older watch app, or a capability that
   * does not answer) is asked too ([WearWire.openAlso]), while this workout is still the open one
   * ([WearWire.openStill]; the app gives the workout's card and start time just before this call). No watch is asked twice.
   */
  fun openWatch(ctx: Context, startedAt: Long) {
    if (unavailable()) return
    // F56 (R-461): on the free part the watch is not opened by itself (it would only show "needs MettleUp Plus").
    if (lock(ctx) != null) return
    val app = ctx.applicationContext
    val data = startedAt.toString().toByteArray(Charsets.UTF_8)
    // Main thread only (both answers below come there), so it needs no lock.
    val asked = HashSet<String>()
    try {
      Wearable.getCapabilityClient(app).getCapability(CAP_WATCH_APP, CapabilityClient.FILTER_REACHABLE)
        .addOnSuccessListener { info -> askToOpen(app, info.nodes.map { it.id }, asked, data) }
        .addOnFailureListener { e -> failed(e, "watch app not looked up to open") }
    } catch (e: Exception) {
      Log.w(TAG, "watch app not looked up to open", e)
    }
    main.post {
      WatchSignalRead(app, FIRST_READ_MS) { r ->
        // The lock may have come meanwhile (F56), or this workout was closed or replaced: then no more watches are asked.
        if (!WearWire.openStill(lastArgs?.active == true, workoutStart(app), startedAt)) {
          Log.i(TAG, "watch not asked again to open: this workout is not the open one any more")
        } else if (lock(app) == null) {
          val seen = WearWire.watchesSeen(r.signals, System.currentTimeMillis())
          askToOpen(app, WearWire.openAlso(seen, asked), asked, data)
          if (asked.isEmpty()) Log.i(TAG, "no watch with the app to open (${WearWire.signalsWhy(r.signals, r.errs)})")
        }
      }.run()
    }
  }

  /** R-1161: the start time that [setWorkoutStart] saved last; 0 = none, or not read. */
  private fun workoutStart(ctx: Context): Long = try {
    ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getLong(KEY_WORKOUT_START, 0L)
  } catch (e: Exception) {
    Log.w(TAG, "workout start not read", e)
    0L
  }

  /** R-1161: asks each of [nodes] that is not in [asked] yet to open MettleUp, and notes it there. */
  private fun askToOpen(app: Context, nodes: List<String>, asked: MutableSet<String>, data: ByteArray) {
    for (id in nodes) {
      if (!asked.add(id)) continue
      try {
        Wearable.getMessageClient(app).sendMessage(id, PATH_OPEN, data)
          .addOnFailureListener { e -> failed(e, "watch open message not sent") }
      } catch (e: Exception) {
        Log.w(TAG, "watch open message not sent", e)
      }
      openRemote(app, id)
    }
  }

  private fun openRemote(app: Context, nodeId: String) {
    try {
      val intent = Intent(Intent.ACTION_VIEW)
        .addCategory(Intent.CATEGORY_BROWSABLE)
        .setData(Uri.parse(WATCH_OPEN_URI))
      val f = RemoteActivityHelper(app).startRemoteActivity(intent, nodeId)
      f.addListener({
        try {
          f.get()
          Log.i(TAG, "watch asked to open MettleUp")
        } catch (e: Exception) {
          Log.w(TAG, "watch did not take the open request", e)
        }
      }, { r -> r.run() })
    } catch (e: Exception) {
      Log.w(TAG, "watch open request not sent", e)
    }
  }

  // ------------------------------------------------------------------ F67: install on the watch
  /** F67: the Wear OS answer could not be had (no Play services, no Wear OS app, an error, a timeout). */
  const val WATCH_UNKNOWN = "unknown"
  /** F67 [installOnWatch]: the Play Store was asked to open on at least one watch. */
  const val INSTALL_OPENED = "opened"
  /** F67 [installOnWatch]: no watch took the request (refused, error, timeout). */
  const val INSTALL_FAILED = "failed"
  /** F67: how long a Wear OS question may take before the app is told "unknown" / "failed". */
  private const val ASK_TIMEOUT_MS = 8_000L
  /** F67: the watch must confirm the Play Store opened within this (it may be asleep). */
  private const val OPEN_TIMEOUT_MS = 15_000L

  /** One answer per question, whichever comes first: Wear OS or the timeout. */
  private class Once(private val done: (String) -> Unit) {
    private val answered = java.util.concurrent.atomic.AtomicBoolean(false)
    /** Not answered yet (the timeout only logs when it is the one answering). */
    fun pending(): Boolean = !answered.get()
    fun answer(v: String) {
      if (!answered.compareAndSet(false, true)) return
      try {
        done(v)
      } catch (e: Exception) {
        Log.w(TAG, "watch answer not passed on", e)
      }
    }
  }

  /**
   * F67: the connected watches and the ones with the MettleUp watch app; [onFail] with a reason if Wear
   * OS cannot say. R-575: "with the app" is any signal of WearWire's rule table (the capability reachable
   * or all, or an item the watch wrote), so "Update on watch" and "Install on watch" also reach a watch
   * whose capability is missing.
   */
  private fun askWatches(app: Context, onFail: (String) -> Unit, then: (connected: List<String>, withApp: List<String>) -> Unit) {
    if (unavailable()) {
      onFail("Wear Data Layer paused (not on this phone)")
      return
    }
    // R-575: every signal at once (WatchSignalRead, WearWire's rule table), not the capability alone.
    WatchSignalRead(app, FIRST_READ_MS) { r ->
      val seen = WearWire.watchesSeen(r.signals, System.currentTimeMillis())
      val why = WearWire.signalsWhy(r.signals, r.errs) + if (r.late) " late" else ""
      if (!WearWire.versionsOk(r.signals, seen)) {
        onFail("Wear OS could not say ($why)")
      } else {
        val (connected, withApp) = WearWire.connectedAndWithApp(seen)
        Log.i(TAG, "watches: ${connected.size} connected, ${withApp.size} with the app ($why)")
        then(connected, withApp)
      }
    }.run()
  }

  /**
   * F67 ("Install the watch app from the phone"): "none" (no watch connected), "installed" (every
   * connected watch has the MettleUp watch app), "missing" (one lacks it) or "unknown" (Wear OS
   * could not say within [ASK_TIMEOUT_MS]). Never throws; [done] is called exactly once.
   */
  fun watchAppState(ctx: Context, done: (String) -> Unit) {
    val once = Once(done)
    main.postDelayed({
      if (once.pending()) Log.w(TAG, "watch app state: Wear OS did not answer in time")
      once.answer(WATCH_UNKNOWN)
    }, ASK_TIMEOUT_MS)
    askWatches(
      ctx.applicationContext,
      { why ->
        Log.i(TAG, "watch app state unknown: $why")
        once.answer(WATCH_UNKNOWN)
      },
    ) { connected, withApp ->
      val s = WearWire.watchAppState(connected, withApp)
      Log.i(TAG, "watch app state: $s")
      once.answer(s)
    }
  }

  /**
   * F67: opens the Play Store on the MettleUp page on every connected watch without the watch app
   * (RemoteActivityHelper + market://details?id=<package>; the watch app has the phone's package
   * name). Answers "opened" (at least one watch took it), "installed" (nothing to install), "none"
   * (no watch connected), "failed" (refused, error, or [OPEN_TIMEOUT_MS]) or "unknown" (Wear OS could
   * not say which watches there are). Never throws; [done] is called exactly once.
   */
  fun installOnWatch(ctx: Context, done: (String) -> Unit) {
    val app = ctx.applicationContext
    val once = Once(done)
    main.postDelayed({
      if (once.pending()) Log.w(TAG, "watch Play Store request timed out")
      once.answer(INSTALL_FAILED)
    }, OPEN_TIMEOUT_MS)
    askWatches(
      app,
      { why ->
        Log.w(TAG, "watch Play Store not opened: $why")
        once.answer(WATCH_UNKNOWN)
      },
    ) { connected, withApp ->
      val state = WearWire.watchAppState(connected, withApp)
      val targets = WearWire.installTargets(connected, withApp)
      if (state != WearWire.WATCH_MISSING || targets.isEmpty()) {
        once.answer(state)
        return@askWatches
      }
      openPlayStoreOn(app, targets, once)
    }
  }

  /**
   * F67 / watch update (10 Nov 2026): asks each of [targets] to open its Play Store on the MettleUp
   * page; [once] gets "opened" when one took it, "failed" when all refused or threw.
   */
  private fun openPlayStoreOn(app: Context, targets: List<String>, once: Once) {
    val left = java.util.concurrent.atomic.AtomicInteger(targets.size)
    val uri = Uri.parse(WearWire.playStoreUri(app.packageName))
    for (node in targets) {
      try {
        val intent = Intent(Intent.ACTION_VIEW).addCategory(Intent.CATEGORY_BROWSABLE).setData(uri)
        val f = RemoteActivityHelper(app).startRemoteActivity(intent, node)
        f.addListener({
          try {
            f.get()
            Log.i(TAG, "watch Play Store opened on MettleUp")
            once.answer(INSTALL_OPENED)
          } catch (e: Exception) {
            Log.w(TAG, "watch did not open its Play Store", e)
            if (left.decrementAndGet() == 0) once.answer(INSTALL_FAILED)
          }
        }, { r -> r.run() })
      } catch (e: Exception) {
        Log.w(TAG, "watch Play Store request not sent", e)
        if (left.decrementAndGet() == 0) once.answer(INSTALL_FAILED)
      }
    }
  }

  // ------------------------------------------------------------------ watch update ready (10 Nov 2026)
  /** A watch that has the app but no version item is asked to write it; read again after this. */
  private const val VERSION_REREAD_MS = 2_500L
  /**
   * R-575: how long the signals may take (WatchSignalRead) before what answered is used; with the ask and
   * [VERSION_REREAD_MS] it stays inside [ASK_TIMEOUT_MS].
   */
  private const val FIRST_READ_MS = 4_500L

  /**
   * Watch update ready (10 Nov 2026): every connected watch as JSON (WearWire.watchVersionsJson:
   * nodeId, displayName, hasApp, versionName|null, versionCode|null), or
   * [WearWire.WATCH_VERSIONS_UNKNOWN] when Wear OS cannot say within [ASK_TIMEOUT_MS]. The version
   * is the watch's own Data Layer item (WatchVersion.kt on the watch), readable with the watch app
   * closed. A watch with the app but no item is sent [WearWire.PATH_WATCH_VERSION_ASK] (a new build
   * installed and never opened writes it then) and read once more; an older watch build ignores the
   * message, so its version stays null = "an update is ready". Never throws; [done] is called once.
   * R-575 (15 Nov 2026): "has the app" is any signal of WearWire's rule table, every watch carries
   * "connected", and the answer carries "why" (each step's count or failure: "nodes=1 capR=0 capA=0
   * ver=0 diag=1 asked=1 got=0"; "timeout" / "paused" when nothing could be read).
   */
  fun watchVersions(ctx: Context, done: (String) -> Unit) {
    val app = ctx.applicationContext
    val once = Once(done)
    main.postDelayed({
      if (once.pending()) Log.w(TAG, "watch versions: Wear OS did not answer in time")
      once.answer(WearWire.watchVersionsJson(false, emptyList(), emptyMap(), "timeout"))
    }, ASK_TIMEOUT_MS)
    if (unavailable()) {
      // R-575: a put failed with API_NOT_CONNECTED in the last RETRY_MS; the answer says so.
      once.answer(WearWire.watchVersionsJson(false, emptyList(), emptyMap(), "paused"))
      return
    }
    // R-575: every signal at once (WatchSignalRead, WearWire's rule table), with a "why" in the answer.
    WatchSignalRead(app, FIRST_READ_MS) { r ->
      val now = System.currentTimeMillis()
      val seen = WearWire.watchesSeen(r.signals, now)
      val ok = WearWire.versionsOk(r.signals, seen)
      val why = WearWire.signalsWhy(r.signals, r.errs) + if (r.late) " late" else ""
      // The ping: a connected watch without a version item is asked to write it (a 0.77.0+ watch app
      // answers with the item, even when its capability is missing); an older watch app drops the ask.
      val ask = WearWire.pingTargets(seen, r.versions)
      if (!ok || ask.isEmpty()) {
        Log.i(TAG, "watch versions: ${seen.size} watch(es) ($why)")
        once.answer(WearWire.watchVersionsJson(ok, seen, r.versions, why))
      } else {
        askForVersions(app, ask)
        main.postDelayed({ rereadVersions(app, r, ask, why, once) }, VERSION_REREAD_MS)
      }
    }.run()
  }

  /**
   * R-575: the version items again after the ask; a watch whose item appeared now counts as having the
   * app (the ping's reply). A failed read keeps the first answer (the asked watches stay without a version).
   */
  private fun rereadVersions(app: Context, first: WatchSignalRead.Result, asked: List<String>, why: String, once: Once) {
    val firstJson = {
      val seen = WearWire.watchesSeen(first.signals, System.currentTimeMillis())
      WearWire.watchVersionsJson(true, seen, first.versions, "$why asked=${asked.size} got=?")
    }
    try {
      Wearable.getDataClient(app).getDataItems(WatchSignalRead.pathUri(WearWire.PATH_WATCH_VERSION))
        .addOnSuccessListener { buf ->
          val (hosts, versions) = WatchSignalRead.readVersionItems(buf)
          val s = first.signals.copy(versionHosts = first.signals.versionHosts.orEmpty() + hosts)
          val seen = WearWire.watchesSeen(s, System.currentTimeMillis())
          val got = asked.count { it in versions }
          val full = "$why asked=${asked.size} got=$got"
          Log.i(TAG, "watch versions: ${seen.size} watch(es) ($full)")
          once.answer(WearWire.watchVersionsJson(true, seen, first.versions + versions, full))
        }
        .addOnFailureListener { e ->
          Log.w(TAG, "watch version items not read again", e)
          once.answer(firstJson())
        }
    } catch (e: Exception) {
      Log.w(TAG, "watch version items not read again", e)
      once.answer(firstJson())
    }
  }

  /** Asks [nodes] to write their version item now (an older watch build has no listener: dropped). */
  private fun askForVersions(app: Context, nodes: List<String>) {
    for (node in nodes) {
      try {
        Wearable.getMessageClient(app).sendMessage(node, WearWire.PATH_WATCH_VERSION_ASK, ByteArray(0))
          .addOnFailureListener { e -> Log.w(TAG, "watch version ask not sent", e) }
      } catch (e: Exception) {
        Log.w(TAG, "watch version ask not sent", e)
      }
    }
  }

  // ------------------------------------------------------------------ R-441: the watch's screen diary
  /** After asking the watches for a fresh diary, read the items after this. */
  private const val DIAG_REREAD_MS = 2_500L

  /**
   * R-441 (10 Nov 2026): every watch's screen diary as JSON (WearWire.watchDiagJson), for "Add my
   * watch's screen log" in Help and feedback. Connected watches with the app are asked to write it
   * now ([WearWire.PATH_WATCH_DIAG_ASK]; an older watch build ignores the message and its last copy,
   * written at each screen-off, is read instead). The items are read [DIAG_REREAD_MS] later, with or
   * without a watch in reach (the phone keeps the last copy). [WearWire.WATCH_DIAG_UNKNOWN] when Wear
   * OS cannot say within [ASK_TIMEOUT_MS]. Never throws; [done] is called once.
   */
  fun watchDiag(ctx: Context, done: (String) -> Unit) {
    val app = ctx.applicationContext
    val once = Once(done)
    main.postDelayed({
      if (once.pending()) Log.w(TAG, "watch diary: Wear OS did not answer in time")
      once.answer(WearWire.WATCH_DIAG_UNKNOWN)
    }, ASK_TIMEOUT_MS)
    if (unavailable()) {
      once.answer(WearWire.WATCH_DIAG_UNKNOWN)
      return
    }
    val read = {
      readWatchDiag(app, { once.answer(WearWire.WATCH_DIAG_UNKNOWN) }) { items ->
        Log.i(TAG, "watch diary: ${items.size} watch(es)")
        once.answer(WearWire.watchDiagJson(items))
      }
    }
    try {
      Wearable.getCapabilityClient(app).getCapability(CAP_WATCH_APP, CapabilityClient.FILTER_REACHABLE)
        .addOnSuccessListener { info ->
          for (node in info.nodes) {
            try {
              Wearable.getMessageClient(app).sendMessage(node.id, WearWire.PATH_WATCH_DIAG_ASK, ByteArray(0))
                .addOnFailureListener { e -> Log.w(TAG, "watch diary ask not sent", e) }
            } catch (e: Exception) {
              Log.w(TAG, "watch diary ask not sent", e)
            }
          }
          if (info.nodes.isEmpty()) read() else main.postDelayed({ read() }, DIAG_REREAD_MS)
        }
        .addOnFailureListener { e ->
          // No watch to ask: the last copies on this phone still count.
          Log.w(TAG, "watch app not looked up (diary)", e)
          read()
        }
    } catch (e: Exception) {
      Log.w(TAG, "watch diary not looked up", e)
      once.answer(WearWire.WATCH_DIAG_UNKNOWN)
    }
  }

  /** Every watch's diary item on this phone; [onFail] when the Data Layer cannot say. */
  private fun readWatchDiag(app: Context, onFail: () -> Unit, then: (List<WearWire.WatchDiag>) -> Unit) {
    try {
      val uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(WearWire.PATH_WATCH_DIAG).build()
      Wearable.getDataClient(app).getDataItems(uri)
        .addOnSuccessListener { buf ->
          val out = ArrayList<WearWire.WatchDiag>()
          try {
            for (item in buf) {
              val m = DataMapItem.fromDataItem(item).dataMap
              val log = m.getString(WearWire.KEY_DIAG_LOG) ?: continue
              out.add(WearWire.WatchDiag(m.getLong(WearWire.KEY_DIAG_AT, 0L), log))
            }
          } catch (e: Exception) {
            Log.w(TAG, "a watch diary item not read", e)
          } finally {
            buf.release()
          }
          then(out)
        }
        .addOnFailureListener { e ->
          Log.w(TAG, "watch diary items not read", e)
          onFail()
        }
    } catch (e: Exception) {
      Log.w(TAG, "watch diary items not read", e)
      onFail()
    }
  }

  /**
   * Watch update ready (10 Nov 2026): opens the Play Store on the MettleUp page on the connected
   * watch [nodeId] (null, or a watch not connected / without the app = every connected watch WITH
   * the app), where Play shows "Update" when a newer watch build is out. Answers "opened", "none"
   * (no watch connected), "missing" (no connected watch has the app: installOnWatch is the way),
   * "failed" (refused, error, or [OPEN_TIMEOUT_MS]) or "unknown". Never throws; [done] once.
   */
  fun updateOnWatch(ctx: Context, nodeId: String?, done: (String) -> Unit) {
    val app = ctx.applicationContext
    val once = Once(done)
    main.postDelayed({
      if (once.pending()) Log.w(TAG, "watch Play Store (update) request timed out")
      once.answer(INSTALL_FAILED)
    }, OPEN_TIMEOUT_MS)
    askWatches(
      app,
      { why ->
        Log.w(TAG, "watch Play Store (update) not opened: $why")
        once.answer(WATCH_UNKNOWN)
      },
    ) { connected, withApp ->
      val targets = WearWire.updateTargets(connected, withApp, nodeId)
      when {
        connected.isEmpty() -> once.answer(WearWire.WATCH_NONE)
        targets.isEmpty() -> once.answer(WearWire.WATCH_MISSING)
        else -> openPlayStoreOn(app, targets, once)
      }
    }
  }

  /** U-W2: [values] becomes the path's latest state; everything waiting is sent if it can be. */
  private fun put(ctx: Context, path: String, values: Map<String, Any>) {
    loadOutbox(ctx)
    outbox.offer(path, values)
    saveOutbox(ctx)
    flush(ctx)
  }

  /** The saved outbox of an earlier run of the app, once per process (U-W2). */
  private fun loadOutbox(ctx: Context) {
    if (restored) return
    restored = true
    try {
      val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      outbox.restore(p.getString("outbox", null), System.currentTimeMillis(), OUTBOX_MAX_AGE_MS)
    } catch (e: Exception) {
      Log.w(TAG, "watch outbox not read", e)
    }
  }

  private fun saveOutbox(ctx: Context) {
    try {
      val p = ctx.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      if (outbox.isEmpty()) {
        p.edit().remove("outbox").apply()
      } else {
        p.edit().putString("outbox", outbox.encode(System.currentTimeMillis())).apply()
      }
    } catch (e: Exception) {
      Log.w(TAG, "watch outbox not saved", e)
    }
  }

  /** Puts every waiting state not already on its way. During the pause nothing goes (it waits). */
  private fun flush(ctx: Context) {
    loadOutbox(ctx)
    val app = ctx.applicationContext
    if (unavailable()) {
      if (!outbox.isEmpty()) scheduleRetry(app, unavailableUntil - System.currentTimeMillis() + 1_000L)
      return
    }
    // R-1172: one step, so a newer state never gets the lower `seq` (the watch would drop it).
    outbox.sendDue { item ->
      try {
        val req = PutDataMapRequest.create(item.path)
        fill(req.dataMap, item.values)
        // R-1161: a counter that is saved, and this install's own text (WearLink).
        val s = WearLink.next(app)
        req.dataMap.putLong("seq", s.seq)
        req.dataMap.putString("link", s.id)
        val data = req.asPutDataRequest().setUrgent()
        Wearable.getDataClient(app).putDataItem(data)
          .addOnSuccessListener {
            outbox.sent(item)
            retries = 0
            saveOutbox(app)
          }
          .addOnFailureListener { e ->
            outbox.failed(item)
            failed(e, "watch sync ${item.path} failed")
            scheduleRetry(app, if (unavailable()) unavailableUntil - System.currentTimeMillis() + 1_000L else FAIL_RETRY_MS)
          }
      } catch (e: Exception) {
        outbox.failed(item)
        Log.w(TAG, "watch sync ${item.path} not sent", e)
        scheduleRetry(app, FAIL_RETRY_MS)
      }
    }
  }

  private fun fill(m: DataMap, values: Map<String, Any>) {
    for ((k, v) in values) {
      when (v) {
        is Boolean -> m.putBoolean(k, v)
        is Long -> m.putLong(k, v)
        is Int -> m.putLong(k, v.toLong())
        else -> m.putString(k, v.toString())
      }
    }
  }

  /**
   * U-W2: "when the connection is back": one timed flush (the pause's end, or [FAIL_RETRY_MS] after
   * a failure), at most [MAX_RETRIES] in a row without a success. Any later call flushes too.
   */
  private fun scheduleRetry(ctx: Context, delayMs: Long) {
    if (retryArmed || retries >= MAX_RETRIES) return
    retryArmed = true
    retries += 1
    retryCtx = ctx.applicationContext
    main.postDelayed({
      retryArmed = false
      retryCtx?.let { if (!outbox.isEmpty()) flush(it) }
    }, maxOf(1_000L, delayMs))
  }

  private fun failed(e: Exception, what: String) {
    if (e is ApiException && e.statusCode == CommonStatusCodes.API_NOT_CONNECTED) {
      pause()
    } else {
      Log.w(TAG, what, e)
    }
  }

  /** No Wear OS on this phone (or Play services is updating): pause, then try again. */
  private fun pause() {
    unavailableUntil = System.currentTimeMillis() + RETRY_MS
    Log.w(TAG, "Wear Data Layer not on this phone; watch sync paused for ${RETRY_MS / 1000} s")
  }

  // ------------------------------------------------------------------ C5-3: which watch is there
  /**
   * Is a watch WITHOUT the ForgeAI watch app connected? Then the rest countdown stays on its LOW
   * channel: Wear OS copies it there, and a copied DEFAULT notification buzzes at every rest start.
   * Read from the last [probeWatch]; unknown = no.
   */
  fun plainWatch(ctx: Context): Boolean =
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("watch", WearWire.MODE_NONE) == WearWire.MODE_PLAIN

  /**
   * Asks Wear OS (in the background, at most once a minute) which watch is there, for [plainWatch].
   * C5 review (16 Oct 2026): per CONNECTED watch, not over every watch ever paired: "plain" as soon
   * as one connected watch lacks the ForgeAI app (its copy of the card would buzz), "app" when every
   * connected watch has it, "none" with no watch connected. Also asked when the app starts
   * (ForgeRestModule), so the first rest already has the answer.
   * R-1161: "has the app" is the one rule of "Install on watch" and "Update on watch" ([WearWire.watchMode], every
   * signal), not the capability alone; when Wear OS cannot say, the last saved answer stays.
   */
  fun probeWatch(ctx: Context) {
    // U-W2: also asked when the app starts and at every rest: a state still waiting goes now.
    flush(ctx)
    val now = System.currentTimeMillis()
    if (now - lastProbe < PROBE_EVERY_MS || unavailable()) return
    lastProbe = now
    val app = ctx.applicationContext
    // WatchSignalRead works on the main thread only.
    main.post {
      WatchSignalRead(app, FIRST_READ_MS) { r ->
        // As before: no Wear OS on this phone pauses the link for a while.
        if (r.errs["nodes"] == CommonStatusCodes.API_NOT_CONNECTED.toString()) pause()
        val mode = WearWire.watchMode(r.signals, System.currentTimeMillis())
        if (mode != null) {
          saveWatch(app, mode)
        } else {
          Log.i(TAG, "watch not known, the last answer stays (${WearWire.signalsWhy(r.signals, r.errs)})")
        }
      }.run()
    }
  }

  private fun saveWatch(ctx: Context, mode: String) {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    if (p.getString("watch", null) == mode) return
    p.edit().putString("watch", mode).apply()
    Log.i(TAG, "watch: $mode")
  }

  // ------------------------------------------------------------------ C5-2: the watch's buttons
  /**
   * The broadcast a watch message stands for ([WearActionService]): /forge/act/done with the row's
   * JSON as sent in [rest] / [workout], /forge/act/add, /forge/act/skip. Null = not one of ours.
   */
  internal fun actionIntent(ctx: Context, path: String, data: ByteArray?): Intent? {
    return when (path) {
      "$PATH_ACT/add" -> Intent(ctx, RestActionReceiver::class.java).setAction(RestCard.ACTION_ADD)
      "$PATH_ACT/skip" -> Intent(ctx, RestActionReceiver::class.java).setAction(RestCard.ACTION_SKIP)
      // Watch logging (3 Nov 2026): "−15" on the watch's rest timer.
      "$PATH_ACT/sub" -> Intent(ctx, RestActionReceiver::class.java).setAction(RestCard.ACTION_SUB)
      "$PATH_ACT/done" -> {
        // U-W3: the parsing is pure (WearWire.parseDone, JVM-tested); null = the watch is told.
        val d = WearWire.parseDone(data)
        if (d == null) {
          Log.w(TAG, "watch Done not read (${data?.size ?: 0} bytes)")
          return null
        }
        try {
          RestCard.doneBroadcast(ctx, RestCard.DoneTarget(d.workout, d.exKey, d.setKey, false, d.values), d.endsAt, d.label, d.log)
        } catch (e: Exception) {
          Log.w(TAG, "watch Done not passed on", e)
          null
        }
      }
      else -> null
    }
  }
}
