package com.forgeai.wear

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.provider.Settings
import android.util.Log
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.wear.ambient.AmbientLifecycleObserver
import androidx.wear.remote.interactions.RemoteActivityHelper
import com.google.android.gms.wearable.CapabilityClient
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.delay
import java.util.TimeZone

/**
 * The watch screen (WatchScreens.kt). R-207 (29 Oct 2026): the designer's "Ring" screens, chosen
 * from state alone ([ScreenSelector]): two first-launch permission screens (the only taps), phone
 * not connected, nothing open, rest timer, rest is over, between rests. Glance-only: the screen has
 * no "Complete set" any more. Heart rate is measured only while this screen is visible and a workout is
 * open (or a rest runs): bright, and (R-636) on the app's own dim screen while it holds the screen; never in
 * the watch's own dim state (SelfDim.measureHeart). It is only shown: never saved, sent or written in the diary.
 *
 * R-166 (28 Oct 2026): ambient mode. With the watch's always-on screen the app stays on screen when
 * the watch dims (the ambient twin of each screen, redrawn about once a minute).
 */
class MainActivity : ComponentActivity() {
  private var onScreen by mutableStateOf(false)
  private var hrStatus by mutableStateOf(HeartRate.Status.WAITING)
  /**
   * The last good heart number and when it came, for the short hold ([WatchCopy.HEART_HOLD_MS]). Round 5 (30 Nov 2026,
   * code review): a 0 reading no longer replaces it, and its time is the watch's clock since start-up
   * (SystemClock.elapsedRealtime), never the wall clock (a network or manual time change moves that one; G5 round 6:
   * a time-zone change does not). G5 round 6: a 0 is remembered so the kept number is drawn grey ([WatchCopy.shownStatus]).
   */
  private var heartHold by mutableStateOf(HeartHold())
  /**
   * R-1175: the newest reading, with its time. [heartHold] is what the screen was drawn with; it changes only when the
   * number does ([HeartHold.draws]).
   */
  private var heartNow = HeartHold()
  private var hrAllowed by mutableStateOf(false)
  private var ambient by mutableStateOf(false)
  /** Bumped once a minute in ambient (the screen redraws then). */
  private var ambientTick by mutableLongStateOf(0L)
  /** R-207: the first-launch screens that are left (heart rate, rest alerts). R-1171: they show only at [askNow]. */
  private var askHeartRate by mutableStateOf(false)
  private var askAlerts by mutableStateOf(false)
  /** R-1171: the number on the question that shows ("2 of 3"), or null for one question ([WatchAsks.stepNow]). */
  private var askStep by mutableStateOf<String?>(null)

  /** R-1274: what is off and was answered before; the page they opened again (null = none); what they put off in this opening. */
  private var off by mutableStateOf<Set<WatchAsks.Offer>>(emptySet())
  private var offered by mutableStateOf<WatchAsks.Offer?>(null)
  private var later by mutableStateOf<Set<WatchAsks.Offer>>(emptySet())

  /** That page says "Open settings": Android shows no box for it any more. */
  private var offerSettings by mutableStateOf(false)

  /** R-1412: what the rest screen offers: heart rate or steps, never answered ([WatchAsks.restOffer]; null = nothing). */
  private var restOffer by mutableStateOf<WatchAsks.Offer?>(null)

  /** When the watch's own box was asked for (time since start-up). */
  private var boxAt = 0L

  /** Was a workout open before? true at the start, so an app that starts straight into a workout loses no touch. */
  private var workoutWasOpen = true

  /**
   * R-1171: these questions may show now: no workout, the phone's stored items were read ([heldRead]), and 15 seconds
   * after the phone opened the app ([WatchAsks.wait]). Else one would flash up before the first set.
   */
  private var askNow by mutableStateOf(false)
  /**
   * R-1171: one of these questions was left in this opening of the app, so the one about steps does not follow as one
   * more: it comes at the next opening. The watch's own box and its settings do not end an opening ([onStop]).
   */
  private var asksHere by mutableStateOf(false)
  /** UAT 1 Nov 2026: "Rest alerts" has only the Alarms & reminders step left (notifications done). */
  private var alertsAlarmOnly by mutableStateOf(false)
  /** R-207: "Phone not connected" (two empty checks in a row; unknown counts as connected). */
  private var phoneConnected by mutableStateOf(true)
  private var emptyChecks by mutableIntStateOf(0)
  // Release review: "Get MettleUp" only after two empty capability answers in a row (Wear OS may not
  // have shared the phone's details yet right after Bluetooth reconnects).
  private var emptyAppChecks = 0
  /** R-269: a phone is connected but MettleUp is not on it ([PhoneApp.missing]; unknown counts as there). */
  private var phoneAppMissing by mutableStateOf(false)
  /** R-269: what "Open on phone" did last (the line under "Get MettleUp on your phone"). */
  private var phoneAppRequest by mutableStateOf(PhoneApp.Request.IDLE)
  private lateinit var heart: HeartRate

  /**
   * F378 (R-1173): the steps of the day on the rest screen. The number lives here only, until the workout ends: never
   * in [WatchState.Snapshot], a file, a log line, the diary or a message to the phone (StepsPrivateTest).
   */
  private lateinit var stepCount: StepCount
  private var daySteps by mutableStateOf<DaySteps?>(null)

  /** F378, only from [qaWorkout] (test builds of the watch's system): a made-up count for the cloud pictures. */
  private var qaSteps by mutableStateOf<DaySteps?>(null)
  private var stepsAllowed by mutableStateOf(false)

  /** F378: can this watch count steps? null = it has not said yet: that counts as yes, but nothing is asked then. */
  private var stepsCan by mutableStateOf<Boolean?>(null)

  /** F378: the one-time question about steps may show now (a calm moment, [StepsRule.askWait]). */
  private var askSteps by mutableStateOf(false)

  /** F378: when this screen last came up, and when the phone last opened it (SystemClock.elapsedRealtime; 0 = never). */
  private var frontAt by mutableLongStateOf(0L)

  /** R-1175: [onStart] ran before on this screen. */
  private var opened = false

  /** R-1175: opened a second time on a kept screen, and not back from the watch's own Allow box or from its settings for a question. */
  private var again = false
  private var linkAt by mutableLongStateOf(0L)

  /** F378, R-1171: a touch made before this moment is dropped (uptime ms): "Not now" lies where the Done button is. */
  private var dropTouchUntil = 0L

  /** Watch logging (3 Nov 2026): the logging screens' state ([LogFlow]); kept while the app runs. */
  private var logUi by mutableStateOf(LogUi())

  /** R-723: this version's "New on your watch" lines while the card is still to close; empty = no card ([WatchNews]). */
  private var news by mutableStateOf<List<String>>(emptyList())

  /**
   * R-1160: with the wrist down the watch's processor sleeps and the effort question's 4 seconds would wait for the
   * next wrist raise. This lock keeps it awake until the set is sent, never longer than 6 seconds after Done.
   */
  private val doneLock by lazy {
    (getSystemService(POWER_SERVICE) as PowerManager)
      .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mettleup:set-done")
      .apply { setReferenceCounted(false) }
  }

  /** R-1160: Done and the effort question's answer go through here ([SetSender] holds no screen, so a test drives it). */
  private val sender = SetSender(
    snapshot = { WatchState.snapshot },
    ui = { logUi },
    setUi = { logUi = it },
    now = { System.currentTimeMillis() },
    startRest = { sec, at -> WatchState.startLocalRest(this, sec, startedAt = at) },
    transmit = { row, cb -> WatchActions.logSet(this, row, cb) },
    notSaved = { why, keepKey -> notSaved(why, keepKey) },
    awake = { on -> if (on) doneLock.acquire(6_000L) else if (doneLock.isHeld) doneLock.release() },
    keep = { HeldStore.save(applicationContext, it) },
    drop = { HeldStore.drop(applicationContext, it) },
  )

  /**
   * R-455: the one-time tip "Tap a number, then turn the dial": how often the member started changing a number
   * (a pill tapped or the dial turned, [LogMath.isUse]) and on how many exercises the tip showed; kept in prefs.
   */
  private var dialUses by mutableIntStateOf(0)
  private var tipShown by mutableIntStateOf(0)
  private var tipTitle = ""

  /** R-455: when the screen last woke from dim (uptime ms; 0 = not yet): the waking dial turn changes nothing. */
  private var wokeAt = 0L

  /**
   * R-442: the app keeps the screen on and dims it itself ([SelfDim]: workout open, Always-on display off,
   * Battery Saver off, MettleUp in front).
   */
  private var selfDimOn by mutableStateOf(false)

  /** R-442: dimmed by the app itself (the same dim screens as the watch's own dim state). */
  private var selfDim by mutableStateOf(false)

  /** R-442: the last tap, crown turn, button or wrist raise (the dim wait starts from it). */
  private var inputAt by mutableLongStateOf(0L)

  /**
   * R-636: when the screen's copy of the workout last CHANGED ([SelfDim.workoutChanged]; the watch's clock, 0 =
   * none yet). Used ONLY by the idle wait ([SelfDim.activityAt]); the dim timeout and the wrist-down quiet window
   * still follow [inputAt] alone. Not moved once the sensor has said off the wrist for a minute ([SelfDim.countsChange]).
   */
  private var changeAt = 0L

  /**
   * G5 round 6 (30 Nov 2026): since when the sensor has said off the wrist, in a row (SystemClock.elapsedRealtime;
   * 0 = it does not). A change stops counting only after [SelfDim.OFF_WRIST_GRACE_MS] of it (a loose strap blips).
   */
  private var offWristAt = 0L

  /** R-636: the last copy of the workout compared ([onSnapshot]); null = none yet (the first is the baseline). */
  private var lastSnap: WatchState.Snapshot? = null

  /** R-636: "off-wrist" was written in the diary for this time off the wrist (once each time). */
  private var offWristNoted = false

  /** R-636: uptime of the last test-only live workout push ([QA_WORKOUT]); its onResume is not a watch input. */
  private var qaPushAt = 0L

  /**
   * Battery guard: why the screen is let go although the workout would have it held ("idle": no input and no
   * workout change for [SelfDim.IDLE_RELEASE_MS]); null = not let go. R-636: there is no "paused" any more.
   */
  private var released: String? = null

