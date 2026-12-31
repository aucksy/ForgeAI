package com.forgeai.wear

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.rotary.onRotaryScrollEvent
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.LocalViewConfiguration
import androidx.compose.ui.platform.ViewConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material.TimeTextDefaults
import kotlin.math.ceil

/*
 * Watch logging (3 Nov 2026): the owner's approved design "MettleUp Watch Logging" (WatchLog.dc.html),
 * drawn at its own px on the 456 px round canvas and scaled by screen width / 456 ([Px]). Screens:
 * 1 Next set, 2a/2b the crown on weight or reps, 3 effort, 4 Saved + rest timer, 5 rest is over,
 * 7 not saved (6, exercise done, went with R-873); each has its always-on (dim) form: black, ink #BDBDBD, grey
 * #7A7A7A, outlines only, no fills, no seconds, no buttons; R-636 (28 Nov 2026, owner: "not capturing the
 * heart rate when it's dim"): the live heart rate next to the time while the sensor reads (before: none);
 * 30 Nov 2026 G5 feel review: words there while it searches or is off the wrist (round 3: "♥ Finding…", "♥ Reading…" since G5 round 7,
 * "♥ Check strap"), and the dim heart is the one
 * small filled grey-white mark every dim screen uses (DimHeartLine), the only fill on a dim screen.
 * The flow itself (what each tap does) is pure, in WatchLog.kt; MainActivity keeps its state.
 */

/** What the logging screens' taps do (MainActivity fills them; the render test leaves them empty). */
internal class LogActions(
  val onTapWeight: () -> Unit = {},
  val onTapReps: () -> Unit = {},
  val onCrown: (Int) -> Unit = {},
  val onDone: () -> Unit = {},
  val onRpe: (Double) -> Unit = {},
  val onSkipEffort: () -> Unit = {},
  val onMinus15: () -> Unit = {},
  val onPlus15: () -> Unit = {},
  val onSkipRest: () -> Unit = {},
  val onOk: () -> Unit = {},
)

/** The design's colour tokens, active and dim; the accent is the gym's ([palette]). */
private class LogInk(
  val ink: Color,
  val grey: Color,
  val acc: Color,
  val track: Color,
  val surf: Color,
  val line: Color,
)

@Composable
private fun logInk(ambient: Boolean): LogInk {
  val pal = palette(ambient)
  return if (ambient) {
    LogInk(Color(0xFFBDBDBD), Color(0xFF7A7A7A), pal.accent, Color.Transparent, Color.Transparent, Color(0xFF3A3A3A))
  } else {
    LogInk(Color.White, Color(0xFFA0A0A0), pal.accent, Color(0xFF242424), Color(0xFF1C1C1C), Color.Transparent)
  }
}

private const val CHECK = "M5 12.5l4.5 4.5L19 7.5"
private const val HEART_FILL = "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"

/** F378: two footprints, filled (24 x 24): the mark of the steps (the rest screen and the one-time question). */
internal const val STEPS_FILL =
  "M8.2 2.5c2 0 3.3 2 3.3 4.6 0 1.9-.6 3.2-.9 4.6l-4.2.6C6 10.900 4.900 9.300 4.900 6.900 4.900 4.300 6.200 2.500 8.200 2.500z" +
    "M6.700 14l4-.6c.3 2-.3 3.700-1.800 3.900-1.400.2-2.200-1.200-2.200-3.300z" +
    "M15.800 6.500c-2 0-3.300 2-3.300 4.600 0 1.900.6 3.200.9 4.600l4.200.6c.4-1.400 1.500-3 1.500-5.400 0-2.600-1.300-4.400-3.300-4.400z" +
    "M17.300 18l-4-.6c-.3 2 .3 3.700 1.800 3.900 1.400.2 2.200-1.200 2.200-3.300z"

/** The selected pill's warm fill and the unselected pill's dark fill (design). */
private val WarmFill = Color(0xFF2A1A12)
private val PillFill = Color(0xFF161616)

/** R-455: the unselected pill's thin outline (low contrast on [PillFill], so the screen stays calm). */
private val PillLine = Color(0xFF4A4A4A)

/** R-455: the dial's arc at rest: this share of the accent (full while a number is being changed). */
private const val CROWN_ARC_REST = 0.4f

/** The logging screens: one of [LogScreen] for this moment. */
@Composable
internal fun LogScreens(
  screen: LogScreen,
  snap: WatchState.Snapshot,
  card: SetCard,
  heart: WatchCopy.HeartLine?,
  ambient: Boolean,
  px: Px,
  now: Long,
  ui: LogUi,
  actions: LogActions,
  status: String?,
  dialTip: Boolean = false,
  /** F378: what this watch can show at all ([LogLayout.vitalPlaces]) and the steps to show now (null = no number). */
  heartCan: Boolean = false,
  stepsCan: Boolean = false,
  steps: Long? = null,
  /** F378: the real time at a draw ([now] can be a second old); without it, [now]. */
  wallClock: () -> Long = { now },
  /** R-1412: what the rest offers at the place of its number ([WatchAsks.restOffer]; null = no button). */
  restOffer: WatchAsks.Offer? = null,
  onRestOffer: (WatchAsks.Offer) -> Unit = {},
) {
  Box(Modifier.fillMaxSize()) {
    when (screen) {
      LogScreen.NEXT_SET -> NextSetScreen(snap, card, heart, ambient, px, now, ui, actions, dialTip)
      LogScreen.EFFORT -> EffortScreen(snap, card, heart, ambient, px, now, ui, actions)
      LogScreen.REST -> snap.rest?.let { RestScreen(it, card, heart, ambient, px, now, ui, actions, status, snap.entry?.warm == true, LogMath.nextKnown(ui.sentKey, snap.row), heartCan, stepsCan, steps, wallClock, restOffer, onRestOffer) }
      LogScreen.REST_OVER -> RestOverScreen(snap, card, ambient, px, now, ui, status)
      LogScreen.NOT_SAVED -> NotSavedScreen(heart, ambient, px, now, actions)
      LogScreen.BETWEEN -> Unit
    }
  }
}

// ------------------------------------------------------------------ shared pieces

/**
 * R-354 (owner, 5 Nov 2026: "see if some of the smaller fonts can be made a bit bigger by moving things a bit
 * around ... and push the time and the heart rate a bit lower, maybe by 5%"). Pure, so WatchLayoutTest checks it.
 *
 * - The time + heart rate row's top: 28 -> 50 px on every logging screen (+22 px = 4.8 % of 456; the rest
 *   screen already had it at 50, so all of them now match).
 * - The small lines grow by 2 px at the normal text size ([grown]); at the largest text size they stay
 *   exactly as big as before, because there the round screen has no room left (the stack, the pills and
 *   the Done button already fill it).
 */
internal object LogLayout {
  const val TOP_BAR = 50f
  const val TOP_BAR_BEFORE = 28f

  /** The Done button: its usual top, its size, and the least room left under it at the screen's bottom. */
  const val BUTTON_TOP = 304f
  const val BUTTON = 128f

  /** A small line [now] px at the normal text size, [before] px before R-354: grows with [k] up to before x 1.24. */
  fun grown(now: Float, before: Float, k: Float): Float = minOf(now * k, before * Px.LABEL_SCALE_MAX)

  /** The time row's text (20 -> 22 px) and its height (line height 1.2). */
  fun topBarText(k: Float): Float = grown(22f, 20f, k)

  fun topBarBottom(k: Float): Float = TOP_BAR + topBarText(k) * 1.2f

  /**
   * 30 Nov 2026 G5 round 3: the time + heart row's room (px at 456) at text [size]: the chord across the screen
   * at the row's letter tops (TOP_BAR + a quarter of the size), inside the rest ring's inner edge ([ring], 201 px
   * from the centre, less 1.5) or the glass (less 5.5, the 2 dp the edge check keeps clear on the small watch).
   */
  fun topRowRoom(size: Float, ring: Boolean): Float {
    val reach = if (ring) RingMath.RADIUS - RingMath.STROKE / 2f - 1.5f else RingMath.DESIGN_PX / 2f - 5.5f
    val dy = RingMath.DESIGN_PX / 2f - (TOP_BAR + size * 0.25f)
    return 2f * kotlin.math.sqrt((reach * reach - dy * dy).coerceAtLeast(0f))
  }

