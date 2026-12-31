@file:OptIn(ExperimentalTextApi::class)

package com.forgeai.wear

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Paint
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Fill
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.graphics.vector.rememberVectorPainter
import androidx.compose.ui.layout.layout
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.offset
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.toSize
import androidx.wear.compose.material.TimeTextDefaults
import kotlinx.coroutines.delay

/*
 * R-207 (29 Oct 2026): the watch rebuilt to the designer's "Ring" hand-off (direction 2a). Glance
 * only: no buttons during a workout (the old "Complete set" is gone); the only taps are the two
 * first-launch permission screens. Every size is the hand-off's px at 456 px, scaled by
 * screen width / 456 ([Px]). The screen is chosen from state alone ([ScreenSelector]); the render
 * test (WatchScreensRenderTest) photographs every screen and its ambient twin at 456 and 384 px.
 */

/** Manrope (OFL, Google Fonts), cut to static 500 / 600 / 700 / 800 (res/font, MANROPE-OFL.txt). */
internal val Manrope = FontFamily(
  Font(R.font.manrope_medium, FontWeight.Medium),
  Font(R.font.manrope_semibold, FontWeight.SemiBold),
  Font(R.font.manrope_bold, FontWeight.Bold),
  Font(R.font.manrope_extrabold, FontWeight.ExtraBold),
)

/** The hand-off's colour tokens, active and ambient. */
internal class Palette(
  val accent: Color,
  val text: Color,
  val grey: Color,
  val track: Color,
  val done: Color,
  val upcoming: Color,
)

internal val ActivePalette = Palette(
  accent = Color(0xFFF26B2A),
  text = Color(0xFFFFFFFF),
  grey = Color(0xFFA0A0A0),
  track = Color(0xFF242424),
  done = Color(0xFF6A6A6A),
  upcoming = Color(0xFF262626),
)

internal val AmbientPalette = Palette(
  accent = Color(0xFFB9592C),
  text = Color(0xFFC4C4C4),
  grey = Color(0xFF7C7C7C),
  track = Color(0xFF161616),
  done = Color(0xFF4A4A4A),
  upcoming = Color(0xFF1C1C1C),
)

/**
 * The gym's colour (BrandColour, already made readable on black) the screens draw in; null =
 * MettleUp orange. Set by [WatchScreen] from the phone's /forge/workout "accent".
 */
internal val LocalBrandAccent = staticCompositionLocalOf<Int?> { null }

/** The palette for [brand] (null = MettleUp's own): only the accent changes; ambient dims it. */
internal fun paletteFor(ambient: Boolean, brand: Int?): Palette {
  val base = if (ambient) AmbientPalette else ActivePalette
  if (brand == null) return base
  val accent = if (ambient) BrandColour.dim(brand) else brand
  return Palette(Color(accent), base.text, base.grey, base.track, base.done, base.upcoming)
}

@Composable
internal fun palette(ambient: Boolean): Palette {
  val brand = LocalBrandAccent.current
  return remember(ambient, brand) { paletteFor(ambient, brand) }
}

/** Ambient big numerals: no fill, a 1.5 px outline in this colour. */
private val OutlineInk = Color(0xFFD4D4D4)
private const val OUTLINE_PX = 1.5f

/** The clock's top edge, at 456 px. */
private const val CLOCK_TOP = 36f

/** The widest a one-line exercise name may be before it ends in "…". */
private const val NAME_MAX_WIDTH = 320f

internal val Pill = RoundedCornerShape(percent = 50)

/** R-1274: the height of "Allow", "Not now" and the button on the calm page (px of the design). The tests read it here. */
internal const val PILL_H = 56f

/**
 * R-1274: the finger area goes [up] and [down] past the drawn button; the place on the page stays that of the button. Put
 * `clickable` right after it and `padding(top = up, bottom = down)` after that.
 */
private fun Modifier.fingerArea(up: Dp, down: Dp): Modifier = layout { inner, limits ->
  val u = up.roundToPx()
  val d = down.roundToPx()
  val p = inner.measure(limits.offset(vertical = u + d))
  layout(p.width, (p.height - u - d).coerceAtLeast(0)) { p.place(0, -u) }
}

/**
 * The hand-off's px to this screen: value x (screen width / 456). Text is converted without the
 * member's font scale: the layout is drawn to fit inside the ring at exactly these sizes.
 */
internal class Px(private val dpPerPx: Float, private val density: Density) {
  private val fontScale = density.fontScale

  fun dp(px: Float): Dp = (px * dpPerPx).dp

  /**
   * R-577 (15 Nov 2026): exactly [dp] of [px] on screen at any text size. Dp.toSp undoes the member's
   * text size the way Android applies it: from Android 14 (Wear OS 5) big text grows LESS than the
   * setting (non-linear font scaling), so the old "divide by the font scale" shrank the big numbers
   * instead: at the largest text the rest countdown came out 23 % smaller than at the normal size.
   */
  fun sp(px: Float): TextUnit = with(density) { dp(px).toSp() }

  /**
   * Watch logging (3 Nov 2026, design "Largest system text"): labels grow with the member's text
   * size up to x1.24; the big numbers ([sp]) stay fixed, so nothing crosses the round edge.
   */
  val labelScale: Float = fontScale.coerceIn(1f, LABEL_SCALE_MAX)

  fun label(px: Float): TextUnit = with(density) { dp(px * labelScale).toSp() }

  companion object {
    const val LABEL_SCALE_MAX = 1.24f
  }
}

@Composable
private fun rememberPx(): Px {
  val widthDp = LocalConfiguration.current.screenWidthDp
  val density = LocalDensity.current
  return remember(widthDp, density) { Px(RingMath.scale(widthDp.toFloat()), density) }
}

/**
 * The whole watch screen, from state alone: MainActivity feeds it live, the render test feeds it
 * fixed states. [askHeartRate] / [askAlerts]: the first-launch permission screens are still to show (only with no
 * workout open). [askStep]: the number on them, "2 of 3" ([WatchAsks.stepNow]); null = one question, no number.
 */
