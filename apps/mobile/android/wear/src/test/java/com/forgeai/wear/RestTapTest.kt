package com.forgeai.wear

import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.Window
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.runtime.BroadcastFrameClock
import androidx.compose.runtime.Recomposer
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.android.asCoroutineDispatcher
import kotlinx.coroutines.launch
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.util.concurrent.TimeUnit

/**
 * F378 (23 Dec 2026, R-1173): Skip is gone from the rest screen; a tap on the orange line ends the rest. Real touches on
 * the real [WatchScreen], on a 456 x 456 px round watch (so a point here is a point of the design): the line ends the
 * rest one time, and no other part of the screen ends it, not the dim screen and not in the line's first second.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w228dp-h228dp-round-watch-xhdpi")
class RestTapTest {
  private val start = 1_761_650_000_000L
  private val entry = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)

  private val resting = WatchState.Snapshot(
    rest = WatchState.Rest(startedAt = start - 5_000L, endsAt = start + 115_000L, next = ""),
    workoutActive = true,
    title = "Bench Press",
    next = NextSet("Set 3 of 4", "20 kg × 15", "20 kg × 16"),
    logFlow = true,
    entry = entry,
    row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-3\"}",
  )

  // What the screen is drawn with.
  private var snap by mutableStateOf(resting)
  private var ui by mutableStateOf(LogUi())
  private var now by mutableStateOf(start)

  /** The real clock, when it is ahead of the time that the screen was drawn with (null = the same). */
  private var wall by mutableStateOf<Long?>(null)
  private var dim by mutableStateOf(false)
  private var heartOn by mutableStateOf(true)
  private var stepsOn by mutableStateOf(true)

  /** R-1412: what the rest screen offers, and what taps opened. */
  private var offer by mutableStateOf<WatchAsks.Offer?>(null)
  private val opened = mutableListOf<WatchAsks.Offer>()

  // What the taps did.
  private var ended = 0
  private var minus = 0
  private var plus = 0
  private var effortSkipped = 0
  private var efforts = 0
  private var others = 0

  /** What an effort number does (a test can let the rest screen come). */
  private var onEffort: () -> Unit = {}

  private lateinit var controller: ActivityController<ComponentActivity>
  private lateinit var content: ViewGroup
  private var root: RootForTest? = null

  // This test draws its own frames ([pass]). Compose's own loop is one for all tests, and Robolectric empties the main
  // queue after each test: when a frame waits there, that loop never wakes up again, and from the second test on the
  // screen stays as it was first drawn (wear-build 51400780378: 9 of 10 tests red for that reason).
  private val main = Handler(Looper.getMainLooper()).asCoroutineDispatcher().immediate
  private val frames = BroadcastFrameClock()
  private lateinit var recomposer: Recomposer
  private lateinit var drawing: Job

  @Before
  fun open() {
    TextFit.shown.clear()
    controller = Robolectric.buildActivity(ComponentActivity::class.java).create()
    val activity = controller.get()
    activity.requestWindowFeature(Window.FEATURE_NO_TITLE)
    activity.window.setDecorFitsSystemWindows(false)
    recomposer = Recomposer(main + frames)
    drawing = CoroutineScope(main + frames).launch { recomposer.runRecomposeAndApplyChanges() }
    activity.setContent(parent = recomposer) {
      root = LocalView.current as RootForTest
      WatchScreen(
        snap,
        132.0,
        HeartRate.Status.READING,
        hrAllowed = heartOn,
        ambient = dim,
        now = now,
        log = ui,
        actions = LogActions(
          onTapWeight = { others += 1 },
          onTapReps = { others += 1 },
          onDone = { others += 1 },
          onRpe = {
            efforts += 1
            onEffort()
          },
          onSkipEffort = { effortSkipped += 1 },
          onMinus15 = { minus += 1 },
          onPlus15 = { plus += 1 },
          onSkipRest = { ended += 1 },
          onOk = { others += 1 },
        ),
        steps = if (stepsOn) 6420L else null,
        stepsCan = stepsOn,
        wallClock = { wall ?: now },
        restOffer = offer,
        onRestOffer = { opened += it },
      )
    }
    controller.start().postCreate(null).resume().visible()
    pass(50L)
    content = activity.findViewById(android.R.id.content)
    // The points below are px of the design only on a screen of 456 px, with room for the numbers (they end at 370).
    assertEquals("the width of the screen", 456, content.width)
    assertTrue("the height of the screen: ${content.height}", content.height >= 380)
  }

  @After
  fun close() {
    controller.pause().stop().destroy()
    recomposer.cancel()
    drawing.cancel()
    shadowOf(Looper.getMainLooper()).idle()
  }

  /** What the test changed is drawn, [ms] go by, and what came in that time is drawn too. */
  private fun pass(ms: Long) {
    frame()
    shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
    frame()
  }

  private fun frame() {
    Snapshot.sendApplyNotifications()
    shadowOf(Looper.getMainLooper()).idle()
    frames.sendFrame(SystemClock.uptimeMillis() * 1_000_000L)
    // The layout after it: one frame of the screen.
    shadowOf(Looper.getMainLooper()).idleFor(20L, TimeUnit.MILLISECONDS)
  }

  private fun send(action: Int, down: Long, x: Float, y: Float) {
    val e = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0)
    e.source = InputDevice.SOURCE_TOUCHSCREEN
    content.dispatchTouchEvent(e)
    e.recycle()
  }

  /** One finger down and up at ([x], [y]). */
  private fun tap(x: Float, y: Float) {
    val down = SystemClock.uptimeMillis()
    send(MotionEvent.ACTION_DOWN, down, x, y)
    pass(40L)
    send(MotionEvent.ACTION_UP, down, x, y)
    pass(400L)
  }

  /** The screen is drawn with a new time (the app does so once a second). */
  private fun at(time: Long) {
    now = time
    pass(50L)
  }

  /** The tap area of the orange line, or null when it is not on the screen. */
  private fun area(): SemanticsNode? {
    pass(50L)
    return root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)
      .firstOrNull { it.config.getOrNull(SemanticsProperties.TestTag) == "endRest" }
  }

  private val onTheLine = listOf(228f to 270f, 72f to 250f, 384f to 300f)

  /** Heart rate, steps, clock, countdown (its digits, just above the line's area), between the numbers. */
  private val besideTheLine = listOf(152f to 330f, 300f to 330f, 228f to 60f, 228f to 170f, 228f to 230f, 228f to 310f)

  /** Red when the area is missing, too small, or its tap is not wired to the end of the rest. */
  @Test
  fun aTapOnTheLineEndsTheRestOneTime() {
    at(start + 1_100L)
    for ((i, p) in onTheLine.withIndex()) {
      tap(p.first, p.second)
      assertEquals("taps that ended the rest, after $p", i + 1, ended)
    }
    assertEquals("other buttons", 0, minus + plus + others)
    assertEquals(
      listOf("Next: 20 kg × 16. End the rest and open the next set"),
      area()!!.config.getOrNull(SemanticsProperties.ContentDescription),
    )
  }

  /** Every word that the screen gives a screen reader about the next set or the end of the rest. */
  private fun saidAboutTheLine(): List<String> {
    pass(50L)
    return root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false).flatMap { node ->
      node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        node.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
    }.filter { "Next: " in it || "End " in it }
  }

  /**
   * R-1173: the tap area covers the whole line, so on a large watch a screen reader never got to the line itself (cloud
   * watch, 24 Dec 2026). Red when the area does not say the next set, or when the line is said a second time.
   */
  @Test
  fun aScreenReaderHearsTheNextSetOneTime() {
    at(start + 300L)
    assertEquals("the first second: the line alone", listOf("Next: 20 kg × 16 ›"), saidAboutTheLine())
    at(start + 1_100L)
    assertEquals(listOf("Next: 20 kg × 16. End the rest and open the next set"), saidAboutTheLine())
    // No tap area on the dim screen: the line speaks for itself again.
    dim = true
    assertEquals("dim", listOf("Next: 20 kg × 16"), saidAboutTheLine())
    dim = false
    snap = resting.copy(title = "", text = "All sets done · Finish", next = NextSet.NONE, entry = null, row = "")
    assertEquals("no set is left", listOf("End the rest and open the next set"), saidAboutTheLine())
  }

  /** Red when the area grows over its neighbours (Compose makes it 48 dp high by itself) or a number ends the rest. */
  @Test
  fun aTapBesideTheLineEndsNothing() {
    at(start + 1_100L)
    for (p in besideTheLine) {
      tap(p.first, p.second)
      assertEquals("a tap at $p ended the rest", 0, ended)
    }
    assertEquals("other buttons", 0, minus + plus + others)
    // Still works: -15 and +15, also at the edge nearest to the line.
    tap(96f, 230f)
    assertEquals("-15", 1, minus)
    tap(360f, 230f)
    assertEquals("+15", 1, plus)
    assertEquals("a tap on -15 or +15 ended the rest", 0, ended)
    // With no numbers on the screen their space is empty: no part of it ends the rest.
    heartOn = false
    stepsOn = false
    pass(50L)
    for (p in besideTheLine) tap(p.first, p.second)
    assertEquals("a tap in the empty space ended the rest", 0, ended)
    assertNotNull("the line still takes a tap", area())
  }

  /** Red when any part of the dim screen takes a tap. */
  @Test
  fun theDimScreenTakesNoTap() {
    at(start + 1_100L)
    dim = true
    pass(50L)
    assertNull(area())
    for (p in onTheLine + besideTheLine + listOf(96f to 230f, 360f to 230f)) tap(p.first, p.second)
    assertEquals(0, ended + minus + plus + others)
    // Bright again in the same rest: the line showed long ago, so it works at once.
    dim = false
    pass(50L)
    tap(228f, 270f)
    assertEquals(1, ended)
  }

  /** Red when the line takes a tap in its first second. */
  @Test
  fun theFirstSecondOfTheLineEndsNothing() {
    at(start + 300L)
    assertNull(area())
    tap(228f, 270f)
    assertEquals("300 ms after the line first showed", 0, ended)
    at(start + 1_100L)
    tap(228f, 270f)
    assertEquals("1,100 ms after", 1, ended)
  }

  /** Red when the second of two taps on an effort number ends the rest that came between them. */
  @Test
  fun aSecondTapOnAnEffortNumberLetsTheRestGoOn() {
    snap = resting.copy(rest = null)
    ui = LogUi(phase = LogPhase.EFFORT, phaseAt = start - 200L)
    pass(50L)
    onEffort = {
      snap = resting.copy(rest = WatchState.Rest(startedAt = start - 200L, endsAt = start + 119_800L, next = ""))
      ui = LogUi()
    }
    // The middle one of the five buttons in the second row (R-1170), from the app's own numbers.
    val (left, row, width) = LogLayout.effortPill(6)
    val x = left + width / 2f
    val y = LogLayout.effortGridTop(1f) + row * 70f + 32f
    assertTrue("the finger is also on the orange line ($x, $y)", y in 240f..300f && x in 72f..384f)
    tap(x, y)
    assertEquals("the effort number", 1, efforts)
    tap(x, y)
    at(start + 200L)
    tap(x, y)
    assertEquals(0, ended)
    at(start + 1_100L)
    tap(x, y)
    assertEquals("the same place, later: the line", 1, ended)
    assertEquals(1, efforts)
  }

  /** Red when the wait counts from an old time of the first draw, or a new rest does not wait again. */
  @Test
  fun aRestStartedOnThePhoneWaitsItsWholeSecond() {
    // The screen was last drawn 900 ms before this rest started, and the first draw of the rest still has that time.
    snap = resting.copy(rest = WatchState.Rest(startedAt = start + 900L, endsAt = start + 120_900L, next = ""))
    pass(50L)
    at(start + 1_000L)
    tap(228f, 270f)
    assertEquals("100 ms after the rest started", 0, ended)
    at(start + 2_000L)
    tap(228f, 270f)
    assertEquals(1, ended)
  }

  /** Red when the line's first second is measured with the time on the screen, not with the real clock. */
  @Test
  fun aRestThatComesLateFromThePhoneWaitsItsWholeSecond() {
    snap = resting.copy(rest = null)
    pass(50L)
    // The rest began 2 seconds before it reaches the watch, and its first draw still has a time 1.3 seconds old.
    wall = start + 1_300L
    snap = resting.copy(rest = WatchState.Rest(startedAt = start - 700L, endsAt = start + 119_300L, next = ""))
    pass(50L)
    tap(228f, 270f)
    assertEquals("at the first draw", 0, ended)
    wall = null
    at(start + 1_500L)
    tap(228f, 270f)
    assertEquals("200 ms after the line first showed", 0, ended)
    at(start + 2_400L)
    tap(228f, 270f)
    assertEquals("1,100 ms after", 1, ended)
  }

  /** Red when there is something to tap while no line shows, or when a rest the phone left unnamed cannot be ended. */
  @Test
  fun noTapAreaWhileTheLineIsNotThere() {
    ui = LogUi(phase = LogPhase.SENDING, phaseAt = start, sentKey = "set-3", sentAt = start)
    at(start + 2_000L)
    assertNull(area())
    for (p in onTheLine) tap(p.first, p.second)
    assertEquals(0, ended)
    // After 3 seconds the line says "End rest"; it waits its own second.
    at(start + 3_000L)
    tap(228f, 270f)
    assertEquals(0, ended)
    // Read after a touch: nothing draws this window by itself, and a touch lays the changed words out first
    // (ci 51413571718: read before it, these were still the words of the first draw).
    assertEquals("${WatchCopy.END_REST} ›", TextFit.shown["next"])
    at(start + 4_100L)
    tap(228f, 270f)
    assertEquals(1, ended)
  }

  /** Red when the rest after the last set has nothing that ends it. */
  @Test
  fun endRestAfterTheLastSet() {
    snap = resting.copy(title = "", text = "All sets done · Finish", next = NextSet.NONE, entry = null, row = "")
    pass(50L)
    at(start + 1_100L)
    tap(228f, 290f)
    assertEquals(1, ended)
    // Read after a touch, as in [noTapAreaWhileTheLineIsNotThere].
    assertEquals("All sets done", TextFit.shown["restExercise"])
    assertEquals("Tap Finish on your phone", TextFit.shown["status"])
    assertEquals("${WatchCopy.END_REST} ›", TextFit.shown["next"])
  }

  // ---- R-1412 (F655): "Turn on" at the place of the number that was never answered

  /** The button "Turn on", or null when it is not on the screen. */
  private fun offerButton(): SemanticsNode? {
    pass(50L)
    return root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)
      .firstOrNull { it.config.getOrNull(SemanticsProperties.TestTag) == "restOffer" }
  }

  /** Everything that the screen gives a screen reader about something to turn on (merged: as a screen reader gets it). */
  private fun saidAboutTheOffer(): List<String> {
    pass(50L)
    return root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = true).flatMap { node ->
      node.config.getOrNull(SemanticsProperties.ContentDescription).orEmpty() +
        node.config.getOrNull(SemanticsProperties.Text).orEmpty().map { it.text }
    }.filter { "urn on" in it || it == "steps" || it == "heart rate" }
  }

  /** The watch never got an answer about steps: heart rate left, the button right. Red when a tap is lost or ends the rest. */
  @Test
  fun aTapOnTheOfferOpensItsBox() {
    stepsOn = false
    offer = WatchAsks.Offer.STEPS
    pass(50L)
    at(start + 1_100L)
    val right = listOf(300f to 325f, 300f to 362f, 250f to 340f)
    for ((i, p) in right.withIndex()) {
      tap(p.first, p.second)
      assertEquals("after $p", List(i + 1) { WatchAsks.Offer.STEPS }, opened)
    }
    assertEquals("a screen reader hears one button", listOf("Turn on steps"), saidAboutTheOffer())
    tap(152f, 330f)
    assertEquals("a tap on the heart rate", 3, opened.size)
    // A new watch: heart rate is offered first, alone in the middle. A new thing waits its own second.
    heartOn = false
    offer = WatchAsks.Offer.HEART_RATE
    pass(50L)
    tap(228f, 340f)
    assertEquals("the first second of the new button", 3, opened.size)
    at(start + 2_300L)
    tap(228f, 340f)
    assertEquals(WatchAsks.Offer.HEART_RATE, opened.last())
    assertEquals(listOf("Turn on heart rate"), saidAboutTheOffer())
    assertEquals("the rest goes on, and no other button", 0, ended + minus + plus + others)
  }

  /** Done stands at the same place: red when the second tap of a double tap on it opens the watch's box. */
  @Test
  fun theFirstSecondOfTheOfferOpensNothing() {
    stepsOn = false
    offer = WatchAsks.Offer.STEPS
    // The rest starts now, from Done: the screen before it was the set page.
    snap = resting.copy(rest = WatchState.Rest(startedAt = start, endsAt = start + 120_000L, next = ""))
    at(start + 300L)
    assertNotNull("the button is drawn", offerButton())
    tap(240f, 368f)
    tap(300f, 340f)
    assertEquals(emptyList<WatchAsks.Offer>(), opened)
    assertEquals("the rest goes on", 0, ended + others)
    at(start + 1_400L)
    tap(300f, 340f)
    assertEquals(listOf(WatchAsks.Offer.STEPS), opened)
  }

  /** Red when the button shows dim, beside its own number, or on a screen that is no rest. */
  @Test
  fun noOfferWhereItDoesNotBelong() {
    stepsOn = false
    offer = WatchAsks.Offer.STEPS
    at(start + 1_100L)
    assertNotNull("bright, in a rest", offerButton())
    dim = true
    assertNull("dim", offerButton())
    tap(300f, 340f)
    dim = false
    stepsOn = true
    assertNull("the steps show already", offerButton())
    offer = WatchAsks.Offer.HEART_RATE
    assertNull("the heart rate shows already", offerButton())
    stepsOn = false
    offer = WatchAsks.Offer.STEPS
    snap = resting.copy(rest = null)
    assertNull("the set page", offerButton())
    ui = LogUi(phase = LogPhase.EFFORT, phaseAt = start)
    assertNull("the effort question", offerButton())
    ui = LogUi()
    snap = resting.copy(rest = null, overAt = start + 1_000L)
    assertNull("Rest over", offerButton())
    assertEquals(emptyList<WatchAsks.Offer>(), opened)
  }

  /** Still works: the orange line ends the rest, also with the button under it. */
  @Test
  fun theLineStillEndsTheRestAboveTheOffer() {
    heartOn = false
    stepsOn = false
    offer = WatchAsks.Offer.STEPS
    pass(50L)
    at(start + 1_100L)
    assertNotNull(offerButton())
    for (p in onTheLine) tap(p.first, p.second)
    assertEquals(3, ended)
    // A tap a little under the line: 8 px that take it and do nothing.
    tap(228f, 308f)
    assertEquals("between the line and the button", 3, ended)
    assertEquals(emptyList<WatchAsks.Offer>(), opened)
  }

  /** Red when the effort screen loses its Skip (it had the same name on the rest screen). */
  @Test
  fun theEffortScreenKeepsItsSkip() {
    snap = resting.copy(rest = null)
    ui = LogUi(phase = LogPhase.EFFORT, phaseAt = start - 200L)
    pass(50L)
    assertNotNull(
      root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)
        .firstOrNull { it.config.getOrNull(SemanticsProperties.TestTag) == "skipEffort" },
    )
    tap(228f, 355f)
    assertEquals(1, effortSkipped)
    assertEquals(0, ended + efforts)
  }
}