  /**
   * Round 3 (words in the heart's place, both reviewers): the row's text size. Unchanged when the row fits
   * ([widthAt] gives its width in px at 456 for a size); else the largest size, in 0.5 px steps down, that fits
   * [topRowRoom]; never below 70 % of the normal size (topBarText at 1, so the largest text never ends
   * up bigger than the room allows; measured: "Check strap" fits from 15.5 px, "Finding…" from 18.5; its G5 round 7 word "Reading…" is held whole by L41). Only the rest screen's row inside the ring needs it today.
   * Round 4: it sizes the heart words alone (the clock and the mark keep their size, so the row never jumps).
   * Round 5: [floor] (default 70 % of the normal size) and [room] (default: the room at each size tried, for a row
   * whose clock shrinks with it; [topRowFit] passes the room at the clock's size when only the words shrink).
   */
  fun topRowSize(
    size: Float,
    ring: Boolean,
    floor: Float = minOf(size, topBarText(1f)) * 0.7f,
    room: Float? = null,
    widthAt: (Float) -> Float,
  ): Float {
    var s = size
    while (s > floor) {
      if (widthAt(s) <= (room ?: topRowRoom(s, ring))) return s
      s -= 0.5f
    }
    return floor
  }

  /** R-636 round 5: the top row's sizes: [clock] (the clock and the heart mark), [words] (the heart words), [maxWords] (px the words may take). */
  data class TopRowFit(val clock: Float, val words: Float, val maxWords: Float)

  /**
   * R-636 round 5 (30 Nov 2026, code review): the top row's sizes at text size [full]. [lead] gives the clock, its gap
   * and the heart mark's width at a size; [wordsAt] the heart words' width at a size (px at 456).
   * - The row is centred and narrowest at the clock's letter tops, so the words are measured against the room at the
   *   clock's size (round 4 used the room at the words' own smaller size: 0.5 to 1 px too little).
   * - Words first: smaller, never below 70 % of the normal size.
   * - Only when they still do not fit (today one case: the largest text, inside the rest ring, "Check strap") the
   *   clock and the mark give up some room too, never below the normal size (topBarText at 1; round 4's code let
   *   them go to 70 %, while its comment and picture test L41 said never below the normal size). At the normal text
   *   size the clock therefore never changes.
   * - Past that the words would end in "…" ([TopRowFit.maxWords]); picture test L41 shows every word whole on the
   *   smallest, the usual and the widest round watch, at the normal and the largest text.
   */
  fun topRowFit(full: Float, ring: Boolean, lead: (Float) -> Float, wordsAt: (Float) -> Float): TopRowFit {
    val words = topRowSize(full, ring, room = topRowRoom(full, ring)) { s -> lead(full) + wordsAt(s) }
    val clock =
      if (lead(full) + wordsAt(words) <= topRowRoom(full, ring)) full
      else topRowSize(full, ring, floor = minOf(full, topBarText(1f))) { s -> lead(s) + wordsAt(words) }
    return TopRowFit(clock, words, (topRowRoom(clock, ring) - lead(clock)).coerceAtLeast(24f) + 1f)
  }

  /** Round 4: the widest time either clock format can show (tabular digits), so the heart words' size never moves with the time. */
  const val WIDEST_TIME = "00:00"

  /** Round 4 (fresh eyes: the grey heart "almost touches the C of Check strap"): the bright heart mark to its words. */
  const val HEART_GAP = 6f

  /** Round 4: the heart mark's width with its gap before the words, at the row's size (bright 16 + [HEART_GAP]; dim [DimHeart]). */
  fun heartMark(size: Float, ambient: Boolean): Float =
    if (ambient) size * (DimHeart.MARK_SHARE + DimHeart.GAP_SHARE) else 16f + HEART_GAP

  /** Next set: the top of the name / set / Previous stack, its reserved height (a two-line name), the pills' bottom. */
  fun nextSetTop(k: Float): Float = topBarBottom(k) + 2f

  fun nextSetStack(k: Float): Float =
    if (tight(k)) ceil(2f * 22f * k * 1f + 2f * grown(20f, 18f, k) * 1.1f + 4f) else ceil(2f * 22f * k * 1.1f + 2f * grown(20f, 18f, k) * 1.25f + 8f)

  /** Large text (x1.1 and up): the Next set stack sits tighter so it fits above Done. */
  fun tight(k: Float): Boolean = k > 1.1f

  /** R-1177: the space between the lines over the boxes: 12 px for the name and one more line, as before with more ([rows] = lines under the name). */
  fun nextSetGap(k: Float, rows: Int): Float = if (rows <= 1) 12f else if (tight(k)) 2f else 4f

  /** R-1177: the "Saved" chip: on the rest screen, and over the boxes when no rest comes. */
  const val SAVED_H = 34f
  const val SAVED_H_SET = 28f

  /** Effort: the line over "How hard was it?" + the title; then the grid of 4 and 5, the scale line and Skip. */
  fun effortTop(k: Float): Float = topBarBottom(k) + 2f

  /**
   * R-1173 (cloud watch, text 1.1: the title touched the buttons): the grid starts 12.5 px under the title's letters, at
   * least 4 dp on the smallest watch. The two lines really take the font's own height (1.366 of the size, 1.066 of it
   * down to the foot of the letters), not the 1.15 that is asked for. At the normal text size the grid stays at 146; at
   * the largest it stops at 157.5, where its second line keeps clear of the ring.
   */
  fun effortGridTop(k: Float): Float =
    (effortTop(k) + grown(20f, 18f, k) * 1.366f + 26f * k * 1.066f + 12.5f).coerceIn(146f, 157.5f)

  fun effortScaleTop(k: Float): Float = effortGridTop(k) + 134f + 6f

  fun effortSkipTop(k: Float): Float = effortScaleTop(k) + grown(18f, 16f, k) * 1.2f + 8f

  /** R-1170: button [i] of the effort grid: its left edge, its line and its width. Four on the first line, five on the second. */
  fun effortPill(i: Int): Triple<Float, Int, Float> =
    if (i < 4) Triple(51f + i * 90f, 0, 84f) else Triple(22f + (i - 4) * 84f, 1, 76f)

  /**
   * R-370 (owner, 5 Nov 2026: too much empty space under Skip): the rest screen's whole stack (name, timer with
   * −15 / +15, Previous, Next, Skip) sits this much lower than in R-368; the time row and the ring stay put.
   */
  const val REST_SHIFT = 14f

  /** R-1274: the top of an exercise name in two lines: the first capitals stand where those of one line stand. */
  const val REST_NAME_TWO_TOP = 97.7f

  /** R-368 rest screen: the countdown's line top (78 px digits centred between the name and Previous). */
  const val REST_CLOCK_TOP = 111f + REST_SHIFT

  /**
   * F378 (picture review, 24 Dec 2026): the 65 px digits of "10:00" stood 9.5 px higher than those of "1:23" (78 px),
   * so off the middle line of −15s and +15s ([STEP_CENTRE_Y]). A clock of 5 letters starts this much lower.
   */
  const val REST_CLOCK_LONG_DOWN = 9.5f

  /** R-368 rest screen: −15 / +15, centred level with the digits, 96 px in from each side. */
  const val STEP_CENTRE_X = 96f
  const val STEP_CENTRE_Y = 165f + REST_SHIFT
  const val STEP_CIRCLE = 84f
  const val STEP_TAP = 116f

  /**
   * F378 rest screen: the middles (px) of the heart rate and of the steps; null = no place. Decided by what this
   * watch can show at all ([heartCan], [stepsCan]), never by the reading of the moment, so nothing jumps.
   */
  fun vitalPlaces(heartCan: Boolean, stepsCan: Boolean): Pair<Float?, Float?> = when {
    heartCan && stepsCan -> Pair(152f, 300f)
    heartCan -> Pair(228f, null)
    stepsCan -> Pair(null, 228f)
    else -> Pair(null, null)
  }

  /**
   * F378 rest screen, the time of day alone (his pick, option B): its top and its size. The space between it and the
   * exercise name (96 px) is his point: never make it smaller, make the numbers below smaller instead.
   */
  const val REST_TIME_TOP = 44f
  const val REST_TIME = 34f

  /** F378 rest screen: the two number boxes (their middles: [vitalPlaces]); the number's row, then its mark and name. */
  const val VITAL_TOP = 304f
  const val VITAL_W = 150f
  const val VITAL_H = 76f
  const val VITAL_NUMBER_H = 42f

  /**
   * R-1412: the button "Turn on" stands in the place of a number: its outline, and its tap area ([VITAL_W] wide), which
   * goes lower than the number. The first [REST_OFFER_GAP] px take a tap and do nothing: the orange line's area ends there.
   */
  const val REST_OFFER_PILL_H = 38f
  const val REST_OFFER_PILL_W = 112f
  const val REST_OFFER_GAP = 8f
  const val REST_OFFER_H = 112f

