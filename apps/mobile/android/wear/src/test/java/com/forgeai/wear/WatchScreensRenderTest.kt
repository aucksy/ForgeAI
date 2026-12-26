package com.forgeai.wear

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.InputDevice
import android.view.MotionEvent
import android.view.ViewGroup
import android.view.Window
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.BroadcastFrameClock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Recomposer
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.android.asCoroutineDispatcher
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File
import java.util.concurrent.TimeUnit
import kotlin.math.hypot

/**
 * R-237 (1 Nov 2026): the rest-timer captures (01, 04, 10, 11, x1, x3, x8, x10, b1, b2) show the
 * approved bigger words under the smaller countdown (RestTimerSizes); the same edge checks apply.
 *
 * R-207 (29 Oct 2026): every screen of the designer's "Ring" hand-off (screens/01..12) and its
 * ambient twin, rendered headlessly on a SMALL round watch (192 dp: Pixel Watch 41 mm, 384 px) and
 * a LARGE one (228 dp: Pixel Watch 45 mm, 456 px, the design's own size), as PNGs
 * (build/outputs/watch-screens, uploaded by wear-build.yml as "watch-screens"). File names follow
 * the hand-off's, so each PNG can be laid next to its design picture.
 * R-577 (15 Nov 2026): also on the sizes of the Galaxy, OnePlus and TicWatch watches and at the
 * largest text a watch offers (WatchSizes; the classes at the end of this file).
 *
 * Each capture is also CHECKED, so a clipped screen fails the build:
 *  - nothing drawn outside the round screen (a square render shows what a round watch cuts off);
 *  - on the ring screens (rest timer, between rests), no text (white / grey pixels) on the ring;
 *  - on the other screens, no text within 2 dp of the round edge.
 * The clock at the top is left out of the checks (the top fifth of the screen).
 * Next to each raw PNG a "-round" copy greys out what the round glass hides, for a human look.
 */
abstract class WatchScreensRenderBase(private val size: WatchSize) {
  private val out = File(System.getProperty("watchScreens.out") ?: "build/outputs/watch-screens").apply { mkdirs() }
  private val now = 1_761_650_000_000L

  /** The hand-off's rest: 2:00 in all, 1:23 left. */
  private val rest = WatchState.Rest(startedAt = now - 37_000L, endsAt = now + 83_000L, next = "Bench Press, set 3")

  private val restSet = NextSet("Set 3 of 5", "60 kg × 8", "62.5 kg × 8")
  private val betweenSet = NextSet("Set 2 of 4", "60 kg × 8", "62.5 kg × 8")
  private val LONG ="Single-Arm Dumbbell Row"

  private fun workout(title: String, next: NextSet, text: String = "") =
    WatchState.Snapshot(rest = null, workoutActive = true, title = title, text = text, next = next)

  private fun resting(title: String = "Bench Press", next: NextSet = restSet) = workout(title, next).copy(rest = rest)

  /** The rest ran out 12 s ago and the set after it is not logged yet. */
  private fun over(title: String = "Bench Press", next: NextSet = restSet) = workout(title, next).copy(overAt = now - 12_000L)

  private val idle = WatchState.Snapshot(null, false, "")

  private class Shot(
    val snap: WatchState.Snapshot,
    val ring: Boolean,
    val bpm: Double? = 132.0,
    val hrStatus: HeartRate.Status = HeartRate.Status.READING,
    val hrAllowed: Boolean = true,
    val askHeartRate: Boolean = false,
    val askAlerts: Boolean = false,
    val alertsAlarmOnly: Boolean = false,
    val phoneConnected: Boolean = true,
    val fontScale: Float = 1f,
    val phoneAppMissing: Boolean = false,
    val phoneAppRequest: PhoneApp.Request = PhoneApp.Request.IDLE,
    /** R-636: tagged lines that must be drawn / must not be drawn ([TextFit]). */
    val present: List<String> = emptyList(),
    val absent: List<String> = emptyList(),
    /** R-636 round 2: tagged lines that must show whole (drawn, no "…"). */
    val whole: List<String> = emptyList(),
    /** G5 round 7: how old the last heart number is, and what a screen reader must be given for it ("" = its own words). */
    val bpmAgeMs: Long? = null,
    val spoken: String? = null,
    /** R-723: the "New on your watch" lines (empty = no card). */
    val news: List<String> = emptyList(),
    /**
     * R-730: tagged lines that must sit on the glass where the member can read them: inside the capture (not
     * scrolled or pushed below the screen), their top and bottom inside the round screen, and clear of the clock.
     * The ink near the round edge is checked by [checkRoundCapture].
     */
    val onGlass: List<String> = emptyList(),
    /** F378: the one-time question about steps is still to ask. */
    val askSteps: Boolean = false,
    /** F378: tagged lines and the exact words they must show. */
    val words: Map<String, String> = emptyMap(),
    /** R-1171: the number on a question; null = no number. */
    val askStep: String? = null,
    /** R-1274: the button on the calm page, and whether it may be drawn. */
    val offer: WatchAsks.Offer? = null,
    val offerReady: Boolean = false,
  )

  /** Each screen in its active and its ambient form. */
  private fun both(name: String, s: Shot) {
    shot(name, s, ambient = false)
    shot("$name-ambient", s, ambient = true)
  }

  private fun shot(name: String, s: Shot, ambient: Boolean) {
    val file = File(out, "${size.name}-$name.png")
    TextFit.cut.clear()
    TextFit.shown.clear()
    TextFit.spoken.clear()
    TextFit.box.clear()
    captureRoboImage(file.absolutePath) {
      // 30 Nov 2026 G5 round 3 (critic: before and after pairs at different clock times hid real moves): the
      // clock shows the test's fixed time, never the machine's.
      CompositionLocalProvider(LocalClockNow provides now) { Scaled(s.fontScale) { Page(s, ambient) } }
    }
    checkRoundCapture(file, size.dp, s.ring, px = size.px)
    TextFit.shown["clock"]?.let { shownTime ->
      val fixed = listOf("h:mm", "HH:mm").map { java.text.SimpleDateFormat(it, java.util.Locale.getDefault()).format(java.util.Date(now)) }
      assertTrue("${file.name}: the clock shows $shownTime, not the test's fixed time $fixed", shownTime in fixed)
    }
    for (tag in s.present) assertTrue("${file.name}: \"$tag\" is not drawn but must be", TextFit.cut[tag] != null)
    for (tag in s.absent) assertTrue("${file.name}: \"$tag\" is drawn but must not be", TextFit.cut[tag] == null)
    for (tag in s.whole) assertTrue("${file.name}: \"$tag\" was cut off with …", TextFit.cut[tag] == false)
    s.spoken?.let { assertEquals("${file.name}: what a screen reader says for the heart", it, TextFit.spoken["heart"]) }
    for (tag in s.onGlass) checkOnGlass(file.name, tag, size.px.toFloat())
    for ((tag, words) in s.words) assertEquals("${file.name}: the words of \"$tag\"", words, TextFit.shown[tag])
  }