@Composable
internal fun WatchScreen(
  snap: WatchState.Snapshot,
  bpm: Double?,
  hrStatus: HeartRate.Status,
  hrAllowed: Boolean,
  ambient: Boolean,
  now: Long,
  askHeartRate: Boolean = false,
  askAlerts: Boolean = false,
  alertsAlarmOnly: Boolean = false,
  askStep: String? = null,
  phoneConnected: Boolean = true,
  onAllowHeartRate: () -> Unit = {},
  onSkipHeartRate: () -> Unit = {},
  onAllowAlerts: () -> Unit = {},
  onSkipAlerts: () -> Unit = {},
  phoneAppMissing: Boolean = false,
  phoneAppRequest: PhoneApp.Request = PhoneApp.Request.IDLE,
  onGetPhoneApp: () -> Unit = {},
  log: LogUi = LogUi(),
  actions: LogActions = LogActions(),
  /** R-455: the first-times tip ([WatchCopy.dialTip]) is still on ([LogMath.tipOn]). */
  dialTip: Boolean = false,
  /** Round 4: how old the last heart number is (null = none or unknown), for the short hold ([WatchCopy.HEART_HOLD_MS]). */
  bpmAgeMs: Long? = null,
  /**
   * R-723: this version's "New on your watch" lines while the card is still to show ([WatchNews.decide] SHOW and
   * not seen yet); empty = no card. The selector shows it only with no workout open.
   */
  news: List<String> = emptyList(),
  /** R-723: the card has been on screen, not dimmed, for [WatchNews.SEEN_AFTER_MS]: it will not come back after this. */
  onNewsSeen: () -> Unit = {},
  /** R-723: the card is closed (a tap anywhere on it): never again for this version. */
  onNewsDone: () -> Unit = {},
  /** F378: the one-time question about the steps of the day is still to show (only with no workout open). */
  askSteps: Boolean = false,
  onAllowSteps: () -> Unit = {},
  onSkipSteps: () -> Unit = {},
  /** F378: the steps to show now ([StepsRule.shown]; null = no number), and whether this watch can show them at all. */
  steps: Long? = null,
  stepsCan: Boolean = false,
  /** F378: the real time at a draw, for the first second of the rest's orange line ([now] can be a second old). */
  wallClock: () -> Long = { now },
  /** R-1412: what the rest screen offers at the place of its number ([WatchAsks.restOffer]; null = no button). */
  restOffer: WatchAsks.Offer? = null,
  onRestOffer: (WatchAsks.Offer) -> Unit = {},
  /** R-1274: the one thing that is off, for the button on the calm page ([WatchAsks.offer]; null = no button). */
  offer: WatchAsks.Offer? = null,
  /** R-1274: that button may be drawn ([WatchAsks.offerReady]); before that only its place is kept. */
  offerReady: Boolean = false,
  onOffer: () -> Unit = {},
  /** R-1274: Android shows no box any more for the page that they opened again, so its first button says "Open settings". */
  toSettings: Boolean = false,
) {
  val px = rememberPx()
  val pal = remember(ambient, snap.accent) { paletteFor(ambient, snap.accent) }
  // "Rest is over" fills the screen with the gym's colour (MettleUp orange without a gym).
  val fill = remember(snap.accent) { paletteFor(false, snap.accent).accent }
  val kind = ScreenSelector.select(snap, askHeartRate, askAlerts,phoneConnected, phoneAppMissing, now, news = news.isNotEmpty(), askSteps = askSteps)
  // Watch logging: the logging screens replace the workout screens when the phone app takes sets.
  val logScreen = LogFlow.screen(kind, snap, log, now)
  val orange = !ambient && (if (logScreen != null) logScreen == LogScreen.REST_OVER else kind == WatchScreenKind.REST_IS_OVER)
  // The orange fills the round glass only (a square fill would paint the corners a round watch hides).
  val round = LocalConfiguration.current.isScreenRound
  CompositionLocalProvider(LocalBrandAccent provides snap.accent) {
  Box(
    Modifier
      .fillMaxSize()
      .background(Color.Black)
      .background(if (orange) fill else Color.Black, if (round) CircleShape else RectangleShape)
      .testTag("screen-${logScreen?.name ?: kind.name}"),
    contentAlignment = Alignment.Center,
  ) {
    val card = WatchCopy.card(snap)
    val heart = WatchCopy.heartLine(hrAllowed, hrStatus, bpm, ambient, bpmAgeMs)
    // UAT 1 Nov 2026: the phone named no set ("All sets done", no exercise yet, an older phone app).
    val status = WatchCopy.status(snap)
    if (logScreen != null && logScreen != LogScreen.BETWEEN) {
      LogScreens(
        logScreen, snap, card, heart, ambient, px, now, log, actions, status, dialTip,
        heartCan = hrAllowed && hrStatus != HeartRate.Status.NO_SENSOR,
        stepsCan = stepsCan,
        steps = steps,
        wallClock = wallClock,
        restOffer = restOffer,
        onRestOffer = onRestOffer,
      )
      return@Box
    }
    when (kind) {
      WatchScreenKind.PERMISSION_HEART_RATE -> PermissionScreen(true, ambient, px, onAllowHeartRate, onSkipHeartRate, step = askStep, toSettings = toSettings)
      WatchScreenKind.PERMISSION_ALERTS ->
        PermissionScreen(false, ambient, px, onAllowAlerts, onSkipAlerts, alarmOnly = alertsAlarmOnly, step = askStep, toSettings = toSettings)
      WatchScreenKind.PERMISSION_STEPS -> PermissionScreen(false, ambient, px, onAllowSteps, onSkipSteps, steps = true, toSettings = toSettings)
      WatchScreenKind.PHONE_NOT_CONNECTED -> PhoneNotConnectedScreen(ambient, px)
      WatchScreenKind.PHONE_APP_MISSING -> PhoneAppMissingScreen(ambient, px, phoneAppRequest, onGetPhoneApp)
      WatchScreenKind.NOTHING_OPEN -> NothingOpenScreen(ambient, px, offer, offerReady, onOffer)
      WatchScreenKind.WORKOUT_SAVED -> WorkoutSavedScreen(ambient, px)
      WatchScreenKind.REST_TIMER -> snap.rest?.let { r ->
        RestTimerScreen(
          card,
          RestText.remaining(now, r.endsAt),
          RestText.fractionLeft(now, r.startedAt, r.endsAt),
          heart,
          ambient,
          px,
          status,
        )
      }
      WatchScreenKind.REST_IS_OVER ->
        // Watch logging: "Rest is over" shows about 5 s; with no set left to log, the between-rests
        // screen (its "All sets done" line) follows, never a blank screen.
        if (logScreen == LogScreen.BETWEEN) {
          BetweenRestsScreen(card, heart, ambient, px, status)
        } else {
          RestIsOverScreen(card, WatchCopy.overtime(now, snap.overAt), ambient, px, status)
        }
      WatchScreenKind.BETWEEN_RESTS -> BetweenRestsScreen(card, heart, ambient, px, status)
      // R-730: its own screen (the lock's words whole, no heart line, no ring), never the between-sets screen.
      WatchScreenKind.LOCKED -> LockedScreen(snap.title, snap.text, ambient, px)
      WatchScreenKind.WHATS_NEW -> {
        // Seen once it has been in view a few seconds (bright), so it never comes back after the watch app closes.
        if (!ambient) {
          LaunchedEffect(Unit) {
            delay(WatchNews.SEEN_AFTER_MS)
            onNewsSeen()
          }
        }
        WhatsNewScreen(news, ambient, px, onNewsDone)
      }
    }
    Clock(px, if (orange) Color.Black else pal.grey)
  }
  }
}

/**
 * The time, top centre (top edge 36 px, 20 px / 600, tabular). Wear's own TimeText time source
 * (the watch's 12 / 24 h setting, ticking each minute), drawn straight as the hand-off draws it.
 */
@Composable
private fun Clock(px: Px, color: Color) {
  val fixed = LocalClockNow.current
  val time = if (fixed != null) {
    val format = TimeTextDefaults.timeFormat()
    remember(fixed, format) { android.text.format.DateFormat.format(format, fixed).toString() }
  } else {
    TimeTextDefaults.timeSource(TimeTextDefaults.timeFormat()).currentTime
  }
  Box(Modifier.fillMaxSize().padding(top = px.dp(CLOCK_TOP)), contentAlignment = Alignment.TopCenter) {
    Line(time, px, 20f, FontWeight.SemiBold, color, spacing = 0.02f, tabular = true, tag = "clock")
  }
}

/**
 * 30 Nov 2026 G5 round 3 (critic: before and after pictures at different clock times hid real moves): the render
 * tests set a fixed time here and the rest screens' clock shows it; null (the app) = the watch's own clock.
 */
internal val LocalClockNow = staticCompositionLocalOf<Long?> { null }

// ------------------------------------------------------------------ text