  /** F378 rest screen: the tap area of the orange line: from just under −15 / +15 down to the number boxes. */
  const val END_REST_LEFT = 68f
  const val END_REST_TOP = 238f
  const val END_REST_W = 320f
  const val END_REST_H = 66f

  /** F378: the orange line takes a tap from this long after it first shows: a second tap on an effort number must not end the rest. */
  const val LINE_TAP_WAIT_MS = 1_000L

  /**
   * F378: when the orange line first showed. [now] is the real clock at that draw, not the time that the screen shows:
   * that one can be a second old (the screens before a rest draw once a second). A rest that starts later than [now]
   * ([startedAt]) counts from its start, at most [LINE_TAP_WAIT_MS] later (the phone's clock can differ). PURE.
   */
  fun lineShownAt(startedAt: Long, now: Long): Long = startedAt.coerceIn(now, now + LINE_TAP_WAIT_MS)

  /** F378: does the orange line take a tap now? Also after the watch's clock went back, so a rest can always be ended. PURE. */
  fun lineTaps(shownAt: Long, now: Long): Boolean = (now - shownAt) !in -LINE_TAP_WAIT_MS until LINE_TAP_WAIT_MS
}

/** A box at the design's (left, top), [w] x [h] px. */
private fun Modifier.at(px: Px, left: Float, top: Float, w: Float, h: Float): Modifier =
  this.offset(x = px.dp(left), y = px.dp(top)).size(px.dp(w), px.dp(h))

/** A full-width row whose content is centred, its top at [top] px. */
@Composable
private fun Centered(px: Px, top: Float, content: @Composable () -> Unit) {
  Box(Modifier.fillMaxWidth().padding(top = px.dp(top)), contentAlignment = Alignment.TopCenter) { content() }
}

internal fun fillIcon(d: String, color: Color): ImageVector =
  ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
    .addPath(pathData = addPathNodes(d), fill = SolidColor(color))
    .build()

/**
 * Time and heart rate, top centre (22 px / 600, was 20; the heart in the accent), its top at
 * [LogLayout.TOP_BAR] on every logging screen (R-354). R-636 (owner, 28 Nov 2026: "not capturing the heart
 * rate when it's dim"): dim, the time and the live heart rate while the sensor reads, words while it searches or
 * is off the wrist ([WatchCopy.heartLine]). 30 Nov 2026 G5 feel review: the dim heart is [DimHeartLine], the
 * same grey-white filled heart and SemiBold grey number as the dim rest screens (was a thin orange outline with
 * a bold white number brighter than the clock).
 * Round 3 (both reviewers, MUST FIX): "♥ Finding…" (G5 round 7: "♥ Reading…") / "♥ Check strap", and the heart grey with no reading
 * ([HeartInk], the bright one was the accent).
 * Round 4 (30 Nov 2026, code review and fresh eyes): the row no longer jumps. The clock and the heart mark keep one
 * size ([LogLayout.topBarText]) whatever the heart says; only words too wide for the room (inside the rest ring,
 * [ring]) are drawn smaller ([LogLayout.topRowFit], measured with the widest time, so the time ticking never moves
 * them), and every part is the same height, so the clock never moves up or down. Round 5: the one exception is the
 * largest text inside the ring with "Check strap", where the clock and the mark give up some room, never below the
 * normal size. The time is the watch's own
 * format with no AM / PM ([TimeTextDefaults.timeFormat], as on the other screens: was "11:13 AM" here and "11:13"
 * there), read on every redraw, so a 12 / 24 h change shows within a second.
 */
@Composable
private fun TopBar(px: Px, now: Long, heart: WatchCopy.HeartLine?, ambient: Boolean, timeInk: Color, ink: LogInk, ring: Boolean = false) {
  val minute = now / 60_000L
  val format = TimeTextDefaults.timeFormat()
  val time = remember(minute, format) { android.text.format.DateFormat.format(format, now).toString() }
  val full = LogLayout.topBarText(px.labelScale)
  val measurer = rememberTextMeasurer()
  val density = LocalDensity.current
  val word = heart?.text?.removePrefix(WatchCopy.HEART)?.trim()
  val wordWeight = if (ambient) DimHeart.WEIGHT else FontWeight.Bold
  // The clock's size, the words' size, and the most room the words may take (past that: "…", never over the ring).
  val fit = remember(word, ambient, full, ring, density, px) {
    if (word == null) return@remember Triple(full, full, 0f)
    val perDesignPx = with(density) { px.dp(1f).toPx() }
    fun width(text: String, s: Float, weight: FontWeight, spacing: Float): Float =
      measurer.measure(
        text,
        TextStyle(fontSize = px.sp(s), fontWeight = weight, fontFamily = Manrope, letterSpacing = spacing.em, fontFeatureSettings = "tnum"),
        softWrap = false,
        maxLines = 1,
      ).size.width / perDesignPx
    fun lead(s: Float): Float = width(LogLayout.WIDEST_TIME, s, FontWeight.SemiBold, 0.02f) + 12f + LogLayout.heartMark(s, ambient)
    // Round 5: words first, against the row's real room; only when they still do not fit (the largest text, inside
    // the ring, "Check strap") the clock and the mark give up some room too, never below the normal size.
    val f = LogLayout.topRowFit(full, ring, lead = { s -> lead(s) }) { s -> width(word, s, wordWeight, 0f) }
    Triple(f.clock, f.words, f.maxWords)
  }
  val clockSize = fit.first
  val wordSize = fit.second
  // Every part of the row is the clock's height (its size x 1.2), so the row and the clock never move.
  val wordLine = 1.2f * clockSize / wordSize
  Centered(px, LogLayout.TOP_BAR) {
    Row(verticalAlignment = Alignment.CenterVertically) {
      Line(time, px, clockSize, FontWeight.SemiBold, timeInk, spacing = 0.02f, lineHeight = 1.2f, tabular = true, tag = "clock")
      if (heart != null) {
        Spacer(Modifier.width(px.dp(12f)))
        if (ambient) {
          DimHeartLine(heart, px, clockSize, wordSize = wordSize, wordLine = wordLine, maxWidth = fit.third)
        } else {
          val mark = HeartInk.mark(ink.acc, ink.grey, heart.waiting)
          StrokeIcon(px.dp(16f), "heartIcon", "heartFill", mark) { fillIcon(HEART_FILL, mark) }
          Spacer(Modifier.width(px.dp(LogLayout.HEART_GAP)))
          Line(word!!, px, wordSize, FontWeight.Bold, if (heart.waiting) ink.grey else ink.ink, modifier = heartSpeech(heart), lineHeight = wordLine, tabular = true, maxWidth = fit.third, tag = "heart")
        }
      }
    }
  }
}

/** The big round Done (a check): 128 px, orange; dim: an outline. The column it sits in places it. */
@Composable
private fun DoneButton(px: Px, ambient: Boolean, enabled: Boolean, onClick: () -> Unit) {
  val ink = logInk(ambient)
  val bg = when {
    ambient -> Color.Transparent
    enabled -> ink.acc
    else -> Color(0xFF1C1C1C)
  }
  val line = if (ambient) Color(0xFF5A5A5A) else bg
  val mark = when {
    ambient -> Color(0xFF9A9A9A)
    enabled -> Color.Black
    else -> Color(0xFF5A5A5A)
  }
  Box(
    Modifier
      .size(px.dp(LogLayout.BUTTON))
      .clip(CircleShape)
      .background(bg)
      .border(px.dp(2f), line, CircleShape)
      .then(if (enabled && !ambient) Modifier.clickable(onClick = onClick) else Modifier)
      // R-674 item 11: the check mark had no spoken name.
      .semantics {
        contentDescription = WatchCopy.DONE
        // R-1179: a grey Done is still a button for a screen reader, one that is off. The dim screen has no buttons.
        if (!ambient) {
          role = Role.Button
          if (!enabled) disabled()
        }
      }
      .testTag("done"),
    contentAlignment = Alignment.Center,
  ) {
    val sw = if (ambient) 2f else 3f
    StrokeIcon(px.dp(60f), "doneIcon", "done", mark, sw) {
      strokeIcon(listOf(IconPath(CHECK, mark)), sw, StrokeCap.Round, StrokeJoin.Round)
    }
  }
}

