package com.forgeai.wear

import android.content.Context
import android.os.PowerManager
import android.provider.Settings

/**
 * R-442 (10 Nov 2026, owner): "During a workout the watch screen turns fully OFF instead of dimming. I keep
 * Always-on display OFF on purpose. The watch's own exercise app dims without it, so ours must too. Never ask
 * members to change a watch setting."
 *
 * Why the screen went black: every version since 0.56 dimmed only through the watch's own dim state
 * (ambient, AmbientLifecycleObserver in [MainActivity]). Google: an app enters that state only "if the always
 * on display is enabled in settings" (developer.android.com/training/wearables/always-on, Debugging), and our
 * own emulator check shows it (watch_keep_screen_uat.sh: Always-on off = black, no ambient-enter in the diary).
 * No version ever kept the screen on itself. With Always-on off there was nothing to dim.
 *
 * What the app does now, only while a workout is open, MettleUp is on screen, the watch's Always-on display is
 * off and Battery Saver is off: it keeps the screen on (FLAG_KEEP_SCREEN_ON, the documented keepScreenOn) and
 * dims it ITSELF, the way the watch would: after the watch's own screen timeout without a touch, or ~1 s after
 * the wrist goes down, the screen drops to the lowest brightness and draws the same black, outlined dim screens
 * as the watch's dim state. A tap, a crown turn or a wrist raise (accelerometer, face turned up) makes it bright
 * again; that first tap only wakes, it never presses a button. When the workout ends the screen is let go and
 * turns fully off by the watch's own timeout. With Always-on ON the watch's dim state is used, but see R-1171.
 *
 * R-1171 (24 Dec 2026): alerts not allowed (not asked yet, or "Not now"): the app holds and dims the screen itself with
 * ANY Always-on setting. The watch then shows no "Workout in progress" sign for MettleUp, and nothing else would keep
 * the workout in front of the watch face. Once alerts are allowed the hold ends at the next check.
 * A workout that ends on the app's own dim screen makes it bright one time ([finishBrightens]): "Workout saved" and a
 * question that is left would stand there at the lowest brightness, and the wrist sensor stops with the hold.
 *
 * Battery Saver: left alone on purpose (the watch is low, at 15 % on a Pixel Watch, and switches its own dim
 * screen off to last longer); the diary names it.
 *
 * Battery guard (review of R-442, 10 Nov 2026): a workout counts as open for 4 h after the phone last spoke of
 * it, so a member who walked away, left the workout paused or forgot to finish kept the screen on (dimmed, the
 * processor awake, the wrist sensor running) for up to 4 h. Now the screen is let go ([releaseWhy]) after
 * [IDLE_RELEASE_MS] with no tap, crown turn, button or wrist raise and (R-636) no change to the workout on the
 * phone or the watch ("idle"). Let go = keep-screen-on cleared and the wrist and heart sensors stopped; the
 * watch's own timeout then turns the screen fully off. The next tap, crown turn or the watch's own wake
 * (tilt-to-wake brings MettleUp back) holds it again, and so does a workout change while MettleUp is still on
 * screen ("change"). R-636: a pause on the phone no longer lets go at once, and the heart rate keeps reading on
 * the app's own dim screen while it is held ([measureHeart]).
 *
 * Everything here that decides is PURE and JVM-tested (SelfDimTest); [MainActivity] does the Android side.
 */
object SelfDim {
  /** The dimmed screen's brightness (window override; Android raises anything lower to the screen's minimum). */
  const val DIM_BRIGHTNESS = 0.01f

  /** The watch's screen timeout when it cannot be read (Pixel Watch default). */
  const val DEFAULT_TIMEOUT_MS = 15_000L
  const val MIN_TIMEOUT_MS = 5_000L

  /** A watch set to a long timeout still dims within this, as a workout screen should. */
  const val MAX_TIMEOUT_MS = 30_000L

  /** How often the open screen checks that the workout is still open (and the settings unchanged). */
  const val RECHECK_MS = 5_000L