  /** R-442: the tap that woke the dimmed screen is eaten to its end (it never presses a button). */
  private var swallowTouch = false
  private val wrist = SelfDim.Wrist()
  private var accel: SensorEventListener? = null
  private var aodObserver: ContentObserver? = null

  private val ambientObserver = AmbientLifecycleObserver(
    this,
    object : AmbientLifecycleObserver.AmbientLifecycleCallback {
      override fun onEnterAmbient(ambientDetails: AmbientLifecycleObserver.AmbientDetails) {
        ambient = true
        // R-353: the dim screen works (so the watch's always-on screen is on); rebuilds start over.
        ambientWorked = true
        rebuilds = 0
        AmbientDiag.note(this@MainActivity, "ambient-enter", AmbientDiag.state(this@MainActivity))
      }

      override fun onUpdateAmbient() {
        ambientTick = System.currentTimeMillis()
      }

      override fun onExitAmbient() {
        ambient = false
        wokeAt = SystemClock.uptimeMillis()
        AmbientDiag.note(this@MainActivity, "ambient-exit")
        // R-1171: with the hold and Always-on ON the app's own dim and the watch's own dim state can meet (the hold ends
        // on a dimmed screen, then the watch dims it too). Without this the screen came back at the lowest brightness.
        if (selfDim || selfDimOn) brighten("ambient-exit")
      }
    },
  )