/** A pill button with a word (Skip, OK). */
@Composable
private fun PillButton(px: Px, left: Float, top: Float, w: Float, h: Float, text: String, ambient: Boolean, tag: String, onClick: () -> Unit) {
  val ink = logInk(ambient)
  val shape = RoundedCornerShape(px.dp(h / 2f))
  Box(
    Modifier
      .at(px, left, top, w, h)
      .clip(shape)
      .background(ink.surf)
      .border(px.dp(2f), ink.line, shape)
      .then(if (ambient) Modifier else Modifier.clickable(onClick = onClick))
      .testTag(tag),
    contentAlignment = Alignment.Center,
  ) {
    Line(text, px, 22f, if (ambient) FontWeight.Medium else FontWeight.Bold, ink.ink, label = true)
  }
}

private fun DrawScope.circleBox(radius: Float): Pair<Offset, Size> {
  val k = size.minDimension / RingMath.DESIGN_PX
  val r = radius * k
  return Offset(center.x - r, center.y - r) to Size(2f * r, 2f * r)
}

/** A ring at [radius] px: a full [track] and the share [left] of it from 12 o'clock in [color]. */
@Composable
private fun Ring(radius: Float, stroke: Float, track: Color, color: Color, left: Float, tag: String) {
  Canvas(Modifier.fillMaxSize().testTag(tag)) {
    val (tl, box) = circleBox(radius)
    val w = stroke * size.minDimension / RingMath.DESIGN_PX
    if (track.alpha > 0f) drawArc(track, 0f, 360f, false, topLeft = tl, size = box, style = Stroke(width = w))
    val sweep = 360f * left.coerceIn(0f, 1f)
    if (sweep > 0f) drawArc(color, RingMath.START_ANGLE, sweep, false, topLeft = tl, size = box, style = Stroke(width = w, cap = StrokeCap.Round))
  }
}

/** The phone has the set: "Saved" on the rest page, "Saved · Next set" or "Saved · New exercise" over the boxes ([text]). */
@Composable
private fun SavedChip(px: Px, ink: LogInk, text: String, k: Float, height: Float, tag: String) {
  Row(
    Modifier
      .height(px.dp(height))
      .clip(RoundedCornerShape(px.dp(18f)))
      .background(ink.surf)
      .border(px.dp(1.5f), ink.line, RoundedCornerShape(px.dp(18f)))
      .padding(start = px.dp(12f), end = px.dp(16f))
      .testTag("saved"),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    StrokeIcon(px.dp(20f), "savedIcon", "savedCheck", ink.acc) { strokeIcon(listOf(IconPath(CHECK, ink.acc)), 3f, StrokeCap.Round, StrokeJoin.Round) }
    Spacer(Modifier.width(px.dp(6f)))
    Line(text, px, LogLayout.grown(20f, 18f, k), FontWeight.Bold, ink.ink, tag = tag)
  }
}

/** R-1177 (F604): only what is special about this set ([kind] = [WatchCopy.kindOfSet]). Which set it is stands on the phone. */
@Composable
private fun KindLine(px: Px, isNew: Boolean, kind: String, size: Float, lineHeight: Float, newInk: Color, kindInk: Color, edgeInk: Color) {
  if (!isNew && kind.isEmpty()) return
  Row(verticalAlignment = Alignment.CenterVertically) {
    if (isNew) Line(WatchCopy.NEW_EXERCISE, px, size, FontWeight.Bold, newInk, lineHeight = lineHeight, tag = "newExercise")
    if (kind == WatchCopy.WARM_UP_CHIP) {
      // R-674 feel review (30 Nov 2026): in a pill, so a warm-up stands out from a working set at a glance.
      if (isNew) Spacer(Modifier.width(px.dp(8f)))
      val chip = RoundedCornerShape(px.dp(14f * px.labelScale))
      Box(Modifier.border(px.dp(1.5f), edgeInk, chip).padding(horizontal = px.dp(10f)).testTag("warmUp"), contentAlignment = Alignment.Center) {
        Line(kind, px, size, FontWeight.Bold, kindInk, lineHeight = lineHeight, tag = "setKind")
      }
    } else if (kind.isNotEmpty()) {
      if (isNew) {
        Spacer(Modifier.width(px.dp(6f)))
        Line("·", px, size, FontWeight.SemiBold, edgeInk, lineHeight = lineHeight)
        Spacer(Modifier.width(px.dp(6f)))
      }
      Line(kind, px, size, FontWeight.Bold, kindInk, lineHeight = lineHeight, tag = "setKind")
    }
  }
}

/** R-1177: a line with no words, exactly as high as one with words, so nothing moves when words come or go. */
@Composable
private fun EmptyLine(px: Px, size: Float, lineHeight: Float) {
  Line(" ", px, size, FontWeight.Medium, Color.Transparent, Modifier.clearAndSetSemantics {}, lineHeight = lineHeight)
}

// ------------------------------------------------------------------ 1 / 2a / 2b. next set