  /** A wrist going down right after a tap does not dim (the member just used the screen). */
  const val QUIET_AFTER_INPUT_MS = 1_500L

  /** Accelerometer while the app dims itself: 10 a second, enough to see a wrist raise. */
  const val SENSOR_PERIOD_US = 100_000

  /**
   * The watch's Always-on display: true on, false off, null unknown. Wear OS keeps it in global
   * ambient_enabled; doze_always_on (the phone name) is read when that one is missing. PURE.
   */
  fun aodOn(global: String?, secure: String?): Boolean? = when (global?.trim()) {
    "0" -> false
    "1" -> true
    else -> when (secure?.trim()) {
      "0" -> false
      "1" -> true
      else -> null
    }
  }

  /**
   * Does the app keep the screen on and dim it itself now? [workoutOpen]: a workout is open (phone spoke of it
   * in the last 4 h). [onScreen]: MettleUp is the screen in front. [aodOn]: [aodOn]. [saverOn]: Battery Saver.
   * [blackedOut]: this workout already had a black screen instead of a dim one while the setting could not be
   * read (a watch that names the setting differently). [canPost]: alerts are allowed ([Bridging.canPost]); without
   * them only this hold keeps MettleUp in front, with any Always-on setting (R-1171). PURE.
   */
  fun wanted(
    workoutOpen: Boolean,
    onScreen: Boolean,
    aodOn: Boolean?,
    saverOn: Boolean?,
    blackedOut: Boolean,
    canPost: Boolean = true,
  ): Boolean =
    workoutOpen && onScreen && saverOn != true && (aodOn == false || !canPost || (aodOn == null && blackedOut))

  /**
   * R-1171: the app stops holding the screen. Is it made bright? Only when the workout is over ([workoutOpen] false) and
   * the app had dimmed the screen itself ([selfDim]); let go in a workout it stays dim, as before. PURE.
   */
  fun finishBrightens(workoutOpen: Boolean, selfDim: Boolean): Boolean = !workoutOpen && selfDim

  /**
   * R-557 (14 Nov 2026, owner: "Watch screen is turning off. Log switch was enabled"): his diary had about 20
   * wakes and not one line saying whether the app held the screen, because [MainActivity]'s check wrote nothing
   * when nothing changed. Now every wake writes this ("self-dim-why resume ..."): [hold] the result, then each
   * input of [wanted] and [releaseWhy] (front = MettleUp in front, blacked = a black screen already this
   * workout, paused = the phone's workout timer paused (R-636: written as read, no longer a reason to let go),
   * quiet = no input and no workout change for the idle wait). "?" = unreadable.
   * Keys match the phone's watchDiag.ts KEYS (anything else is dropped there). PURE.
   */
  fun inputs(
    hold: Boolean,
    workoutOpen: Boolean,
    onScreen: Boolean,
    aodOn: Boolean?,
    saverOn: Boolean?,
    blackedOut: Boolean,
    paused: Boolean,
    quiet: Boolean,
  ): String =
    "hold=${yn(hold)} workout=${yn(workoutOpen)} front=${yn(onScreen)} aod=${yn(aodOn)} saver=${yn(saverOn)} " +
      "blacked=${yn(blackedOut)} paused=${yn(paused)} quiet=${yn(quiet)}"

  private fun yn(v: Boolean?): String = when (v) {
    true -> "1"
    false -> "0"
    null -> "?"
  }

  /** Battery guard: no tap, crown turn, button, wrist raise or (R-636) workout change for this long: let go. */
  const val IDLE_RELEASE_MS = 12 * 60_000L

  /**
   * QA only: a shorter idle wait for the cloud watch check (watch_dim_aod_off_uat.sh), kept in the app's private
   * preferences under this key. Only adb root can write it there (no backup, app-private), and it counts only on
   * a test build of the watch's own system ([idleReleaseMs], testOs), never on a member's watch.
   */
  const val QA_IDLE_KEY = "qaIdleReleaseMs"