/**
 * One centred line in Manrope. [spacing] and [lineHeight] are in em (0 = the font's own);
 * [outlined]: ambient big numerals (no fill, a 1.5 px light outline); [maxWidth] px, then "…".
 * 30 Nov 2026 G5 round 3 (both reviewers, MUST FIX: "Set 2" read as crossed out): Manrope's letters are built
 * from overlapping pieces, and a plain outline draws every piece's edge, also the ones inside the letter. Now the
 * outline is drawn twice as wide and everything inside the letters is then cut out (the filled letters drawn on
 * top with DstOut in the line's own layer), so only the letters' outer 1.5 px edge is left: same look, no lines
 * through the letters, no new font (OutlineTextRenderTest).
 */
@Composable
internal fun Line(
  text: String,
  px: Px,
  size: Float,
  weight: FontWeight,
  color: Color,
  modifier: Modifier = Modifier,
  spacing: Float = 0f,
  lineHeight: Float = 0f,
  tabular: Boolean = false,
  outlined: Boolean = false,
  maxWidth: Float = 0f,
  maxLines: Int = 1,
  balanced: Boolean = false,
  tag: String = "",
  label: Boolean = false,
  minSize: Float = 0f,
) {
  val density = LocalDensity.current
  val outlinePx = with(density) { px.dp(OUTLINE_PX).toPx() }
  var shown = size
  fun styleAt(s: Float): TextStyle {
  var style = TextStyle(
    color = if (outlined) OutlineInk else color,
    fontSize = if (label) px.label(s) else px.sp(s),
    fontWeight = weight,
    fontFamily = Manrope,
    letterSpacing = spacing.em,
    textAlign = TextAlign.Center,
    fontFeatureSettings = if (tabular) "tnum" else null,
  )
  if (lineHeight > 0f) {
    // CSS line-height: the extra space split evenly above and below (no trimming).
    style = style.copy(
      lineHeight = lineHeight.em,
      lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None),
    )
  }
  if (outlined) style = style.copy(drawStyle = Stroke(width = outlinePx * 2f))
  if (balanced) style = style.copy(lineBreak = LineBreak.Heading)
  return style
  }
  // R-368 (owner, 5 Nov 2026: a long exercise name must never be cut off): with [minSize] and [maxWidth] set,
  // text that does not fit its lines is measured 1 px smaller at a time, down to [minSize], before it is drawn
  // (no extra frame); only past that does "…" appear.
  if (minSize > 0f && maxWidth > 0f) {
    val measurer = rememberTextMeasurer()
    val limit = Constraints(maxWidth = with(density) { px.dp(maxWidth).roundToPx() })
    shown = remember(text, size, minSize, maxWidth, maxLines, weight, lineHeight, spacing, label, density, px) {
      var s = size
      while (s > minSize && measurer.measure(text, styleAt(s), overflow = TextOverflow.Ellipsis, softWrap = maxLines > 1, maxLines = maxLines, constraints = limit).hasVisualOverflow) {
        s = maxOf(minSize, s - 1f)
      }
      s
    }
  }
  val style = styleAt(shown)
  var m = modifier
  if (maxWidth > 0f) m = m.widthIn(max = px.dp(maxWidth))
  if (tag.isNotEmpty()) {
    // R-730: where the line really sits on the screen (unclipped, in px from the top left), so the tests can tell
    // a line that is laid out but off the glass (scrolled away, below the screen) from one the member can read.
    m = m.testTag(tag).onGloballyPositioned { c -> TextFit.box[tag] = Rect(c.positionInRoot(), c.size.toSize()) }
  }
  val laidOut = remember { LaidOut() }
  if (outlined) {
    // A layer of its own (a little larger than the line, so the outline's outer edge is never cut), so the cut-out
    // removes only this line's ink, never what is drawn under it.
    m = m.drawWithContent {
      val pad = outlinePx * 4f
      drawIntoCanvas { it.saveLayer(Rect(-pad, -pad, this.size.width + pad, this.size.height + pad), Paint()) }
      drawContent()
      laidOut.result?.let { drawText(it, color = Color.Black, drawStyle = Fill, blendMode = BlendMode.DstOut) }
      drawIntoCanvas { it.restore() }
    }
  }
  BasicText(
    text,
    m,
    style,
    overflow = TextOverflow.Ellipsis,
    softWrap = maxLines > 1,
    maxLines = maxLines,
    onTextLayout = { r ->
      laidOut.result = r
      if (tag.isNotEmpty()) {
        TextFit.cut[tag] = r.hasVisualOverflow
        TextFit.shown[tag] = r.layoutInput.text.text
        TextFit.size[tag] = shown
        TextFit.lines[tag] = r.lineCount
      }
    },
  )
}

/** R-1274: does [text] fit in one line of [room] px at [size]? Ask with the weight in which it is widest, so bright and dim agree. */
@Composable
internal fun fitsOneLine(text: String, px: Px, size: Float, weight: FontWeight, spacing: Float, room: Float): Boolean {
  val measurer = rememberTextMeasurer()
  val density = LocalDensity.current
  return remember(text, px, size, weight, spacing, room, density) {
    val style = TextStyle(fontSize = px.sp(size), fontWeight = weight, fontFamily = Manrope, letterSpacing = spacing.em)
    measurer.measure(text, style, softWrap = false, maxLines = 1).size.width <= with(density) { px.dp(room).toPx() }
  }
}

/** The outlined line's last layout, for cutting out the letters' inside (a plain holder: no recomposition). */
private class LaidOut {
  var result: TextLayoutResult? = null
}

/**
 * Test hook (R-368): for each tagged line, whether its last layout still ran out of room ("…"); round 3: and the
 * text it showed (the frozen clock check).
 */
internal object TextFit {
  val cut = mutableMapOf<String, Boolean>()
  val shown = mutableMapOf<String, String>()

  /** Round 4: each tagged line's text size (design px), for the "the top row never jumps" check. */
  val size = mutableMapOf<String, Float>()

  /** R-1274: how many lines each tagged text really took, for the "a long name stands in two lines" check. */
  val lines = mutableMapOf<String, Int>()

  /** R-636 G5 round 7: what a screen reader is given for each tagged line ("" = its own words), for the render tests. */
  val spoken = mutableMapOf<String, String>()

  /** R-730: each tagged line's box on the screen (px, unclipped), for the "really on the glass" check. */
  val box = mutableMapOf<String, Rect>()
}

/**
 * R-636 G5 round 7 (30 Nov 2026, the main chat's pick): what a screen reader is given for the heart line
 * ([WatchCopy.heartSpoken]: "last reading 140 beats per minute" for a held grey number, null = its own words),
 * recorded in [TextFit.spoken] for the render tests. The drawn text stays "♥ 140" (the cloud watch checks read it).
 */
internal fun heartSaid(heart: WatchCopy.HeartLine): String? =
  WatchCopy.heartSpoken(heart).also { TextFit.spoken["heart"] = it ?: "" }

/** The bright heart line's [Modifier]: a held number is described as the last reading; anything else as drawn. */
internal fun heartSpeech(heart: WatchCopy.HeartLine): Modifier =
  heartSaid(heart)?.let { said -> Modifier.semantics { contentDescription = said } } ?: Modifier

/**
 * "Next: Set 3 of 5 · Bench Press" on one line, or (the long-name rule) "Next: Set 3 of 5" over the
 * name. Nothing when the phone sent no set line.
 */