@Composable
private fun NextSetScreen(
  snap: WatchState.Snapshot,
  card: SetCard,
  heart: WatchCopy.HeartLine?,
  ambient: Boolean,
  px: Px,
  now: Long,
  ui: LogUi,
  actions: LogActions,
  dialTip: Boolean,
) {
  val ink = logInk(ambient)
  val e = snap.entry ?: return
  val rowKey = LogMath.setKeyOf(snap.row)
  val w = LogMath.weight(ui, e, rowKey)
  val r = LogMath.repsNow(ui, e, rowKey)
  val adjust = if (ui.edited && ui.rowKey == rowKey) ui.adjust else Adjust.NONE
  val sending = ui.phase == LogPhase.SENDING
  val requester = remember { FocusRequester() }
  var carry by remember { mutableFloatStateOf(0f) }
  // R-360 (owner, 5 Nov 2026: "add vibration when someone increases or decreases the values using the rotating
  // dial, and one vibration per value"): one light tick each time the dial changes the shown weight or reps.
  // Only right after a dial turn (a tap or the phone changing the set never ticks); no tick at a limit (no change).
  val view = LocalView.current
  var crownAt by remember { mutableLongStateOf(0L) }
  LaunchedEffect(w, r) {
    if (LogMath.dialTicks(crownAt, android.os.SystemClock.uptimeMillis())) DialTick.tick(view)
  }
  Box(
    Modifier
      .fillMaxSize()
      .onRotaryScrollEvent { ev ->
        val (steps, rest) = LogMath.crownSteps(carry, ev.verticalScrollPixels)
        carry = rest
        if (steps != 0) {
          crownAt = android.os.SystemClock.uptimeMillis()
          actions.onCrown(steps)
        }
        true
      }
      .focusRequester(requester)
      .focusable(),
  ) {
    TopBar(px, now, heart, ambient, ink.grey, ink)
    // The name, what is special about the set and Previous stand above the pills, in the middle of their box (R-1177).
    val k = px.labelScale
    val stackH = LogLayout.nextSetStack(k)
    // R-354: "Previous ..." 18 -> 20 px (unchanged at the largest text size).
    val small = LogLayout.grown(20f, 18f, k)
    // One column: a taller stack (a long name at the largest text) pushes the pills down instead
    // of sliding under them (3 Nov render: "Previous" was hidden).
    // R-354 render (5 Nov): Done sits in the same column, at its usual 304 px unless the pills reach it (a two-line
    // name at the largest text): then 10 px under them. At the largest text the stack's lines sit tighter.
    val tight = LogLayout.tight(k)
    val top = LogLayout.nextSetTop(k)
    val kind = WatchCopy.kindOfSet(card.setLabel, e.warm)
    // R-873 (F309, F585): "New exercise", in place of the screen that stood before this one.
    val isNew = LogFlow.newExercise(ui, snap)
    // R-1177: with no rest after Done, two equal sets look the same: "Saved" says that the set was taken.
    val saved = LogFlow.showSaved(ui, now)
    // R-1274: under a name of two lines the line "New exercise" waits 2 seconds, in a line of the same height, and the chip
    // itself says "Saved · New exercise". Asked with the weight of the bright page, so bright and dim agree.
    val waits = saved && isNew && !fitsOneLine(card.exercise, px, 22f * k, FontWeight.ExtraBold, -0.01f, 300f)
    val lh = if (tight) 1.1f else 1.25f
    // R-455: the one-time tip takes Previous's line on the first set of an exercise (until used 3 times).
    // R-1179: it gives its line to "Saving…", as Previous does, so nothing moves.
    val tipHere = !sending && LogMath.showsTip(dialTip, card.setLabel, e, adjust, ambient)
    // R-674 e: a grey Done says what it needs ("Set reps first"). The line sits here, over the boxes it names:
    // under the round Done the screen's edge would cut it.
    // Review fix: the missing line wins over "Turn the crown" (the pick now stays, so a grey Done would otherwise
    // say nothing while a box is picked); the dim screen shows no crown hint (a turn there only wakes the watch).
    // R-1164: a set with no box on the watch and no row from the phone: "Log this set on your phone".
    val need = if (sending) null else LogMath.missing(e, w, r) ?: LogMath.onPhone(snap)
    val hint = adjust != Adjust.NONE && !ambient
    val sub = when {
      sending -> WatchCopy.SAVING
      need != null -> need
      hint -> LogMath.crownHint(adjust, e)
      tipHere -> ""
      else -> card.previous.orEmpty()
    }
    val rows = 1 + listOf(kind.isNotEmpty() || isNew, tipHere && sub.isNotEmpty()).count { it }
    Column(Modifier.fillMaxWidth().padding(top = px.dp(top)), horizontalAlignment = Alignment.CenterHorizontally) {
    Column(Modifier.fillMaxWidth().heightIn(min = px.dp(LogLayout.BUTTON_TOP - 10f - top)), horizontalAlignment = Alignment.CenterHorizontally) {
    Column(
      Modifier.fillMaxWidth().heightIn(min = px.dp(stackH)),
      verticalArrangement = Arrangement.spacedBy(px.dp(LogLayout.nextSetGap(k, rows)), Alignment.CenterVertically),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      if (card.exercise.isNotEmpty()) {
        Line(card.exercise, px, 22f, if (ambient) FontWeight.SemiBold else FontWeight.ExtraBold, ink.ink, spacing = -0.01f, lineHeight = if (tight) 1f else 1.1f, maxWidth = 300f, maxLines = 2, balanced = true, tag = "exercise", label = true, minSize = 16f / k)
      }
      // R-1274: on the dim screen "New exercise" is as bright as "Drop set", not the grey of the previous line.
      if (waits && kind.isEmpty()) EmptyLine(px, small, lh)
      else KindLine(px, isNew && !waits, kind, small, lh, if (ambient) ink.ink else ink.acc, ink.ink, ink.grey)
      if (tipHere && !(saved && sub.isEmpty())) {
        // R-1179: 392 px: the letters stand highest with "Set reps first" under them, and the glass has about 407 px there.
        Line(WatchCopy.dialTip(e), px, small, FontWeight.SemiBold, ink.ink, lineHeight = lh, maxWidth = 392f, tag = "dialTip", minSize = 14f)
      }
      if (saved) {
        // The chip stands out of its line a little, so nothing moves when it comes and goes: its own box is 0 high.
        Box(contentAlignment = Alignment.Center) {
          EmptyLine(px, small, lh)
          Box(Modifier.height(0.dp).wrapContentHeight(unbounded = true)) {
            SavedChip(px, ink, if (waits) WatchCopy.SAVED_NEW else WatchCopy.SAVED_NEXT, k, LogLayout.SAVED_H_SET, tag = "savedLine")
          }
        }
      } else if (sub.isNotEmpty()) {
        val loud = !sending && (hint || need != null)
        val tag = if (sending) "saving" else if (need != null) "missing" else "previous"
        Line(sub, px, small, if (loud) FontWeight.Bold else FontWeight.Medium, if (loud) ink.acc else ink.grey, lineHeight = lh, tabular = true, maxWidth = 360f, tag = tag)
      } else if (!tipHere) {
        // The empty last line: the name stays where it is when words come.
        EmptyLine(px, small, lh)
      }
    }
    // The big numbers, fixed size whatever the text size.
    Spacer(Modifier.height(px.dp(6f)))
    // R-674 a: the outline sits on the box the crown changes (the reps until he taps the weight), so he can see it;
    // the other box keeps its white number. The dim screen outlines only a box he picked.
    val outlined = if (ambient && adjust == Adjust.NONE) Adjust.NONE else LogMath.outlined(ui.copy(adjust = adjust), e, rowKey)
    run {
      Row(verticalAlignment = Alignment.CenterVertically) {
        if (e.wOn) {
          NumberPill(px, LogMath.num(w), e.unit, outlined == Adjust.WEIGHT, false, ambient, "weight", actions.onTapWeight)
        }
        if (e.wOn && e.rOn) {
          Spacer(Modifier.width(px.dp(8f)))
          Line("×", px, 30f, FontWeight.SemiBold, ink.grey)
          Spacer(Modifier.width(px.dp(8f)))
        }
        if (e.rOn) {
          NumberPill(px, LogMath.reps(r), "", outlined == Adjust.REPS, false, ambient, "reps", actions.onTapReps, WatchCopy.REPS_LABEL)
        }
        if (!e.wOn && !e.rOn) {
          // A timed or distance set: logged as the phone shows it (no crown).
          Line(snap.next.goal.ifEmpty { "—" }, px, 36f, FontWeight.ExtraBold, ink.ink, maxWidth = 340f, tag = "goal")
        }
      }
    }
    }
    Spacer(Modifier.height(px.dp(10f)))
    DoneButton(px, ambient, LogMath.canLog(snap.row, e, w, r) && !sending, actions.onDone)
    }
    // The crown's arc at the right edge (design: 6 px, 68 to 112 degrees from 12 o'clock), next to the dial.
    // R-455: shown at rest too, dim ([CROWN_ARC_REST] of the accent), so the dial reads as live; full accent while
    // a number is being changed. The dim screen draws it only while changing (no extra ink at rest, as before).
    val hasNumber = e.wOn || e.rOn
    if (adjust != Adjust.NONE || (hasNumber && !ambient)) {
      val arc = if (adjust != Adjust.NONE) ink.acc else ink.acc.copy(alpha = CROWN_ARC_REST)
      Canvas(Modifier.fillMaxSize().testTag(if (adjust != Adjust.NONE) "crownArc" else "crownArcRest")) {
        val (tl, box) = circleBox(219f)
        val sw = (if (ambient) 2f else 6f) * size.minDimension / RingMath.DESIGN_PX
        drawArc(arc, 68f - 90f, 44f, false, topLeft = tl, size = box, style = Stroke(width = sw, cap = StrokeCap.Round))
      }
    }
  }
  LaunchedEffect(Unit) {
    try {
      requester.requestFocus()
    } catch (_: Exception) {
      // quiet: no focus (a render without a window): the dial simply does nothing.
    }
  }
}

/** One big number in its 86 px pill; [selected] = the crown changes it, [other] = the other one is selected. */
@Composable
private fun NumberPill(px: Px, value: String, unit: String, selected: Boolean, other: Boolean, ambient: Boolean, tag: String, onTap: () -> Unit, spoken: String = "") {
  val ink = logInk(ambient)
  val shape = RoundedCornerShape(px.dp(28f))
  val bg = when {
    ambient -> Color.Transparent
    selected -> WarmFill
    else -> PillFill
  }
  // R-455: a thin low-contrast outline at rest so each number reads as a button; the selected one keeps its 3 px
  // accent ring. The dim screen keeps no outline (nothing can be tapped there).
  val line = when {
    selected -> ink.acc
    ambient -> Color.Transparent
    else -> PillLine
  }
  val numInk = if (other) ink.grey else ink.ink
  val unitInk = if (selected) ink.ink else ink.grey
  val size = if (value.length > 4) 54f else 64f
  Row(
    Modifier
      .height(px.dp(86f))
      .clip(shape)
      .background(bg)
      .border(px.dp(if (selected) 3f else 1.5f), line, shape)
      .then(if (ambient) Modifier else Modifier.clickable(onClick = onTap))
      // R-674 item 11: the reps box had no word a screen reader could say.
      .then(if (spoken.isNotEmpty()) Modifier.semantics { contentDescription = if (value == "—") "$spoken, empty" else "$value $spoken" } else Modifier)
      .padding(horizontal = px.dp(14f))
      .testTag(tag),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Line(value, px, size, if (ambient) FontWeight.Medium else FontWeight.ExtraBold, numInk, spacing = -0.04f, lineHeight = 1f, tabular = true, tag = "${tag}Value")
    if (unit.isNotEmpty()) {
      Spacer(Modifier.width(px.dp(4f)))
      Line(unit, px, 22f, FontWeight.Bold, unitInk, Modifier.padding(top = px.dp(20f)))
    }
  }
}

// ------------------------------------------------------------------ 3. effort (RPE)