  /** The shortest idle wait the QA key can set. */
  const val QA_IDLE_MIN_MS = 30_000L

  /**
   * The idle wait: [IDLE_RELEASE_MS], or the QA key's [qaOverride] (kept between [QA_IDLE_MIN_MS] and
   * [IDLE_RELEASE_MS]) when [testOs] (the watch's system is a test build, Build.TYPE not "user"). PURE.
   */
  fun idleReleaseMs(qaOverride: Long, testOs: Boolean): Long =
    if (testOs && qaOverride > 0L) qaOverride.coerceIn(QA_IDLE_MIN_MS, IDLE_RELEASE_MS) else IDLE_RELEASE_MS

  /**
   * Why a screen [wanted] is let go anyway: "idle" when the last activity ([activityAt], see [activityAt]) is
   * [idleMs] or more ago; null = keep holding it. A clock that went back (now before [activityAt]) is not idle.
   *
   * R-636 (owner, 27 and 28 Nov 2026, O-05 / O-40: the workout "is automatically going in the background ... which
   * also turns off the screen"): the instant "paused" let-go is gone. A pause on the phone is a workout change like
   * any other, so a paused workout is held until the same idle wait, and the word stays "idle" (a tap holds it again).
   * PURE.
   */
  fun releaseWhy(now: Long, activityAt: Long, idleMs: Long = IDLE_RELEASE_MS): String? =
    if (now - activityAt >= idleMs) "idle" else null

  /**
   * R-636: the idle wait's activity: the later of the last watch input ([inputAt]: tap, crown, button, wrist raise,
   * the watch's own wake) and the last workout change ([changeAt], [workoutChanged]; 0 = none yet). [inputAt] alone
   * still drives the bright-to-dim timeout and the wrist-down quiet window. PURE.
   */
  fun activityAt(inputAt: Long, changeAt: Long): Long = maxOf(inputAt, changeAt)

  /**
   * R-636: did the screen's copy of the workout CHANGE? Any field but [WatchState.Snapshot.accent] (the gym colour):
   * a rest started or ended (on the phone, by ±15 or Skip on the watch, or the watch's own rest alarm), the set line
   * (covers pause and resume), the next set, "Rest is over", "Workout saved", the logging screens' boxes and row. An
   * equal copy (a retry, a flush, a re-send) is no change. PURE.
   */
  fun workoutChanged(old: WatchState.Snapshot, new: WatchState.Snapshot): Boolean =
    old.copy(accent = null) != new.copy(accent = null)

  /**
   * R-636: off the wrist ([HeartRate.Status.OFF_WRIST]) a workout change is not activity: only the watch's own input
   * counts, so a watch left on a bench goes dark after the idle wait as before. Review fix (29 Nov 2026): with heart
   * rate not allowed ([heartAllowed] false) or no sensor, nothing can say the watch is on a bench, so a change does
   * not count either (only the watch's own input holds the screen, as before R-636).
   * G5 round 6 (30 Nov 2026, fresh code review): the sensor also says "off the body" for a moment when a strap is loose
   * or shifts, so off the wrist stops a change counting only after [OFF_WRIST_GRACE_MS] in a row ([offWristMs]: how
   * long the sensor has said so; the default = long ago). A watch left on a bench goes dark a minute later than
   * before; a phone change during a strap's blip is no longer dropped.
   * R-1171: while the heart rate question is still left ([heartLeft]) every change counts: a new member who logs on the
   * phone only would lose MettleUp after 12 minutes of his first workout. After his answer the rule above stands. PURE.
   */
  fun countsChange(
    status: HeartRate.Status,
    heartAllowed: Boolean,
    offWristMs: Long = Long.MAX_VALUE,
    heartLeft: Boolean = false,
  ): Boolean =
    heartLeft ||
      (heartAllowed && status != HeartRate.Status.NO_SENSOR &&
        (status != HeartRate.Status.OFF_WRIST || offWristMs < OFF_WRIST_GRACE_MS))