  /** The watch's screen in the state [s]. */
  @Composable
  private fun Page(s: Shot, ambient: Boolean) = WatchScreen(
    s.snap,
    s.bpm,
    s.hrStatus,
    hrAllowed = s.hrAllowed,
    ambient = ambient,
    now = now,
    askHeartRate = s.askHeartRate,
    askAlerts = s.askAlerts,
    alertsAlarmOnly = s.alertsAlarmOnly,
    askStep = s.askStep,
    phoneConnected = s.phoneConnected,
    phoneAppMissing = s.phoneAppMissing,
    phoneAppRequest = s.phoneAppRequest,
    bpmAgeMs = s.bpmAgeMs,
    news = s.news,
    askSteps = s.askSteps,
    offer = s.offer,
    offerReady = s.offerReady,
  )

  /** R-730: [tag]'s line is where the member can read it on a round screen [w] px wide ([Shot.onGlass]). */
  private fun checkOnGlass(name: String, tag: String, w: Float) {
    val b = TextFit.box[tag]
    assertTrue("$name: \"$tag\" has no place on the screen", b != null && b.width > 0f && b.height > 0f)
    b!!
    assertTrue("$name: \"$tag\" is off the screen at $b (screen $w px)", b.left >= -1f && b.top >= -1f && b.right <= w + 1f && b.bottom <= w + 1f)
    val c = w / 2f
    for (y in listOf(b.top, b.bottom)) {
      assertTrue("$name: \"$tag\" runs past the round edge at y=$y ($b)", hypot(b.center.x - c, y - c) <= c)
    }
    TextFit.box["clock"]?.let { clock ->
      assertTrue("$name: \"$tag\" ($b) sits under the clock ($clock)", !b.overlaps(clock))
    }
  }

  @Composable
  private fun Scaled(fontScale: Float, content: @Composable () -> Unit) {
    if (fontScale == 1f) {
      content()
      return
    }
    val d = LocalDensity.current
    CompositionLocalProvider(LocalDensity provides Density(d.density, fontScale)) { content() }
  }

  // The hand-off's twelve screens (screens/NN-name.png and NN-name-ambient.png).

  @Test fun restTimer() = both("01-rest-timer", Shot(resting(), ring = true))

  // R-636 (owner, 28 Nov 2026: "not capturing the heart rate when it's dim"): the dim rest timer and between-rests
  // screens show the live heart rate while the sensor reads. 30 Nov 2026 G5 feel review round 3: while it searches,
  // "♥ Reading…"; off the body, "♥ Check strap", in the same place (as bright), grey, never the old number;
  // unavailable: no line.
  @Test fun dimHeartRestTimer() = shot("15-dim-heart-rest-timer-ambient", Shot(resting(), ring = true, bpm = 128.0, present = listOf("heart", "clock")), ambient = true)

  @Test fun dimHeartBetweenRests() = shot("16-dim-heart-between-rests-ambient", Shot(workout("Bench Press", betweenSet), ring = true, bpm = 128.0, present = listOf("heart")), ambient = true)

