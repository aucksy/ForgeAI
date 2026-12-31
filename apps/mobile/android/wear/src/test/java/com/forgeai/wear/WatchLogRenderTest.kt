package com.forgeai.wear

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.node.RootForTest
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsConfiguration
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getAllSemanticsNodes
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.unit.Density
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * Watch logging (3 Nov 2026): every screen of the owner's approved "MettleUp Watch Logging" design
 * (WatchLog.dc.html: next, warmup, adjustWeight, adjustReps, long, effort, rest, saved, restover,
 * exdone, notsaved) and its always-on twin, on the small (192 dp) and large (228 dp) round watch,
 * plus real data the design does not draw (pounds, a 5-digit weight, the largest text size).
 * PNGs go next to the older screens' ("L.." names) and get the same round-edge checks.
 */
abstract class WatchLogRenderBase(private val size: WatchSize) {
  private val out = File(System.getProperty("watchScreens.out") ?: "build/outputs/watch-screens").apply { mkdirs() }
  private val now = 1_761_650_000_000L
  private val row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"sig\":\"20|15\"}"
  private val entry = SetEntry(wOn = true, rOn = true, w = 20.0, r = 15, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 120)
  private val next = NextSet("Set 2 of 4", "20 kg × 15", "20 kg × 16")

  private fun nextSet(title: String = "Bench Press", e: SetEntry = entry, n: NextSet = next) =
    WatchState.Snapshot(rest = null, workoutActive = true, title = title, next = n, logFlow = true, entry = e, row = row)

  private fun resting(title: String = "Bench Press", n: NextSet = NextSet("Set 3 of 4", "20 kg × 15", "20 kg × 16")) =
    nextSet(title, entry, n).copy(rest = WatchState.Rest(startedAt = now - 37_000L, endsAt = now + 83_000L, next = ""))

  private data class Shot(
    val snap: WatchState.Snapshot,
    val ui: LogUi = LogUi(),
    val ring: Boolean = false,
    val edgeRing: Boolean = false,
    val fontScale: Float = 1f,
    val bpm: Double? = 132.0,
    /** R-354: the round Done button must have clear space above it (nothing touching or cut). */
    val clear: Boolean = false,
    /** R-368: tagged lines that must show whole (no "…"): a long name shrinks instead of being cut. */
    val whole: List<String> = emptyList(),
    /** R-455: the first-times tip ([WatchCopy.dialTip]) is still on. */
    val tip: Boolean = false,
    /** R-455: tagged lines that must NOT be drawn (the tip replaces Previous; the tip is gone after set 1). */
    val absent: List<String> = emptyList(),
    /** R-636: the heart sensor's status (the dim heart line shows only while READING). */
    val status: HeartRate.Status = HeartRate.Status.READING,
    /** R-636: tagged lines that MUST be drawn. */
    val present: List<String> = emptyList(),
    /** 30 Nov 2026 G5 round 3: there is no reading, so the heart in the top row must be grey (never the live colour). */
    val greyHeart: Boolean = false,
    /** Round 4: how old the last heart number is (the short hold keeps it, grey, through a sensor drop). */
    val bpmAgeMs: Long? = null,
    /** Round 4 (the top row must not jump): the clock is at its one size; [fullHeart]: the heart words too. */
    val steadyRow: Boolean = false,
    val fullHeart: Boolean = false,
    /** G5 round 7: what a screen reader must be given for the heart line ("" = its own words, a live number). */
    val spoken: String? = null,
    /** F378: is the heart rate allowed; can this watch show steps; the steps of the day (null = no number yet). */
    val hrAllowed: Boolean = true,
    val stepsCan: Boolean = false,
    val steps: Long? = null,
    /** R-1412: the button "Turn on" of the rest screen, at the place of this number (null = none). */
    val offer: WatchAsks.Offer? = null,
    /** F378: the orange line of the rest screen without its arrow ("" = no line; null = not checked). */
    val line: String? = null,
    /** F378: tagged lines and the exact words they must show, bright and dim. */
    val words: Map<String, String> = emptyMap(),
    /** F378: tagged lines of the rest screen that may end in "…" (only the longest exercise name). */
    val mayCut: List<String> = emptyList(),
  )

  private fun both(name: String, s: Shot) {
    shot(name, s, ambient = false)
    val bright = TextFit.box.toMap()
    shot("$name-ambient", s, ambient = true)
    if (!s.ring) return
    // F378: no part of the rest screen moves when the watch dims.
    for ((tag, dim) in TextFit.box) {
      val b = bright[tag] ?: continue
      assertEquals("${size.name}-$name: \"$tag\" moves sideways when the watch dims", b.center.x, dim.center.x, 1.5f)
      assertEquals("${size.name}-$name: \"$tag\" moves up or down when the watch dims", b.top, dim.top, 1.5f)
    }
  }