  /** G5 round 6: off the wrist this long in a row before a workout change stops counting ([countsChange]). */
  const val OFF_WRIST_GRACE_MS = 60_000L

  /**
   * R-636 review fix (29 Nov 2026): a reading above 0 while the sensor still says it is searching means it reads
   * (Health Services can send data before AVAILABLE); without this the dim screen hid a number the bright one showed.
   * G5 round 6 (30 Nov 2026, fresh code review): the same for unavailable (Health Services' "unknown" lands there) while
   * numbers still arrive. Off the wrist and no sensor are left as they are. PURE.
   */
  fun statusOnReading(status: HeartRate.Status, bpm: Double): HeartRate.Status =
    if ((status == HeartRate.Status.WAITING || status == HeartRate.Status.UNAVAILABLE) && bpm > 0.0) {
      HeartRate.Status.READING
    } else {
      status
    }

  /** R-636, C-80: does the last heart number go when the sensor's state goes from [old] to [new]? PURE. */
  fun forgetsHeart(old: HeartRate.Status, new: HeartRate.Status): Boolean =
    new == HeartRate.Status.OFF_WRIST || new == HeartRate.Status.UNAVAILABLE

  /**
   * R-636: is the heart sensor on? [onScreen]: MettleUp in front. [systemDim]: the watch's own dim state (Always-on
   * on): never there (the processor sleeps between its redraws, and no idle wait guards it). [selfDim]: the app's
   * own dim screen: only while [held] (the app keeps the screen on; after a let-go the sensor stops). [allowed]:
   * heart rate permitted. [workoutOrRest]: a workout open or a rest running. [locked]: the "needs MettleUp Plus"
   * screen (heart rate on the watch is part of the paid watch app). The bright screen is as before. PURE.
   */
  fun measureHeart(
    onScreen: Boolean,
    systemDim: Boolean,
    selfDim: Boolean,
    held: Boolean,
    allowed: Boolean,
    workoutOrRest: Boolean,
    locked: Boolean,
  ): Boolean = onScreen && allowed && workoutOrRest && !locked && !systemDim && (!selfDim || held)

  /** R-730: [measureHeart] for what the phone published ([snap]), as the screen asks it. PURE. */
  fun measureHeart(onScreen: Boolean, systemDim: Boolean, selfDim: Boolean, held: Boolean, allowed: Boolean, snap: WatchState.Snapshot): Boolean =
    measureHeart(onScreen, systemDim, selfDim, held, allowed, snap.workoutActive || snap.rest != null, locked = snap.locked)

  /**
   * The watch's system is a test build ([buildType] = Build.TYPE, not "user"): only there do the QA idle key and the
   * test-only live workout push (MainActivity, "qaWorkout") count. Never on a member's watch. PURE.
   */
  fun testOs(buildType: String): Boolean = buildType != "user"

  /** R-636 diary word: the screen was held again because the workout changed (on the phone or the watch). */
  const val WHY_CHANGE = "change"

  /** R-636 diary word, once per time: the heart sensor said the watch is off the wrist while the screen was held. */
  const val WHY_OFF_WRIST = "off-wrist"

  /** The dim wait: the watch's own screen timeout, kept between [MIN_TIMEOUT_MS] and [MAX_TIMEOUT_MS]. PURE. */
  fun timeoutMs(setting: Long?): Long =
    if (setting == null || setting <= 0L) DEFAULT_TIMEOUT_MS else setting.coerceIn(MIN_TIMEOUT_MS, MAX_TIMEOUT_MS)

  /** How long until the screen dims, [inputAt] being the last tap, crown turn or wrist raise. PURE. */
  fun idleLeft(now: Long, inputAt: Long, timeout: Long): Long = (timeout - (now - inputAt)).coerceIn(0L, timeout)

  /** Milliseconds to the next whole second of a countdown ending at [endsAt] (so the dim digits change in step). PURE. */
  fun toNextSecond(endsAt: Long, now: Long): Long = ((endsAt - now) % 1000L).let { if (it <= 0L) 1000L + it else it }