@Composable
private fun NextSetLines(
  card: SetCard,
  long: Boolean,
  px: Px,
  shortColor: Color,
  headerColor: Color,
  nameColor: Color,
  nameWeight: FontWeight,
  gap: Float,
  oneLineSize: Float = 22f,
  twoLineSize: Float = 20f,
) {
  val oneLine = WatchCopy.nextSetLine(card) ?: return
  if (!long) {
    Line(oneLine, px, oneLineSize, FontWeight.Bold, shortColor, tabular = true, tag = "nextSet")
    return
  }
  Line(WatchCopy.nextSetHeader(card) ?: return, px, twoLineSize, FontWeight.SemiBold, headerColor, tabular = true, tag = "nextSet")
  if (gap > 0f) Spacer(Modifier.height(px.dp(gap)))
  Line(card.exercise, px, twoLineSize, nameWeight, nameColor, maxWidth = NAME_MAX_WIDTH, tag = "exercise")
}

/** The widest a status line may be inside the ring, and on a screen without one (design px). */
private const val STATUS_MAX_WIDTH_RING = 300f
private const val STATUS_MAX_WIDTH = 320f

/** R-674: the smallest a Previous / Next line shrinks to before "…" (16 px at 456, as the log screens). */
internal const val LINE_MIN = 16f

/** UAT 1 Nov 2026: what the phone says when it names no set ([WatchCopy.statusLine]), up to two lines. */
@Composable
private fun StatusLine(text: String, px: Px, color: Color, maxWidth: Float, size: Float = 20f) {
  Line(text, px, size, FontWeight.Bold, color, lineHeight = 1.25f, maxWidth = maxWidth, maxLines = 2, balanced = true, tag = "status")
}

// ------------------------------------------------------------------ ring and segments

private fun DrawScope.ringBox(): Pair<Offset, Size> {
  val k = size.minDimension / RingMath.DESIGN_PX
  val r = RingMath.RADIUS * k
  return Offset(center.x - r, center.y - r) to Size(2f * r, 2f * r)
}

private fun DrawScope.ringStroke(ambient: Boolean): Float =
  (if (ambient) RingMath.AMBIENT_STROKE else RingMath.STROKE) * (size.minDimension / RingMath.DESIGN_PX)

/** The rest ring: a full track, and the arc left from 12 o'clock clockwise with round caps. */
@Composable
private fun RestRing(fractionLeft: Float, pal: Palette, ambient: Boolean) {
  Canvas(Modifier.fillMaxSize().testTag("ring")) {
    val (topLeft, box) = ringBox()
    val w = ringStroke(ambient)
    drawArc(pal.track, 0f, 360f, false, topLeft = topLeft, size = box, style = Stroke(width = w))
    val sweep = RingMath.restSweep(fractionLeft)
    if (sweep > 0f) {
      drawArc(pal.accent, RingMath.START_ANGLE, sweep, false, topLeft = topLeft, size = box, style = Stroke(width = w, cap = StrokeCap.Round))
    }
  }
}

/** Ambient "Rest is over": the accent outline ring (3 px). */
@Composable
private fun OutlineRing(pal: Palette) {
  Canvas(Modifier.fillMaxSize()) {
    val (topLeft, box) = ringBox()
    drawArc(pal.accent, 0f, 360f, false, topLeft = topLeft, size = box, style = Stroke(width = ringStroke(true)))
  }
}

/** One arc per set: done grey, current accent, upcoming dark (drawn upcoming, done, current). */
@Composable
private fun SetSegments(card: SetCard, pal: Palette, ambient: Boolean) {
  val segments = remember(card.setIndex, card.setCount) { RingMath.segments(card.setIndex, card.setCount) }
  if (segments.isEmpty()) return
  Canvas(Modifier.fillMaxSize().testTag("segments")) {
    val (topLeft, box) = ringBox()
    val stroke = Stroke(width = ringStroke(ambient), cap = StrokeCap.Round)
    for (state in listOf(RingMath.SegmentState.UPCOMING, RingMath.SegmentState.DONE, RingMath.SegmentState.CURRENT)) {
      val color = when (state) {
        RingMath.SegmentState.DONE -> pal.done
        RingMath.SegmentState.CURRENT -> pal.accent
        RingMath.SegmentState.UPCOMING -> pal.upcoming
      }
      for (s in segments) {
        if (s.state == state && s.sweep > 0f) {
          drawArc(color, s.startAngle, s.sweep, false, topLeft = topLeft, size = box, style = stroke)
        }
      }
    }
  }
}

// ------------------------------------------------------------------ 1. rest timer

/**
 * R-237 sizes (owner's yes, 1 Nov 2026): the rest timer with bigger words under a smaller countdown.
 * Countdown 128 -> 96 px (long-name form 112 -> 84), the column moved up 16 px, the next-set line
 * 22 -> 26 px (two-line form 20 -> 24), the Previous / Next lines 20 -> 24 px. Only this screen:
 * "Rest is over" and between rests keep the hand-off's sizes.
 */
internal object RestTimerSizes {
  const val COUNTDOWN = 96f
  const val COUNTDOWN_LONG = 84f

  /** Bottom padding: the column's centre sits 8 px above the screen's (the hand-off: 8 px below). */
  const val LIFT = 16f
  const val NEXT_SET = 26f
  const val NEXT_SET_TWO_LINES = 24f
  const val PREVIOUS_NEXT = 24f
  const val STATUS = 22f
}

/** Rest timer (screen 1; 4b without the heart line; 5a with "♥ Reading…", G5 round 7; "♥ Finding…" round 3; was "♥ —"). */
@Composable
internal fun RestTimerScreen(
  card: SetCard,
  countdown: String,
  fractionLeft: Float,
  heart: WatchCopy.HeartLine?,
  ambient: Boolean,
  px: Px,
  status: String? = null,
) {
  val pal = palette(ambient)
  val long = WatchCopy.isLongName(card)
  Box(Modifier.fillMaxSize()) {
    RestRing(fractionLeft, pal, ambient)
    Column(
      Modifier.fillMaxSize().padding(bottom = px.dp(RestTimerSizes.LIFT)),
      verticalArrangement = Arrangement.Center,
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      if (heart != null) {
        if (ambient) {
          DimHeartLine(heart, px, 24f)
        } else {
          Line(heart.text, px, 24f, FontWeight.Bold, if (heart.waiting) pal.grey else pal.text, modifier = heartSpeech(heart), tabular = true, tag = "heart")
        }
      }
      Line(
        countdown,
        px,
        if (long) RestTimerSizes.COUNTDOWN_LONG else RestTimerSizes.COUNTDOWN,
        FontWeight.ExtraBold,
        pal.text,
        spacing = -0.045f,
        lineHeight = 1f,
        tabular = true,
        outlined = ambient,
        tag = "countdown",
      )
      Spacer(Modifier.height(px.dp(10f)))
      NextSetLines(
        card,
        long,
        px,
        pal.text,
        pal.grey,
        pal.text,
        FontWeight.Bold,
        gap = 0f,
        oneLineSize = RestTimerSizes.NEXT_SET,
        twoLineSize = RestTimerSizes.NEXT_SET_TWO_LINES,
      )
      status?.let { StatusLine(it, px, pal.text, maxWidth = STATUS_MAX_WIDTH_RING, size = RestTimerSizes.STATUS) }
      // R-674 item 11: "Previous workout 22.5 kg each × 10" is wider than the ring allows on a small watch;
      // the line shrinks to fit (never "…", never on the ring).
      card.previous?.let {
        Spacer(Modifier.height(px.dp(6f)))
        Line(it, px, RestTimerSizes.PREVIOUS_NEXT, FontWeight.Medium, pal.grey, tabular = true, maxWidth = STATUS_MAX_WIDTH_RING, tag = "previous", minSize = LINE_MIN)
      }
      card.next?.let {
        Spacer(Modifier.height(px.dp(2f)))
        Line(it, px, RestTimerSizes.PREVIOUS_NEXT, FontWeight.ExtraBold, pal.accent, tabular = true, maxWidth = STATUS_MAX_WIDTH_RING, tag = "next", minSize = LINE_MIN)
      }
    }
  }
}