  /**
   * The answers of the watch's own box, here and in the two below. R-1171: the box is gone ([boxOpen]; a permission that
   * is on already is answered with no box, so onResume does not come), and a box that was closed for him is no answer:
   * nothing is saved, and the question comes back ([WatchAsks.isAnswer]).
   */
  private val ask = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
    boxGone()
    if (!WatchAsks.isAnswer(result, hasHeartPermission())) return@registerForActivityResult
    hrAllowed = hasHeartPermission()
    if (!hrAllowed) {
      // Refused for good (no more dialogs): the next Allow opens the app's settings instead.
      val again = heartPermissions().any { shouldShowRequestPermissionRationale(it) }
      if (!again) prefs().edit().putBoolean("hrBlocked", true).apply()
    } else {
      prefs().edit().putBoolean("hrBlocked", false).apply()
    }
    answered(KEY_ASKED_HR)
    afterNotificationChange()
    // R-297: heart rate just allowed mid-workout: the health-type service may start now.
    if (hrAllowed) WorkoutLive.onScreenUp(this)
    offerAnswered(hrAllowed)
  }

  private val askNotif = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
    boxGone()
    if (!WatchAsks.isAnswer(result, notificationsOn())) return@registerForActivityResult
    val granted = result.values.any { it }
    if (!granted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
      !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)
    ) {
      prefs().edit().putBoolean("notifBlocked", true).apply()
    }
    answered(KEY_ASKED_NOTIF)
    afterNotificationChange()
    offerAnswered(notificationsOn())
  }

  /** F378: any answer to the system question about steps is the answer: it never comes again. */
  private val askStepsPermission = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { result ->
    boxGone()
    if (!WatchAsks.isAnswer(result, hasStepsPermission())) return@registerForActivityResult
    stepsAllowed = hasStepsPermission()
    prefs().edit().putBoolean("stepsBlocked", !stepsAllowed && !shouldShowRequestPermissionRationale(Manifest.permission.ACTIVITY_RECOGNITION)).apply()
    stepsAnswered()
    offerAnswered(stepsAllowed)
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    lifecycle.addObserver(ambientObserver)
    // R-353: a rebuild (below, onResume) keeps the set being logged.
    keptLogUi?.let { logUi = it }
    keptLogUi = null
    dialUses = prefs().getInt(KEY_DIAL_USES, 0)
    tipShown = prefs().getInt(KEY_TIP_SHOWN, 0)
    news = loadNews()
    AmbientDiag.note(this, "create", if (savedInstanceState != null) "restored" else "")
    // Watch update ready (10 Nov 2026): the phone reads this app's version from the Data Layer.
    WatchVersion.publish(this, "start")
    heart = HeartRate(this, {
      // R-1175: about one a second; the same number again draws nothing.
      val t = SystemClock.elapsedRealtime()
      val next = heartNow.reading(it, t)
      val draw = heartNow.draws(next, t)
      heartNow = next
      if (draw) heartHold = next
      hrStatus = SelfDim.statusOnReading(hrStatus, it)
    }, ::onHeartStatus)
    stepCount = StepCount(
      this,
      onSteps = { daySteps = it },
      onCan = {
        stepsCan = it
        refreshOffers()
      },
      onLost = ::onStepsLost,
    )
    // R-1171: a screen that Android builds again still has its first intent: nobody opened it by that link now.
    if (savedInstanceState == null) noteLinkStart(intent)
    setContent {
      val snap = WatchState.snapshot
      // R-442: dimmed by the watch (ambient) or by the app itself (Always-on display off): drawn the same.
      val dimmed = ambient || selfDim
      // R-636: a change to the workout (phone or watch) is activity for the idle wait, and holds a let-go screen
      // again while MettleUp is on screen.
      LaunchedEffect(snap) { onSnapshot(snap) }
      // R-442: is the app to keep the screen on and dim it itself? Checked when the screen or the workout
      // changes, then every few seconds while a workout is up (it may end by the phone's silence alone).
      // R-636: a pause on the phone no longer lets the screen go (it is a workout change like any other).
      LaunchedEffect(onScreen, snap.workoutActive) {
        refreshSelfDim("state")
        while (onScreen && (snap.workoutActive || selfDimOn)) {
          delay(SelfDim.RECHECK_MS)
          refreshSelfDim("check")
        }
      }
      // R-442: the watch's own screen timeout without a touch: dim (instead of the screen going black).
      LaunchedEffect(selfDimOn, selfDim, inputAt) {
        if (!selfDimOn || selfDim) return@LaunchedEffect
        delay(SelfDim.idleLeft(System.currentTimeMillis(), inputAt, SelfDim.timeoutMs(this@MainActivity)))
        dimNow("timeout")
      }
      // R-442: while the app dims itself, the clock moves once a minute (as the watch's dim state redraws).
      LaunchedEffect(selfDim) {
        while (selfDim) {
          delay(60_050L - System.currentTimeMillis() % 60_000L)
          ambientTick = System.currentTimeMillis()
        }
      }
      // R-636 (owner, 28 Nov 2026: "not capturing the heart rate when it's dim"): bright as before, and on the
      // app's own dim screen while it holds the screen (the 0.60.0 battery choice reversed for that case only, at
      // his request); never in the watch's own dim state (Always-on on), never after a let-go.
      // R-730: never on the "needs MettleUp Plus" screen. The phone's lock item says locked = true (WearSync
      // .workoutLocked; the lock is on for Basic members since R-721), and a locked workout is no workout here.
      val measure = SelfDim.measureHeart(
        onScreen = onScreen,
        systemDim = ambient,
        selfDim = selfDim,
        held = selfDimOn,
        allowed = hrAllowed,
        snap = snap,
      )
      DisposableEffect(measure) {
        if (measure) heart.start()
        onDispose {
          heart.stop()
          forgetHeart()
        }
      }
      // F378 (R-1173): the steps are listened to only while this screen is up in an open workout (StepsRule.listen).
      // No answer yet whether the watch can count = try. [frontAt]: onStop stops the listener itself, so each start
      // of the screen starts it again, also when nothing was drawn in between.
      val listenSteps = StepsRule.listen(onScreen = onScreen, allowed = stepsAllowed, can = stepsCan != false, snap = snap)
      DisposableEffect(listenSteps, frontAt) {
        if (listenSteps) stepCount.start()
        onDispose { stepCount.stop() }
      }
      // F378: a new rest asks for the count of this moment.
      val restStartedAt = snap.rest?.startedAt
      LaunchedEffect(restStartedAt) {
        if (restStartedAt != null) stepCount.flush()
      }
      // F378: the number is forgotten when the workout ends, not when the screen goes off in between.
      val keepSteps = StepsRule.keeps(snap)
      LaunchedEffect(keepSteps) {
        daySteps = StepsRule.kept(daySteps, keepSteps)
        qaSteps = StepsRule.kept(qaSteps, keepSteps)
      }
      // F378: the question about steps, one time and only at a calm moment: no workout, not locked, MettleUp in front
      // for 3 seconds (15 after the phone opened it). It needs the watch's own "I can count steps".
      // R-1171: nor after a locked workout, until one opens without the lock ([WatchState.Snapshot.lastLocked]).
      val calm = onScreen && !snap.workoutActive && !snap.locked && !snap.lastLocked
      // R-1171: a workout opened while he was in the watch's settings: that question is still to answer.
      LaunchedEffect(snap.workoutActive) {
        if (snap.workoutActive) {
          WatchAsks.dropSent(prefs())
          offered = null
          later = emptySet()
        }
      }
      // R-1171: the questions about heart rate and alerts ([askNow]). [frontAt]: onStart takes the question away itself,
      // and after a quick stop and start nothing else here has changed, so without it the question would not come back.
      LaunchedEffect(calm, heldRead, linkAt, frontAt) {
        askNow = false
        if (!calm || !heldRead) return@LaunchedEffect
        val wait = WatchAsks.wait(if (linkAt > 0L) SystemClock.elapsedRealtime() - linkAt else null, again)
        Log.i("ForgeWear", "questions wait $wait ms") // the checks K-ask-wait and K-ask-allow read it
        delay(wait)
        // Back from the watch's settings with no workout open: that question is answered ([WatchAsks.sent]).
        // The first drawing after a start can still show the old state: the saved one decides ([WatchAsks.stillCalm]).
        if (!WatchAsks.stillCalm(this@MainActivity)) return@LaunchedEffect
        if (WatchAsks.settle(prefs())) {
          refreshAsks()
          Bridging.sync(this@MainActivity) // the alerts question may be the one ([WatchAsks.alertsLeft])
        }
        askNow = true
      }
      val hrAsk = askHeartRate && askNow
      val alertsAsk = askAlerts && askNow
      // The question about steps waits for the next opening after these two have their answers ([asksHere]).
      val stepsAsk = askSteps && !asksHere
      LaunchedEffect(calm, frontAt, linkAt, stepsAllowed, stepsCan) {
        askSteps = false
        val sinceLink = if (linkAt > 0L) SystemClock.elapsedRealtime() - linkAt else null
        val wait = StepsRule.askAfter(calm, stepsAllowed, stepsCan, stepsAsked(), sinceLink) ?: return@LaunchedEffect
        delay(wait)
        askSteps = true
      }
      // R-1274: the calm page's one offer. Never beside a question that still comes by itself in this opening: then only its place is kept.
      var stepsWaited by remember { mutableStateOf(false) }
      LaunchedEffect(frontAt) {
        stepsWaited = false
        delay(WatchAsks.STEPS_WORD_MS)
        stepsWaited = true
      }
      val offer = if (!calm || askHeartRate || askAlerts) null else WatchAsks.offer(off, later)
      val offerReady = WatchAsks.offerReady(askNow, offer, asksHere || stepsAllowed || stepsAsked(), stepsCan, stepsWaited)
      val openedOffer = offered.takeIf { calm }
      // The page to draw: a first question, or the one that they opened again.
      val hrPage = hrAsk || openedOffer == WatchAsks.Offer.HEART_RATE
      val alertsPage = alertsAsk || openedOffer == WatchAsks.Offer.ALERTS || openedOffer == WatchAsks.Offer.ALARMS
      val stepsPage = stepsAsk || openedOffer == WatchAsks.Offer.STEPS
      val alarmOnly = if (openedOffer != null) openedOffer == WatchAsks.Offer.ALARMS else alertsAlarmOnly
      LaunchedEffect(calm) {
        if (!calm && !boxOpen) {
          offered = null
          later = emptySet()
        }
      }
      // Round 4 (30 Nov 2026, code review): the screen learns the last number's age when it next redraws ([now]
      // ticks once a second bright, once a minute dim); this wakes it once the hold is over, so a number that
      // stopped coming turns to "Reading…" after 10 s, never stays in the live colour. Round 5: timed on the
      // watch's clock since start-up ([HeartHold.wakeInMs]), from the last good reading.
      var heartWake by remember { mutableLongStateOf(0L) }
      LaunchedEffect(heartHold) {
        // R-1175: the newest reading says when the hold ends: each reading of the same number moves it on, with no redraw.
        while (true) {
          delay(heartNow.wakeInMs(SystemClock.elapsedRealtime()) ?: break)
          if (heartNow.wakeInMs(SystemClock.elapsedRealtime()) == null) heartWake = SystemClock.elapsedRealtime()
        }
      }
      // R-207: is the phone there? Checked while the screen is up and not dimmed.
      // UAT 1 Nov 2026: after one empty answer the second check comes in 3 s, not 15 s, so a watch
      // with no phone says "Phone not connected" quickly instead of "Start a workout on your phone".
      LaunchedEffect(onScreen, dimmed) {
        if (!onScreen || dimmed) return@LaunchedEffect
        var lastCheck = 0L
        while (true) {
          val t = System.currentTimeMillis()
          if (t - lastCheck >= PHONE_CHECK_MS || emptyChecks == 1) {
            lastCheck = t
            checkPhone()
          }
          delay(PHONE_RECHECK_MS)
        }
      }
      var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
      // R-269: "Workout saved" shows for WorkoutSaved.SHOW_MS, then the screen moves on by itself.
      val savedAt = snap.savedAt
      LaunchedEffect(savedAt) {
        now = System.currentTimeMillis()
        val left = WorkoutSaved.left(savedAt, now)
        if (left > 0L) {
          delay(left + 50L)
          now = System.currentTimeMillis()
        }
      }
      val endsAt = snap.rest?.endsAt
      val overAt = snap.overAt
      LaunchedEffect(endsAt, overAt, ambient, selfDim, ambientTick, exactAllowed) {
        now = System.currentTimeMillis()
        if (endsAt == null) {
          // "Rest is over" counts up (live only; ambient redraws once a minute, and so does R-442's own dim).
          var counting = overAt > 0L && !ambient && !selfDim
          while (counting) {
            // R-1163: one redraw a second, in step with its digits.
            delay(SelfDim.toNextCountUpSecond(overAt, System.currentTimeMillis()) + 20L)
            now = System.currentTimeMillis()
            counting = WatchState.snapshot.overAt > 0L
          }
          // R-1171: the app's own dim screen gets one redraw when the 5 s of "Rest over" end, so the next set shows then.
          val left = if (selfDim && !ambient) LogFlow.overWait(overAt, now) else 0L
          if (left > 0L) {
            delay(left + 20L)
            now = System.currentTimeMillis()
          }
          return@LaunchedEffect
        }
        if (ambient) {
          // Ambient during a rest. R-341 (owner, 5 Nov 2026: "in the dim mode, it's not showing the real
          // counter"): the dimmed rest screen now counts down each second, like the bright one. The CPU
          // sleeps in ambient, so a short partial wake lock (only until the rest ends, at most the rest's
          // length + 5 s) keeps the one-second redraw going; after the rest it drops at once.
          // 0.60.0 review: without "Alarms & reminders" the end alarm is inexact, so the buzz also comes
          // from here on time. With exact alarms on, the alarm does it.
          val wait = endsAt + 300L - System.currentTimeMillis()
          if (wait <= 0L) {
            if (!exactAllowed) WatchState.onAlarm(this@MainActivity, endsAt)
            return@LaunchedEffect
          }
          val lock = (getSystemService(POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mettleup:rest-end")
          lock.setReferenceCounted(false)
          lock.acquire(wait + 5_000L)
          try {
            while (true) {
              now = System.currentTimeMillis()
              if (now >= endsAt + 300L) break
              // Wake on the next whole second of the countdown, so the digits change in step.
              val toNextSecond = ((endsAt - now) % 1000L).let { if (it <= 0L) 1000L + it else it }
              delay(minOf(toNextSecond + 20L, endsAt + 300L - now))
            }
            now = System.currentTimeMillis()
            if (!exactAllowed) WatchState.onAlarm(this@MainActivity, endsAt)
          } finally {
            if (lock.isHeld) lock.release()
          }
          return@LaunchedEffect
        }
        while (true) {
          now = System.currentTimeMillis()
          // R-167 (Play: no USE_EXACT_ALARM): with "Alarms & reminders" off the end alarm can come
          // late; while this screen is up the buzz comes on time from here (onAlarm runs once).
          if (now >= endsAt + 300L) WatchState.onAlarm(this@MainActivity, endsAt)
          // R-442, R-1163: bright, or dimmed by the app itself (screen kept on, so no wake lock): one redraw a second, in step.
          delay(SelfDim.restWait(endsAt, now))
        }
      }
      // Watch logging: the clock and the effort ring move while a workout is open on screen.
      val ui = logUi
      val logging = snap.logFlow && snap.workoutActive && !dimmed
      LaunchedEffect(logging, ui.phase, ambientTick, endsAt, overAt > 0L) {
        now = System.currentTimeMillis()
        // R-1163: the rest's own clock (above) draws once a second; a second one here would draw twice.
        if (ui.phase != LogPhase.EFFORT && (endsAt != null || overAt > 0L)) return@LaunchedEffect
        while (logging) {
          delay(LogFlow.tick(ui.phase))
          now = System.currentTimeMillis()
        }
      }
      // R-674 slice 1: the crown's pick no longer runs out after 3 s; it stays on the box he tapped until Done.
      // Effort: 4 s untouched saves the set without it. Sending: no answer in 10 s is "Not saved".
      LaunchedEffect(ui.phase, ui.phaseAt) {
        when (ui.phase) {
          LogPhase.EFFORT -> {
            delay((LogMath.EFFORT_MS - (System.currentTimeMillis() - ui.phaseAt)).coerceAtLeast(0L))
            if (logUi.phase == LogPhase.EFFORT && logUi.phaseAt == ui.phaseAt) sender.send(null)
          }
          LogPhase.SENDING -> {
            delay((LogMath.CONFIRM_MS - (System.currentTimeMillis() - ui.sentAt)).coerceAtLeast(0L))
            sender.timeUp(ui.sentAt)
          }
          else -> Unit
        }
      }
      // The phone took the set: it names the next row (or the workout closed). A late answer after "Not saved"
      // (no answer in time) still counts, also after OK on it, so the member does not log a set that was saved.
      LaunchedEffect(snap.row, snap.workoutActive, ui.sentKey) {
        if (LogFlow.awaits(logUi) && LogMath.confirmed(logUi.sentKey, snap.row, snap.workoutActive)) {
          LogBus.waiting = false
          logUi = LogFlow.confirmed(logUi, System.currentTimeMillis())
          now = System.currentTimeMillis()
        }
      }
      // The phone said it could not log it.
      val refusedAt = LogBus.refusedAt
      LaunchedEffect(refusedAt) {
        if (refusedAt > 0L && logUi.phase == LogPhase.SENDING && refusedAt >= logUi.sentAt) notSaved("the phone could not log it")
      }
      // "Saved" shows 2 s, then goes.
      LaunchedEffect(ui.savedAt) {
        if (ui.savedAt <= 0L) return@LaunchedEffect
        delay(LogMath.SAVED_MS + 50L)
        now = System.currentTimeMillis()
      }
      // R-455: the tip counts each exercise whose first set it showed on (after [LogMath.TIP_EXERCISES], "Previous" stays).
      val tipOn = LogMath.tipOn(dialUses, tipShown)
      val firstOfExercise = logging && snap.entry != null && LogMath.firstSet(snap.next.set)
      LaunchedEffect(tipOn, firstOfExercise, snap.title) {
        if (tipOn && firstOfExercise && snap.title.isNotBlank() && snap.title != tipTitle) {
          tipTitle = snap.title
          tipShown += 1
          prefs().edit().putInt(KEY_TIP_SHOWN, tipShown).apply()
        }
      }
      // F378, R-1171: for a moment after a question goes (an answer, or a workout that opens), no new touch counts: a
      // tap meant for "Not now" must not press Done. The same when it comes: the second tap on the card or question
      // before it must not press "Not now", which is for ever. "Alarms & reminders" is a question of its own here.
      val question = ScreenSelector.select(
        snap, hrPage, alertsPage, phoneConnected, phoneAppMissing, now, news = news.isNotEmpty(), askSteps = stepsPage,
      ).takeIf {
        it == WatchScreenKind.PERMISSION_HEART_RATE || it == WatchScreenKind.PERMISSION_ALERTS || it == WatchScreenKind.PERMISSION_STEPS
      }
      DisposableEffect(question, alertsAlarmOnly) {
        if (question != null) dropTouches()
        onDispose { if (question != null) dropTouches() }
      }
      // R-1274: the calm page's button stands where Done comes: for a moment after it goes, no new touch counts.
      val offerShows = offerReady && openedOffer == null
      DisposableEffect(offerShows) { onDispose { if (offerShows) dropTouches() } }
      // The same when a workout opens, whatever page it takes the place of. Not when MettleUp starts with one open.
      DisposableEffect(snap.workoutActive) {
        if (snap.workoutActive && !workoutWasOpen) dropTouches()
        workoutWasOpen = snap.workoutActive
        onDispose { }
      }
      WatchScreen(
        snap,
        // R-636 review fix (29 Nov 2026): no number while the sensor is off. The frame that enters the watch's own
        // dim state is drawn before the sensor's off clears the number, and that screen redraws only once a minute.
        if (measure) heartHold.bpm else null,
        // A sensor that is off has no live status; the dim screen then draws no heart line (Always-on ON dim, after
        // a let-go), and the bright one a grey "♥ —" (WatchCopy.heartLine).
        // G5 round 6: a number followed by 0s is drawn as searching (grey), never live.
        WatchCopy.shownStatus(measure, hrStatus, heartHold),
        hrAllowed,
        dimmed,
        now,
        // Round 5: the age on the start-up clock; reading [heartWake] here redraws this line when the hold ends.
        bpmAgeMs = heartNow.ageMs(maxOf(SystemClock.elapsedRealtime(), heartWake)),
        askHeartRate = hrPage,
        askAlerts = alertsPage,
        alertsAlarmOnly = alarmOnly,
        askStep = if (openedOffer != null) null else askStep,
        phoneConnected = phoneConnected,
        onAllowHeartRate = if (openedOffer != null) ::allowOffer else ::allowHeartRate,
        onSkipHeartRate = if (openedOffer != null) ::skipOffer else { { answered(KEY_ASKED_HR) } },
        onAllowAlerts = if (openedOffer != null) ::allowOffer else ::allowNotifications,
        onSkipAlerts = if (openedOffer != null) ::skipOffer else ::skipAlerts,
        phoneAppMissing = phoneAppMissing,
        phoneAppRequest = phoneAppRequest,
        onGetPhoneApp = ::openPlayStoreOnPhone,
        log = ui,
        actions = logActions,
        dialTip = tipOn,
        news = news,
        onNewsSeen = ::markNewsSeen,
        onNewsDone = {
          markNewsSeen()
          news = emptyList()
        },
        askSteps = stepsPage,
        onAllowSteps = if (openedOffer != null) ::allowOffer else { { allowSteps() } },
        onSkipSteps = if (openedOffer != null) ::skipOffer else ::stepsAnswered,
        steps = StepsRule.shown(qaSteps ?: daySteps, now, TimeZone.getDefault()),
        // Allowed, and the watch has not said that it cannot count: never "there is a number now", or the heart rate
        // would jump between the middle and the left.
        stepsCan = qaSteps != null || (stepsAllowed && stepsCan != false),
        // [now] can be a second old at a draw; the first second of the rest's bottom line needs the real time.
        wallClock = { System.currentTimeMillis() },
        restOffer = restOffer,
        onRestOffer = ::allowInRest,
        offer = offer,
        offerReady = offerReady,
        onOffer = { offer?.let(::openOffer) },
        toSettings = openedOffer != null && offerSettings,
      )
    }
  }

  /**
   * R-723: the lines of the one-time "New on your watch" card, or none. Reads this app's version and whether it
   * was updated (not freshly installed), the version already seen, and the lines file the release build wrote
   * (res/values/watch_news.xml, scripts/ci/watch_news.py). A version with no card is remembered at once.
   */
  private fun loadNews(): List<String> = try {
    val info = packageManager.getPackageInfo(packageName, 0)
    val current = info.versionName.orEmpty()
    val lines = WatchNews.lines(resources.getStringArray(R.array.watch_news).toList())
    val decision = WatchNews.decide(
      current = current,
      seen = prefs().getString(WatchNews.PREF_SEEN, null),
      updated = info.lastUpdateTime > info.firstInstallTime,
      newsVersion = getString(R.string.watch_news_version),
      lines = lines,
    )
    when (decision) {
      WatchNews.Decision.SHOW -> lines
      WatchNews.Decision.MARK_SEEN -> {
        prefs().edit().putString(WatchNews.PREF_SEEN, current).apply()
        emptyList()
      }
      WatchNews.Decision.NONE -> emptyList()
    }
  } catch (e: Exception) {
    // Never block the watch app over its news card.
    android.util.Log.w("MettleUpWatch", "watch news: " + e)
    emptyList()
  }

  /** R-723: the card was on screen for [WatchNews.SEEN_AFTER_MS] or tapped: never again for this version. */
  private fun markNewsSeen() {
    val current = try { packageManager.getPackageInfo(packageName, 0).versionName.orEmpty() } catch (e: Exception) { "" }
    if (current.isNotBlank()) prefs().edit().putString(WatchNews.PREF_SEEN, current).apply()
  }

  /** Watch logging: what each tap and crown turn on the logging screens does. */
  private val logActions = LogActions(
    onTapWeight = { onEntry { e, key -> setLog(LogFlow.tapWeight(logUi, e, key, System.currentTimeMillis())) } },
    onTapReps = { onEntry { e, key -> setLog(LogFlow.tapReps(logUi, e, key, System.currentTimeMillis())) } },
    onCrown = { steps ->
      // R-455: the turn that woke the dim screen only wakes it (the dial now changes the reps with nothing tapped).
      if (!LogMath.wakeTurn(wokeAt, SystemClock.uptimeMillis())) {
        onEntry { e, key -> setLog(LogFlow.crown(logUi, e, key, steps, System.currentTimeMillis())) }
      }
    },
    onDone = { sender.doneTapped() },
    onRpe = { v -> if (logUi.phase == LogPhase.EFFORT) sender.send(v) },
    onSkipEffort = { if (logUi.phase == LogPhase.EFFORT) sender.send(null) },
    onMinus15 = {
      WatchState.shiftRest(this, -15_000L)
      WatchActions.send(this, "sub", "", quiet = true)
    },
    onPlus15 = {
      WatchState.shiftRest(this, 15_000L)
      WatchActions.send(this, "add", "", quiet = true)
    },
    onSkipRest = { WatchActions.endRest(this) },
    onOk = {
      logUi = LogFlow.dismiss(logUi, System.currentTimeMillis())
      HeldStore.drop(this) // R-1170: he read "Not saved": the next start does not send that set
    },
  )

  /** R-455: the new log state; a pill tapped or the dial's first turn counts toward retiring the tip. */
  private fun setLog(after: LogUi) {
    if (dialUses < LogMath.TIP_USES && LogMath.isUse(logUi, after)) {
      dialUses += 1
      prefs().edit().putInt(KEY_DIAL_USES, dialUses).apply()
    }
    logUi = after
  }

  private fun onEntry(block: (SetEntry, String) -> Unit) {
    val snap = WatchState.snapshot
    val e = snap.entry ?: return
    block(e, LogMath.setKeyOf(snap.row))
  }

  private fun notSaved(why: String, keepKey: Boolean = false) {
    Log.w("ForgeWear", "set logged here not saved: $why")
    LogBus.waiting = false
    logUi = LogFlow.notSaved(logUi, System.currentTimeMillis(), keepKey)
  }

  /**
   * R-1170: this screen has looked for a kept set. Not in the companion: the app's process lives on when he swipes
   * MettleUp away in a workout, and the next screen has to look again. A screen that was only rebuilt looks too; an open
   * question, a set on its way or "Not saved" then stops [SetSender.resume]. R-1171: it also says that the phone's
   * stored items were read, which the first questions wait for ([askNow]).
   */
  private var heldRead by mutableStateOf(false)

  /**
   * R-1170: the set that was on its way when the app was ended ([HeldStore]) goes, once for each screen. Only
   * after the phone's stored items were read: the watch's own copy can still show a workout that is closed.
   */
  private fun resumeHeld() {
    if (heldRead || isDestroyed) return
    heldRead = true
    sender.resume(HeldStore.read(applicationContext, System.currentTimeMillis()))
  }

  override fun onStart() {
    super.onStart()
    // R-1175: here [boxOpen] still says that the watch's own box stood over MettleUp: its answer and [onResume] come after this.
    again = WatchAsks.reopened(opened, boxOpen, WatchAsks.sentKey(prefs()))
    opened = true
    WatchState.load(this)
    val main = Handler(Looper.getMainLooper())
    WatchSync.refresh(this) { main.post { resumeHeld() } } // posted, so it runs after the snapshot that the items posted
    if (!heldRead) main.postDelayed({ resumeHeld() }, 2_000L) // no answer from the Data Layer
    hrAllowed = hasHeartPermission()
    afterNotificationChange()
    // F378: allowed or not is read at each start (the watch's settings can change it); allowed = nothing left to ask.
    stepsAllowed = hasStepsPermission()
    if (stepsAllowed) stepsAnswered()
    daySteps = StepsRule.kept(daySteps, stepsAllowed)
    // At once, not with the next drawing: a question that waited when the screen went must not show for a moment.
    askSteps = false
    askNow = false
    frontAt = SystemClock.elapsedRealtime()
    stepCount.ask()
    // Battery guard: coming on screen (the watch's own wake, tilt-to-wake or a tap, after a let-go screen)
    // is a fresh look: the idle wait starts here, before anything checks it.
    inputAt = System.currentTimeMillis()
    onScreen = true
    visible = true
    // The app is open: a "Workout started" card has done its job.
    WorkoutStarted.cancel(this)
    watchAodSetting(true)
  }

  override fun onResume() {
    super.onResume()
    // R-1171: in front again, so the watch's own Allow box is gone.
    boxGone()
    // R-297: the screen is in front now (Android lets a foreground service start only then): an open
    // workout gets WorkoutService, which keeps MettleUp up instead of the watch face to the end.
    WorkoutLive.onScreenUp(this)
    AmbientDiag.note(this, "resume", AmbientDiag.state(this))
    // F378: two taps on "Allow" send two requests, and the second one comes back as "no" at once. Back from the watch's
    // own question, the permission itself says what the member chose. This only switches the steps on; it never asks.
    if (!stepsAllowed && hasStepsPermission()) {
      stepsAllowed = true
      stepsAnswered()
    }
    // R-442: back in front: bright, and the app dims itself again if Always-on display is off.
    // R-636: the resume that follows a test-only workout push (qaWorkout) is not a watch input.
    if (SystemClock.uptimeMillis() - qaPushAt > QA_PUSH_RESUME_MS) inputAt = System.currentTimeMillis()
    refreshSelfDim("resume")
    // R-353: last time the screen went OFF where it should have dimmed (AmbientDiag.Heal). Rebuild this
    // screen once, which registers it for the dim state again (the observer does that only in onCreate).
    // R-437: each new workout gets its own tries.
    rebuilds = AmbientDiag.Heal.triesFor(rebuildsWorkout, AmbientDiag.workoutCount, rebuilds)
    rebuildsWorkout = AmbientDiag.workoutCount
    if (AmbientDiag.Heal.shouldRebuild(blackoutSeen && WatchState.workoutOpen(this), rebuilds)) {
      blackoutSeen = false
      rebuilds += 1
      AmbientDiag.note(this, "rebuild", "try $rebuilds")
      AmbientDiag.push(this, force = true)
      window.decorView.post {
        if (!isFinishing && !isDestroyed) {
          keptLogUi = logUi
          recreate()
        }
      }
    } else {
      blackoutSeen = false
    }
  }

  override fun onPause() {
    AmbientDiag.note(this, "pause", if (ambient) "ambient" else "")
    super.onPause()
  }

  override fun onWindowFocusChanged(hasFocus: Boolean) {
    super.onWindowFocusChanged(hasFocus)
    // A call screen or a system panel over MettleUp takes the focus without stopping it.
    AmbientDiag.note(this, if (hasFocus) "focus" else "focus-lost")
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    AmbientDiag.note(this, "new-intent", intent.action ?: "")
    noteLinkStart(intent)
    qaWorkout(intent)
  }

  override fun onStop() {
    onScreen = false
    visible = false
    // F378: at once, not with the next drawing: nothing counts for a screen that is gone.
    stepCount.stop()
    if (!boxOpen && WatchAsks.sentKey(prefs()) == null) asksHere = false
    if (!boxOpen) {
      offered = null
      later = emptySet()
    }
    val screenOn = try {
      (getSystemService(POWER_SERVICE) as PowerManager).isInteractive
    } catch (e: Exception) {
      true
    }
    val open = WatchState.workoutOpen(this)
    // R-437: Battery Saver (or Always-on off) is the watch's own reason for a black screen: named in the
    // diary, and with Battery Saver no rebuild (it cannot bring the dim screen back).
    val cause = if (!screenOn && !ambient && open) AmbientDiag.watchCause(this) else ""
    // R-1412: not with the watch's own box over MettleUp: then it could not dim, and that is no fault of the screen.
    if (!boxOpen && AmbientDiag.Heal.blackout(screenOn, ambient, ambientWorked, open, isFinishing || isChangingConfigurations, saverOn = cause == "battery-saver")) {
      blackoutSeen = true
    }
    // R-557: held= says whether the app was keeping the screen on itself at this moment (written before the
    // let-go below).
    AmbientDiag.note(this, "stop", AmbientDiag.stopDetail(ambient, open, blackoutSeen, selfDimOn, cause) + AmbientDiag.state(this))
    AmbientDiag.push(this)
    // R-442: a black screen where it should have dimmed, on a watch whose Always-on setting cannot be read:
    // from the next wake of this workout the app dims itself.
    if (!boxOpen && !screenOn && !ambient && open && !isFinishing && !isChangingConfigurations && cause != "battery-saver" &&
      SelfDim.aodOn(this) == null
    ) {
      blackedWorkout = AmbientDiag.workoutCount
    }
    // R-442: out of sight: the screen is the watch's again (a forced screen-off, e.g. a palm over it, shows as
    // "self-dim-off stop screen=0" in the diary).
    watchAodSetting(false)
    refreshSelfDim("stop")
    if (selfDim) brighten("stop")
    // R-1160: the effort question's timer dies with this screen. A rebuild (the watch's language changed, or our own
    // repair in onResume) hands the question to the new screen; any other close sends the kept set now.
    if (isChangingConfigurations) keptLogUi = logUi
    sender.onStop(isChangingConfigurations)
    super.onStop()
  }

  // ---- R-442: the app's own dim screen (SelfDim) ----

  /** Turns the app's own dimming on or off to match the workout, the screen and the watch's settings. */
  private fun refreshSelfDim(why: String) {
    val open = WatchState.workoutOpen(this)
    val aod = SelfDim.aodOn(this)
    val saver = SelfDim.saverOn(this)
    val blacked = blackedWorkout >= 0 && blackedWorkout == AmbientDiag.workoutCount
    // Written in the diary's why line only (R-636: a pause is no longer a reason to let go).
    val pausedNow = WatchCopy.paused(WatchState.setLine(this))
    // R-1171: read at each check, so the hold ends within RECHECK_MS after alerts were allowed. A diary line with aod=1
    // and hold=1 can only be this hold.
    // R-1412: MettleUp does not dim under the watch's own box ([dimNow]), so a box that nobody answers must not keep the
    // screen fully bright: after BOX_HOLD_MS the watch's own timeout decides. [onResume] holds the screen again.
    val boxLeft = boxOpen && SystemClock.elapsedRealtime() - boxAt > BOX_HOLD_MS
    val mode = !boxLeft && SelfDim.wanted(
      workoutOpen = open, onScreen = onScreen, aodOn = aod, saverOn = saver, blackedOut = blacked,
      canPost = Bridging.canPost(this),
    )
    // Battery guard: held while someone uses the watch OR the workout keeps changing (R-636: phone or watch).
    val rel = if (mode) {
      SelfDim.releaseWhy(
        now = System.currentTimeMillis(),
        activityAt = SelfDim.activityAt(inputAt = inputAt, changeAt = changeAt),
        idleMs = idleReleaseMs(),
      )
    } else {
      null
    }
    val want = mode && rel == null
    // R-557: every wake says whether the screen is held and every input that decided it. Before, the early
    // return below wrote nothing when nothing changed, so a diary of wakes could not say why nothing was held.
    if (why == "resume") {
      AmbientDiag.note(this, "self-dim-why", "$why " + SelfDim.inputs(want, open, onScreen, aod, saver, blacked, pausedNow, rel == "idle"))
    }
    // A new reason to let go is written in the diary even when the screen was not held.
    val newlyReleased = rel != null && rel != released
    released = rel
    if (want == selfDimOn && !newlyReleased) return
    if (want != selfDimOn) {
      selfDimOn = want
      holding = want
      Bridging.sync(this) // R-1171: no copy of the phone's "Rest is over" while MettleUp holds the screen
      try {
        if (want) {
          window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          // R-636: held again by a workout change: that change is the fresh start (changeAt is already now);
          // inputAt keeps the last real input, so the dim timeout is not restarted by the phone.
          if (why != SelfDim.WHY_CHANGE) inputAt = System.currentTimeMillis()
          startWrist()
        } else {
          // The workout ended or nothing changed and nobody used the watch for 12 minutes (or Always-on came back, or
          // alerts were allowed with Always-on ON): the screen is let go. Left dimmed, the watch's own timeout now turns
          // it off or dims it; a touch makes it bright first (and, after "idle", holds it again).
          window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
          stopWrist()
          // R-1171: at Finish "Workout saved" and a question that is left are bright until that timeout.
          if (SelfDim.finishBrightens(workoutOpen = open, selfDim = selfDim)) brighten("finish")
        }
      } catch (e: Exception) {
        Log.w("ForgeWear", "self dim not switched", e)
      }
    }
    AmbientDiag.note(this, if (want) "self-dim-on" else "self-dim-off", "${rel ?: why} ${AmbientDiag.state(this)}")
  }

  /**
   * Battery guard: the idle wait ([SelfDim.IDLE_RELEASE_MS]); the cloud watch check shortens it with the QA key,
   * which counts only on a test build of the watch's system (never on a member's watch).
   */
  private fun idleReleaseMs(): Long {
    val qa = try {
      prefs().getLong(SelfDim.QA_IDLE_KEY, 0L)
    } catch (e: Exception) {
      0L
    }
    return SelfDim.idleReleaseMs(qa, testOs = Build.TYPE != "user")
  }

  /**
   * A tap, crown turn, button or wrist raise: the dim wait and the idle wait start over. After an "idle"
   * let-go the screen is held again ([why] names the input in the diary's self-dim-on line).
   */
  private fun input(why: String) {
    inputAt = System.currentTimeMillis()
    if (released == "idle") refreshSelfDim(why)
  }

  /**
   * R-636: the screen's copy of the workout changed (phone or watch: a set ticked, a rest, a pause, a new set
   * line). Any field but the gym's colour counts ([SelfDim.workoutChanged]) and moves the idle wait's clock,
   * unless the sensor says the watch is off the wrist ([SelfDim.countsChange]). After an "idle" let-go, a change
   * while MettleUp is on screen holds the screen again ("self-dim-on change" in the diary).
   */
  private fun onSnapshot(snap: WatchState.Snapshot) {
    val old = lastSnap
    lastSnap = snap
    // R-873: "Not saved" goes once he logged that set on the phone; the set line knows when an exercise is new.
    logUi = LogFlow.named(LogFlow.movedOn(logUi, old, snap, System.currentTimeMillis()), snap)
    // R-689: a change made on the phone after he touched a number here reaches the watch's copy of the row. R-1274: a number that
    // they turned here stays, unless they typed another one on the phone.
    snap.entry?.let { logUi = LogFlow.fromPhone(logUi, it, LogMath.setKeyOf(snap.row), LogMath.typedOnPhone(snap.row, it)) }
    if (old == null || !SelfDim.workoutChanged(old, snap)) return
    val offWristMs = if (offWristAt > 0L) SystemClock.elapsedRealtime() - offWristAt else 0L
    if (!SelfDim.countsChange(hrStatus, hrAllowed, offWristMs, heartLeft = askHeartRate)) return
    changeAt = System.currentTimeMillis()
    if (released == "idle" && onScreen) refreshSelfDim(SelfDim.WHY_CHANGE)
  }

  /** R-1175: no heart number any more, on the screen and in what the next reading is compared with. */
  private fun forgetHeart() {
    heartNow = HeartHold()
    heartHold = heartNow
  }

  /**
   * The heart sensor's state. R-636: off the wrist (or no reading any more) clears the last number, so the dim
   * screen never shows an old one; "off-wrist" is written in the diary once per time off the wrist while the
   * screen is held. The diary gets only the word, never the heart rate.
   */
  private fun onHeartStatus(status: HeartRate.Status) {
    if (SelfDim.forgetsHeart(hrStatus, status)) forgetHeart()
    hrStatus = status
    // G5 round 6: the first "off the wrist" of a run of them starts the grace minute; anything else ends it.
    if (status != HeartRate.Status.OFF_WRIST) offWristAt = 0L else if (offWristAt == 0L) offWristAt = SystemClock.elapsedRealtime()
    if (status != HeartRate.Status.OFF_WRIST) {
      offWristNoted = false
    } else if (selfDimOn && !offWristNoted) {
      offWristNoted = true
      AmbientDiag.note(this, "self-dim-why", SelfDim.WHY_OFF_WRIST)
    }
  }

  /**
   * R-636, test builds of the watch's system ONLY ([SelfDim.testOs], the same guard as [SelfDim.QA_IDLE_KEY]):
   * the cloud watch check pushes a live workout update with `am start --es qaWorkout '<json>'`, as the phone's
   * DataLayer item would (the emulator has no paired phone). Ignored on a member's watch. Returns true if used.
   * R-1160 / R-1161: workoutStart, openOnWatch and ringThroughDnd as in the phone's item; "eOn" = a set with boxes and the
   * effort question; "qaDone" = Done is tapped 500 ms after the item; "delayMs" (0 to 10000) = the item comes that much
   * later, also when this screen is gone by then.
   * R-1164: "eEmpty" = the boxes of that set are empty; "qaDial" = the crown sets 60 kg and 8 reps 1 second after the item.
   * F378: "steps" = the count that the rest screen shows, as if steps were allowed (0 = allowed, no number yet); an item
   * without it takes the made-up count away.
   */
  private fun qaWorkout(intent: Intent): Boolean {
    if (!SelfDim.testOs(Build.TYPE)) return false
    val raw = intent.getStringExtra(QA_WORKOUT) ?: return false
    intent.removeExtra(QA_WORKOUT)
    return try {
      val j = org.json.JSONObject(raw)
      qaPushAt = SystemClock.uptimeMillis()
      val main = Handler(Looper.getMainLooper())
      val push: (Context) -> Unit = { ctx ->
        WatchState.onWorkout(
          ctx,
          j.optBoolean("active", true),
          j.optString("title", ""),
          j.optLong("seq", 0L),
          j.optString("text", ""),
          j.optString("done", ""),
          NextSet(j.optString("set", ""), j.optString("last", ""), j.optString("goal", "")),
          j.optString("accent", ""),
          j.optBoolean("saved", false),
          j.optBoolean("logFlow", false),
          if (j.optBoolean("eOn", false)) {
            val empty = j.optBoolean("eEmpty", false)
            SetEntry(
              wOn = true, rOn = true, w = if (empty) null else 60.0, r = if (empty) null else 8, unit = "kg", step = 2.5,
              warm = false, rpe = true, rest = 60, wNeed = empty,
            )
          } else {
            null
          },
          // R-730: the lock item, as the phone sends it (WearWire.lockedItem).
          locked = j.optBoolean("locked", false),
          workoutStart = j.optLong("workoutStart", 0L),
          openOnWatch = if (j.has("openOnWatch")) j.optBoolean("openOnWatch") else null,
          ringThroughDnd = if (j.has("ringThroughDnd")) j.optBoolean("ringThroughDnd") else null,
        )
        qaSteps = if (j.has("steps")) DaySteps(j.optLong("steps", 0L), System.currentTimeMillis()) else null
        AmbientDiag.note(ctx, "qa-workout", "seq ${j.optLong("seq", 0L)}")
        if (j.optBoolean("qaDone", false)) main.postDelayed({ sender.doneTapped() }, 500L)
        if (j.optBoolean("qaDial", false)) main.postDelayed({ qaDial() }, 1_000L)
      }
      val delay = j.optLong("delayMs", 0L).coerceIn(0L, 10_000L)
      val app = applicationContext
      if (delay > 0L) main.postDelayed({ push(app) }, delay) else push(this)
      true
    } catch (e: Exception) {
      Log.w("ForgeWear", "qa workout not read", e)
      false
    }
  }

  /** R-1164, only from [qaWorkout]: 60 kg and 8 reps with the crown, as he sets them in empty boxes; never on a dim screen. */
  private fun qaDial() {
    if (selfDim || ambient) {
      Log.i("ForgeWear", "qa-dial skipped: dim")
      return
    }
    logActions.onTapWeight()
    logActions.onCrown(24)
    logActions.onTapReps()
    logActions.onCrown(8)
    Log.i("ForgeWear", "qa-dial turned")
  }

  /** Dims the screen (the app's own dim state): lowest brightness, the dim screens. */
  private fun dimNow(why: String) {
    // R-1412: never under the watch's own box: its touches do not come here, and the member would be back on a dim screen.
    if (!selfDimOn || selfDim || ambient || boxOpen) return
    selfDim = true
    setBrightness(SelfDim.DIM_BRIGHTNESS)
    AmbientDiag.note(this, "self-dim-enter", why)
  }

  /** Bright again (a tap, the crown, a wrist raise), and the dim wait starts over. */
  private fun brighten(why: String) {
    input(why)
    if (!selfDim) return
    selfDim = false
    wokeAt = SystemClock.uptimeMillis()
    setBrightness(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
    AmbientDiag.note(this, "self-dim-exit", why)
  }

  private fun setBrightness(v: Float) {
    try {
      val lp = window.attributes
      lp.screenBrightness = v
      window.attributes = lp
    } catch (e: Exception) {
      Log.w("ForgeWear", "brightness not set", e)
    }
  }

  /** The wrist, while the app dims itself: down dims, a raise toward the eyes brightens. */
  private fun startWrist() {
    if (accel != null) return
    val sm = getSystemService(SENSOR_SERVICE) as? SensorManager ?: return
    val sensor = sm.getDefaultSensor(Sensor.TYPE_ACCELEROMETER) ?: return
    wrist.reset()
    val l = object : SensorEventListener {
      override fun onSensorChanged(e: SensorEvent) {
        if (e.values.size < 3) return
        when (wrist.feed(e.values[2], SystemClock.elapsedRealtime())) {
          // A raise is an input: bright again when dimmed; the idle wait starts over either way.
          SelfDim.Wrist.Move.RAISED -> if (selfDim) brighten("wrist-up") else input("wrist-up")
          SelfDim.Wrist.Move.LOWERED ->
            if (System.currentTimeMillis() - inputAt > SelfDim.QUIET_AFTER_INPUT_MS) dimNow("wrist-down")
          SelfDim.Wrist.Move.NONE -> Unit
        }
      }

      override fun onAccuracyChanged(s: Sensor?, accuracy: Int) = Unit
    }
    try {
      if (sm.registerListener(l, sensor, SelfDim.SENSOR_PERIOD_US)) accel = l
    } catch (e: Exception) {
      Log.w("ForgeWear", "wrist sensor not started", e)
    }
  }

  private fun stopWrist() {
    val l = accel ?: return
    accel = null
    try {
      (getSystemService(SENSOR_SERVICE) as SensorManager).unregisterListener(l)
    } catch (e: Exception) {
      Log.w("ForgeWear", "wrist sensor not stopped", e)
    }
  }

  /** Always-on display switched while MettleUp is up: the watch's dim state or the app's own takes over at once. */
  private fun watchAodSetting(on: Boolean) {
    try {
      if (on && aodObserver == null) {
        val o = object : ContentObserver(Handler(Looper.getMainLooper())) {
          override fun onChange(selfChange: Boolean) {
            refreshSelfDim("setting")
          }
        }
        contentResolver.registerContentObserver(Settings.Global.getUriFor("ambient_enabled"), false, o)
        contentResolver.registerContentObserver(Settings.Secure.getUriFor("doze_always_on"), false, o)
        aodObserver = o
      } else if (!on) {
        aodObserver?.let { contentResolver.unregisterContentObserver(it) }
        aodObserver = null
      }
    } catch (e: Exception) {
      Log.w("ForgeWear", "always-on setting not watched", e)
    }
  }

  override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
    // R-442: the first touch on the app's own dim screen only makes it bright (never a button press).
    if (selfDim || swallowTouch) {
      when (ev.actionMasked) {
        MotionEvent.ACTION_DOWN -> {
          swallowTouch = true
          brighten("touch")
        }
        MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> swallowTouch = false
      }
      return true
    }
    // Battery guard: a touch also holds a let-go ("idle") screen again.
    if ((selfDimOn || released != null) && ev.actionMasked == MotionEvent.ACTION_DOWN) input("touch")
    // F378: the question about steps has just come or gone: this touch was meant for the screen before, so it is
    // eaten to its end.
    if (ev.actionMasked == MotionEvent.ACTION_DOWN && ev.eventTime < dropTouchUntil) {
      swallowTouch = true
      return true
    }
    return super.dispatchTouchEvent(ev)
  }

  override fun dispatchGenericMotionEvent(ev: MotionEvent): Boolean {
    // R-442: a crown turn on the dim screen makes it bright (and changes nothing); otherwise it restarts the wait.
    if (selfDim) {
      brighten("crown")
      return true
    }
    if (selfDimOn || released != null) input("crown")
    return super.dispatchGenericMotionEvent(ev)
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (selfDim || selfDimOn || released != null) brighten("key")
    return super.dispatchKeyEvent(event)
  }

  override fun onDestroy() {
    AmbientDiag.note(this, "destroy", if (isChangingConfigurations) "rebuild" else "")
    super.onDestroy()
  }

  private fun prefs() = getSharedPreferences("forgeai_watch_ui", MODE_PRIVATE)

  /**
   * R-207: whether a first-launch screen was answered (Allow or Not now). The old app asked both at
   * once on first open (pref "asked"): those watches count as asked for both.
   */
  private fun asked(key: String): Boolean = prefs().getBoolean(key, false) || prefs().getBoolean(WatchAsks.KEY_ASKED_OLD, false)

  private fun answered(key: String) {
    WatchAsks.answered(prefs(), key)
    refreshAsks()
  }

  /** Which first-launch screens still show: never for a permission already on. */
  private fun refreshAsks() {
    askHeartRate = !hasHeartPermission() && !asked(KEY_ASKED_HR)
    val notif = needNotifAsk()
    askAlerts = notif || needExactAsk()
    alertsAlarmOnly = !notif && askAlerts
    askStep = WatchAsks.stepNow(prefs(), listOf(askHeartRate, notif, needExactAsk()).count { it })
    if (askHeartRate || askAlerts) asksHere = true
    refreshOffers()
  }

  private fun needNotifAsk(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !notificationsOn() && !asked(KEY_ASKED_NOTIF)

  /**
   * 0.61.0 review: "Alarms & reminders" is off on new Wear OS 5+ installs, and without it the end-of-rest
   * buzz can come late with the screen off. The "Rest alerts" screen asks for it too, once, under its own
   * key (the old "asked" pref does not cover it, so watches updated from 0.60 are asked once as well).
   */
  private fun needExactAsk(): Boolean = !exactAllowed && !prefs().getBoolean(KEY_ASKED_EXACT, false)

  private fun skipAlerts() {
    WatchAsks.answered(prefs(), KEY_ASKED_NOTIF, KEY_ASKED_EXACT)
    refreshAsks()
    Bridging.sync(this) // R-1171: refused, so the phone's countdown is copied from now on
  }

  /** R-1274: what the calm page may offer: off, its first question is answered (or Android never had one), and it does not rest. */
  private fun refreshOffers() {
    val now = mutableSetOf<WatchAsks.Offer>()
    if (!notificationsOn() && !needNotifAsk()) now += WatchAsks.Offer.ALERTS
    if (hasHeartPermission()) {
      WatchAsks.forgetRest(prefs(), WatchAsks.Offer.HEART_RATE)
    } else if (asked(KEY_ASKED_HR) && packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_HEART_RATE)) {
      now += WatchAsks.Offer.HEART_RATE
    }
    if (!exactAllowed && !needExactAsk()) now += WatchAsks.Offer.ALARMS
    if (hasStepsPermission()) {
      WatchAsks.forgetRest(prefs(), WatchAsks.Offer.STEPS)
    } else if (stepsAsked() && stepsCan != false) {
      now += WatchAsks.Offer.STEPS // its question only ever came on a watch that can count, so its place is kept from the first drawing
    }
    if (offered?.let { it !in now } == true) offered = null // it is on now
    off = now.filterNot { WatchAsks.offerRests(prefs(), it, System.currentTimeMillis()) }.toSet()
    restOffer = WatchAsks.restOffer(
      heartLeft = askHeartRate,
      heartSensor = packageManager.hasSystemFeature(PackageManager.FEATURE_SENSOR_HEART_RATE),
      stepsLeft = !hasStepsPermission() && !stepsAsked(),
      stepsCan = stepsCan,
    )
  }

  /** R-1412: a tap on "Turn on" in a rest: the watch's own box, with no page of ours before it. */
  private fun allowInRest(what: WatchAsks.Offer) {
    when (what) {
      WatchAsks.Offer.HEART_RATE -> requestAll(heartPermissions(), inRest = true)
      WatchAsks.Offer.STEPS -> allowSteps(inRest = true)
      WatchAsks.Offer.ALERTS, WatchAsks.Offer.ALARMS -> Unit // never offered in a rest
    }
  }

  private fun openOffer(what: WatchAsks.Offer) {
    offerSettings = WatchAsks.needsSettings(prefs(), what)
    offered = what
  }

  /** "Not now" on that page, or "no" in the watch's own box: back to the calm page, with the next thing or none. Heart rate and steps rest from now on. */
  private fun skipOffer() {
    val what = offered ?: return
    WatchAsks.startRest(prefs(), what, System.currentTimeMillis())
    later = WatchAsks.putOff(later, what)
    offered = null
    refreshOffers()
  }

  private fun allowOffer() {
    val what = offered ?: return
    when {
      offerSettings -> openOfferSettings(what)
      what == WatchAsks.Offer.HEART_RATE -> requestAll(heartPermissions())
      what == WatchAsks.Offer.STEPS -> allowSteps()
      what == WatchAsks.Offer.ALERTS && askNotifications() -> Unit
      else -> openOfferSettings(what)
    }
  }

  /**
   * The watch's own box answered ([WatchAsks.boxSaidNo]). With no "Not now" the page closes; when Android shows no box any more, the
   * button stays, and its next tap shows the page with "Open settings" ([openOffer]).
   */
  private fun offerAnswered(on: Boolean) {
    val what = offered ?: return
    if (WatchAsks.boxSaidNo(prefs(), what, on, SystemClock.elapsedRealtime() - boxAt)) skipOffer() else offered = null
  }

  /** The switch of [what] in the watch's settings, else MettleUp's own page there. Nothing is saved: the watch itself says what is on. */
  private fun openOfferSettings(what: WatchAsks.Offer) {
    val app = Uri.parse("package:$packageName")
    val page = when (what) {
      WatchAsks.Offer.ALERTS -> Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
      WatchAsks.Offer.ALARMS -> Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, app)
      else -> null
    }
    for (i in listOfNotNull(page, Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app))) {
      try {
        startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        return
      } catch (e: Exception) {
        Log.w("ForgeWear", "settings for $what did not open", e)
      }
    }
    // No such page on this watch: never a button that does nothing. It was no "Not now", so nothing rests.
    later = WatchAsks.putOff(later, what)
    offered = null
  }

  /**
   * Opens this app's "Alarms & reminders" switch (the rest's buzz on the second). R-1171, here and in the two below:
   * answered when he is back from the settings ([WatchAsks.sent]), or at once when they do not open.
   */
  private fun allowExactAlarms() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) {
      answered(KEY_ASKED_EXACT)
      return
    }
    try {
      startActivity(
        Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:$packageName"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      WatchAsks.sent(prefs(), KEY_ASKED_EXACT)
    } catch (e: Exception) {
      Log.w("ForgeWear", "alarm settings did not open", e)
      try {
        startActivity(
          Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
        )
        WatchAsks.sent(prefs(), KEY_ASKED_EXACT)
      } catch (e2: Exception) {
        Log.w("ForgeWear", "app settings did not open", e2)
        answered(KEY_ASKED_EXACT)
      }
    }
  }

  /** One check of the phone link; "not connected" only after two empty answers in a row. */
  private fun checkPhone() {
    try {
      Wearable.getNodeClient(this).connectedNodes
        .addOnSuccessListener { nodes ->
          emptyChecks = PhoneApp.emptyInARow(emptyChecks, nodes.isNotEmpty())
          phoneConnected = PhoneApp.connected(phoneConnected, emptyChecks)
          if (nodes.isNotEmpty()) checkPhoneApp()
        }
        .addOnFailureListener { e -> Log.w("ForgeWear", "phone check failed", e) }
    } catch (e: Exception) {
      Log.w("ForgeWear", "phone check failed", e)
    }
  }

  /**
   * R-269: does the connected phone have MettleUp? Its app declares the capability
   * [PhoneApp.CAPABILITY]; a phone that already sent a workout counts as having it (older phone apps
   * declare nothing). R-1161: but not when a check saw the capability after the phone's last new item: then the app was
   * removed. Two empty answers in a row are needed. A failed lookup changes nothing.
   */
  private fun checkPhoneApp() {
    try {
      Wearable.getCapabilityClient(this).getCapability(PhoneApp.CAPABILITY, CapabilityClient.FILTER_REACHABLE)
        .addOnSuccessListener { info ->
          val has = info.nodes.isNotEmpty()
          if (has) {
            WatchState.markPhoneAppSeen(this)
            WatchState.markPhoneAppDeclared(this)
          }
          emptyAppChecks = PhoneApp.emptyInARow(emptyAppChecks, has)
          val missing = PhoneApp.missingAfter(
            emptyAppChecks,
            seenBefore = WatchState.phoneAppSeen(this),
            declared = WatchState.phoneAppDeclared(this),
          )
          if (!missing) phoneAppRequest = PhoneApp.Request.IDLE
          phoneAppMissing = missing
        }
        .addOnFailureListener { e -> Log.w("ForgeWear", "phone app check failed", e) }
    } catch (e: Exception) {
      Log.w("ForgeWear", "phone app check failed", e)
    }
  }

  /**
   * R-269: "Open on phone" on "Get MettleUp on your phone": the phone's Play Store opens on MettleUp
   * (the watch app has the phone app's package name). The mirror of the phone's installOnWatch.
   */
  private fun openPlayStoreOnPhone() {
    val intent = Intent(Intent.ACTION_VIEW)
      .addCategory(Intent.CATEGORY_BROWSABLE)
      .setData(Uri.parse(PhoneApp.playStoreUri(packageName)))
    try {
      val f = RemoteActivityHelper(this).startRemoteActivity(intent)
      f.addListener({
        phoneAppRequest = try {
          f.get()
          Log.i("ForgeWear", "phone Play Store opened on MettleUp")
          PhoneApp.Request.SENT
        } catch (e: Exception) {
          Log.w("ForgeWear", "phone did not open its Play Store", e)
          PhoneApp.Request.FAILED
        }
      }, mainExecutor)
    } catch (e: Exception) {
      Log.w("ForgeWear", "phone Play Store request not sent", e)
      phoneAppRequest = PhoneApp.Request.FAILED
    }
  }

  /** Wear OS 6 (Android 16) names the heart-rate permission health.READ_HEART_RATE. */
  private fun heartPermissions(): List<String> {
    val list = mutableListOf(Manifest.permission.BODY_SENSORS)
    if (Build.VERSION.SDK_INT >= 36) list.add(READ_HEART_RATE)
    return list
  }

  private fun hasHeartPermission(): Boolean =
    heartPermissions().any { checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED }

  /**
   * R-1171: may the watch's own Allow box open now? One box at a time (two quick taps), and none over a workout: true is
   * noted in [boxOpen] BEFORE the saved workout is read, and [WatchState.onWorkout] saves before it reads [boxOpen], so
   * for a workout that comes in this moment one of the two always sees the other.
   * R-1412, [inRest]: they tapped "Turn on" in a rest themselves, so the open workout is no reason to say no.
   */
  private fun mayOpenBox(inRest: Boolean = false): Boolean {
    if (boxOpen) return false
    boxOpen = true
    if (inRest || !WatchState.workoutOpen(this)) {
      boxAt = SystemClock.elapsedRealtime()
      return true
    }
    boxOpen = false
    return false
  }

  /**
   * The watch's own box is gone: with an answer, or MettleUp is in front again; whichever comes first. R-1412: the box can
   * stand over a rest or a set now, so the second tap of a double tap on its answer must not hit Done or the line that
   * ends the rest, and the screen under it is bright.
   */
  private fun boxGone() {
    if (!boxOpen) return
    boxOpen = false
    dropTouches()
    brighten("box")
  }

  private fun requestAll(perms: List<String>, inRest: Boolean = false) {
    if (!mayOpenBox(inRest)) return
    try {
      ask.launch(perms.toTypedArray())
    } catch (e: Exception) {
      boxOpen = false
      Log.w("ForgeWear", "permission request failed", e)
      answered(KEY_ASKED_HR)
      if (offered != null) {
        prefs().edit().putBoolean("hrBlocked", true).apply()
        offered = null
      }
    }
  }

  // ---- F378 (R-1173): the steps of the day ----

  private fun hasStepsPermission(): Boolean =
    checkSelfPermission(Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED

  /** Was the question about steps answered? Its own key only: the old "asked" was given before steps existed. */
  private fun stepsAsked(): Boolean = prefs().getBoolean(KEY_ASKED_STEPS, false)

  /** "Not now", any answer to the system question, or a permission that is already on: never asked again. */
  private fun stepsAnswered() {
    if (!stepsAsked()) prefs().edit().putBoolean(KEY_ASKED_STEPS, true).apply()
    askSteps = false
    refreshOffers()
  }

  /** A question comes or goes: no touch that begins in the next moment counts ([dispatchTouchEvent]). */
  private fun dropTouches() {
    dropTouchUntil = SystemClock.uptimeMillis() + STEPS_NO_TOUCH_MS
  }

  /** "Allow": the watch's own question; its answer comes back in [askStepsPermission]. */
  private fun allowSteps(inRest: Boolean = false) {
    if (!mayOpenBox(inRest)) return
    try {
      askStepsPermission.launch(arrayOf(Manifest.permission.ACTIVITY_RECOGNITION))
    } catch (e: Exception) {
      boxOpen = false
      Log.w("ForgeWear", "activity permission request failed", e)
      stepsAnswered()
      if (offered != null) {
        prefs().edit().putBoolean("stepsBlocked", true).apply()
        offered = null
      }
    }
  }

  /** Health Services says that the permission was taken away while this screen is up. */
  private fun onStepsLost() {
    stepsAllowed = false
    daySteps = null
    refreshOffers()
  }

  /** The phone (its link, WearSync.openWatch) or [WorkoutStarted] opened this app: the workout can come a moment later. */
  private fun noteLinkStart(intent: Intent?) {
    if (intent?.data?.scheme != LINK_SCHEME) return
    linkAt = SystemClock.elapsedRealtime()
    askSteps = false
    askNow = false
  }

  private fun allowHeartRate() {
    if (!prefs().getBoolean("hrBlocked", false)) {
      requestAll(heartPermissions())
      return
    }
    try {
      startActivity(
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      WatchAsks.sent(prefs(), KEY_ASKED_HR)
    } catch (e: Exception) {
      Log.w("ForgeWear", "app settings did not open", e)
      requestAll(heartPermissions())
    }
  }

  private fun notificationsOn(): Boolean = try {
    (getSystemService(NOTIFICATION_SERVICE) as NotificationManager).areNotificationsEnabled()
  } catch (e: Exception) {
    Log.w("ForgeWear", "notification state unknown", e)
    true
  }

  /** The first-launch screens, the alarm state, and Wear OS bridging (kept up to date after an app update). */
  private fun afterNotificationChange() {
    exactAllowed = exactAlarmsOn()
    refreshAsks()
    Bridging.sync(this)
  }

  /**
   * R-167: "Alarms & reminders" (SCHEDULE_EXACT_ALARM; off by default on Wear OS 5+ installs). Asked on
   * the "Rest alerts" screen ([needExactAsk]); without it the screen itself buzzes on time while it is up
   * (the wake-lock wait above).
   */
  private var exactAllowed by mutableStateOf(true)

  private fun exactAlarmsOn(): Boolean = try {
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      (getSystemService(ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
  } catch (e: Exception) {
    Log.w("ForgeWear", "exact alarm state unknown", e)
    true
  }

  /** Opens the watch's own box for notifications. false = it did not open; true also when no box may open now ([mayOpenBox]). */
  private fun askNotifications(): Boolean {
    if (!mayOpenBox()) return true
    try {
      askNotif.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
      return true
    } catch (e: Exception) {
      boxOpen = false
      Log.w("ForgeWear", "notification request failed", e)
      return false
    }
  }

  private fun allowNotifications() {
    if (!needNotifAsk()) {
      allowExactAlarms()
      return
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !prefs().getBoolean("notifBlocked", false) && askNotifications()) return
    try {
      startActivity(
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, packageName)
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
      )
      WatchAsks.sent(prefs(), KEY_ASKED_NOTIF)
    } catch (e: Exception) {
      Log.w("ForgeWear", "notification settings did not open", e)
      answered(KEY_ASKED_NOTIF)
      Bridging.sync(this)
    }
  }

  companion object {
    private const val READ_HEART_RATE = "android.permission.health.READ_HEART_RATE"
    private const val KEY_ASKED_HR = "askedHr"
    private const val KEY_ASKED_NOTIF = WatchAsks.KEY_ASKED_NOTIF
    private const val KEY_ASKED_EXACT = "askedExact"

    /** F378: the question about steps was answered (or steps were allowed already). */
    private const val KEY_ASKED_STEPS = "askedSteps"

    /** F378, R-1171: how long no new touch counts after a question comes or goes. */
    private const val STEPS_NO_TOUCH_MS = 500L

    /** R-1412: how long the watch's own box may stand open in a workout before MettleUp lets the screen go. */
    private const val BOX_HOLD_MS = 120_000L

    /** The scheme of the link the phone opens this app with (AndroidManifest.xml, WearSync.WATCH_OPEN_URI). */
    internal const val LINK_SCHEME = "mettleup-watch"

    /** R-1171: the watch's own Allow box is open over this screen ([mayOpenBox] opens it, [closeBox] closes it). */
    @Volatile
    internal var boxOpen = false

    /**
     * R-1171: a workout began while the box is open: MettleUp comes to the front, which closes the box
     * (launchMode singleTask). WorkoutStarted.open does nothing here, because MettleUp counts as visible under the box,
     * and the phone's link does not come with "Open MettleUp on my watch" off. The link's address makes the questions
     * wait 15 seconds, as after the phone's own link ([noteLinkStart]).
     */
    fun closeBox(ctx: Context) {
      if (!boxOpen) return
      try {
        ctx.startActivity(
          Intent(ctx, MainActivity::class.java)
            .setData(Uri.parse("$LINK_SCHEME://workout"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        )
      } catch (e: Exception) {
        Log.w("ForgeWear", "the Allow box did not close", e)
      }
    }

    /** R-455: the dial tip's counters ([LogMath.tipOn]). */
    private const val KEY_DIAL_USES = "dialUses"
    private const val KEY_TIP_SHOWN = "dialTipShown"
    private const val PHONE_CHECK_MS = 15_000L
    private const val PHONE_RECHECK_MS = 3_000L

    /** R-636: the test-only live workout push's extra (read on a test build of the watch's system only). */
    private const val QA_WORKOUT = "qaWorkout"

    /** R-636: an onResume this soon after a [QA_WORKOUT] push belongs to it (not a watch input). */
    private const val QA_PUSH_RESUME_MS = 2_000L

    /** The screen is up (between onStart and onStop): [WorkoutStarted] then posts no card. */
    @Volatile
    var visible = false
      private set

    /** R-1171: MettleUp holds the screen itself now ([selfDimOn]), so it buzzes at a rest's end ([Bridging.tagsFor]). */
    @Volatile
    var holding = false
      private set

    /** R-353: the dim screen was entered at least once since the app started (always-on is on). */
    private var ambientWorked = false

    /** R-353: the last stop was the screen going off instead of dimming ([AmbientDiag.Heal.blackout]). */
    private var blackoutSeen = false

    /** R-353: rebuilds since the dim screen last worked (capped by [AmbientDiag.Heal.MAX_TRIES]). */
    private var rebuilds = 0

    /** R-437: [AmbientDiag.workoutCount] when [rebuilds] was last kept (a new workout starts it over). */
    private var rebuildsWorkout = 0

    /** R-353: the logging flow's state, carried across one rebuild. */
    private var keptLogUi: LogUi? = null

    /**
     * R-442: [AmbientDiag.workoutCount] of the workout that had a black screen while the Always-on setting could
     * not be read (-1 = none): the app dims itself for the rest of that workout.
     */
    private var blackedWorkout = -1
  }
}