  /**
   * R-1163: milliseconds to the next whole second of "Rest over", which counts up from [overAt]: 1 to 1000, also when
   * the watch's clock went back. PURE.
   */
  fun toNextCountUpSecond(overAt: Long, now: Long): Long = 1000L - Math.floorMod(now - overAt, 1000L)

  /**
   * R-1163: how long the rest screen waits before it draws again, so that it draws once for each second: 20 ms after the
   * next whole second of a countdown that ends at [endsAt], and never later than 300 ms after the end (the buzz comes
   * from the screen then when the alarm is late). Later than that, once a second. Always 1 or more. PURE.
   */
  fun restWait(endsAt: Long, now: Long): Long = when {
    now < endsAt -> minOf(toNextSecond(endsAt, now) + 20L, endsAt + 300L - now)
    now < endsAt + 300L -> endsAt + 300L - now
    else -> 1000L
  }

  /**
   * Wrist raise and wrist down from the accelerometer's z axis (out of the watch face; m/s²). Face up toward the
   * eyes reads about +7..+10, an arm hanging down about 0 (the left/right wrist setting turns x and y, never z).
   * RAISED: the face came up (over [upZ] for [raiseMs]) after being down in the last [raiseWindowMs]. LOWERED: the
   * face stayed down (under [downZ]) for [downHoldMs]. Each is reported once per movement. Lightly smoothed, so a
   * rep's jolt is not a raise. PURE (time is passed in).
   */
  class Wrist(
    private val upZ: Float = 6.0f,
    private val downZ: Float = 3.0f,
    private val raiseMs: Long = 200L,
    private val downHoldMs: Long = 1_000L,
    private val raiseWindowMs: Long = 3_000L,
  ) {
    enum class Move { NONE, RAISED, LOWERED }

    private var z = Float.NaN
    private var downSince = -1L
    private var lastDownAt = Long.MIN_VALUE / 2
    private var upSince = -1L
    private var saidDown = false
    private var saidUp = false

    fun reset() {
      z = Float.NaN
      downSince = -1L
      lastDownAt = Long.MIN_VALUE / 2
      upSince = -1L
      saidDown = false
      saidUp = false
    }

    fun feed(rawZ: Float, t: Long): Move {
      z = if (z.isNaN()) rawZ else z + 0.5f * (rawZ - z)
      if (z < downZ) {
        if (downSince < 0L) downSince = t
        lastDownAt = t
        upSince = -1L
        saidUp = false
        if (!saidDown && t - downSince >= downHoldMs) {
          saidDown = true
          return Move.LOWERED
        }
        return Move.NONE
      }
      downSince = -1L
      saidDown = false
      if (z > upZ) {
        if (upSince < 0L) upSince = t
        if (!saidUp && t - upSince >= raiseMs && upSince - lastDownAt <= raiseWindowMs) {
          saidUp = true
          return Move.RAISED
        }
      } else {
        upSince = -1L
      }
      return Move.NONE
    }
  }

  // ---- The watch, read (never throws) ----

  fun aodOn(ctx: Context): Boolean? = aodOn(read(ctx, "ambient_enabled", global = true), read(ctx, "doze_always_on", global = false))

  fun saverOn(ctx: Context): Boolean? = try {
    (ctx.getSystemService(Context.POWER_SERVICE) as PowerManager).isPowerSaveMode
  } catch (e: Exception) {
    null
  }

  fun timeoutMs(ctx: Context): Long = timeoutMs(
    try {
      Settings.System.getLong(ctx.contentResolver, Settings.System.SCREEN_OFF_TIMEOUT)
    } catch (e: Exception) {
      null
    },
  )

  private fun read(ctx: Context, name: String, global: Boolean): String? = try {
    if (global) Settings.Global.getString(ctx.contentResolver, name) else Settings.Secure.getString(ctx.contentResolver, name)
  } catch (e: Exception) {
    null
  }
}