@Composable
private fun EffortScreen(
  snap: WatchState.Snapshot,
  card: SetCard,
  heart: WatchCopy.HeartLine?,
  ambient: Boolean,
  px: Px,
  now: Long,
  ui: LogUi,
  actions: LogActions,
) {
  val ink = logInk(ambient)
  // R-1160: the set that will be sent (kept at Done), not the one the phone names by now.
  val held = ui.held?.let { LogFlow.heldNow(it, snap) }
  val e = held?.entry ?: snap.entry
  val rowKey = LogMath.setKeyOf(snap.row)
  Ring(218f, if (ambient) 2f else 4f, ink.track, if (ambient) Color(0xFF4A4A4A) else Color(0xFF7A7A7A), LogFlow.effortLeft(ui, now), "effortRing")
  TopBar(px, now, heart, ambient, ink.grey, ink)
  // R-354: the time row 22 px lower, so the grid, the scale line and Skip move down (the grid is now
  // centred on the screen); the set line 18 -> 20 px and "6 easy · 10 max" 16 -> 18 px.
  val k = px.labelScale
  val setSize = LogLayout.grown(20f, 18f, k)
  Centered(px, LogLayout.effortTop(k)) {
    // No extra space between the two lines (it was 2 px): the title keeps 4 dp to the buttons on the smallest watch.
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
      if (e != null) {
        val w = if (held != null) held.weight else LogMath.weight(ui, e, rowKey)
        val r = if (held != null) held.reps else LogMath.repsNow(ui, e, rowKey)
        val line = LogMath.setLine(w, r, e)
        if (line.isNotEmpty()) Line(line, px, setSize, FontWeight.SemiBold, ink.grey, lineHeight = 1.15f, tabular = true, tag = "effortSet")
      } else if (card.next != null) {
        Line(card.next, px, setSize, FontWeight.SemiBold, ink.grey, lineHeight = 1.15f, tabular = true)
      }
      Line(WatchCopy.HOW_HARD, px, 26f, if (ambient) FontWeight.SemiBold else FontWeight.ExtraBold, ink.ink, lineHeight = 1.15f, tag = "title", label = true)
    }
  }
  val gridTop = LogLayout.effortGridTop(k)
  for ((i, v) in LogMath.RPE.withIndex()) {
    val (left, row, width) = LogLayout.effortPill(i)
    val shape = RoundedCornerShape(px.dp(32f))
    Box(
      Modifier
        .at(px, left, gridTop + row * 70f, width, 64f)
        .clip(shape)
        .background(ink.surf)
        .border(px.dp(2f), ink.line, shape)
        .then(if (ambient) Modifier else Modifier.clickable { actions.onRpe(v) })
        .testTag("rpe${LogMath.rpe(v)}"),
      contentAlignment = Alignment.Center,
    ) {
      Line(LogMath.rpe(v), px, 28f, if (ambient) FontWeight.Medium else FontWeight.Bold, ink.ink, tabular = true)
    }
  }
  Centered(px, LogLayout.effortScaleTop(k)) {
    Line(WatchCopy.EFFORT_SCALE, px, LogLayout.grown(18f, 16f, k), FontWeight.SemiBold, ink.grey, lineHeight = 1.2f, tag = "scale")
  }
  PillButton(px, 153f, LogLayout.effortSkipTop(k), 150f, 80f, WatchCopy.SKIP, ambient, "skipEffort", actions.onSkipEffort)
}

// ------------------------------------------------------------------ 4. saved + rest timer

@Composable
private fun RestScreen(
  rest: WatchState.Rest,
  card: SetCard,
  heart: WatchCopy.HeartLine?,
  ambient: Boolean,
  px: Px,
  now: Long,
  ui: LogUi,
  actions: LogActions,
  status: String?,
  warmNext: Boolean = false,
  nextKnown: Boolean = true,
  heartCan: Boolean = false,
  stepsCan: Boolean = false,
  steps: Long? = null,
  wallClock: () -> Long = { now },
  restOffer: WatchAsks.Offer? = null,
  onRestOffer: (WatchAsks.Offer) -> Unit = {},
) {
  val ink = logInk(ambient)
  Ring(RingMath.RADIUS, if (ambient) RingMath.AMBIENT_STROKE else RingMath.STROKE, ink.track, ink.acc, RestText.fractionLeft(now, rest.startedAt, rest.endsAt), "ring")
  // F378 (owner, 23 Dec 2026): the time of day alone at the top, larger; the heart rate moved down ([RestVitals]).
  RestClock(px, now, ambient, ink)
  val savedChip = LogFlow.showSaved(ui, now)
  // R-354: the small lines 2 px bigger at the normal text size (as before at the largest).
  val k = px.labelScale
  // F378: after the final set no exercise comes, so its place says "All sets done" (the line below says what to do).
  val done = card.setLabel.isEmpty() && status == WatchCopy.ALL_SETS_DONE
  val top = if (done) WatchCopy.ALL_SETS_DONE_SHORT else card.exercise
  // R-343 (owner, 5 Nov 2026: "During the rest time, it's not showing the exercise name"): the exercise the next
  // set belongs to sits above the countdown, one line; the "Saved" chip takes its place for its few seconds.
  // R-1274: a name that does not fit in one line stands in two, narrower, so it stays clear of the digits and of −15s / +15s.
  if (!savedChip && top.isNotEmpty()) {
    val nameWeight = if (ambient) FontWeight.Medium else FontWeight.Bold
    if (fitsOneLine(top, px, 16f, FontWeight.Bold, -0.01f, 280f)) {
      Centered(px, 82f + LogLayout.REST_SHIFT) {
        Line(top, px, LogLayout.grown(22f, 20f, k), nameWeight, ink.ink, spacing = -0.01f, lineHeight = 1.1f, maxWidth = 280f, maxLines = 1, tag = "restExercise", minSize = 16f)
      }
    } else {
      Centered(px, LogLayout.REST_NAME_TWO_TOP) {
        Line(top, px, 17f, nameWeight, ink.ink, spacing = -0.01f, lineHeight = 1.1f, maxWidth = 248f, maxLines = 2, balanced = true, tag = "restExercise", minSize = 16f)
      }
    }
  }
  if (savedChip) {
    Centered(px, 80f + LogLayout.REST_SHIFT) { SavedChip(px, ink, WatchCopy.SAVED, k, LogLayout.SAVED_H, tag = "savedRest") }
  }
  val clock = LogMath.restClock(RestText.secondsLeft(now, rest.endsAt), ambient)
  // R-368 (owner, 5 Nov 2026: "make the timer about 15% smaller and move it up a bit"): 92 -> 78 px (76 -> 65 for
  // "10:00"), its digits now centred between the name and Previous (Previous and Next stay where they were).
  // F378: the smaller "10:00" starts lower, so its digits stay level with −15s and +15s, as "1:23" does.
  Centered(px, LogLayout.REST_CLOCK_TOP + if (clock.length > 4) LogLayout.REST_CLOCK_LONG_DOWN else 0f) {
    Line(clock, px, if (clock.length > 4) 65f else 78f, if (ambient) FontWeight.Medium else FontWeight.ExtraBold, ink.ink, spacing = -0.045f, lineHeight = 1f, tabular = true, tag = "countdown")
  }
  if (!ambient) {
    RoundSmall(px, LogLayout.STEP_CENTRE_X, WatchCopy.MINUS_15, "minus15", actions.onMinus15)
    RoundSmall(px, 456f - LogLayout.STEP_CENTRE_X, WatchCopy.PLUS_15, "plus15", actions.onPlus15)
  }
  // The phone's other words without a set ("Add an exercise on your phone.") can need two lines.
  val words = card.setLabel.isEmpty() && status != null && !done
  if (done) {
    // F378: one line where Previous stands; "End rest" keeps its normal place under it.
    Centered(px, 220f + LogLayout.REST_SHIFT) { Line(WatchCopy.TAP_FINISH, px, LogLayout.grown(20f, 18f, k), FontWeight.Medium, ink.grey, lineHeight = 1.2f, maxWidth = 330f, maxLines = 1, tag = "status", minSize = LINE_MIN) }
  } else if (card.setLabel.isEmpty() && status != null) {
    // F378: two lines, 8 px higher and tighter, so "End rest" fits under them (both at the size of the normal text
    // size, so they never touch the numbers below).
    Centered(px, 212f + LogLayout.REST_SHIFT) { Line(status, px, 20f, FontWeight.SemiBold, ink.grey, lineHeight = 1.15f, maxWidth = 300f, maxLines = 2, balanced = true, tag = "status") }
  } else {
    // Previous 18 -> 20 px, Next 22 -> 24 px; tighter line boxes keep both above the numbers.
    card.previous?.let { Centered(px, 220f + LogLayout.REST_SHIFT) { Line(it, px, LogLayout.grown(20f, 18f, k), FontWeight.Medium, ink.grey, lineHeight = 1.2f, tabular = true, maxWidth = 330f, tag = "previous", minSize = LINE_MIN) } }
  }
  // F378 (owner, 23 Dec 2026: "Remove skip button and use that to show heart rate on left and steps on right"): the
  // orange line ([WatchCopy.restLine]) ends the rest, as Skip did. Bright, an arrow at its end says so. Dim, "End rest"
  // does not show: a tap there only wakes the watch.
  val said = WatchCopy.restLine(card, warmNext, nextKnown, now - ui.sentAt)
  val line = said?.takeIf { !ambient || it != WatchCopy.END_REST }
  val finger = remember { MutableInteractionSource() }
  val pressed by finger.collectIsPressedAsState()
  // When the line first showed in this rest (0 = not yet); a plain holder, so writing it draws nothing again.
  val lineAt = remember(rest.startedAt) { longArrayOf(0L) }
  // Gone while the phone names no set: when it comes back in the same rest, it waits its second again.
  if (said == null) lineAt[0] = 0L
  if (line != null && lineAt[0] == 0L) lineAt[0] = LogLayout.lineShownAt(rest.startedAt, wallClock())
  val taps = !ambient && line != null && LogLayout.lineTaps(lineAt[0], wallClock())
  if (line != null) {
    Centered(px, (if (words) 260f else 246f) + LogLayout.REST_SHIFT) {
      Line(
        if (ambient) line else "$line ›",
        px,
        if (words) 24f else LogLayout.grown(24f, 22f, k),
        if (ambient) FontWeight.Medium else FontWeight.Bold,
        // The press look: no grey box, the line is white while the finger is down.
        if (pressed && !ambient) ink.ink else ink.acc,
        // R-1173: the tap area lies over the line and says it ([EndRestArea]), so a screen reader never reads it twice.
        modifier = if (taps) Modifier.clearAndSetSemantics {} else Modifier,
        lineHeight = 1.2f,
        tabular = true,
        maxWidth = 330f,
        tag = "next",
        minSize = 16f,
      )
    }
  }
  if (taps && line != null) EndRestArea(px, finger, WatchCopy.restLineSpoken(line), actions.onSkipRest)
  // R-1412: a number that was never answered has a small button at its place; what shows already is never offered.
  val offer = restOffer?.takeIf { (it == WatchAsks.Offer.HEART_RATE && !heartCan) || (it == WatchAsks.Offer.STEPS && !stepsCan) }
  // The places are the same dim, so nothing moves; the button itself is bright only.
  val places = LogLayout.vitalPlaces(heartCan || offer == WatchAsks.Offer.HEART_RATE, stepsCan || offer == WatchAsks.Offer.STEPS)
  RestVitals(px, heart, steps, places, ambient, ink)
  // When this button first showed: per rest and per thing, and again after a dim screen. Done stands at the same place.
  val offerAt = remember(rest.startedAt, offer) { longArrayOf(0L) }
  if (offer != null && !ambient) {
    if (offerAt[0] == 0L) offerAt[0] = LogLayout.lineShownAt(rest.startedAt, wallClock())
    val centreX = if (offer == WatchAsks.Offer.HEART_RATE) places.first else places.second
    if (centreX != null) RestOffer(px, centreX, offer, LogLayout.lineTaps(offerAt[0], wallClock()), ink) { onRestOffer(offer) }
  } else {
    offerAt[0] = 0L
  }
}