  /**
   * G5 round 7 (30 Nov 2026, the main chat's pick): a held grey number on the rest timer and between rests is given to
   * a screen reader as "last reading 140 beats per minute", bright and dim; a live number keeps its own words.
   */
  @Test
  fun aHeldHeartIsSpokenAsTheLastReading() {
    val said = "last reading 140 beats per minute"
    both("18f-heart-spoken-held-rest-timer", Shot(resting(), ring = true, bpm = 140.0, hrStatus = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), spoken = said))
    both("18g-heart-spoken-held-between-rests", Shot(workout("Bench Press", betweenSet), ring = true, bpm = 140.0, hrStatus = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), spoken = said))
    both("18h-heart-spoken-live-rest-timer", Shot(resting(), ring = true, bpm = 140.0, bpmAgeMs = 1_000L, present = listOf("heart"), spoken = ""))
  }

  @Test fun dimHeartSearching() =
    shot("17-dim-heart-searching-ambient", Shot(resting(), ring = true, bpm = 128.0, hrStatus = HeartRate.Status.WAITING, present = listOf("heart"), whole = listOf("heart")), ambient = true)

  @Test fun dimHeartOffWrist() =
    shot("18-dim-heart-off-wrist-ambient", Shot(workout("Bench Press", betweenSet), ring = true, bpm = null, hrStatus = HeartRate.Status.OFF_WRIST, present = listOf("heart"), whole = listOf("heart")), ambient = true)

  // 30 Nov 2026 G5 feel review round 2 (both reviewers, MUST FIX): off the body has its own words (round 3: "♥ Check
  // strap"), not the searching words, on every heart spot, bright and dim, whole at the largest text too.
  // 18c-...-ambient is the dim, off-the-body main rest screen (the outlined "1:23"; round 3 critic: not shown).
  @Test fun heartOffWristRest() =
    both("18c-heart-off-wrist-rest", Shot(resting(), ring = true, bpm = null, hrStatus = HeartRate.Status.OFF_WRIST, present = listOf("heart"), whole = listOf("heart")))

  @Test fun dimHeartUnavailable() =
    shot("18b-dim-heart-unavailable-ambient", Shot(resting(), ring = true, bpm = 128.0, hrStatus = HeartRate.Status.UNAVAILABLE, absent = listOf("heart")), ambient = true)

  @Test fun restIsOver() = both("02-rest-is-over", Shot(over(), ring = false))

  @Test fun betweenRests() = both("03-between-rests", Shot(workout("Bench Press", betweenSet), ring = true))

  @Test fun longNameRestTimer() = both("04-long-name-rest-timer", Shot(resting(LONG), ring = true))

  @Test fun longNameRestIsOver() = both("05-long-name-rest-is-over", Shot(over(LONG), ring = false))

  @Test fun longNameBetweenRests() = both("06-long-name-between-rests", Shot(workout(LONG, betweenSet), ring = true))

  @Test fun nothingOpen() = both("07-nothing-open", Shot(idle, ring = false, bpm = null))

  // R-1171: the three pages with the numbers of a new watch where "Alarms & reminders" are off.
  @Test fun permissionHeartRate() = both(
    "08-permission-heart-rate",
    Shot(idle, ring = false, hrAllowed = false, askHeartRate = true, askAlerts = true, askStep = "1 of 3", words = mapOf("step" to "1 of 3", "title" to "Heart rate")),
  )

  /** R-1171: one question only has no number. */
  @Test fun permissionHeartRateAlone() = both(
    "08b-permission-heart-rate-alone",
    Shot(idle, ring = false, hrAllowed = false, askHeartRate = true, present = listOf("title", "reason"), absent = listOf("step")),
  )

  /** R-1171: both questions are left and a set is open: the set, and nothing of a question ("step", "title", "reason"). */
  @Test fun questionsLeftInAWorkout() = both(
    "08c-questions-left-in-a-workout",
    Shot(
      workout("Bench Press", betweenSet), ring = true, bpm = null, hrAllowed = false, askHeartRate = true, askAlerts = true, askStep = "1 of 3",
      present = listOf("exercise"), absent = listOf("step", "title", "reason"),
    ),
  )

  @Test fun permissionAlerts() =
    both("09-permission-alerts", Shot(idle, ring = false, askAlerts = true, askStep = "2 of 3", words = mapOf("step" to "2 of 3", "title" to "Rest alerts")))

  @Test fun heartRateDeclined() = both("10-heart-rate-declined", Shot(resting(), ring = true, bpm = null, hrAllowed = false))

  @Test fun heartRateWaiting() =
    both("11-heart-rate-waiting", Shot(resting(), ring = true, bpm = null, hrStatus = HeartRate.Status.WAITING, present = listOf("heart"), whole = listOf("heart")))

  // UAT 1 Nov 2026: this used a running rest, which (0.61.0 review) beats "Phone not connected", so the
  // screen itself was never photographed or checked. Now: no workout, and the rest case on its own.
  @Test fun phoneNotConnected() = both("12-phone-not-connected", Shot(idle, ring = false, bpm = null, phoneConnected = false))

  @Test fun phoneNotConnectedResting() = both("12b-phone-not-connected-resting", Shot(resting(), ring = true, phoneConnected = false))

  // R-269: the phone is connected but has no MettleUp; then the button's two answers.
  @Test fun phoneAppMissing() = both("13-get-mettleup-on-phone", Shot(idle, ring = false, bpm = null, phoneAppMissing = true))

  @Test fun phoneAppMissingSent() =
    both("13b-get-mettleup-sent", Shot(idle, ring = false, bpm = null, phoneAppMissing = true, phoneAppRequest = PhoneApp.Request.SENT))

  @Test fun phoneAppMissingFailed() =
    both("13c-get-mettleup-failed", Shot(idle, ring = false, bpm = null, phoneAppMissing = true, phoneAppRequest = PhoneApp.Request.FAILED))

  // R-269: right after Finish on the phone (saved 1 s ago).
  @Test fun workoutSaved() = both("14-workout-saved", Shot(idle.copy(savedAt = now - 1_000L), ring = false, bpm = null))

  @Test fun permissionAlarmsOnly() = both(
    "09b-permission-alarms",
    Shot(
      idle, ring = false, askAlerts = true, alertsAlarmOnly = true, askStep = "3 of 3", whole = listOf("title", "reason"), onGlass = listOf("title", "reason"),
      words = mapOf("step" to "3 of 3", "title" to "Alerts on time", "reason" to "Turn on Alarms & reminders so the buzz is not late."),
    ),
  )

  /**
   * R-1274: what [read] finds in the nodes of a page that is drawn into the picture [name]: [merged] = as a finger and a
   * screen reader meet them, else each part on its own.
   */
  private fun <T : Any> nodesOf(name: String, merged: Boolean, read: (SemanticsNode) -> T?, content: @Composable () -> Unit): List<T> {
    var found = emptyList<T>()
    captureRoboImage(File(out, "${size.name}-$name.png").absolutePath) {
      val root = LocalView.current as RootForTest
      Box(Modifier.onGloballyPositioned { found = root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = merged).mapNotNull(read) }) { content() }
    }
    return found
  }

  /** The tags of the parts of a page. */
  private fun tagsOf(name: String, content: @Composable () -> Unit): List<String> =
    nodesOf(name, merged = false, read = { it.config.getOrNull(SemanticsProperties.TestTag) }, content = content)

  /** One of the four questions, bright or dim. R-1274: [offered] = opened again from the calm page, which has no number. */
  @Composable
  private fun Question(page: String, ambient: Boolean, toSettings: Boolean = false, offered: Boolean = false) = WatchScreen(
    idle,
    132.0,
    HeartRate.Status.READING,
    hrAllowed = page != "heart-rate",
    ambient = ambient,
    now = now,
    askHeartRate = page == "heart-rate",
    askAlerts = page == "alerts" || page == "alarms",
    alertsAlarmOnly = page == "alarms",
    askStep = if (page == "steps" || offered) null else "2 of 3",
    askSteps = page == "steps",
    toSettings = toSettings,
  )

  /** R-1274, V7: the third question has a clock; the second one keeps its name and its bell. */
  @Test fun theThirdQuestionHasItsOwnPicture() {
    for (ambient in listOf(false, true)) {
      val dim = if (ambient) "-ambient" else ""
      TextFit.shown.clear()
      val alerts = tagsOf("23-picture-alerts$dim") { Question("alerts", ambient) }
      assertEquals("${size.name}$dim: the title of the second question", "Rest alerts", TextFit.shown["title"])
      assertTrue("${size.name}$dim: the second question has a bell: $alerts", "bellIcon" in alerts && "clockIcon" !in alerts)
      val alarms = tagsOf("23-picture-alarms$dim") { Question("alarms", ambient) }
      assertTrue("${size.name}$dim: the third question has a clock and no bell: $alarms", "clockIcon" in alarms && "bellIcon" !in alarms)
    }
  }

  /**
   * R-1274, V8: a wet finger near the line between the two buttons. Each has its own finger area, 48 dp high, and the two do
   * not lie over each other. The dim page takes no tap at all.
   */
  @Test fun fingerAreasDoNotOverlap() {
    val dp = size.px / size.dp.toFloat()
    // The words of each part that takes a tap, and where a finger meets it.
    val areas = { node: SemanticsNode ->
      if (node.config.getOrNull(SemanticsActions.OnClick) == null) {
        null
      } else {
        node.config.getOrNull(SemanticsProperties.Text).orEmpty().joinToString(" ") { it.text } to node.touchBoundsInRoot
      }
    }
    for (page in listOf("heart-rate", "alerts", "alarms", "steps")) {
      val name = "${size.name}-24-finger-$page"
      val found = nodesOf("24-finger-$page", merged = true, read = areas) { Question(page, ambient = false) }.toMap()
      val first = if (page == "alarms") "Open settings" else "Allow"
      assertEquals("$name: the two buttons", setOf(first, "Not now"), found.keys)
      val upper = found.getValue(first)
      val lower = found.getValue("Not now")
      for ((words, area) in found) {
        assertTrue("$name: the finger area of \"$words\" is only ${area.height / dp} dp high", area.height / dp >= 47.5f)
        assertTrue("$name: the finger area of \"$words\" $area leaves the glass", area.top >= 0f && area.bottom <= size.px)
      }
      assertTrue("$name: the finger areas lie over each other: $upper and $lower", upper.bottom <= lower.top + 1f)
      val dim = nodesOf("24-finger-$page-ambient", merged = true, read = areas) { Question(page, ambient = true) }
      assertTrue("$name: the dim page takes a tap: $dim", dim.isEmpty())
    }
  }

  /** R-1274: where each tagged part of a page stands. */
  private fun placesOf(name: String, content: @Composable () -> Unit): Map<String, Rect> =
    nodesOf(name, merged = false, read = { n -> n.config.getOrNull(SemanticsProperties.TestTag)?.let { it to n.boundsInRoot } }, content = content).toMap()

  /** R-1274: the words of each part that takes a tap. */
  private fun tapsOf(name: String, content: @Composable () -> Unit): List<String> =
    nodesOf(
      name,
      merged = true,
      read = { n ->
        if (n.config.getOrNull(SemanticsActions.OnClick) == null) {
          null
        } else {
          n.config.getOrNull(SemanticsProperties.Text).orEmpty().joinToString(" ") { it.text }
        }
      },
      content = content,
    )

  private fun calmPage(offer: WatchAsks.Offer?, ready: Boolean, words: Map<String, String> = emptyMap()): Shot {
    val tags = words.keys.toList()
    return Shot(idle, ring = false, bpm = null, offer = offer, offerReady = ready, whole = tags, onGlass = tags, words = words)
  }

  /** R-1274, V1, V4, V6: one quiet button on the calm page for the thing that is off. */
  @Test fun offerOnTheCalmPage() {
    val offers = listOf(
      Triple(WatchAsks.Offer.ALERTS, "alerts", "Turn on rest alerts"),
      Triple(WatchAsks.Offer.HEART_RATE, "heart-rate", "Turn on heart rate"),
      Triple(WatchAsks.Offer.ALARMS, "alarms", "Get alerts on time"),
      Triple(WatchAsks.Offer.STEPS, "steps", "Turn on steps"),
    )
    for ((offer, page, text) in offers) {
      val s = calmPage(offer, ready = true, words = mapOf("offerText" to text, "title" to "Start a workout on your phone"))
      both("07b-offer-$page", s)
      for (ambient in listOf(false, true)) {
        val name = "25-offer-$page" + if (ambient) "-ambient" else ""
        val at = placesOf(name) { Page(s, ambient) }
        val icon = at["phoneIcon"] ?: throw AssertionError("${size.name}-$name: no phone picture")
        val pill = at["offer"] ?: throw AssertionError("${size.name}-$name: no button")
        assertEquals("${size.name}-$name: as much above the middle as under it", size.px / 2f - icon.top, pill.bottom - size.px / 2f, 1.5f)
        assertEquals("${size.name}-$name: what takes a tap", if (ambient) emptyList() else listOf(text), tapsOf(name) { Page(s, ambient) })
      }
    }
  }

  /** R-1274, V6: while the questions can still come, the button's place is kept: nothing of it shows, and no text moves later. */
  @Test fun offerWaitsWithNoJump() {
    for (ambient in listOf(false, true)) {
      val dim = if (ambient) "-ambient" else ""
      val waiting = calmPage(WatchAsks.Offer.ALERTS, ready = false)
      val before = placesOf("26-offer-waits$dim") { Page(waiting, ambient) }
      assertTrue("${size.name}$dim: something of the button shows: ${before.keys}", "offer" !in before && "offerText" !in before)
      // The merged tree is the one that a screen reader gets; the other one still holds the words under a part with cleared semantics.
      val texts = nodesOf("26-offer-waits$dim", merged = true, read = { it.config.getOrNull(SemanticsProperties.Text)?.joinToString(" ") { t -> t.text } }) { Page(waiting, ambient) }
      assertTrue("${size.name}$dim: the test reads no words of the page: $texts", texts.any { it.contains("Start a workout") })
      assertTrue("${size.name}$dim: a screen reader reads the button: $texts", texts.none { it.contains("Turn on") })
      assertEquals("${size.name}$dim: what takes a tap", emptyList<String>(), tapsOf("26-offer-waits$dim") { Page(waiting, ambient) })
      val after = placesOf("26-offer-there$dim") { Page(calmPage(WatchAsks.Offer.ALERTS, ready = true), ambient) }
      for (tag in listOf("title", "reason", "phoneIcon")) {
        val a = before.getValue(tag)
        val b = after.getValue(tag)
        assertEquals("${size.name}$dim: \"$tag\" moves up or down", a.top, b.top, 0.5f)
        assertEquals("${size.name}$dim: \"$tag\" moves to a side", a.left, b.left, 0.5f)
      }
    }
  }

  /** R-1274, V4: nothing is off: no button. And no other page ever has it, also when something is off. */
  @Test fun noOfferNoButton() {
    val alerts = WatchAsks.Offer.ALERTS
    val pages = mapOf(
      "nothing-off" to calmPage(null, ready = true),
      "locked" to Shot(locked, ring = false, offer = alerts, offerReady = true),
      "saved" to Shot(idle.copy(savedAt = now - 1_000L), ring = false, bpm = null, offer = alerts, offerReady = true),
      "not-connected" to Shot(idle, ring = false, bpm = null, phoneConnected = false, offer = alerts, offerReady = true),
      "news" to Shot(idle, ring = false, bpm = null, news = news90, offer = alerts, offerReady = true),
      "missing-app" to Shot(idle, ring = false, bpm = null, phoneAppMissing = true, offer = alerts, offerReady = true),
    )
    for ((page, s) in pages) for (ambient in listOf(false, true)) {
      val name = "27-no-offer-$page" + if (ambient) "-ambient" else ""
      val tags = placesOf(name) { Page(s, ambient) }.keys
      assertTrue("${size.name}-$name: the test finds no part of the page", tags.any { it.startsWith("screen-") })
      assertTrue("${size.name}-$name: the button shows: $tags", "offer" !in tags && "offerText" !in tags)
    }
  }

  /** R-1274, V2, V3: a page that they opened again has no number; its first button says what a tap does. */
  @Test fun offeredQuestion() {
    for (page in listOf("heart-rate", "alerts", "steps")) for (toSettings in listOf(true, false)) {
      val name = "28-offered-$page" + if (toSettings) "-settings" else "-allow"
      val first = if (toSettings) "Open settings" else "Allow"
      val content = @Composable { Question(page, ambient = false, toSettings = toSettings, offered = true) }
      assertEquals("${size.name}-$name: the two buttons", setOf(first, "Not now"), tapsOf(name, content).toSet())
      val at = placesOf(name, content)
      assertTrue("${size.name}-$name: a number shows: ${at.keys}", "step" !in at)
      val cut = nodesOf(
        name,
        merged = false,
        read = { n ->
          if (n.config.getOrNull(SemanticsProperties.Text)?.any { it.text == first } != true) {
            null
          } else {
            val laid = mutableListOf<TextLayoutResult>()
            n.config.getOrNull(SemanticsActions.GetTextLayoutResult)?.action?.invoke(laid)
            laid.isEmpty() || laid.any { it.hasVisualOverflow }
          }
        },
        content = content,
      )
      assertEquals("${size.name}-$name: \"$first\" is drawn one time and whole", listOf(false), cut)
      // The far side of each round end is on the round glass.
      val b = at.getValue("allow")
      val c = size.px / 2f
      for (x in listOf(b.left + b.height / 2f, b.right - b.height / 2f)) {
        assertTrue("${size.name}-$name: \"$first\" $b runs past the edge of the glass", hypot(x - c, b.center.y - c) + b.height / 2f <= c)
      }
    }
  }

  @Test fun allSetsDoneResting() = both(
    "x10-all-sets-done-resting",
    Shot(resting("Push 1", NextSet.NONE).copy(text = "All sets done · Finish"), ring = true),
  )

  @Test fun allSetsDoneRestIsOver() = both(
    "x11-all-sets-done-rest-is-over",
    Shot(over("Push 1", NextSet.NONE).copy(text = "All sets done · Finish"), ring = false),
  )

  @Test fun warmUpBetweenRests() = both("x12-warm-up", Shot(workout("Bench Press", NextSet("Warm-up 1 of 2", "", "20 kg × 10")), ring = true))

  @Test fun noExerciseYet() = both("x13-no-exercise-yet", Shot(workout("Workout in progress", NextSet.NONE, text = "Add an exercise to start"), ring = true))

  // Real data the hand-off does not draw: each must still fit inside the round glass.

  @Test fun pounds() = both("x1-pounds", Shot(resting(next = NextSet("Set 3 of 5", "135 lb × 8", "140 lb × 8")), ring = true))

  @Test fun veryLongName() = both(
    "x2-very-long-name",
    Shot(workout("Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)", NextSet("Set 2 of 4", "2 × 22.5 kg each × 10", "2 × 22.5 kg each × 11")), ring = true),
  )

  @Test fun veryLongNameResting() = both(
    "x3-very-long-name-resting",
    Shot(resting("Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)", NextSet("Set 2 of 4", "22.5 kg each × 10", "22.5 kg each × 11")), ring = true),
  )

  @Test fun noPreviousData() = both("x4-no-previous", Shot(workout("Cable Fly", NextSet("Set 1 of 3", "", "15 kg × 12")), ring = true))

  @Test fun manySets() = both("x5-many-sets", Shot(workout("Push-up", NextSet("Set 7 of 12", "20", "20")), ring = true))

  @Test fun olderPhoneApp() = both("x6-older-phone-app", Shot(workout("Bench Press", NextSet.NONE, text = "Set 3 of 5 · 62.5 kg × 8"), ring = true))

  @Test fun allSetsDone() = both("x7-all-sets-done", Shot(workout("Push 1", NextSet.NONE, text = "All sets done · Finish"), ring = true))

  // "Watch in the gym's colour" (29 Oct 2026): a gym green as sent, and a navy too dark for black
  // (made lighter by BrandColour.readable, as the watch does with the phone's "accent").
  private val green = BrandColour.accentFor("#16A34A")
  private val navy = BrandColour.accentFor("#1E3A8A")

  @Test fun brandGreenRestTimer() = both("b1-gym-green-rest-timer", Shot(resting().copy(accent = green), ring = true))

  @Test fun brandNavyRestTimer() = both("b2-gym-navy-rest-timer", Shot(resting().copy(accent = navy), ring = true))

  @Test fun brandNavyRestIsOver() = both("b3-gym-navy-rest-is-over", Shot(over().copy(accent = navy), ring = false))

  @Test fun brandNavyBetweenRests() = both("b4-gym-navy-between-rests", Shot(workout("Bench Press", betweenSet).copy(accent = navy), ring = true))

  // R-723 (owner, 30 Nov 2026): the one-time "New on your watch" card. Two lines of the longest a release may
  // carry (WatchNews.MAX_CHARS, release_notes_check.py), whole at the normal and the largest text, on every size.
  private val news90 = listOf(
    "Turn the crown to change the weight or reps, then tap Done to save each set on your watch.",
    "The rest timer now shows the weight and reps of your next set, so you know what is coming.",
  )
  private val newsTags = listOf("newsTitle", "news1", "news2")

  @Test fun newOnYourWatch() =
    both("17-new-on-your-watch", Shot(idle, ring = false, bpm = null, news = news90, present = newsTags, whole = newsTags))

  @Test fun newOnYourWatchOneLine() = both(
    "17c-new-on-your-watch-one-line",
    Shot(idle, ring = false, bpm = null, news = listOf("Bigger -15s and +15s buttons."), present = listOf("newsTitle", "news1"), absent = listOf("news2")),
  )

  // R-730 (R-724's cloud picture, 30 Nov 2026: the words were cut at "It is free if your ..." and a heart rate showed):
  // the "needs MettleUp Plus" screen shows the title and each sentence whole, on the glass, at the normal and the
  // largest text, on every size; no heart line (the locked watch does not read it).
  private val lockTags = listOf("lockTitle", "lock1", "lock2", "lock3")
  private val locked = WatchState.Snapshot(null, false, WatchLockTest.TITLE, WatchLockTest.WORDS, locked = true)

  @Test
  fun needsMettleUpPlus() =
    both("20-needs-mettleup-plus", Shot(locked, ring = false, present = lockTags, whole = lockTags, onGlass = lockTags, absent = listOf("heart")))

  // Even with the permission asks still open and no phone in reach, the lock shows (it needs neither).
  @Test
  fun needsMettleUpPlusBeforeTheAsks() = shot(
    "20c-needs-mettleup-plus-before-asks",
    Shot(locked, ring = false, askHeartRate = true, askAlerts = true, phoneConnected = false, present = lockTags, onGlass = lockTags),
    ambient = false,
  )

  // Never during a workout: the rest timer stays, the card waits.
  @Test fun newOnYourWatchWaitsForTheWorkout() =
    shot("17d-new-on-your-watch-not-during-rest", Shot(resting(), ring = true, news = news90, absent = newsTags), ambient = false)

  // F378: the one-time question about steps, bright and dim: its words whole, and no "1 of 2" line (it stands alone).
  private val stepsTags = listOf("title", "reason")

  @Test fun permissionSteps() = both(
    "21-permission-steps",
    Shot(
      idle, ring = false, askSteps = true, present = stepsTags, whole = stepsTags, onGlass = stepsTags, absent = listOf("step", "heart"),
      words = mapOf("title" to "Steps", "reason" to "See your daily steps while you rest."),
    ),
  )

  /**
   * R-1179, Z9: "Not now" is a button of its own on each question: far enough from the button over it, as wide as it,
   * whole on the glass, and with an outline that is drawn. Measured on the bright page (the dim one takes no tap).
   */
  @Test fun allowAndNotNowStandApart() {
    val dp = size.px / size.dp.toFloat()
    val scale = size.px / RingMath.DESIGN_PX
    val pages = listOf(
      "heart-rate" to Triple(true, false, false),
      "alerts" to Triple(false, true, false),
      "alarms" to Triple(false, true, true),
      "steps" to Triple(false, false, false),
    )
    for ((page, ask) in pages) {
      val (heartRate, alerts, alarmOnly) = ask
      val file = File(out, "${size.name}-22-apart-$page.png")
      val pills = mutableMapOf<String, Rect>()
      val areas = mutableMapOf<String, Rect>()
      captureRoboImage(file.absolutePath) {
        val root = LocalView.current as RootForTest
        Box(
          Modifier.onGloballyPositioned {
            for (node in root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)) {
              val tag = node.config.getOrNull(SemanticsProperties.TestTag) ?: continue
              if (tag == "allow" || tag == "notNow") pills[tag] = node.boundsInRoot
              if (tag == "allowArea" || tag == "notNowArea") areas[tag] = node.boundsInRoot
            }
          },
        ) {
          WatchScreen(
            idle,
            132.0,
            HeartRate.Status.READING,
            hrAllowed = !heartRate,
            ambient = false,
            now = now,
            askHeartRate = heartRate,
            askAlerts = alerts,
            alertsAlarmOnly = alarmOnly,
            askStep = if (heartRate || alerts) "2 of 3" else null,
            askSteps = !heartRate && !alerts,
          )
        }
      }
      val name = file.name
      val allow = pills["allow"] ?: throw AssertionError("$name: no Allow button")
      val notNow = pills["notNow"] ?: throw AssertionError("$name: no \"Not now\" button")
      val free = (notNow.top - allow.bottom) / dp
      assertTrue("$name: only $free dp free between the two buttons", free >= 9.5f)
      val apart = (notNow.center.y - allow.center.y) / dp
      assertTrue("$name: only $apart dp from the middle of one to the middle of the other", apart >= 31.5f)
      assertEquals("$name: the left edges", allow.left, notNow.left, 1.5f)
      assertEquals("$name: the right edges", allow.right, notNow.right, 1.5f)
      // R-1274: each button has a finger area of 48 dp or more round it, and the two areas never lie over each other.
      val allowArea = areas["allowArea"] ?: throw AssertionError("$name: no finger area on the upper button")
      val notNowArea = areas["notNowArea"] ?: throw AssertionError("$name: no finger area on \"Not now\"")
      for ((area, pill) in listOf(allowArea to allow, notNowArea to notNow)) {
        assertTrue("$name: a finger area of only ${area.height / dp} dp", area.height / dp >= 47.5f)
        assertTrue("$name: the area $area does not hold its button $pill", area.top <= pill.top + 1.5f && area.bottom >= pill.bottom - 1.5f)
      }
      assertTrue("$name: the finger areas lie over each other: $allowArea, $notNowArea", notNowArea.top >= allowArea.bottom - 1.5f)
      // Whole on the round glass: the far side of each round end is inside it.
      val c = size.px / 2f
      for ((tag, b) in pills) for (x in listOf(b.left + b.height / 2f, b.right - b.height / 2f)) {
        val far = hypot(x - c, b.center.y - c) + b.height / 2f
        assertTrue("$name: \"$tag\" $b runs past the edge of the glass", far <= c)
      }
      // The outline (2 px of the design) is there on each side, and the button is not filled.
      val img = BitmapFactory.decodeFile(file.absolutePath)
      fun light(x: Float, y: Float): Int {
        val p = img.getPixel(x.toInt().coerceIn(0, img.width - 1), y.toInt().coerceIn(0, img.height - 1))
        return maxOf((p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF)
      }
      val sides = mapOf(
        "upper" to light(notNow.center.x, notNow.top + 1f * scale),
        "lower" to light(notNow.center.x, notNow.bottom - 1f * scale),
        "left" to light(notNow.left + 1f * scale, notNow.center.y),
        "right" to light(notNow.right - 1f * scale, notNow.center.y),
      )
      for ((side, l) in sides) assertTrue("$name: no outline on the $side side ($l)", l > 60)
      assertTrue("$name: \"Not now\" is filled", light(notNow.center.x, notNow.top + 7f * scale) < 30)
    }
  }

  /** The four questions, by the name that their answers get in [tapTheButtons]. */
  private val questions = listOf("heart rate", "alerts", "alarms", "steps")

  /** What a real touch answers: on the upper button and the two ends of its finger area, the same for "Not now", and on the words over them. */
  private class Taps(val onAllow: List<String>, val onNotNow: List<String>, val onTheWords: List<String>)

  /**
   * Real touches on the real [WatchScreen], in the way of RestTapTest (its own frames, so no test waits for the loop that
   * all tests share). The places are read from the page itself, bright or dim.
   */
  private fun tapTheButtons(page: String, ambient: Boolean): Taps {
    val name = "${size.name}, $page${if (ambient) ", dim" else ""}"
    val answers = mutableListOf<String>()
    var root: RootForTest? = null
    val controller = Robolectric.buildActivity(ComponentActivity::class.java).create()
    val activity = controller.get()
    activity.requestWindowFeature(Window.FEATURE_NO_TITLE)
    activity.window.setDecorFitsSystemWindows(false)
    val main = Handler(Looper.getMainLooper()).asCoroutineDispatcher().immediate
    val frames = BroadcastFrameClock()
    val recomposer = Recomposer(main + frames)
    val drawing = CoroutineScope(main + frames).launch { recomposer.runRecomposeAndApplyChanges() }

    fun pass(ms: Long) {
      shadowOf(Looper.getMainLooper()).idle()
      frames.sendFrame(SystemClock.uptimeMillis() * 1_000_000L)
      shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
    }
    activity.setContent(parent = recomposer) {
      root = LocalView.current as RootForTest
      WatchScreen(
        idle,
        132.0,
        HeartRate.Status.READING,
        hrAllowed = page != "heart rate",
        ambient = ambient,
        now = now,
        askHeartRate = page == "heart rate",
        onAllowHeartRate = { answers.add("heart rate: allow") },
        onSkipHeartRate = { answers.add("heart rate: not now") },
        askAlerts = page == "alerts" || page == "alarms",
        alertsAlarmOnly = page == "alarms",
        onAllowAlerts = { answers.add("$page: allow") },
        onSkipAlerts = { answers.add("$page: not now") },
        askStep = if (page == "steps") null else "2 of 3",
        askSteps = page == "steps",
        onAllowSteps = { answers.add("steps: allow") },
        onSkipSteps = { answers.add("steps: not now") },
      )
    }
    try {
      controller.start().postCreate(null).resume().visible()
      repeat(2) { pass(50L) }
      val content = activity.findViewById<ViewGroup>(android.R.id.content)
      val pills = mutableMapOf<String, Rect>()
      val areas = mutableMapOf<String, Rect>()
      for (node in root!!.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)) {
        val tag = node.config.getOrNull(SemanticsProperties.TestTag) ?: continue
        if (tag == "allow" || tag == "notNow") pills[tag] = node.boundsInRoot
        if (tag == "allowArea" || tag == "notNowArea") areas[tag] = node.boundsInRoot
      }
      val allow = pills["allow"] ?: throw AssertionError("$name: no Allow button")
      val notNow = pills["notNow"] ?: throw AssertionError("$name: no \"Not now\" button")
      val allowArea = areas["allowArea"] ?: throw AssertionError("$name: no finger area on the upper button")
      val notNowArea = areas["notNowArea"] ?: throw AssertionError("$name: no finger area on \"Not now\"")
      val scale = size.px / RingMath.DESIGN_PX
      // Both are whole on this window, else the places below would be wrong. The height is the page's own, not a number by hand.
      for ((tag, b) in pills) assertEquals("$name: the height of \"$tag\" in a window of ${content.width} x ${content.height}", PILL_H * scale, b.height, 2f)

      fun tap(x: Float, y: Float): List<String> {
        answers.clear()
        val down = SystemClock.uptimeMillis()
        for (action in listOf(MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP)) {
          val e = MotionEvent.obtain(down, SystemClock.uptimeMillis(), action, x, y, 0)
          e.source = InputDevice.SOURCE_TOUCHSCREEN
          content.dispatchTouchEvent(e)
          e.recycle()
          pass(if (action == MotionEvent.ACTION_DOWN) 40L else 400L)
        }
        return answers.toList()
      }
      return Taps(
        // R-1274: the last two of each are outside the drawn button, at the two ends of its finger area.
        onAllow = tap(allow.center.x, allow.center.y + allow.height / 4f) + tap(allow.center.x, allow.bottom - 2f) +
          tap(allow.center.x, allowArea.top + 3f) + tap(allow.center.x, allowArea.bottom - 3f),
        onNotNow = tap(notNow.center.x, notNow.top + 2f) + tap(notNow.center.x, notNow.center.y - notNow.height / 4f) +
          tap(notNow.center.x, notNowArea.top + 3f) + tap(notNow.center.x, notNowArea.bottom - 3f),
        // Over the finger area of the upper button, which is 48 dp high, so Compose makes it no larger.
        onTheWords = tap(allow.center.x, allowArea.top - 6f),
      )
    } finally {
      controller.pause().stop().destroy()
      recomposer.cancel()
      drawing.cancel()
      shadowOf(Looper.getMainLooper()).idle()
    }
  }

  /**
   * R-1179, Z9: a wet finger on the lower half and the lower edge of "Allow" allows, one on the upper edge and the upper
   * half of "Not now" says not now, each one time. Red when the two answers are swapped or one button reaches over the other.
   * R-1274: so do the two ends of each finger area, outside the drawn button.
   */
  @Test fun theTouchedButtonIsTheOneThatAnswers() {
    for (page in questions) {
      val t = tapTheButtons(page, ambient = false)
      assertEquals("${size.name}, $page", List(4) { "$page: allow" }, t.onAllow)
      assertEquals("${size.name}, $page", List(4) { "$page: not now" }, t.onNotNow)
      // Negative: the words over the buttons answer nothing.
      assertEquals("${size.name}, $page", emptyList<String>(), t.onTheWords)
    }
  }

  /** R-1179, still works: the questions. The same places on the dim page answer nothing (bright, they do: the test above). */
  @Test fun theDimQuestionTakesNoTap() {
    for (page in questions) {
      val t = tapTheButtons(page, ambient = true)
      assertEquals("${size.name}, $page, dim", emptyList<String>(), t.onAllow + t.onNotNow + t.onTheWords)
    }
  }

  // Never during a workout: the rest timer stays, the question waits.
  @Test fun permissionStepsWaitsForTheWorkout() =
    shot("21b-permission-steps-not-during-rest", Shot(resting(), ring = true, askSteps = true, absent = stepsTags), ambient = false)

  @Test fun longOvertime() = both("x9-long-overtime", Shot(workout("Bench Press", restSet).copy(overAt = now - 3_725_000L), ring = false))
}

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w192dp-h192dp-round-watch-xhdpi")
class WatchScreensSmallRoundTest : WatchScreensRenderBase(WatchSizes.SMALL)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w228dp-h228dp-round-watch-xhdpi")
class WatchScreensLargeRoundTest : WatchScreensRenderBase(WatchSizes.LARGE)