  /**
   * F378: the drawn letters of the line [tag] in the picture (px). The box of a line is higher than its letters (the
   * font's own space above and below), so the boxes of two lines can touch while their letters are far apart. The rows
   * above the letters (a quarter of the text size) and below them are left out: a neighbour's letters may stand there.
   */
  private fun letters(img: Bitmap, tag: String, box: Rect): Rect? {
    val em = (TextFit.size[tag] ?: 0f) * size.px / RingMath.DESIGN_PX
    val columns = maxOf(0, box.left.toInt()) until minOf(img.width, kotlin.math.ceil(box.right).toInt())
    val rows = maxOf(0, (box.top + 0.25f * em).toInt()) until minOf(img.height, (box.bottom - 0.05f * em).toInt())
    var left = Int.MAX_VALUE
    var top = Int.MAX_VALUE
    var right = -1
    var bottom = -1
    for (y in rows) for (x in columns) {
      val p = img.getPixel(x, y)
      if (maxOf((p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF) <= 70) continue
      left = minOf(left, x)
      top = minOf(top, y)
      right = maxOf(right, x)
      bottom = maxOf(bottom, y)
    }
    return if (right < 0) null else Rect(left.toFloat(), top.toFloat(), right + 1f, bottom + 1f)
  }

  /**
   * F378: the rest screen, measured on the letters of its lines in the picture. Fails when two lines overlap, a line is
   * cut, a line reaches the ring, a number is not at its place, the orange line says something else, or the exercise
   * name stands closer to the clock than in the picture the owner picked (his point, 23 Dec 2026).
   */
  private fun checkRest(file: File, s: Shot, ambient: Boolean) {
    val name = file.name
    val scale = size.px / RingMath.DESIGN_PX
    for (tag in listOf("clock", "countdown")) assertTrue("$name: \"$tag\" is not drawn", TextFit.box[tag] != null)
    for ((tag, cut) in TextFit.cut) assertTrue("$name: \"$tag\" was cut off", !cut || tag in s.mayCut)
    val img = BitmapFactory.decodeFile(file.absolutePath)
    val boxes = TextFit.box.toList().map { (tag, box) ->
      val drawn = letters(img, tag, box)
      assertNotNull("$name: no letters of \"$tag\" in the picture, at $box", drawn)
      tag to drawn!!
    }
    for (i in boxes.indices) for (j in i + 1 until boxes.size) {
      val (tagA, a) = boxes[i]
      val (tagB, b) = boxes[j]
      val wide = minOf(a.right, b.right) - maxOf(a.left, b.left)
      val high = minOf(a.bottom, b.bottom) - maxOf(a.top, b.top)
      assertTrue("$name: \"$tagA\" $a lies over \"$tagB\" $b", wide <= 0.5f || high <= 0.5f)
    }
    val c = size.px / 2f
    val inside = (RingMath.RADIUS - RingMath.STROKE / 2f) * scale + 1f
    for ((tag, b) in boxes) for (x in listOf(b.left, b.right)) for (y in listOf(b.top, b.bottom)) {
      val far = kotlin.math.hypot(x - c, y - c)
      assertTrue("$name: \"$tag\" $b reaches the ring ($far px from the middle, at most $inside)", far <= inside)
    }
    // The space under the clock, letters to letters, px of the design. In his pick (picture B) it is 21.4 to 23.5 on the
    // 7 watches, 19 for a very long name (smaller letters, but tall ones); in picture A it was 17, "a bit closer".
    val drawn = boxes.toMap()
    drawn["restExercise"]?.let { exercise ->
      val space = (exercise.top - drawn.getValue("clock").bottom) / scale
      assertTrue("$name: $space px between the clock and the exercise name", space in 18.5f..25.5f)
    }
    // The countdown's digits stay level with the middle of −15s and +15s, also the smaller ones of "10:00".
    val middle = drawn.getValue("countdown").center.y / scale
    assertEquals("$name: the middle line of the countdown", LogLayout.STEP_CENTRE_Y, middle, 2.5f)
    // The sizes and the places of his pick: heart rate left and steps right, one alone in the middle.
    assertEquals("$name: the clock's size", 34f, TextFit.size["clock"] ?: -1f, 0.01f)
    // R-1412: the button "Turn on" takes the place of its number.
    val heartPlace = if (s.stepsCan || s.offer == WatchAsks.Offer.STEPS) 152f else 228f
    val stepsPlace = if (s.hrAllowed || s.offer == WatchAsks.Offer.HEART_RATE) 300f else 228f
    TextFit.box["heart"]?.let { assertEquals("$name: the place of the heart rate", heartPlace * scale, it.center.x, 1.5f) }
    TextFit.box["steps"]?.let {
      assertEquals("$name: the place of the steps", stepsPlace * scale, it.center.x, 1.5f)
      assertEquals("$name: the size of the steps", 36f, TextFit.size["steps"] ?: -1f, 0.01f)
    }
    if (s.offer != null) {
      val button = TextFit.box["restOfferText"]
      if (ambient) {
        assertNull("$name: the dim screen has a button", button)
      } else {
        assertNotNull("$name: no button \"Turn on\"", button)
        val place = if (s.offer == WatchAsks.Offer.HEART_RATE) heartPlace else stepsPlace
        assertEquals("$name: the place of \"Turn on\"", place * scale, button!!.center.x, 1.5f)
        assertEquals("$name: the words of the button", "Turn on", TextFit.shown["restOfferText"])
        assertEquals("$name: what it turns on", if (s.offer == WatchAsks.Offer.HEART_RATE) "heart rate" else "steps", TextFit.shown["restOfferUnit"])
      }
    }
    s.line?.let { line ->
      // Dim, "End rest" does not show and no line has the arrow.
      val shown = if (line.isEmpty() || (ambient && line == WatchCopy.END_REST)) null else if (ambient) line else "$line ›"
      assertEquals("$name: the orange line", shown, TextFit.shown["next"])
    }
    for ((tag, words) in s.words) assertEquals("$name: the words of \"$tag\"", words, TextFit.shown[tag])
  }

  private fun shot(name: String, s: Shot, ambient: Boolean) {
    val file = File(out, "${size.name}-$name.png")
    TextFit.cut.clear()
    TextFit.size.clear()
    TextFit.lines.clear()
    TextFit.spoken.clear()
    TextFit.box.clear()
    TextFit.shown.clear()
    captureRoboImage(file.absolutePath) {
      Scaled(s.fontScale) {
        WatchScreen(
          s.snap,
          s.bpm,
          s.status,
          hrAllowed = s.hrAllowed,
          ambient = ambient,
          now = now,
          log = s.ui,
          dialTip = s.tip,
          bpmAgeMs = s.bpmAgeMs,
          steps = s.steps,
          stepsCan = s.stepsCan,
          restOffer = s.offer,
        )
      }
    }
    checkRoundCapture(file, size.dp, s.ring, s.edgeRing, size.px)
    if (s.ring) checkRest(file, s, ambient)
    if (s.clear && !ambient) checkClearAboveButton(file)
    // 30 Nov 2026 G5 round 3: the time + heart row (words now) stays inside the ring / glass; checkRoundCapture
    // leaves the top fifth out, so this checks it on its own.
    if (s.ring || "heart" in s.present) checkTopRowInside(file, s.ring)
    // The text size the screen was drawn at: the shot's own, else the watch's (the largest-text watches). Round 5
    // (code review): the grey-heart check scans the row at this size too (it used the shot's, so a shorter strip).
    val k = if (s.fontScale != 1f) s.fontScale else org.robolectric.RuntimeEnvironment.getApplication().resources.configuration.fontScale
    if (s.greyHeart) checkGreyHeart(file, s.ring, ambient, k)
    if (s.steadyRow && s.ring) {
      // F378: the rest screen's own clock and heart rate: each one size, whatever the sensor says.
      assertEquals("${file.name}: the clock's size", 34f, TextFit.size["clock"] ?: -1f, 0.01f)
      val heart = TextFit.size["heart"] ?: -1f
      if (s.fullHeart) assertEquals("${file.name}: the heart's size", 36f, heart, 0.01f)
      else assertTrue("${file.name}: heart words at $heart px", heart in 18f..22f)
    } else if (s.steadyRow) {
      val full = LogLayout.topBarText(k.coerceIn(1f, Px.LABEL_SCALE_MAX))
      assertEquals("${file.name}: the clock's size", full, TextFit.size["clock"] ?: -1f, 0.01f)
      if (s.fullHeart) assertEquals("${file.name}: the heart's size", full, TextFit.size["heart"] ?: -1f, 0.01f)
      // Words drawn smaller never go below 70 % of the normal size.
      TextFit.size["heart"]?.let { assertTrue("${file.name}: heart words at $it px", it >= LogLayout.topBarText(1f) * 0.7f - 0.01f) }
    }
    // R-455: the dim screen never shows the tip (nothing can be tapped there): Previous stays, the tip is absent.
    val whole = if (ambient) s.whole - "dialTip" else s.whole
    val absent = if (ambient) s.absent - "previous" + (if (s.tip) listOf("dialTip") else emptyList()) else s.absent
    for (tag in whole) assertTrue("${file.name}: \"$tag\" was cut off with …", TextFit.cut[tag] == false)
    for (tag in absent) assertTrue("${file.name}: \"$tag\" is drawn but must not be", TextFit.cut[tag] == null)
    for (tag in s.present) assertTrue("${file.name}: \"$tag\" is not drawn but must be", TextFit.cut[tag] != null)
    // R-1179: the tip names both boxes in one line, and stays big enough to read.
    TextFit.size["dialTip"]?.let { assertTrue("${file.name}: the tip at $it px", it >= 17f) }
    s.spoken?.let { assertEquals("${file.name}: what a screen reader says for the heart", it, TextFit.spoken["heart"]) }
    noSetNumber(file.name)
  }

  /** R-1177 (F604, owner: "remove the phrase set x of x"): no line of the page says which set it is. */
  private fun noSetNumber(name: String) {
    for ((tag, words) in TextFit.shown) {
      assertFalse("$name: \"$tag\" says which set it is: $words", Regex("[Ss]et [0-9]|[Ff]inal set|Warm-up [0-9]").containsMatchIn(words))
    }
  }

  /**
   * R-354 (5 Nov 2026 render): at the largest text the number pills touched Done, and Exercise done's
   * "Next 22.5 kg × 11" was cut off at Go. Finds the button's top on the centre line, then the nearest drawn
   * row above it (anything not black in the middle 70 %): at least 6 design px must be clear.
   */
  private fun checkClearAboveButton(file: File) {
    val img = BitmapFactory.decodeFile(file.absolutePath)
    val w = img.width
    val k = w / RingMath.DESIGN_PX
    val cx = w / 2
    fun accent(p: Int): Boolean = ((p shr 16) and 0xFF) > 200 && ((p shr 8) and 0xFF) in 70..150 && (p and 0xFF) < 90
    // The button is the first row with a solid accent band 30 px wide on the centre line (orange text is not).
    val half = (15f * k).toInt()
    val top = ((200f * k).toInt() until w).firstOrNull { y -> ((cx - half)..(cx + half)).all { accent(img.getPixel(it, y)) } } ?: -1
    assertTrue("${file.name}: no Done button found", top > 0)
    // Skip the button's own anti-aliased rim (3 rows), then look up for anything drawn.
    var y = top - 3
    while (y > 0 && (((w * 0.15f).toInt())..((w * 0.85f).toInt())).none { x -> img.getPixel(x, y).let { p -> maxOf((p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF) > 16 } }) y--
    val clear = top - 1 - y
    assertTrue("${file.name}: only $clear px clear above the button (need ${(6f * k).toInt()})", clear >= (6f * k).toInt())
  }

  /** The top fifth (time + heart row): no text pixel past the ring's inside edge (ring) or 2 dp from the glass. */
  private fun checkTopRowInside(file: File, ring: Boolean) {
    val img = BitmapFactory.decodeFile(file.absolutePath)
    val w = img.width
    val c = (w - 1) / 2f
    val r = w / 2f
    val limit = if (ring) r - (RingMath.DESIGN_PX / 2f - RingMath.RADIUS + RingMath.STROKE / 2f) * RingMath.scale(w.toFloat()) else r - 2f * (w / size.dp.toFloat())
    var on = 0
    for (y in 0 until (w * 0.2f).toInt()) for (x in 0 until w) {
      val p = img.getPixel(x, y)
      val red = (p shr 16) and 0xFF
      val g = (p shr 8) and 0xFF
      val b = p and 0xFF
      val d = kotlin.math.hypot(x - c, y - c)
      if (d > limit && d <= r + 0.5f && red > 110 && g > 110 && b > 110 && red - b < 45) on++
    }
    assertTrue("${file.name}: $on top-row text pixels past the ${if (ring) "ring's inside edge" else "glass edge"}", on <= 3)
  }

  /**
   * 30 Nov 2026 G5 round 3 (critic: an orange heart beside "Off wrist"): with no reading, nothing in the top row is
   * the live (accent) colour, and dim nothing is brighter than the dim grey (the heart was a white mark).
   */
  private fun checkGreyHeart(file: File, ring: Boolean, ambient: Boolean, fontScale: Float) {
    val img = BitmapFactory.decodeFile(file.absolutePath)
    val w = img.width
    val k = RingMath.scale(w.toFloat())
    // The row's bottom. Round 4 (code review): from the layout itself, not typed again here.
    var rows = 0 until (LogLayout.topBarBottom(fontScale.coerceIn(1f, Px.LABEL_SCALE_MAX)) * k).toInt()
    var columns = 0 until w
    if (ring) {
      // F378: on the rest screen the heart rate, its mark and "bpm" stand in their own box (75 px each side, 304 to 372).
      val heart = TextFit.box["heart"]
      assertNotNull("${file.name}: the heart rate has no place on the screen", heart)
      val middle = heart!!.center.x
      rows = (305f * k).toInt() until (372f * k).toInt()
      columns = (middle - 74f * k).toInt() until (middle + 74f * k).toInt()
    }
    var orange = 0
    var white = 0
    // F378: a corner of that box lies over the ring, which is orange; the ring is not part of the heart rate.
    val c = (w - 1) / 2f
    val inside = if (ring) (RingMath.RADIUS - RingMath.STROKE / 2f) * k - 2f else Float.MAX_VALUE
    for (y in rows) for (x in columns) {
      if (kotlin.math.hypot(x - c, y - c) > inside) continue
      val p = img.getPixel(x, y)
      val red = (p shr 16) and 0xFF
      val g = (p shr 8) and 0xFF
      val b = p and 0xFF
      // Round 4 (code review: only orange was looked for): any live colour, any gym's accent (blue, green, ...).
      if (maxOf(red, g, b) > 120 && maxOf(red, g, b) - minOf(red, g, b) > 40) orange++
      if (ambient && minOf(red, g, b) > 150) white++
    }
    assertTrue("${file.name}: $orange live-coloured pixels in the top row with no heart reading", orange <= 2)
    assertTrue("${file.name}: $white pixels brighter than the dim grey in the top row with no heart reading", white <= 2)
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

  private val editing = LogUi(rowKey = "set-2", weight = 22.5, reps = 15, edited = true, adjustAt = now - 500L)

  @Test fun nextSetScreen() = both("L01-next-set", Shot(nextSet(), clear = true, whole = listOf("exercise")))

  @Test fun warmUp() = both(
    "L02-warm-up",
    Shot(nextSet(e = entry.copy(w = 10.0, r = 12, warm = true), n = NextSet("Warm-up 1 of 2", "10 kg × 12", "10 kg × 12"))),
  )

  /** F248: a drop set has no rest before it, so it stands here right after the effort question, and it says "drop". */
  @Test fun dropSet() {
    both(
      "L47-drop-set",
      Shot(
        nextSet(e = entry.copy(w = 40.0, r = 10), n = NextSet("Set 4 of 4 · drop", "", "40 kg × 10")),
        clear = true,
        whole = listOf("exercise", "setKind"),
      ),
    )
    assertEquals("Drop set", TextFit.shown["setKind"])
  }

  @Test fun adjustWeight() = both("L03-adjust-weight", Shot(nextSet(), editing.copy(adjust = Adjust.WEIGHT)))

  @Test fun adjustReps() = both("L04-adjust-reps", Shot(nextSet(), editing.copy(reps = 16, adjust = Adjust.REPS)))

  @Test fun longName() = both("L05-long-name", Shot(nextSet("Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)"), clear = true, whole = listOf("exercise")))

  @Test fun effort() = both(
    "L06-effort",
    Shot(nextSet(), LogUi(phase = LogPhase.EFFORT, phaseAt = now - 1_600L), edgeRing = true),
  )

  /**
   * R-1173: with the watch's text one step larger (1.1) the title touched the buttons under it (cloud watches, 24 Dec
   * 2026). Measured on its letters in the picture: at least 4 dp free over the buttons, which start where they stood at 1.0.
   */
  @Test fun effortTitleKeepsClearOfTheButtons() {
    assertEquals("the buttons at the normal text size", 146f, LogLayout.effortGridTop(1f), 0f)
    for (k in listOf(1f, 1.1f)) {
      val name = "L68-effort-title-$k"
      shot(name, Shot(nextSet(), LogUi(phase = LogPhase.EFFORT, phaseAt = now - 1_600L), edgeRing = true, fontScale = k, whole = listOf("title")), ambient = false)
      val title = letters(BitmapFactory.decodeFile(File(out, "${size.name}-$name.png").absolutePath), "title", TextFit.box.getValue("title"))
      val dp = LogLayout.effortGridTop(k) * size.dp / RingMath.DESIGN_PX - title!!.bottom * size.dp / size.px
      assertTrue("${size.name}, text $k: $dp dp between the title and the buttons", dp >= 4f)
    }
  }

  // R-1160: the question shows the set kept at Done, bright and dim, whatever the phone names by now.
  private val held = HeldSet(
    row = row, key = "set-2", workout = 0L, entry = entry.copy(w = 60.0, r = 8), weight = 60.0, reps = 8, at = now - 1_600L,
  )
  private val asking = LogUi(phase = LogPhase.EFFORT, phaseAt = now - 1_600L, held = held)

  private fun effortSays(name: String, snap: WatchState.Snapshot, words: String) {
    for (ambient in listOf(false, true)) {
      TextFit.shown.clear()
      shot(if (ambient) "$name-ambient" else name, Shot(snap, asking, edgeRing = true, whole = listOf("effortSet")), ambient)
      assertEquals("$name: the set that will be sent", words, TextFit.shown["effortSet"])
    }
  }

  @Test fun effortKeepsTheSetWhenThePhoneNamesTheNext() = effortSays(
    "L43-effort-kept-set",
    nextSet(e = entry.copy(w = 62.5, r = 6), n = NextSet("Set 3 of 4", "", "62.5 kg × 6"))
      .copy(row = "{\"exKey\":\"ex-1\",\"setKey\":\"set-3\"}"),
    "60 kg × 8",
  )

  @Test fun effortShowsTheRepsTypedOnThePhone() = effortSays(
    "L44-effort-phone-reps",
    nextSet(e = entry.copy(w = 60.0, r = 10), n = NextSet("Set 2 of 4", "", "60 kg × 10")),
    "60 kg × 10",
  )

  @Test fun restTimer() = both("L07-rest",Shot(resting(), ring = true, whole = listOf("restExercise")))

  @Test fun saved() = both("L08-saved", Shot(resting(), LogUi(savedAt = now - 600L), ring = true))

  // R-674 feel review (30 Nov 2026): the rest ends on the same row whose numbers the rest screen said, as on a real
  // watch (both read the phone's next row). R-1177: a normal set of the same exercise has no line over its numbers.
  @Test fun restOver() = both(
    "L09-rest-over",
    Shot(
      nextSet(n = NextSet("Set 3 of 4", "20 kg × 15", "20 kg × 16")).copy(overAt = now - 1_500L),
      edgeRing = true,
      absent = listOf("newExercise", "setKind"),
    ),
  )

  /** R-873 (F309, F585): the watch's own notes when the phone names [title] at [set] after Bench Press. */
  private fun after(title: String, set: String) =
    LogUi(exercise = ExerciseNow(name = title, first = LogMath.setName(set), seen = setOf("Bench Press", title), isNew = true))

  /** The first set of the next exercise is at its boxes, with "New exercise" under its name (before: a screen with an arrow). */
  @Test fun newExercise() {
    both(
      "L10-new-exercise",
      Shot(
        nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")),
        after("Incline Dumbbell Press", "Set 1 of 3"),
        clear = true,
        whole = listOf("exercise", "newExercise", "previous"),
      ),
    )
    assertEquals("New exercise", TextFit.shown["newExercise"])
    assertNull(TextFit.shown["setKind"])
  }

  /** It starts with a warm-up: the words stand beside the pill, never on it. */
  @Test fun newExerciseWarmUp() {
    both(
      "L48-new-exercise-warm-up",
      Shot(
        nextSet("Squat", entry.copy(w = 40.0, r = 10, warm = true), NextSet("Warm-up 1 of 2", "40 kg × 10", "40 kg × 10")),
        after("Squat", "Warm-up 1 of 2"),
        clear = true,
        whole = listOf("exercise", "newExercise", "setKind"),
      ),
    )
    val words = TextFit.box["newExercise"]!!
    val pill = TextFit.box["setKind"]!!
    assertTrue("\"New exercise\" $words touches the warm-up line $pill", words.right < pill.left)
    assertEquals("Warm-up", TextFit.shown["setKind"])
  }

  // R-1177 (F604, owner, 24 Dec 2026: "remove the phrase set x of x"): the page of the boxes with no set number.

  /** The boxes stand where they stood, with one line under the name, with two, and with a long name. */
  @Test fun theBoxesKeepTheirPlace() {
    val design = RingMath.DESIGN_PX / size.px
    val shots = listOf(
      "normal" to Shot(nextSet()),
      "warm-up" to Shot(nextSet(e = entry.copy(w = 10.0, r = 12, warm = true), n = NextSet("Warm-up 1 of 2", "10 kg × 12", "10 kg × 12"))),
      "long-name" to Shot(nextSet("Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)")),
      "new-exercise" to Shot(
        nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")),
        after("Incline Dumbbell Press", "Set 1 of 3"),
      ),
      "drop-set" to Shot(nextSet(e = entry.copy(w = 40.0, r = 10), n = NextSet("Set 4 of 4 · drop", "", "40 kg × 10"))),
    )
    for ((name, s) in shots) {
      shot("L68-place-$name", s, ambient = false)
      assertEquals("${size.name}, $name: the middle of the weight box", 234.4f, TextFit.box.getValue("weightValue").center.y * design, 2.5f)
      if (name == "normal") {
        val space = (TextFit.box.getValue("previous").top - TextFit.box.getValue("exercise").bottom) * design
        assertEquals("${size.name}: the space between the name and the previous line", 12f, space, 2.5f)
      }
    }
  }

  @Test fun newExerciseDropSet() {
    both(
      "L69-new-exercise-drop-set",
      Shot(
        nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 2 · drop", "22.5 kg × 10", "22.5 kg × 11")),
        after("Incline Dumbbell Press", "Set 1 of 2 · drop"),
        clear = true,
        whole = listOf("exercise", "newExercise", "setKind", "previous"),
      ),
    )
    assertEquals("New exercise", TextFit.shown["newExercise"])
    assertEquals("Drop set", TextFit.shown["setKind"])
    val words = TextFit.box.getValue("newExercise")
    val kind = TextFit.box.getValue("setKind")
    assertTrue("\"New exercise\" $words stands left of \"Drop set\" $kind", words.right < kind.left)
  }

  /** R-1274, V12: on the dim screen "New exercise" is as bright as "Drop set" beside it, not the grey of the previous line. */
  @Test fun newExerciseIsAsBrightAsDropSet() {
    val name = "L69-new-exercise-ink-ambient"
    shot(
      name,
      Shot(
        nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 2 · drop", "22.5 kg × 10", "22.5 kg × 11")),
        after("Incline Dumbbell Press", "Set 1 of 2 · drop"),
      ),
      ambient = true,
    )
    val img = BitmapFactory.decodeFile(File(out, "${size.name}-$name.png").absolutePath)
    for (tag in listOf("setKind", "newExercise")) {
      val box = TextFit.box.getValue(tag)
      var brightest = 0
      for (y in box.top.toInt() until minOf(img.height, box.bottom.toInt())) for (x in box.left.toInt() until minOf(img.width, box.right.toInt())) {
        val p = img.getPixel(x, y)
        brightest = maxOf(brightest, (p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF)
      }
      assertTrue("${size.name}: \"$tag\" is only $brightest bright on the dim screen", brightest >= 0xB0)
    }
  }

  @Test fun restDropSet() = both(
    "L70-rest-drop-set",
    Shot(resting(n = NextSet("Set 4 of 4 · drop", "", "40 kg × 10")), ring = true, line = "Next: drop set, 40 kg × 10"),
  )

  /**
   * N8: no rest comes (rest "Off", or a drop set is next), so the page of the boxes says "Saved" for 2 seconds in the
   * place of the previous line. Red when it does not go, or when the name or the boxes move.
   */
  @Test fun savedWithNoRest() {
    val long = "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)"
    val cases = listOf(
      Triple("normal", nextSet(), LogUi()),
      Triple("warm-up", nextSet(e = entry.copy(w = 10.0, r = 12, warm = true), n = NextSet("Warm-up 1 of 2", "10 kg × 12", "10 kg × 12")), LogUi()),
      Triple("drop-set", nextSet(e = entry.copy(w = 40.0, r = 10), n = NextSet("Set 4 of 5 · drop", "40 kg × 10", "40 kg × 10")), LogUi()),
      Triple("long-name", nextSet(long, entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")), after(long, "Set 1 of 3")),
      Triple("new-short-name", nextSet("Squat", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")), after("Squat", "Set 1 of 3")),
      Triple("no-previous", nextSet(n = NextSet("Set 2 of 4", "", "20 kg × 16")), LogUi()),
      // A first set after a set with no rest: "Saved" stands over "Set weight and reps first" for 2 seconds.
      Triple("empty-boxes", nextSet(e = empty, n = firstTime).copy(row = openRow), LogUi()),
    )
    for ((name, snap, ui) in cases) for (ambient in listOf(false, true)) {
      val file = "L71-saved-$name"
      val dim = if (ambient) "-ambient" else ""
      shot("$file$dim", Shot(snap, ui.copy(savedAt = now - 600L), whole = listOf("exercise", "savedLine")), ambient)
      // R-1274, V11: under a long name there is one line only, so the chip itself says that the exercise is another one.
      val words = if (name == "long-name") "Saved · New exercise" else "Saved · Next set"
      assertEquals("${size.name}-$file$dim", words, TextFit.shown["savedLine"])
      val first = name == "long-name" || name == "new-short-name"
      assertEquals("${size.name}-$file$dim: \"New exercise\" beside \"Saved\"", name == "new-short-name", TextFit.shown["newExercise"] != null)
      assertNull("${size.name}-$file$dim: \"Saved\" stands in the place of the previous line", TextFit.shown["previous"])
      assertNull("${size.name}-$file$dim: \"Saved\" stands in the place of what is missing", TextFit.shown["missing"])
      val nameTop =TextFit.box.getValue("exercise").top
      val boxTop = TextFit.box.getValue("weightValue").top
      shot("$file-gone$dim", Shot(snap, ui.copy(savedAt = now - 2_000L)), ambient)
      assertNull("${size.name}-$file$dim: \"Saved\" goes after 2 seconds", TextFit.shown["savedLine"])
      assertEquals("${size.name}-$file$dim: \"New exercise\" after \"Saved\"", first, TextFit.shown["newExercise"] != null)
      assertEquals("${size.name}-$file$dim: the previous line is back", name != "no-previous" && name != "empty-boxes", TextFit.shown["previous"] != null)
      assertEquals("${size.name}-$file$dim: what is missing is back", if (name == "empty-boxes") "Set weight and reps first" else null, TextFit.shown["missing"])
      assertEquals("${size.name}-$file$dim: the name moves", nameTop, TextFit.box.getValue("exercise").top, 1f)
      assertEquals("${size.name}-$file$dim: the boxes move", boxTop, TextFit.box.getValue("weightValue").top, 1f)
    }
  }

  /** N8: the tip for a new member gives its line to "Saved" for 2 seconds, then it is back. The tip shows only bright. */
  @Test fun savedThenTheTip() {
    val tipSet = nextSet(n = firstSet)
    shot("L71-saved-tip", Shot(tipSet, LogUi(savedAt = now - 600L), tip = true, whole = listOf("exercise", "savedLine"), absent = listOf("dialTip", "previous")), ambient = false)
    assertEquals("Saved · Next set", TextFit.shown["savedLine"])
    shot("L71-saved-tip-gone", Shot(tipSet, LogUi(savedAt = now - 2_000L), tip = true, whole = listOf("exercise", "dialTip"), absent = listOf("savedLine", "previous")), ambient = false)
  }

  /** N7: the rest ends at another exercise: "Rest over" says it, by the rule of the page of the boxes. */
  @Test fun restOverNewExercise() {
    val incline = nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11"))
    both(
      "L72-rest-over-new-exercise",
      Shot(incline.copy(overAt = now - 1_500L), after("Incline Dumbbell Press", "Set 1 of 3"), edgeRing = true, whole = listOf("newExercise"), absent = listOf("setKind")),
    )
    assertEquals("New exercise", TextFit.shown["newExercise"])
    val squat = nextSet("Squat", entry.copy(w = 40.0, r = 10, warm = true), NextSet("Warm-up 1 of 2", "40 kg × 10", "40 kg × 10"))
    both(
      "L72-rest-over-new-exercise-warm-up",
      Shot(squat.copy(overAt = now - 1_500L), after("Squat", "Warm-up 1 of 2"), edgeRing = true, whole = listOf("newExercise", "setKind")),
    )
    assertEquals("Warm-up", TextFit.shown["setKind"])
    assertTrue("\"Warm-up\" stands right of \"New exercise\"", TextFit.box.getValue("newExercise").right < TextFit.box.getValue("setKind").left)
  }

  /** The tip for a new member keeps its line under it. */
  @Test fun newExerciseTip() = both(
    "L49-new-exercise-tip",
    Shot(
      nextSet("Incline Dumbbell Press", entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")),
      after("Incline Dumbbell Press", "Set 1 of 3"),
      tip = true,
      clear = true,
      whole = listOf("exercise", "newExercise", "dialTip"),
      absent = listOf("previous"),
    ),
  )

  @Test fun notSaved() = both("L11-not-saved", Shot(resting(), LogUi(phase = LogPhase.NOT_SAVED, phaseAt = now - 300L)))

  // Real data the design does not draw: each must still fit inside the round glass.

  @Test fun pounds() = both(
    "L12-pounds",
    Shot(nextSet(e = entry.copy(w = 135.0, r = 8, unit = "lb", step = 5.0), n = NextSet("Set 2 of 4", "135 lb × 8", "140 lb × 8"))),
  )

  @Test fun bigWeight() = both(
    "L13-big-weight",
    Shot(nextSet(e = entry.copy(w = 102.5, r = 100), n = NextSet("Set 2 of 4", "102.5 kg × 100", "102.5 kg × 100")), clear = true),
  )

  @Test fun repsOnly() = both(
    "L17-reps-only",
    Shot(nextSet("Push-up", entry.copy(wOn = false, w = null, r = 20), NextSet("Set 2 of 3", "20", "20"))),
  )

  @Test fun noHeartRate() = both("L18-no-heart-rate", Shot(nextSet(), bpm = null))

  // R-636 (owner, 28 Nov 2026: "not capturing the heart rate when it's dim"): the dim top bar shows the live heart
  // rate next to the time while the sensor reads. 30 Nov 2026 G5 feel review round 3: searching says "♥ Reading…"
  // (G5 round 7; was "Finding pulse") and off the body "♥ Check strap" in the same place (as bright), grey, never the old number; unavailable
  // or no reading yet: no line.
  @Test fun dimHeartRateNextSet() = both("L28-dim-heart-rate", Shot(nextSet(), bpm = 128.0, present = listOf("heart")))

  @Test fun dimHeartRateRest() = both("L29-dim-heart-rate-rest", Shot(resting(), bpm = 128.0, ring = true, present = listOf("heart")))

  @Test fun dimHeartRateSearching() =
    shot("L30-dim-heart-rate-searching-ambient", Shot(nextSet(), bpm = 128.0, status = HeartRate.Status.WAITING, present = listOf("heart"), whole = listOf("heart"), greyHeart = true), ambient = true)

  @Test fun dimHeartRateOffWrist() =
    shot("L31-dim-heart-rate-off-wrist-ambient", Shot(nextSet(), bpm = null, status = HeartRate.Status.OFF_WRIST, present = listOf("heart"), greyHeart = true, whole = listOf("heart")), ambient = true)

  // 30 Nov 2026 G5 feel review round 2: the rest screen here (L29 kind) searching and off the wrist, dim (the critic:
  // no picture there); off the body says "♥ Check strap" bright and dim, whole at the largest text too (round 3: inside
  // the ring the time + heart row is drawn a little smaller when the words would touch it).
  @Test fun dimHeartRateRestSearching() =
    shot("L34-dim-heart-rate-rest-searching-ambient", Shot(resting(), bpm = 128.0, ring = true, status = HeartRate.Status.WAITING, present = listOf("heart"), whole = listOf("heart"), greyHeart = true), ambient = true)

  @Test fun dimHeartRateRestOffWrist() =
    shot("L35-dim-heart-rate-rest-off-wrist-ambient", Shot(resting(), bpm = null, ring = true, status = HeartRate.Status.OFF_WRIST, present = listOf("heart"), greyHeart = true, whole = listOf("heart")), ambient = true)

  @Test fun heartRateOffWrist() =
    both("L36-heart-rate-off-wrist", Shot(nextSet(), bpm = null, status = HeartRate.Status.OFF_WRIST, present = listOf("heart"), greyHeart = true, whole = listOf("heart")))

  // Round 4 (30 Nov 2026, code review): a one-second sensor drop keeps the last number, grey, for 10 s (never
  // "Reading…" flicking in and out, never the live colour).
  @Test fun heartRateHeldThroughADrop() =
    both("L39-heart-rate-held", Shot(nextSet(), bpm = 140.0, status = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), greyHeart = true, whole = listOf("heart"), steadyRow = true, fullHeart = true))

  @Test fun heartRateRestHeldThroughADrop() =
    both("L40-heart-rate-rest-held", Shot(resting(), bpm = 140.0, ring = true, status = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), greyHeart = true, whole = listOf("heart"), steadyRow = true, fullHeart = true))

  /**
   * Round 4 (30 Nov 2026, code review and fresh eyes, important: the rest screen's top row jumped, the clock shrinking
   * when "Reading…" or "Check strap" came): in every heart state, bright and dim, inside the ring and not, normal and
   * largest text, the clock is drawn at its one size; a number at that size too; words never cut.
   * F378 (23 Dec 2026): on the rest screen the clock stands alone (34 px) and the heart rate below (36 px, words 18 to
   * 22 px); there too neither changes its size with what the sensor says.
   */
  @Test fun theTopRowKeepsItsSize() {
    // The smallest, the usual and the widest round watch (24 pictures each).
    if (size !in listOf(WatchSizes.SMALL, WatchSizes.LARGE, WatchSizes.WIDE)) return
    val states = listOf(
      Triple("reading", HeartRate.Status.READING, 128.0),
      Triple("searching", HeartRate.Status.WAITING, null),
      Triple("check-strap", HeartRate.Status.OFF_WRIST, null),
    )
    for (rest in listOf(false, true)) for (scale in listOf(1f)) for ((name, status, bpm) in states) {
      val snap = if (rest) resting() else nextSet()
      val tag = "L41-top-row-${if (rest) "rest" else "set"}-$name${if (scale > 1f) "-largest-text" else ""}"
      both(tag, Shot(snap, bpm = bpm, ring = rest, status = status, fontScale = scale, present = listOf("heart", "clock"), whole = listOf("heart"), steadyRow = true, fullHeart = status == HeartRate.Status.READING))
    }
  }

  /**
   * G5 round 7 (30 Nov 2026, the main chat's pick): a held grey number is given to a screen reader as "last reading 140
   * beats per minute", on the next-set screen and the rest screen, bright and dim; a live number keeps its own words.
   */
  @Test
  fun aHeldHeartIsSpokenAsTheLastReading() {
    val said = "last reading 140 beats per minute"
    both("L42-heart-spoken-held", Shot(nextSet(), bpm = 140.0, status = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), spoken = said))
    both("L42-heart-spoken-rest-held", Shot(resting(), bpm = 140.0, ring = true, status = HeartRate.Status.WAITING, bpmAgeMs = 3_000L, present = listOf("heart"), spoken = said))
    both("L42-heart-spoken-live", Shot(nextSet(), bpm = 140.0, status = HeartRate.Status.READING, bpmAgeMs = 1_000L, present = listOf("heart"), spoken = ""))
  }

  @Test fun dimHeartRateNone() = shot("L32-dim-heart-rate-none-ambient", Shot(nextSet(), bpm = null, absent = listOf("heart")), ambient = true)

  @Test fun dimHeartRateUnavailable() =
    shot("L33-dim-heart-rate-unavailable-ambient", Shot(nextSet(), bpm = 128.0, status = HeartRate.Status.UNAVAILABLE, absent = listOf("heart")), ambient = true)

  // R-354: the lower time row leaves less room here; the largest text must still fit above Go.
  // R-368 (owner, 5 Nov 2026: "make sure a long exercise name works on this screen"): the longest name at the
  // largest text and on exercise done: shrunk to fit, never cut with "…".

  /** The drawn letters of [tag] in the picture [name], in px of the design. */
  private fun lettersOf(name: String, tag: String): Rect {
    val drawn = letters(BitmapFactory.decodeFile(File(out, "${size.name}-$name.png").absolutePath), tag, TextFit.box.getValue(tag))
    assertNotNull("${size.name}-$name: no letters of \"$tag\"", drawn)
    val design = RingMath.DESIGN_PX / size.px
    return Rect(drawn!!.left * design, drawn.top * design, drawn.right * design, drawn.bottom * design)
  }

  /** The top of the countdown, −15s and +15s of a bright rest page (px of the screen). */
  private fun restPlaces(name: String, title: String): Map<String, Float> {
    var places = emptyMap<String, Float>()
    captureRoboImage(File(out, "${size.name}-$name.png").absolutePath) {
      val root = LocalView.current as RootForTest
      Box(
        Modifier.onGloballyPositioned {
          places = root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false).mapNotNull { node ->
            val tag = node.config.getOrNull(SemanticsProperties.TestTag)
            if (tag in listOf("countdown", "minus15", "plus15")) tag!! to node.boundsInRoot.top else null
          }.toMap()
        },
      ) {
        WatchScreen(resting(title), 132.0, HeartRate.Status.READING, hrAllowed = true, ambient = false, now = now)
      }
    }
    assertEquals("${size.name}-$name: the countdown and its two buttons", setOf("countdown", "minus15", "plus15"), places.keys)
    return places
  }

  /**
   * R-1274, V9: a name that does not fit in one line of the rest page stands in two, whole up to about 60 letters. An own
   * name of as many wide letters may still end in "…". Red when a name is cut, when its letters touch the countdown, when
   * something under it moves, or when a name that fits in one line changes.
   */
  @Test fun longNameRest() {
    val wide = "WIDE GRIP MACHINE CHEST PRESS WITH SLOW MOVEMENT AND LONG PAUSE"
    val library = "Single-Arm Overhead Dumbbell Extension"
    val design = RingMath.DESIGN_PX / size.px
    // The name, the free space to the digits under it that it needs (px of the design), and may it end in "…"?
    val names = listOf(
      Triple("L21-long-name-rest", "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)", 0f),
      Triple("L21-long-name-rest-wide", wide, 0f),
      Triple("L21-long-name-rest-library", library, 8f),
    )
    // Still works: a name that fits in one line stays in one line, at the place of a short name. Its letters are 22 px, or a
    // little smaller where the glass is narrower (20 to 22), as before. In two lines they are 17 px or 16.
    for (ambient in listOf(false, true)) {
      val dim = if (ambient) "-ambient" else ""
      shot("L21-one-line-short$dim", Shot(resting(), ring = true, whole = listOf("restExercise")), ambient)
      val top = TextFit.box.getValue("restExercise").top
      shot("L21-one-line$dim", Shot(resting("Dumbbell Romanian Deadlift"), ring = true, whole = listOf("restExercise")), ambient)
      assertEquals("${size.name}$dim: the place of a name in one line", top, TextFit.box.getValue("restExercise").top, 1f)
      assertEquals("${size.name}$dim: the lines of a name that fits", 1, TextFit.lines["restExercise"])
      val letters = TextFit.size["restExercise"] ?: -1f
      assertTrue("${size.name}$dim: the size of a name in one line is $letters", letters in 19.99f..22.01f)
    }
    for ((name, title, space) in names) for (ambient in listOf(false, true)) {
      val file = if (ambient) "$name-ambient" else name
      val whole = if (title == wide) emptyList() else listOf("restExercise")
      val s = Shot(resting(title), ring = true, whole = whole, mayCut = if (title == wide) listOf("restExercise") else emptyList())
      // [both] checks that nothing moves when the watch dims; its dim picture is the newest one.
      if (ambient) both(name, s) else shot(file, s, ambient = false)
      assertEquals("${size.name}-$file", title, TextFit.shown["restExercise"])
      assertEquals("${size.name}-$file: the lines of a long name", 2, TextFit.lines["restExercise"])
      val high = TextFit.box.getValue("restExercise").height * design
      assertTrue("${size.name}-$file: the name is $high px high", high <= 45f)
      val free = lettersOf(file, "countdown").top - lettersOf(file, "restExercise").bottom
      assertTrue("${size.name}-$file: $free px between the name and the countdown", free >= space)
    }
    val short = restPlaces("L21-place-short", "Bench Press")
    val long = restPlaces("L21-place-library", library)
    for ((tag, top) in short) assertEquals("${size.name}: \"$tag\" moves with a long name", top, long.getValue(tag), 0.5f)
  }

  // F378 (owner, 23 Dec 2026, R-1173): the rest screen of his pick, the top of option B and the bottom of option A:
  // the clock alone, the heart rate and the steps where Skip was. [checkRest] measures every one of these pictures.

  private val nextLine = "Next: 20 kg × 16"
  private val steps = listOf("steps", "stepsUnit")
  private val heart = listOf("heart", "heartUnit")

  @Test fun restHeartAndSteps() = both(
    "L50-rest-heart-and-steps",
    Shot(resting(), ring = true, stepsCan = true, steps = 6_420L, present = heart + steps, line = nextLine, steadyRow = true, fullHeart = true, words = mapOf("heart" to "132", "heartUnit" to "bpm", "steps" to "6,420", "stepsUnit" to "steps")),
  )

  /** Steps are not allowed, or this watch cannot count them: the heart rate in the middle. */
  @Test fun restHeartOnly() = both(
    "L51-rest-heart-only",
    Shot(resting(), ring = true, present = heart, absent = steps, line = nextLine),
  )

  @Test fun restStepsOnly() = both(
    "L52-rest-steps-only",
    Shot(resting(), ring = true, hrAllowed = false, stepsCan = true, steps = 6_420L, present = steps, absent = heart, line = nextLine),
  )

  @Test fun restNoNumbers() = both(
    "L53-rest-no-numbers",
    Shot(resting(), ring = true, hrAllowed = false, absent = heart + steps, line = nextLine),
  )

  /** Steps are allowed, but there is no number of this day yet: the right side is empty, the heart rate stays left. */
  @Test fun restNoStepsYet() = both(
    "L54-rest-no-steps-yet",
    Shot(resting(), ring = true, stepsCan = true, present = heart, absent = steps, line = nextLine),
  )

  @Test fun restReading() = both(
    "L55-rest-reading",
    Shot(resting(), ring = true, bpm = null, status = HeartRate.Status.WAITING, stepsCan = true, steps = 6_420L, present = heart + steps, greyHeart = true, steadyRow = true, words = mapOf("heart" to "Reading…")),
  )

  @Test fun restCheckStrap() = both(
    "L56-rest-check-strap",
    Shot(resting(), ring = true, bpm = null, status = HeartRate.Status.OFF_WRIST, stepsCan = true, steps = 6_420L, present = heart + steps, greyHeart = true, steadyRow = true, words = mapOf("heart" to "Check strap")),
  )

  /** The watch's own dim screen switches the heart sensor off: the left side is empty, the steps stay at their place. */
  @Test fun restHeartSensorOff() {
    val off = Shot(resting(), ring = true, bpm = null, status = HeartRate.Status.UNAVAILABLE, stepsCan = true, steps = 6_420L, line = nextLine, words = mapOf("steps" to "6,420"))
    shot("L66-rest-heart-off", off.copy(present = heart + steps, greyHeart = true), ambient = false)
    val bright = TextFit.box.getValue("steps")
    shot("L66-rest-heart-off-ambient", off.copy(present = steps, absent = heart), ambient = true)
    val dim = TextFit.box.getValue("steps")
    assertEquals("the steps move sideways when the heart rate goes", bright.center.x, dim.center.x, 1.5f)
    assertEquals("the steps move up or down when the heart rate goes", bright.top, dim.top, 1.5f)
  }

  // R-1412 (F655, owner, 29 Dec 2026, a photo of the rest with the heart rate alone): a number that was never answered
  // has a small button at its place. [checkRest] measures it.

  @Test fun restOffersSteps() = both(
    "L75-rest-offer-steps",
    Shot(resting(), ring = true, offer = WatchAsks.Offer.STEPS, present = heart, absent = steps, line = nextLine),
  )

  /** A new watch: nothing was answered yet. */
  @Test fun restOffersHeartRate() = both(
    "L76-rest-offer-heart-rate",
    Shot(resting(), ring = true, hrAllowed = false, offer = WatchAsks.Offer.HEART_RATE, absent = heart + steps, line = nextLine),
  )

  @Test fun restOffersHeartRateBesideSteps() = both(
    "L77-rest-offer-heart-rate-beside-steps",
    Shot(resting(), ring = true, hrAllowed = false, stepsCan = true, steps = 28_640L, offer = WatchAsks.Offer.HEART_RATE, present = steps, absent = heart, line = nextLine),
  )

  @Test fun restOffersStepsAfterTheLastSet() = both(
    "L78-rest-offer-all-sets-done",
    Shot(
      resting("", NextSet.NONE).copy(text = "All sets done · Finish", entry = null, row = ""),
      ring = true, offer = WatchAsks.Offer.STEPS, present = heart + "status" + "restExercise", line = "End rest", whole = listOf("restExercise", "status"),
    ),
  )

  /** The widest numbers there are, on every watch. */
  @Test fun restBigNumbers() = both(
    "L57-rest-big-numbers",
    Shot(
      resting().copy(rest = WatchState.Rest(startedAt = now, endsAt = now + 600_000L, next = "")),
      ring = true, bpm = 188.0, stepsCan = true, steps = 28_640L, present = heart + steps, steadyRow = true, fullHeart = true,
      words = mapOf("heart" to "188", "steps" to "28,640", "countdown" to "10:00"),
    ),
  )

  @Test fun restSavedChip() {
    both(
      "L58-rest-saved",
      Shot(
        resting(), LogUi(savedAt = now - 600L), ring = true, stepsCan = true, steps = 6_420L, present = heart + steps,
        absent = listOf("restExercise", "savedLine"), whole = listOf("savedRest"), line = nextLine,
      ),
    )
    // R-1274, V10: in a rest the chip says "Saved" alone; the orange line names the next set.
    assertEquals("${size.name}-L58-rest-saved", "Saved", TextFit.shown["savedRest"])
  }

  /** A long exercise name gets smaller, and is whole. */
  @Test fun restLongName() = both(
    "L59-rest-long-name",
    Shot(resting("Dumbbell Romanian Deadlift"), ring = true, stepsCan = true, steps = 6_420L, present = heart + steps, whole = listOf("restExercise"), line = nextLine),
  )

  @Test fun restNextSetWithoutNumbers() = both(
    "L60-rest-next-no-numbers",
    Shot(resting(n = NextSet("Set 1 of 3", "", "")), ring = true, stepsCan = true, steps = 6_420L, line = "Next set"),
  )

  @Test fun restAllSetsDone() = both(
    "L61-rest-all-sets-done",
    Shot(
      resting("", NextSet.NONE).copy(text = "All sets done · Finish", entry = null, row = ""),
      ring = true, stepsCan = true, steps = 6_420L, present = heart + steps + "status" + "restExercise", line = "End rest",
      whole = listOf("restExercise", "status"),
      words = mapOf("restExercise" to "All sets done", "status" to "Tap Finish on your phone"),
    ),
  )

  /** The phone has not named the next set (the screen still holds the set just sent): nothing, and "End rest" after 3 s. */
  private fun waitingFor(ms: Long) = LogUi(phase = LogPhase.SENDING, phaseAt = now - ms, sentKey = "set-2", sentAt = now - ms)

  @Test fun restEndRestAfterThreeSeconds() {
    both("L62-rest-end-rest", Shot(resting(), waitingFor(3_000L), ring = true, stepsCan = true, steps = 6_420L, line = "End rest"))
    both("L63-rest-no-line-yet", Shot(resting(), waitingFor(2_900L), ring = true, stepsCan = true, steps = 6_420L, line = "", absent = listOf("next")))
  }

  /** The gym's colour takes the place of orange (also the green and the blue picture of the website). */
  @Test fun restInTheGymsColour() {
    for ((name, colour) in listOf("L64-rest-gym-green" to "#16A34A", "L65-rest-gym-navy" to "#1E3A8A")) {
      both(name, Shot(resting().copy(accent = BrandColour.accentFor(colour)), ring = true, stepsCan = true, steps = 6_420L, present = heart + steps, line = nextLine))
    }
  }

  // R-455 (owner, 12 Nov 2026: make it clear the numbers can be changed with the dial): the one-time tip in place
  // of Previous on an exercise's first set, at the normal and the largest text, and with the longest name.
  // Every Next set capture above also shows the pills' thin outline and the dim dial arc at the right edge.
  private val firstSet = NextSet("Set 1 of 4", "20 kg × 15", "20 kg × 16")

  @Test fun dialTip() = both("L23-dial-tip", Shot(nextSet(n = firstSet), tip = true, clear = true, whole = listOf("exercise", "dialTip"), absent = listOf("previous")))

  /** R-1179, Z6: a set with one box: the tip names that box, in one whole line. */
  @Test fun dialTipForOneBox() {
    val cases = listOf(
      Triple("reps", entry.copy(wOn = false, w = null), "Turn the crown to change the reps"),
      Triple("weight", entry.copy(rOn = false, r = null), "Turn the crown to change the weight"),
    )
    for ((name, e, words) in cases) {
      shot("L23-dial-tip-$name", Shot(nextSet(e = e, n = firstSet), tip = true, whole = listOf("exercise", "dialTip"), absent = listOf("previous")), ambient = false)
      assertEquals("${size.name}-$name", words, TextFit.shown["dialTip"])
    }
  }

  /** R-1179, review: a new member, empty reps: the tip stands highest here, over "Set reps first". Both lines are whole. */
  @Test fun dialTipOverWhatIsMissing() {
    val snap = nextSet(e = empty.copy(w = 60.0), n = firstTime).copy(row = openRow)
    shot("L23-dial-tip-no-reps", Shot(snap, tip = true, whole = listOf("exercise", "dialTip", "missing"), absent = listOf("previous")), ambient = false)
    assertEquals(size.name, "Turn the crown for reps, tap for weight", TextFit.shown["dialTip"])
    assertEquals(size.name, "Set reps first", TextFit.shown["missing"])
  }

  // The tip waits while a number is being changed (the dial's own line shows), and is gone after set 1.
  @Test fun dialTipGivesWayToTheDial() = both("L26-dial-tip-reps-selected", Shot(nextSet(n = firstSet), editing.copy(reps = 16, adjust = Adjust.REPS), tip = true, absent = listOf("dialTip")))

  @Test fun dialTipNotOnSetTwo() = both("L27-dial-tip-set-2", Shot(nextSet(), tip = true, clear = true, absent = listOf("dialTip")))

  // R-1164 (openspec watch-first-sets, list H): a set with no numbers on the phone, and what the grey Done says.

  /**
   * What stands over Done ("" = no such line), and what a tap on Done does (null = Done is no button now). R-1179: and what
   * a screen reader gets for Done, and where Done stands (px).
   */
  private class Seen(val line: String, val tapDone: (() -> Boolean)?, val done: SemanticsConfiguration, val place: Rect)

  private fun seen(name: String, snap: WatchState.Snapshot, ui: LogUi = LogUi(), ambient: Boolean = false, onDone: () -> Unit = {}): Seen {
    TextFit.cut.clear()
    TextFit.shown.clear()
    TextFit.box.clear()
    var drawn = false
    var tap: (() -> Boolean)? = null
    var spoken = SemanticsConfiguration()
    var place = Rect.Zero
    captureRoboImage(File(out, "${size.name}-$name.png").absolutePath) {
      val root = LocalView.current as RootForTest
      Box(
        Modifier.onGloballyPositioned {
          val done = root.semanticsOwner.getAllSemanticsNodes(mergingEnabled = false)
            .firstOrNull { it.config.getOrNull(SemanticsProperties.TestTag) == "done" }
          drawn = done != null
          tap = done?.config?.getOrNull(SemanticsActions.OnClick)?.action
          if (done != null) {
            spoken = done.config
            place = done.boundsInRoot
          }
        },
      ) {
        WatchScreen(snap, 132.0, HeartRate.Status.READING, hrAllowed = true, ambient = ambient, now = now, log = ui, actions = LogActions(onDone = onDone))
      }
    }
    assertTrue("${size.name}-$name: the Done button is on the screen", drawn)
    val line = TextFit.shown["missing"].orEmpty()
    if (line.isNotEmpty()) assertEquals("${size.name}-$name: \"$line\" is whole", false, TextFit.cut["missing"])
    noSetNumber("${size.name}-$name")
    return Seen(line, tap, spoken, place)
  }

  private val empty = entry.copy(w = null, r = null, wNeed = true)
  private val firstTime = NextSet("Set 1 of 3", "", "")
  private val openRow = "{\"exKey\":\"ex-1\",\"setKey\":\"set-2\",\"open\":true,\"values\":null}"

  /** F7, L26: a hold with no time has no row; with a time it is logged as before. */
  @Test
  fun aHoldWithNoTimeIsLoggedOnThePhone() {
    val hold = entry.copy(wOn = false, rOn = false, w = null, r = null)
    val noTime = seen("L43-hold-no-time", nextSet("Plank", hold, firstTime).copy(row = ""))
    assertEquals("Log this set on your phone", noTime.line)
    assertNull("Done is grey", noTime.tapDone)
    var taps = 0
    val withTime = seen("L43-hold-with-time", nextSet("Plank", hold, NextSet("Set 1 of 3", "", "1:00")), onDone = { taps += 1 })
    assertEquals("", withTime.line)
    withTime.tapDone!!.invoke()
    assertEquals(1, taps)
  }

  /** F2, N16: the line names the empty box, with the phone's row and without one (an older phone app). */
  @Test
  fun emptyBoxesSayWhatIsMissing() {
    for (row in listOf(openRow, "")) {
      val both = seen("L44-first-time-empty", nextSet(e = empty, n = firstTime).copy(row = row))
      assertEquals("Set weight and reps first", both.line)
      assertNull("Done is grey", both.tapDone)
    }
    val noWeight = seen("L44-first-time-no-weight", nextSet(e = empty.copy(r = 8), n = firstTime).copy(row = openRow))
    assertEquals("Set weight first", noWeight.line)
    assertNull(noWeight.tapDone)
    val noReps = seen("L44-first-time-no-reps", nextSet(e = empty.copy(w = 60.0), n = firstTime).copy(row = openRow))
    assertEquals("Set reps first", noReps.line)
    assertNull(noReps.tapDone)
  }

  /** R-873, W5: while a set is on its way (no rest runs), Done is grey, so a second tap can log nothing. */
  @Test fun doneIsGreyWhileASetIsOnItsWay() {
    assertNotNull("Done is a button before", seen("L67-before-sending", nextSet()).tapDone)
    assertNull("Done is grey", seen("L67-sending", nextSet(), waitingFor(300L)).tapDone)
  }

  /**
   * R-1179, Z7: from Done until the phone answers, with no rest, "Saving…" stands in the place of the previous line or of
   * the tip, bright and dim. Red when it is missing or cut, when it stays, or when the name, the boxes or Done move.
   */
  @Test fun sendingSaysSaving() {
    val kept = listOf("exercise", "weightValue", "repsValue")
    for (ambient in listOf(false, true)) {
      val dim = if (ambient) "-ambient" else ""
      // The picture of the page before Done (the same page as L01), then the same page while the set is on its way.
      val before = seen("L73-before$dim", nextSet(), ambient = ambient)
      assertNull("${size.name}$dim: no \"Saving…\" before Done", TextFit.shown["saving"])
      assertNotNull("${size.name}$dim: the previous line before Done", TextFit.shown["previous"])
      val places = kept.associateWith { TextFit.box.getValue(it) }
      val sending = seen("L73-place$dim", nextSet(), waitingFor(300L), ambient = ambient)
      for (tag in kept) {
        val here = TextFit.box.getValue(tag)
        assertEquals("${size.name}$dim: \"$tag\" moves sideways", places.getValue(tag).left, here.left, 1.5f)
        assertEquals("${size.name}$dim: \"$tag\" moves up or down", places.getValue(tag).top, here.top, 1.5f)
      }
      assertEquals("${size.name}$dim: Done moves", before.place.top, sending.place.top, 1.5f)
      shot("L73-saving$dim", Shot(nextSet(), waitingFor(300L), whole = listOf("exercise", "saving")), ambient)
      assertEquals("${size.name}$dim", "Saving…", TextFit.shown["saving"])
      assertNull("${size.name}$dim: \"Saving…\" stands in the place of the previous line", TextFit.shown["previous"])
      assertNull("${size.name}$dim: nothing is missing", TextFit.shown["missing"])
      // Then "Saved" takes the same line.
      shot("L73-saving-then-saved$dim", Shot(nextSet(), LogUi(savedAt = now - 600L), whole = listOf("savedLine"), absent = listOf("saving")), ambient)
    }
    // A new member: the tip gives way. The tip shows only bright.
    shot("L73-saving-first-set", Shot(nextSet(n = firstSet), waitingFor(300L), tip = true, whole = listOf("saving"), absent = listOf("dialTip", "previous", "missing")), ambient = false)
  }

  /** R-1179, Z7: "Saving…" stays until the end of the 10 seconds. Negative: on "Not saved" it is gone. */
  @Test fun savingStaysUntilNotSaved() {
    for (ms in listOf(0L, 5_000L, LogMath.CONFIRM_MS - 1L)) {
      shot("L73-saving-until-the-end", Shot(nextSet(), waitingFor(ms), whole = listOf("exercise", "saving"), absent = listOf("savedLine", "previous", "missing")), ambient = false)
      assertEquals("${size.name}, after $ms ms", "Saving…", TextFit.shown["saving"])
    }
    shot("L73-then-not-saved", Shot(nextSet(), LogUi(phase = LogPhase.NOT_SAVED, phaseAt = now - 300L), absent = listOf("saving", "savedLine")), ambient = false)
  }

  /** R-1179, Z8: a screen reader says "Done, button", and "off" while it is grey. A grey Done takes no tap; the dim page has no button. */
  @Test fun greyDoneIsAButtonThatIsOff() {
    val lit = seen("L74-done-lit", nextSet())
    assertEquals(Role.Button, lit.done.getOrNull(SemanticsProperties.Role))
    assertNull("a lit Done is not off", lit.done.getOrNull(SemanticsProperties.Disabled))
    assertNotNull("a lit Done takes a tap", lit.tapDone)
    val grey = listOf(
      "sending" to seen("L74-done-sending", nextSet(), waitingFor(300L)),
      "no reps" to seen("L74-done-no-reps", nextSet(e = empty.copy(w = 60.0), n = firstTime).copy(row = openRow)),
    )
    for ((why, s) in grey) {
      assertEquals(why, listOf("Done"), s.done.getOrNull(SemanticsProperties.ContentDescription))
      assertEquals(why, Role.Button, s.done.getOrNull(SemanticsProperties.Role))
      assertNotNull("$why: a grey Done is off", s.done.getOrNull(SemanticsProperties.Disabled))
      assertNull("$why: a grey Done takes no tap", s.tapDone)
    }
    val dim = seen("L74-done-dim-ambient", nextSet(), ambient = true)
    assertNull("the dim page has no button", dim.done.getOrNull(SemanticsProperties.Role))
    assertNull(dim.tapDone)
  }

  /** F1, F5: with his numbers in the boxes there is no line, and Done is a button. */
  @Test
  fun aFirstTimeSetWithNumbersCanBeLogged() {
    var taps = 0
    val dialled = LogUi(rowKey = "set-2", weight = 60.0, reps = 8, edited = true)
    val full = seen("L45-first-time-dialled", nextSet(e = empty, n = firstTime).copy(row = openRow), dialled, onDone = { taps += 1 })
    assertEquals("", full.line)
    full.tapDone!!.invoke()
    assertEquals(1, taps)
    // Reps only.
    val pushUp = nextSet("Push-up", empty.copy(wOn = false, wNeed = false), firstTime).copy(row = openRow)
    val reps = seen("L45-first-time-reps-only", pushUp, dialled.copy(weight = null), onDone = { taps += 1 })
    assertEquals("", reps.line)
    reps.tapDone!!.invoke()
    assertEquals(2, taps)
    // Added weight: an empty weight counts as none.
    val pullUp = nextSet("Weighted Pull-up", empty.copy(wNeed = false), firstTime).copy(row = openRow)
    val added = seen("L45-first-time-added-weight", pullUp, dialled.copy(weight = null), onDone = { taps += 1 })
    assertEquals("", added.line)
    added.tapDone!!.invoke()
    assertEquals(3, taps)
  }

  /** still works: a set with its own numbers has no such line. */
  @Test
  fun aSetWithNumbersHasNoLine() {
    val s = seen("L46-set-with-numbers", nextSet())
    assertEquals("", s.line)
    assertNotNull(s.tapDone)
  }

  @Test fun longNameNewExercise() {
    val name = "Single-Arm Dumbbell Bulgarian Split Squat (Rear Foot Elevated)"
    both(
      "L22-long-name-new-exercise",
      Shot(
        nextSet(name, entry.copy(w = 22.5, r = 11), NextSet("Set 1 of 3", "22.5 kg × 10", "22.5 kg × 11")),
        after(name, "Set 1 of 3"),
        clear = true,
        whole = listOf("exercise", "newExercise"),
      ),
    )
  }
}


@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w192dp-h192dp-round-watch-xhdpi")
class WatchLogSmallRoundTest : WatchLogRenderBase(WatchSizes.SMALL)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w228dp-h228dp-round-watch-xhdpi")
class WatchLogLargeRoundTest : WatchLogRenderBase(WatchSizes.LARGE)

// R-577 (15 Nov 2026): the screen sizes of the other watches members own (WatchSizes).

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w198dp-h198dp-round-watch-xhdpi")
class WatchLogGalaxy40OldTest : WatchLogRenderBase(WatchSizes.GALAXY_40_OLD)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w204dp-h204dp-round-watch-xhdpi")
class WatchLogPixel3SmallTest : WatchLogRenderBase(WatchSizes.PIXEL3_41)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w212dp-h212dp-round-watch-340dpi")
class WatchLogGalaxy44OldTest : WatchLogRenderBase(WatchSizes.GALAXY_44_OLD)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w226dp-h226dp-round-watch-340dpi")
class WatchLogGalaxy44NewTest : WatchLogRenderBase(WatchSizes.GALAXY_44_NEW)

@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w233dp-h233dp-round-watch-xhdpi")
class WatchLogWideRoundTest : WatchLogRenderBase(WatchSizes.WIDE)