/**
 * R-1412 (F655, owner, 29 Dec 2026: a rest with the heart rate alone): "Turn on" at the place of a number that was never
 * answered, in the outline of the calm page's button; under it the mark and the name of the number. A tap opens the
 * watch's own box ([onTap]), only when [taps].
 */
@Composable
private fun RestOffer(px: Px, centreX: Float, what: WatchAsks.Offer, taps: Boolean, ink: LogInk, onTap: () -> Unit) {
  val heart = what == WatchAsks.Offer.HEART_RATE
  val finger = remember { MutableInteractionSource() }
  val pressed by finger.collectIsPressedAsState()
  Box(
    Modifier
      .at(px, centreX - LogLayout.VITAL_W / 2f, LogLayout.VITAL_TOP, LogLayout.VITAL_W, LogLayout.REST_OFFER_H)
      .pointerInput(Unit) { detectTapGestures {} },
    contentAlignment = Alignment.TopCenter,
  ) {
    // A screen reader hears one button, from the tap area below.
    Column(Modifier.clearAndSetSemantics {}, horizontalAlignment = Alignment.CenterHorizontally) {
      Box(Modifier.height(px.dp(LogLayout.VITAL_NUMBER_H)), contentAlignment = Alignment.Center) {
        Box(
          Modifier
            .size(px.dp(LogLayout.REST_OFFER_PILL_W), px.dp(LogLayout.REST_OFFER_PILL_H))
            .border(px.dp(2f), if (pressed) ink.ink else ink.grey, Pill),
          contentAlignment = Alignment.Center,
        ) {
          Line(WatchCopy.TURN_ON, px, 20f, FontWeight.SemiBold, ink.ink, tag = "restOfferText")
        }
      }
      Row(verticalAlignment = Alignment.CenterVertically) {
        StrokeIcon(px.dp(18f), "restOfferIcon", what, ink.grey) { fillIcon(if (heart) HEART_FILL else STEPS_FILL, ink.grey) }
        Spacer(Modifier.width(px.dp(5f)))
        Line(if (heart) WatchCopy.HEART_RATE_NAME else WatchCopy.STEPS_NAME, px, 20f, FontWeight.Medium, ink.grey, lineHeight = 1.2f, tag = "restOfferUnit")
      }
    }
    ExactTouch {
      Box(
        Modifier
          .offset(y = px.dp(LogLayout.REST_OFFER_GAP))
          .size(px.dp(LogLayout.VITAL_W), px.dp(LogLayout.REST_OFFER_H - LogLayout.REST_OFFER_GAP))
          .then(if (taps) Modifier.clickable(interactionSource = finger, indication = null, role = Role.Button, onClick = onTap) else Modifier)
          .semantics { contentDescription = WatchCopy.offer(what) }
          .testTag("restOffer"),
      )
    }
  }
}

/** Compose makes a small tap area larger by itself, over its neighbours: in here each one is exactly its box. */
@Composable
private fun ExactTouch(content: @Composable () -> Unit) {
  val current = LocalViewConfiguration.current
  val exact = remember(current) {
    object : ViewConfiguration by current {
      override val minimumTouchTargetSize: DpSize get() = DpSize.Zero
    }
  }
  CompositionLocalProvider(LocalViewConfiguration provides exact, content = content)
}

/**
 * F378: the tap area of the orange line, wider and higher than its words. It has no look of its own (the line turns
 * white, [finger]). It is exactly its box ([ExactTouch]), or it would lie over the countdown and the numbers. It covers
 * the whole line, and a screen reader skips what is covered (cloud watch, 454 px, 24 Dec 2026), so [spoken] says the
 * line too.
 */
@Composable
private fun EndRestArea(px: Px, finger: MutableInteractionSource, spoken: String, onEnd: () -> Unit) {
  ExactTouch {
    Box(
      Modifier
        .at(px, LogLayout.END_REST_LEFT, LogLayout.END_REST_TOP, LogLayout.END_REST_W, LogLayout.END_REST_H)
        .clickable(interactionSource = finger, indication = null, onClick = onEnd)
        .semantics { contentDescription = spoken }
        .testTag("endRest"),
    )
  }
}

/** F378: the time of day alone at the top of the rest screen, larger than in [TopBar] (22 px); the same format. */
@Composable
private fun RestClock(px: Px, now: Long, ambient: Boolean, ink: LogInk) {
  val minute = now / 60_000L
  val format = TimeTextDefaults.timeFormat()
  val time = remember(minute, format) { android.text.format.DateFormat.format(format, now).toString() }
  Centered(px, LogLayout.REST_TIME_TOP) {
    Line(time, px, LogLayout.REST_TIME, FontWeight.SemiBold, if (ambient) ink.grey else Color(0xFFD0D0D0), spacing = 0f, lineHeight = 1.15f, tabular = true, tag = "clock")
  }
}

/**
 * F378: the heart rate left and the steps of the day right, where Skip was; one alone sits in the middle ([places],
 * [LogLayout.vitalPlaces]). A number that is not there leaves its place empty, and nothing else moves.
 */