// ------------------------------------------------------------------ 1b. rest is over

/** Rest is over (screen 1b): the whole screen accent, all text black; ambient: black, an outline ring. */
@Composable
internal fun RestIsOverScreen(card: SetCard, overtime: String, ambient: Boolean, px: Px, status: String? = null) {
  val pal = palette(ambient)
  val ink = if (ambient) pal.text else Color.Black
  val nextInk = if (ambient) pal.accent else Color.Black
  val long = WatchCopy.isLongName(card)
  Box(Modifier.fillMaxSize()) {
    if (ambient) OutlineRing(pal)
    Column(
      Modifier.fillMaxSize(),
      verticalArrangement = Arrangement.spacedBy(px.dp(6f), Alignment.CenterVertically),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      Line(overtime, px, 34f, FontWeight.ExtraBold, ink, Modifier.padding(top = px.dp(18f)), spacing = -0.02f, tabular = true, tag = "overtime")
      Line(
        WatchCopy.REST_IS_OVER,
        px,
        54f,
        FontWeight.ExtraBold,
        Color.Black,
        Modifier.padding(bottom = px.dp(10f)),
        spacing = -0.03f,
        lineHeight = 1.05f,
        outlined = ambient,
        tag = "restIsOver",
      )
      // The column's 6 px gap also sits between the two long-name lines.
      NextSetLines(card, long, px, ink, ink, ink, FontWeight.ExtraBold, gap = 0f)
      status?.let { StatusLine(it, px, ink, maxWidth = STATUS_MAX_WIDTH) }
      card.previous?.let { Line(it, px, 20f, FontWeight.Medium, ink, tabular = true, maxWidth = STATUS_MAX_WIDTH, tag = "previous", minSize = LINE_MIN) }
      card.next?.let { Line(it, px, 20f, FontWeight.ExtraBold, nextInk, tabular = true, maxWidth = STATUS_MAX_WIDTH, tag = "next", minSize = LINE_MIN) }
    }
  }
}

// ------------------------------------------------------------------ 2. between rests

/** Between rests (screen 2): a workout open, no rest running. View only; set segments on the ring. */
@Composable
internal fun BetweenRestsScreen(card: SetCard, heart: WatchCopy.HeartLine?, ambient: Boolean, px: Px, status: String? = null) {
  val pal = palette(ambient)
  Box(Modifier.fillMaxSize()) {
    SetSegments(card, pal, ambient)
    Column(
      Modifier.fillMaxSize().padding(top = px.dp(14f)),
      verticalArrangement = Arrangement.Center,
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      if (card.exercise.isNotEmpty()) {
        Line(
          card.exercise,
          px,
          if (WatchCopy.isLongBetweenName(card.exercise)) 21f else 26f,
          FontWeight.ExtraBold,
          pal.text,
          maxWidth = NAME_MAX_WIDTH,
          tag = "exercise",
        )
      }
      val number = WatchCopy.setNumber(card)
      val of = WatchCopy.setOf(card)
      if (number != null && of != null) {
        Spacer(Modifier.height(px.dp(2f)))
        Row(verticalAlignment = Alignment.Bottom) {
          Line(
            number,
            px,
            96f,
            FontWeight.ExtraBold,
            pal.text,
            Modifier.alignByBaseline(),
            spacing = -0.04f,
            lineHeight = 1.05f,
            tabular = true,
            outlined = ambient,
            tag = "setNumber",
          )
          Spacer(Modifier.width(px.dp(12f)))
          Line(of, px, 36f, FontWeight.Bold, pal.grey, Modifier.alignByBaseline(), tabular = true, tag = "setOf")
        }
        Spacer(Modifier.height(px.dp(8f)))
      } else if (card.setLabel.isNotEmpty()) {
        // UAT 1 Nov 2026: "Warm-up 1 of 2" (no "Set N of M" to split): the label itself, not nothing.
        Spacer(Modifier.height(px.dp(4f)))
        Line(card.setLabel, px, 36f, FontWeight.Bold, pal.text, maxWidth = NAME_MAX_WIDTH, tabular = true, tag = "setLabel")
        Spacer(Modifier.height(px.dp(8f)))
      }
      status?.let {
        Spacer(Modifier.height(px.dp(8f)))
        StatusLine(it, px, pal.text, maxWidth = STATUS_MAX_WIDTH_RING)
      }
      card.previous?.let { Line(it, px, 20f, FontWeight.Medium, pal.grey, tabular = true, maxWidth = STATUS_MAX_WIDTH_RING, tag = "previous", minSize = LINE_MIN) }
      card.next?.let {
        Spacer(Modifier.height(px.dp(2f)))
        Line(it, px, 20f, FontWeight.ExtraBold, pal.accent, tabular = true, maxWidth = STATUS_MAX_WIDTH_RING, tag = "next", minSize = LINE_MIN)
      }
      if (heart != null) {
        Spacer(Modifier.height(px.dp(12f)))
        if (ambient) {
          DimHeartLine(heart, px, 22f)
        } else {
          Line(heart.text, px, 22f, FontWeight.Bold, if (heart.waiting) pal.grey else pal.text, modifier = heartSpeech(heart), tabular = true, tag = "heart")
        }
      }
    }
  }
}

// ------------------------------------------------------------------ the dim heart (one style on every dim screen)

/**
 * 30 Nov 2026 G5 feel review (R-636): the dim heart had two looks, a white filled heart with a bold number on the
 * rest screens and a thin orange outline with a bold white number (brighter than the clock) on the logging
 * screens. Now one style on every dim screen: a small filled heart in the dim grey-white (never the gym's accent:
 * the dim accent is too dark to read at that size), then the number SemiBold in the dim grey (the dim clock's
 * colour on the logging screens, so it never outshines the clock). Each screen keeps its heart where its bright
 * form has it. Pure parts here so WatchLayoutTest checks them.
 */
/**
 * 30 Nov 2026 G5 round 3 (critic: an orange heart beside "Off wrist" on L36, grey on 18e): every heart mark,
 * bright and dim, is its [live] colour only while it reads; with no reading ([WatchCopy.HeartLine.waiting]) grey.
 */
internal object HeartInk {
  fun mark(live: Color, grey: Color, waiting: Boolean): Color = if (waiting) grey else live
}

internal object DimHeart {
  val WEIGHT = FontWeight.SemiBold

  /** The filled heart mark: the 24 px heart the bright logging screens draw. */
  const val PATH = "M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"

  /** The mark is this share of the number's px size (16 px next to the logging screens' 22 px). */
  /**
   * The heart's box as a share of the text size. Round 2 (30 Nov 2026, both fresh reviewers: "about the size of a
   * dot" at 0.73): 1.0, so the heart's ink (about 17 of its 24 units) is as tall as the digits (about 0.70 of the
   * text size). The number keeps its dim grey and SemiBold: never brighter than the clock, and thin strokes on an
   * always-on screen (burn-in).
   */
  const val MARK_SHARE = 1.0f

  /** The space between the mark and the number, as a share of the text size. */
  const val GAP_SHARE = 0.2f