// R-577 (15 Nov 2026): the screen sizes of the other watches members own (WatchSizes).

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w198dp-h198dp-round-watch-xhdpi")
class WatchScreensGalaxy40OldTest : WatchScreensRenderBase(WatchSizes.GALAXY_40_OLD)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w204dp-h204dp-round-watch-xhdpi")
class WatchScreensPixel3SmallTest : WatchScreensRenderBase(WatchSizes.PIXEL3_41)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w212dp-h212dp-round-watch-340dpi")
class WatchScreensGalaxy44OldTest : WatchScreensRenderBase(WatchSizes.GALAXY_44_OLD)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w226dp-h226dp-round-watch-340dpi")
class WatchScreensGalaxy44NewTest : WatchScreensRenderBase(WatchSizes.GALAXY_44_NEW)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w233dp-h233dp-round-watch-xhdpi")
class WatchScreensWideRoundTest : WatchScreensRenderBase(WatchSizes.WIDE)

/** The height in px of the tallest run of white text rows (the middle 70 % of the width, below the clock). */
internal fun tallestTextLine(file: File): Int {
  val img = BitmapFactory.decodeFile(file.absolutePath)
  val w = img.width
  var best = 0
  var run = 0
  for (y in (img.height * 0.2f).toInt() until (img.height * 0.9f).toInt()) {
    val white = ((w * 0.15f).toInt() until (w * 0.85f).toInt()).any { x ->
      val p = img.getPixel(x, y)
      minOf((p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF) > 200
    }
    run = if (white) run + 1 else 0
    best = maxOf(best, run)
  }
  return best
}

/**
 * Fails on anything a round screen would clip; writes the "-round" copy. [dp]: the screen's width
 * in dp ([WatchSizes]); [px]: its width in pixels (0 = not checked). [edgeRing]: the screen draws a thin grey ring at 218 px (the effort
 * countdown): that band is left out (it is drawn, not text).
 */
internal fun checkRoundCapture(file: File, dp: Int, ring: Boolean, edgeRing: Boolean = false, px: Int = 0) {
  assertTrue("no capture at ${file.path}", file.exists() && file.length() > 0)
  val img = BitmapFactory.decodeFile(file.absolutePath)
  assertTrue("${file.name} could not be read", img != null)
  val w = img.width
  val h = img.height
  assertTrue("$file is ${w}x$h, not square", w == h)
  // R-577: the capture is as wide as the real watch's screen, so the density qualifier took effect.
  assertTrue("${file.name} is $w px wide, not the watch's $px px", px == 0 || kotlin.math.abs(w - px) <= 1)
  val pxPerDp = w / dp.toFloat()
  val c = (w - 1) / 2f
  val r = w / 2f
  // The text may not come closer to the edge than this: the ring's inside edge (208 - 14 / 2 px
  // from the centre at 456, so 27 design px in from the edge), else 2 dp.
  val limit = if (ring) r - (RingMath.DESIGN_PX / 2f - RingMath.RADIUS + RingMath.STROKE / 2f) * RingMath.scale(w.toFloat()) else r - 2f * pxPerDp
  var outside = 0
  var onRing = 0
  val round = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
  for (y in 0 until h) {
    for (x in 0 until w) {
      val p = img.getPixel(x, y)
      val red = (p shr 16) and 0xFF
      val g = (p shr 8) and 0xFF
      val b = p and 0xFF
      val d = hypot(x - c, y - c)
      val bright = maxOf(red, g, b) > 60
      val neutral = red > 110 && g > 110 && b > 110 && red - b < 45
      val clockZone = y < h * 0.2f
      if (d > r + 0.5f && bright) outside++
      val inBand = edgeRing && d > r - 13.5f * RingMath.scale(w.toFloat()) && d < r - 6.5f * RingMath.scale(w.toFloat())
      if (d > limit && d <= r + 0.5f && neutral && !clockZone && !inBand) onRing++
      round.setPixel(x, y, if (d > r) 0xFF303030.toInt() else (p or 0xFF000000.toInt()))
    }
  }
  File(file.parentFile, file.nameWithoutExtension + "-round.png").outputStream().use { round.compress(Bitmap.CompressFormat.PNG, 100, it) }
  assertTrue("${file.name}: $outside bright pixels outside the round screen (clipped on a watch)", outside == 0)
  assertTrue("${file.name}: $onRing text pixels too close to the edge${if (ring) " (on the ring)" else ""}", onRing <= 3)
}