@Composable
private fun RestVitals(px: Px, heart: WatchCopy.HeartLine?, steps: Long?, places: Pair<Float?, Float?>, ambient: Boolean, ink: LogInk) {
  val number = if (ambient) DimHeart.numberInk(palette(true)) else ink.ink
  val heartX = places.first
  val stepsX = places.second
  if (heart != null && heartX != null) {
    val word = heart.text.removePrefix(WatchCopy.HEART).trim()
    val digits = word.all { it.isDigit() || it == '—' }
    val live = if (ambient) DimHeart.markInk(palette(true), heart.waiting) else HeartInk.mark(ink.acc, ink.grey, heart.waiting)
    Vital(px, heartX, word, digits, "bpm", HEART_FILL, live, if (heart.waiting) ink.grey else number, ambient, ink, "heart", heartSpeech(heart))
  }
  if (steps != null && stepsX != null) {
    val text = String.format(java.util.Locale.US, "%,d", steps)
    Vital(px, stepsX, text, true, "steps", STEPS_FILL, ink.grey, number, ambient, ink, "steps", Modifier)
  }
}

/** F378: one number of the rest screen: the number (or the heart's words, smaller), under it its mark and its name. */
@Composable
private fun Vital(
  px: Px,
  centreX: Float,
  text: String,
  digits: Boolean,
  unit: String,
  icon: String,
  iconInk: Color,
  textInk: Color,
  ambient: Boolean,
  ink: LogInk,
  tag: String,
  speech: Modifier,
) {
  val room = LogLayout.VITAL_W
  Box(
    Modifier
      .at(px, centreX - room / 2f, LogLayout.VITAL_TOP, room, LogLayout.VITAL_H)
      // A tap here is taken and does nothing, so it can never end the rest (dim, no part takes a tap).
      .then(if (ambient) Modifier else Modifier.pointerInput(Unit) { detectTapGestures {} }),
    contentAlignment = Alignment.TopCenter,
  ) {
    Column(horizontalAlignment = Alignment.CenterHorizontally) {
      // The font's own box around a number is higher than this place: it may stand out below, so the tail of the comma
      // in "6,420" is never cut off. The words ("Check strap") stand in the middle.
      Box(Modifier.height(px.dp(LogLayout.VITAL_NUMBER_H)).wrapContentHeight(if (digits) Alignment.Top else Alignment.CenterVertically, unbounded = true)) {
        Line(text, px, if (digits) 36f else 22f, if (ambient) FontWeight.Medium else FontWeight.Bold, textInk, modifier = speech, spacing = -0.02f, lineHeight = 1.1f, tabular = true, maxWidth = room, tag = tag, minSize = 18f)
      }
      Row(verticalAlignment = Alignment.CenterVertically) {
        StrokeIcon(px.dp(18f), "${tag}Icon", tag, iconInk) { fillIcon(icon, iconInk) }
        Spacer(Modifier.width(px.dp(5f)))
        Line(unit, px, 20f, FontWeight.Medium, ink.grey, lineHeight = 1.2f, tag = "${tag}Unit")
      }
    }
  }
}

/**
 * −15 / +15. R-368 (owner, 5 Nov 2026: he missed them in a real workout): the dark circle 64 -> 84 px, the tap
 * area 96 -> 116 px, the text 22 -> 26 px; centred level with the countdown's digits, mirrored about the middle.
 */
@Composable
private fun RoundSmall(px: Px, centreX: Float, text: String, tag: String, onClick: () -> Unit) {
  val tap = LogLayout.STEP_TAP
  Box(
    Modifier.at(px, centreX - tap / 2f, LogLayout.STEP_CENTRE_Y - tap / 2f, tap, tap).clip(CircleShape).clickable(onClick = onClick).testTag(tag),
    contentAlignment = Alignment.Center,
  ) {
    Box(Modifier.size(px.dp(LogLayout.STEP_CIRCLE)).clip(CircleShape).background(Color(0xFF1C1C1C)), contentAlignment = Alignment.Center) {
      Line(text, px, 26f, FontWeight.Bold, Color(0xFFA0A0A0), tabular = true)
    }
  }
}

// ------------------------------------------------------------------ 5. rest is over

@Composable
private fun RestOverScreen(snap: WatchState.Snapshot, card: SetCard, ambient: Boolean, px: Px, now: Long, ui: LogUi, status: String?) {
  val ink = logInk(ambient)
  val text = if (ambient) ink.ink else Color.Black
  Ring(218f, if (ambient) 2f else 4f, Color.Transparent, if (ambient) ink.acc else Color.Black, LogFlow.overLeft(snap.overAt, now), "overRing")
  TopBar(px, now, null, ambient, if (ambient) ink.grey else Color.Black, ink)
  // R-354: Previous, "Next" and the kind of the set (R-1177) 20 -> 22 px (as before at the largest text size).
  val small = LogLayout.grown(22f, 20f, px.labelScale)
  Column(
    Modifier.fillMaxSize().padding(top = px.dp(20f), start = px.dp(64f), end = px.dp(64f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(6f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Line(WatchCopy.REST_IS_OVER, px, 52f, if (ambient) FontWeight.SemiBold else FontWeight.ExtraBold, text, Modifier.padding(bottom = px.dp(10f)), spacing = -0.03f, lineHeight = 1.02f, maxLines = 2, balanced = true, tag = "restIsOver")
    if (card.setLabel.isNotEmpty()) {
      KindLine(px, LogFlow.newExercise(ui, snap), WatchCopy.kindOfSet(card.setLabel, snap.entry?.warm == true), small, 1.25f, text, text, text)
      card.previous?.let { Line(it, px, small, FontWeight.SemiBold, text, tabular = true, maxWidth = 340f, tag = "previous", minSize = LINE_MIN) }
      val goal = snap.next.goal.trim()
      if (goal.isNotEmpty()) {
        Row(verticalAlignment = Alignment.Bottom) {
          Line(WatchCopy.NEXT, px, small, FontWeight.Bold, text, Modifier.alignByBaseline())
          Spacer(Modifier.width(px.dp(10f)))
          Line(goal, px, if (goal.length > 10) 36f else 48f, if (ambient) FontWeight.SemiBold else FontWeight.ExtraBold, text, Modifier.alignByBaseline(), spacing = -0.03f, tabular = true, maxWidth = 300f, tag = "next")
        }
      }
    } else if (status != null) {
      Line(status, px, small, FontWeight.Bold, text, lineHeight = 1.25f, maxWidth = 320f, maxLines = 2, balanced = true, tag = "status")
    }
  }
}

// ------------------------------------------------------------------ 7. not saved

@Composable
private fun NotSavedScreen(heart: WatchCopy.HeartLine?, ambient: Boolean, px: Px, now: Long, actions: LogActions) {
  val ink = logInk(ambient)
  TopBar(px, now, heart, ambient, ink.grey, ink)
  Column(
    Modifier.fillMaxSize().padding(top = px.dp(30f), start = px.dp(72f), end = px.dp(72f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(8f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    StrokeIcon(px.dp(48f), "phoneOffIcon", "logPhoneOff", ink.grey, ink.acc) {
      strokeIcon(
        listOf(IconPath(PHONE_BODY, ink.grey), IconPath(PHONE_SPEAKER, ink.grey), IconPath(PHONE_SLASH, ink.acc)),
        1.6f,
        StrokeCap.Round,
        StrokeJoin.Miter,
      )
    }
    Line(WatchCopy.NOT_SAVED, px, 26f, if (ambient) FontWeight.SemiBold else FontWeight.ExtraBold, ink.ink, tag = "title", label = true)
    // R-354: 20 -> 22 px (as before at the largest text size).
    Line(WatchCopy.TICK_IT_ON_YOUR_PHONE, px, LogLayout.grown(22f, 20f, px.labelScale), FontWeight.Medium, ink.grey, lineHeight = 1.3f, maxLines = 2, balanced = true, tag = "reason")
    val shape = RoundedCornerShape(px.dp(44f))
    Box(
      Modifier
        .padding(top = px.dp(14f))
        .size(px.dp(160f), px.dp(88f))
        .clip(shape)
        .background(ink.surf)
        .border(px.dp(2f), ink.line, shape)
        .then(if (ambient) Modifier else Modifier.clickable(onClick = actions.onOk))
        .testTag("ok"),
      contentAlignment = Alignment.Center,
    ) {
      Line(WatchCopy.OK, px, 22f, if (ambient) FontWeight.Medium else FontWeight.Bold, ink.ink, label = true)
    }
  }
}

/** R-360: the dial's one light tick per value (the watch's own touch-vibration setting is respected). */
internal object DialTick {
  fun tick(view: android.view.View) {
    val c = if (android.os.Build.VERSION.SDK_INT >= 34) android.view.HapticFeedbackConstants.SEGMENT_FREQUENT_TICK else android.view.HapticFeedbackConstants.CLOCK_TICK
    view.performHapticFeedback(c)
  }
}