  /** Round 3 (critic: a live-looking heart beside "Off wrist"): the grey with no reading ([HeartInk]). */
  fun markInk(pal: Palette, waiting: Boolean): Color = HeartInk.mark(pal.text, pal.grey, waiting)

  fun numberInk(pal: Palette): Color = pal.grey
}

/**
 * The dim heart line: the mark, then the number (or the words while searching or off the wrist, round 3). The row reads to the
 * accessibility tree as one text "♥ 128", the same words the bright rest line has (the cloud watch checks
 * watch_dim_aod_off_uat.sh D-dim-heart and watch_feel.sh read it there).
 */
@Composable
internal fun DimHeartLine(
  heart: WatchCopy.HeartLine,
  px: Px,
  size: Float,
  modifier: Modifier = Modifier,
  /** Round 4 (the top row must not jump): the words' own size, smaller only where they do not fit; the mark keeps [size]. */
  wordSize: Float = size,
  /** The words' line height (em, 0 = the font's own), so the row keeps its height when the words are smaller. */
  wordLine: Float = 0f,
  /** Past this many px the words end in "…" (0 = no limit). */
  maxWidth: Float = 0f,
) {
  val pal = palette(true)
  val mark = DimHeart.markInk(pal, heart.waiting)
  // G5 round 7: a held number is also described as the last reading (heartSaid); the text stays for the cloud checks.
  val said = heartSaid(heart)
  Row(
    modifier.clearAndSetSemantics {
      text = AnnotatedString(heart.text)
      if (said != null) contentDescription = said
    },
    verticalAlignment = Alignment.CenterVertically,
  ) {
    StrokeIcon(px.dp(size * DimHeart.MARK_SHARE), "heartIcon", "dimHeart", mark) {
      ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
        .addPath(pathData = addPathNodes(DimHeart.PATH), fill = SolidColor(mark))
        .build()
    }
    Spacer(Modifier.width(px.dp(size * DimHeart.GAP_SHARE)))
    Line(
      heart.text.removePrefix(WatchCopy.HEART).trim(),
      px,
      wordSize,
      DimHeart.WEIGHT,
      DimHeart.numberInk(pal),
      lineHeight = wordLine,
      tabular = true,
      maxWidth = maxWidth,
      tag = "heart",
    )
  }
}

// ------------------------------------------------------------------ icons (24 px viewBox, stroked)

internal const val PHONE_BODY = "M9.5 2.5h5a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1 -2.5 2.5h-5a2.5 2.5 0 0 1 -2.5 -2.5v-14a2.5 2.5 0 0 1 2.5 -2.5z"
internal const val PHONE_SPEAKER = "M11 18h2"
internal const val PHONE_SLASH = "M3.5 3.5l17 17"
private const val HEART_OUTLINE = "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z"
private const val BELL_BODY = "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"
private const val BELL_CLAPPER = "M10 20.5a2 2 0 0 0 4 0"
private const val CLOCK_FACE = "M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0 -18z"
private const val CLOCK_HANDS = "M12 7.5V12l3 2"
private const val CHECK_CIRCLE = "M12 2.75a9.25 9.25 0 1 1 0 18.5a9.25 9.25 0 1 1 0 -18.5z"
private const val CHECK_MARK = "M7.5 12.4l3 3l6 -6.3"
private const val LOCK_BODY = "M7.5 10.5h9a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1 -1.5 1.5h-9a1.5 1.5 0 0 1 -1.5 -1.5v-7a1.5 1.5 0 0 1 1.5 -1.5z"
private const val LOCK_SHACKLE = "M8.5 10.5v-3a3.5 3.5 0 0 1 7 0v3"
private const val LOCK_HOLE = "M12 14.5v2"

internal class IconPath(val d: String, val color: Color)

internal fun strokeIcon(paths: List<IconPath>, width: Float, cap: StrokeCap, join: StrokeJoin): ImageVector {
  val b = ImageVector.Builder(defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f)
  for (p in paths) {
    b.addPath(
      pathData = addPathNodes(p.d),
      stroke = SolidColor(p.color),
      strokeLineWidth = width,
      strokeLineCap = cap,
      strokeLineJoin = join,
    )
  }
  return b.build()
}

@Composable
internal fun StrokeIcon(size: Dp, tag: String, vararg key: Any, build: () -> ImageVector) {
  val vector = remember(*key) { build() }
  Image(rememberVectorPainter(vector), contentDescription = null, modifier = Modifier.size(size).testTag(tag))
}

// ------------------------------------------------------------------ 3. nothing open

/** Nothing open (screen 3). R-1274: with one quiet button for a thing that is off ([offer]; null = none). */
@Composable
internal fun NothingOpenScreen(
  ambient: Boolean,
  px: Px,
  offer: WatchAsks.Offer? = null,
  offerReady: Boolean = false,
  onOffer: () -> Unit = {},
) {
  val pal = palette(ambient)
  Column(
    Modifier.fillMaxSize().padding(horizontal = px.dp(72f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(14f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    StrokeIcon(px.dp(44f), "phoneIcon", "phone", pal.accent) {
      strokeIcon(listOf(IconPath(PHONE_BODY, pal.accent), IconPath(PHONE_SPEAKER, pal.accent)), 1.6f, StrokeCap.Round, StrokeJoin.Miter)
    }
    Line(WatchCopy.START_A_WORKOUT, px, 26f, FontWeight.ExtraBold, pal.text, lineHeight = 1.15f, maxLines = 3, balanced = true, tag = "title")
    // UAT 1 Nov 2026: what to open, and what then shows here.
    Line(WatchCopy.NOTHING_OPEN_HINT, px, 20f, FontWeight.Medium, pal.grey, lineHeight = 1.3f, maxLines = 3, balanced = true, tag = "reason")
    if (offer != null) OfferPill(WatchCopy.offer(offer), ambient, px, offerReady, onOffer)
  }
}

/**
 * R-1274: one thing that is off, on the calm page: the quiet outline of "Not now". Until [ready] its place is kept and nothing
 * is drawn, so no text moves when it comes, and it never flashes up before a first set.
 */
@Composable
private fun OfferPill(text: String, ambient: Boolean, px: Px, ready: Boolean, onTap: () -> Unit) {
  val pal = palette(ambient)
  Box(
    Modifier
      .padding(top = px.dp(4f))
      .then(if (ready) Modifier else Modifier.alpha(0f).clearAndSetSemantics {})
      .height(px.dp(PILL_H))
      .widthIn(min = px.dp(184f))
      .clip(Pill)
      .border(px.dp(2f), pal.done, Pill)
      .then(if (ambient || !ready) Modifier else Modifier.clickable(role = Role.Button, onClick = onTap))
      .testTag("offer")
      .padding(horizontal = px.dp(24f)),
    contentAlignment = Alignment.Center,
  ) {
    Line(text, px, 20f, FontWeight.SemiBold, pal.text, tag = if (ready) "offerText" else "")
  }
}

// ------------------------------------------------------------------ R-269: workout saved

/** Right after Finish on the phone, about 4 s ([WorkoutSaved]): a tick, "Workout saved", one line. */
@Composable
internal fun WorkoutSavedScreen(ambient: Boolean, px: Px) {
  val pal = palette(ambient)
  Column(
    Modifier.fillMaxSize().padding(horizontal = px.dp(72f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(14f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    StrokeIcon(px.dp(56f), "savedIcon", "saved", pal.accent) {
      strokeIcon(listOf(IconPath(CHECK_CIRCLE, pal.accent), IconPath(CHECK_MARK, pal.accent)), 1.8f, StrokeCap.Round, StrokeJoin.Round)
    }
    Line(WatchCopy.WORKOUT_SAVED, px, 30f, FontWeight.ExtraBold, pal.text, lineHeight = 1.15f, maxLines = 2, balanced = true, tag = "title")
    Line(WatchCopy.WORKOUT_SAVED_REASON, px, 20f, FontWeight.Medium, pal.grey, lineHeight = 1.3f, maxLines = 3, balanced = true, tag = "reason")
  }
}

// ------------------------------------------------------------------ R-723: new on your watch

/**
 * R-723 (owner, 30 Nov 2026): once after the watch app updates, with no workout open: "New on your watch", this
 * version's watch lines from the phone's What's new (at most [WatchNews.MAX_LINES]), and "Got it". One tap anywhere
 * closes it for good ([onDone]). Lines grow with the member's text size like the other labels and shrink to fit
 * their 3 lines before any "…" (a line is at most [WatchNews.MAX_CHARS] letters: release_notes_check.py).
 * Ambient: no taps, the button an outline (as on the other screens).
 */
@Composable
internal fun WhatsNewScreen(lines: List<String>, ambient: Boolean, px: Px, onDone: () -> Unit) {
  val pal = palette(ambient)
  Column(
    Modifier
      .fillMaxSize()
      .then(if (ambient) Modifier else Modifier.clickable(onClick = onDone))
      .testTag("newsScreen")
      .padding(top = px.dp(10f), start = px.dp(64f), end = px.dp(64f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(10f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    Line(WatchCopy.NEWS_TITLE, px, 24f, FontWeight.ExtraBold, pal.text, lineHeight = 1.15f, maxLines = 2, balanced = true, tag = "newsTitle")
    lines.take(WatchNews.MAX_LINES).forEachIndexed { i, t ->
      Line(
        t,
        px,
        18f,
        FontWeight.Medium,
        pal.grey,
        lineHeight = 1.3f,
        maxWidth = NEWS_MAX_WIDTH,
        maxLines = 3,
        balanced = true,
        label = true,
        minSize = 14f,
        tag = "news${i + 1}",
      )
    }
    Box(
      Modifier
        .padding(top = px.dp(4f))
        .height(px.dp(48f))
        .widthIn(min = px.dp(150f))
        .clip(Pill)
        .background(if (ambient) Color.Transparent else pal.accent)
        .border(px.dp(2f), pal.accent, Pill)
        .then(if (ambient) Modifier else Modifier.clickable(onClick = onDone))
        .padding(horizontal = px.dp(28f))
        .testTag("gotIt"),
      contentAlignment = Alignment.Center,
    ) {
      Line(WatchCopy.GOT_IT, px, 20f, FontWeight.Bold, if (ambient) pal.accent else Color.Black)
    }
  }
}

/** R-723: the news lines' width (456 - 2 x 64 side padding). */
private const val NEWS_MAX_WIDTH = 328f

// ------------------------------------------------------------------ R-730: needs MettleUp Plus

/**
 * R-730 (R-724's cloud picture: the words were squeezed into the between-sets set line and cut after "It is free
 * if your", with a heart number under them): a workout is open on the phone, but the watch app is a MettleUp Plus
 * feature this member does not have. A lock, [title] ("MettleUp Plus"), then each sentence of [text] (the phone's
 * words, planWords.ts WATCH_LOCKED) as its own grey block ([WatchCopy.lockLines]), sized like the other labels and
 * shrunk to fit before any "…". No heart line, no ring, no buttons: the watch does no workout work while locked.
 * The column scrolls only as a safety net (a longer text from a future phone app); the top and bottom padding
 * keep it clear of the clock when it does.
 */
@Composable
internal fun LockedScreen(title: String, text: String, ambient: Boolean, px: Px) {
  val pal = palette(ambient)
  BoxWithConstraints(Modifier.fillMaxSize()) {
    Column(
      Modifier
        .fillMaxWidth()
        .verticalScroll(rememberScrollState())
        .heightIn(min = maxHeight)
        .padding(top = px.dp(LOCK_PAD_Y), bottom = px.dp(LOCK_PAD_Y), start = px.dp(64f), end = px.dp(64f)),
      verticalArrangement = Arrangement.spacedBy(px.dp(8f), Alignment.CenterVertically),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      StrokeIcon(px.dp(30f), "lockIcon", "lock", pal.accent) {
        strokeIcon(
          listOf(IconPath(LOCK_BODY, pal.accent), IconPath(LOCK_SHACKLE, pal.accent), IconPath(LOCK_HOLE, pal.accent)),
          1.7f,
          StrokeCap.Round,
          StrokeJoin.Round,
        )
      }
      Line(
        title.ifBlank { WatchCopy.LOCK_TITLE },
        px,
        24f,
        FontWeight.ExtraBold,
        pal.text,
        lineHeight = 1.15f,
        maxWidth = NEWS_MAX_WIDTH,
        maxLines = 2,
        balanced = true,
        tag = "lockTitle",
      )
      WatchCopy.lockLines(text).forEachIndexed { i, t ->
        Line(
          t,
          px,
          18f,
          FontWeight.Medium,
          pal.grey,
          lineHeight = 1.3f,
          maxWidth = NEWS_MAX_WIDTH,
          maxLines = 3,
          balanced = true,
          label = true,
          minSize = 14f,
          tag = "lock${i + 1}",
        )
      }
    }
  }
}

/** R-730: the lock screen's top and bottom padding (below the clock, which ends near 64 px). */
private const val LOCK_PAD_Y = 64f

// ------------------------------------------------------------------ R-269: no MettleUp on the phone

/**
 * The phone is connected but MettleUp is not on it ([PhoneApp.missing]). "Open on phone" opens the
 * phone's Play Store on MettleUp (MainActivity, RemoteActivityHelper); the line under the title then
 * says to look at the phone, or that the phone did not answer ([PhoneApp.reason]).
 */
@Composable
internal fun PhoneAppMissingScreen(ambient: Boolean, px: Px, request: PhoneApp.Request, onOpen: () -> Unit) {
  val pal = palette(ambient)
  Column(
    Modifier.fillMaxSize().padding(top = px.dp(8f), start = px.dp(64f), end = px.dp(64f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(10f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    StrokeIcon(px.dp(38f), "phoneIcon", "phone", pal.accent) {
      strokeIcon(listOf(IconPath(PHONE_BODY, pal.accent), IconPath(PHONE_SPEAKER, pal.accent)), 1.6f, StrokeCap.Round, StrokeJoin.Miter)
    }
    Line(WatchCopy.GET_PHONE_APP, px, 26f, FontWeight.ExtraBold, pal.text, lineHeight = 1.15f, maxLines = 3, balanced = true, tag = "title")
    Line(PhoneApp.reason(request), px, 20f, FontWeight.Medium, pal.grey, lineHeight = 1.3f, maxLines = 3, balanced = true, tag = "reason")
    // Ambient: an outline button with accent text, and no taps (as on the permission screens).
    Box(
      Modifier
        .padding(top = px.dp(4f))
        .height(px.dp(52f))
        .widthIn(min = px.dp(184f))
        .clip(Pill)
        .background(if (ambient) Color.Transparent else pal.accent)
        .border(px.dp(2f), pal.accent, Pill)
        .then(if (ambient) Modifier else Modifier.clickable(onClick = onOpen))
        .padding(horizontal = px.dp(28f))
        .testTag("openOnPhone"),
      contentAlignment = Alignment.Center,
    ) {
      Line(WatchCopy.OPEN_ON_PHONE, px, 20f, FontWeight.Bold, if (ambient) pal.accent else Color.Black)
    }
  }
}

// ------------------------------------------------------------------ 4. permissions (the only taps)

/**
 * First launch (screen 4): heart rate, rest alerts or "Alarms & reminders". Allow / Not now. R-1171: [step] = its number
 * among the questions of this round ([WatchAsks.stepNow]); null = no number line.
 * F378: [steps] = the one-time question about the steps of the day, which never has a number (it comes on its own).
 */
@Composable
internal fun PermissionScreen(
  heartRate: Boolean,
  ambient: Boolean,
  px: Px,
  onAllow: () -> Unit,
  onNotNow: () -> Unit,
  alarmOnly: Boolean = false,
  steps: Boolean = false,
  step: String? = null,
  toSettings: Boolean = false,
) {
  val pal = palette(ambient)
  Column(
    Modifier.fillMaxSize().padding(top = px.dp(12f), start = px.dp(64f), end = px.dp(64f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(8f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    if (step != null) Line(step, px, 15f, FontWeight.SemiBold, pal.grey, tabular = true, tag = "step")
    if (steps) {
      StrokeIcon(px.dp(34f), "stepsIcon", "steps", pal.accent) { fillIcon(STEPS_FILL, pal.accent) }
    } else if (heartRate) {
      StrokeIcon(px.dp(34f), "heartIcon", "heart", pal.accent) {
        strokeIcon(listOf(IconPath(HEART_OUTLINE, pal.accent)), 1.7f, StrokeCap.Butt, StrokeJoin.Round)
      }
    } else if (alarmOnly) {
      StrokeIcon(px.dp(34f), "clockIcon", "clock", pal.accent) {
        strokeIcon(listOf(IconPath(CLOCK_FACE, pal.accent), IconPath(CLOCK_HANDS, pal.accent)), 1.7f, StrokeCap.Round, StrokeJoin.Round)
      }
    } else {
      StrokeIcon(px.dp(34f), "bellIcon", "bell", pal.accent) {
        strokeIcon(listOf(IconPath(BELL_BODY, pal.accent), IconPath(BELL_CLAPPER, pal.accent)), 1.7f, StrokeCap.Round, StrokeJoin.Round)
      }
    }
    val title = when {
      steps -> WatchCopy.TITLE_STEPS
      heartRate -> WatchCopy.TITLE_HEART_RATE
      alarmOnly -> WatchCopy.TITLE_ALARMS
      else -> WatchCopy.TITLE_ALERTS
    }
    Line(title, px, 26f, FontWeight.ExtraBold, pal.text, lineHeight = 1.1f, tag = "title")
    Line(
      when {
        steps -> WatchCopy.REASON_STEPS
        heartRate -> WatchCopy.REASON_HEART_RATE
        alarmOnly -> WatchCopy.REASON_ALARMS
        else -> WatchCopy.REASON_ALERTS
      },
      px,
      20f,
      FontWeight.Medium,
      pal.grey,
      lineHeight = 1.35f,
      maxLines = 3,
      balanced = true,
      tag = "reason",
    )
    // Ambient: no fills, the button an outline with accent text, and no taps.
    // R-1179: both are as wide as the wider one ("Open settings" is wider than 184 px), so they look like two buttons.
    // R-1274: each finger area is 48 dp high. Allow's goes up, "Not now"'s goes down; they meet in the middle of the free
    // space ([half]) and never lie over each other. The press is drawn on the round button inside, so one source for both.
    val half = px.dp(12f)
    val reach = (48.dp - px.dp(PILL_H) - half).coerceAtLeast(0.dp)
    val allowPress = remember { MutableInteractionSource() }
    val notNowPress = remember { MutableInteractionSource() }
    Column(
      Modifier.width(IntrinsicSize.Max),
      verticalArrangement = Arrangement.spacedBy(px.dp(24f)),
      horizontalAlignment = Alignment.CenterHorizontally,
    ) {
      Box(
        Modifier
          .padding(top = px.dp(8f))
          .fingerArea(reach, half)
          .fillMaxWidth()
          .testTag("allowArea")
          .then(if (ambient) Modifier else Modifier.clickable(interactionSource = allowPress, indication = null, role = Role.Button, onClick = onAllow))
          .padding(top = reach, bottom = half),
      ) {
        Box(
          Modifier
            .height(px.dp(PILL_H))
            .widthIn(min = px.dp(184f))
            .fillMaxWidth()
            .clip(Pill)
            .background(if (ambient) Color.Transparent else pal.accent)
            .border(px.dp(2f), pal.accent, Pill)
            .indication(allowPress, LocalIndication.current)
            // Before the inner padding, so that the tag has the bounds of the whole drawn button.
            .testTag("allow")
            .padding(horizontal = px.dp(28f)),
          contentAlignment = Alignment.Center,
        ) {
          // UAT 1 Nov 2026: the Alarms & reminders step opens the watch's settings, and says so. R-1274: so does [toSettings].
          Line(if (toSettings || (alarmOnly && !heartRate))WatchCopy.OPEN_SETTINGS else WatchCopy.ALLOW, px, 20f, FontWeight.Bold, if (ambient) pal.accent else Color.Black)
        }
      }
      // R-1179: a button of its own, quieter than the one over it, with 24 px free between the two for a wet finger.
      Box(
        Modifier
          .fingerArea(half, reach)
          .fillMaxWidth()
          .testTag("notNowArea")
          .then(if (ambient) Modifier else Modifier.clickable(interactionSource = notNowPress, indication = null, role = Role.Button, onClick = onNotNow))
          .padding(top = half, bottom = reach),
      ) {
        Box(
          Modifier
            .height(px.dp(PILL_H))
            .widthIn(min = px.dp(184f))
            .fillMaxWidth()
            .clip(Pill)
            .border(px.dp(2f), pal.done, Pill)
            .indication(notNowPress, LocalIndication.current)
            .testTag("notNow")
            .padding(horizontal = px.dp(24f)),
          contentAlignment = Alignment.Center,
        ) {
          Line(WatchCopy.NOT_NOW, px, 20f, FontWeight.SemiBold, pal.text)
        }
      }
    }
  }
}

// ------------------------------------------------------------------ 5b. phone not connected

/** Phone not connected (screen 5b). */
@Composable
internal fun PhoneNotConnectedScreen(ambient: Boolean, px: Px) {
  val pal = palette(ambient)
  Column(
    Modifier.fillMaxSize().padding(horizontal = px.dp(70f)),
    verticalArrangement = Arrangement.spacedBy(px.dp(10f), Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
  ) {
    StrokeIcon(px.dp(44f), "phoneOffIcon", "phoneOff", pal.grey, pal.accent) {
      strokeIcon(
        listOf(IconPath(PHONE_BODY, pal.grey), IconPath(PHONE_SPEAKER, pal.grey), IconPath(PHONE_SLASH, pal.accent)),
        1.6f,
        StrokeCap.Round,
        StrokeJoin.Miter,
      )
    }
    Line(WatchCopy.PHONE_NOT_CONNECTED, px, 26f, FontWeight.ExtraBold, pal.text, lineHeight = 1.15f, maxLines = 2, balanced = true, tag = "title")
    Line(WatchCopy.KEEP_PHONE_NEAR, px, 20f, FontWeight.Medium, pal.grey, lineHeight = 1.3f, maxLines = 3, balanced = true, tag = "reason")
  }
}
