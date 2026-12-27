package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** R-207: the "Ring" design's maths, copy and screen choice (WatchLayout.kt), on the plain JVM. */
class WatchLayoutTest {
  private val open = WatchState.Snapshot(rest = null, workoutActive = true, title = "Bench Press", next = NextSet("Set 3 of 5", "60 kg × 8", "62.5 kg × 8"))
  private val rest = WatchState.Rest(startedAt = 1_000L, endsAt = 121_000L, next = "")

  // ---------------------------------------------------------------- screen choice

  @Test
  fun noQuestionWhileAWorkoutIsOpen() {
    // R-1171, T1: a new watch still has both questions, and the workout's own page shows in every state.
    assertEquals("rest", WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest), true, true, true))
    assertEquals("Rest over", WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), true, true, true))
    assertEquals("between sets", WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, true, true, true))
    assertEquals("phone away", WatchScreenKind.PHONE_NOT_CONNECTED, ScreenSelector.select(open, true, true, false))
    // Only the alerts question left: the same.
    assertEquals("alerts left", WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, true, true))
  }

  @Test
  fun workoutSavedComesBeforeTheQuestions() {
    // R-1171, T2: "Workout saved" has its 4 seconds, then the first question that is left.
    val saved = WatchState.Snapshot(null, false, "", savedAt = 100_000L)
    assertEquals(WatchScreenKind.WORKOUT_SAVED, ScreenSelector.select(saved, true, true, true, now = 103_999L))
    assertEquals(WatchScreenKind.PERMISSION_HEART_RATE, ScreenSelector.select(saved, true, true, true, now = 104_000L))
    assertEquals(WatchScreenKind.PERMISSION_ALERTS, ScreenSelector.select(saved, false, true, true, now = 104_000L))
  }

  @Test
  fun disconnectedHidesNothingTheWatchRunsItself() {
    // 0.61.0 review: the watch runs the countdown and the buzz, so a lost phone link never hides them.
    assertEquals(WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest), false, false, false))
    assertEquals(WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), false, false, false))
    assertEquals(WatchScreenKind.PHONE_NOT_CONNECTED, ScreenSelector.select(open, false, false, false))
    assertEquals(WatchScreenKind.PHONE_NOT_CONNECTED, ScreenSelector.select(WatchState.Snapshot(null, false, ""), false, false, false))
  }

  @Test
  fun noWorkoutIsNothingOpenEvenWithAStaleRestOver() {
    val closed = WatchState.Snapshot(null, false, "", overAt = 5L)
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(closed, false, false, true))
  }

  // R-723: the news card with no workout open, even with the phone away or MettleUp missing on it.
  @Test
  fun newsShowsOnlyWithNoWorkoutOpenEvenWithThePhoneAway() {
    val closed = WatchState.Snapshot(null, false, "")
    assertEquals(WatchScreenKind.WHATS_NEW, ScreenSelector.select(closed, false, false, true, news = true))
    assertEquals(WatchScreenKind.WHATS_NEW, ScreenSelector.select(closed, false, false, false, news = true))
    assertEquals(WatchScreenKind.WHATS_NEW, ScreenSelector.select(closed, false, false, true, phoneAppMissing = true, news = true))
  }

  @Test
  fun newsNeverCoversAWorkoutARestPermissionsOrWorkoutSaved() {
    // Never during a workout (owner, 30 Nov 2026): the news waits for the next time no workout is open.
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, false, true, news = true))
    assertEquals(WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest), false, false, true, news = true))
    assertEquals(WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), false, false, true, news = true))
    // R-1171: with a workout open the questions wait too; with none open they come before the news.
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, true, true, true, news = true))
    assertEquals(WatchScreenKind.PERMISSION_HEART_RATE, ScreenSelector.select(WatchState.Snapshot(null, false, ""), true, true, true, news = true))
    assertEquals(WatchScreenKind.PERMISSION_ALERTS, ScreenSelector.select(WatchState.Snapshot(null, false, ""), false, true, true, news = true))
    val saved = WatchState.Snapshot(null, false, "", savedAt = 1_000L)
    assertEquals(WatchScreenKind.WORKOUT_SAVED, ScreenSelector.select(saved, false, false, true, now = 2_000L, news = true))
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(WatchState.Snapshot(null, false, ""), false, false, true, news = false))
  }

  @Test
  fun aRunningRestBeatsRestIsOver() {
    assertEquals(WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest, overAt = 5L), false, false, true))
    assertEquals(WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), false, false, true))
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, false, true))
  }

  @Test
  fun everyFlagCombinationPicksExactlyTheSpecOrder() {
    val b = listOf(false, true)
    for (hr in b) for (al in b) for (ph in b) for (wo in b) for (re in b) for (ov in b) for (miss in b) for (sv in b) for (nw in b) for (st in b) {
      val want = when {
        wo && re -> WatchScreenKind.REST_TIMER
        wo && ov -> WatchScreenKind.REST_IS_OVER
        !wo && sv -> WatchScreenKind.WORKOUT_SAVED
        !wo && hr -> WatchScreenKind.PERMISSION_HEART_RATE
        !wo && al -> WatchScreenKind.PERMISSION_ALERTS
        !wo && nw -> WatchScreenKind.WHATS_NEW
        !wo && st -> WatchScreenKind.PERMISSION_STEPS
        !ph -> WatchScreenKind.PHONE_NOT_CONNECTED
        !wo && miss -> WatchScreenKind.PHONE_APP_MISSING
        !wo -> WatchScreenKind.NOTHING_OPEN
        else -> WatchScreenKind.BETWEEN_RESTS
      }
      assertEquals(want, ScreenSelector.select(hr, al, ph, wo, re, ov, phoneAppMissing = miss, saved = sv, news = nw, askSteps = st))
      assertEquals(WatchScreenKind.LOCKED, ScreenSelector.select(hr, al, ph, wo, re, ov, phoneAppMissing = miss, saved = sv, news = nw, locked = true, askSteps = st))
    }
    // Without the R-269 and R-723 flags: exactly the hand-off's order, as before.
    for (hr in b) for (al in b) for (ph in b) for (wo in b) for (re in b) for (ov in b) {
      assertEquals(ScreenSelector.select(hr, al, ph, wo, re, ov, false, false), ScreenSelector.select(hr, al, ph, wo, re, ov))
    }
  }

  // ---------------------------------------------------------------- F378: the question about steps

  @Test
  fun theStepsQuestionShowsWithNoWorkoutOpen() {
    val idle = WatchState.Snapshot(null, false, "")
    assertEquals(WatchScreenKind.PERMISSION_STEPS, ScreenSelector.select(idle, false, false, true, askSteps = true))
    // The watch counts by itself: the question needs no phone.
    assertEquals(WatchScreenKind.PERMISSION_STEPS, ScreenSelector.select(idle, false, false, false, askSteps = true))
    assertEquals(WatchScreenKind.PERMISSION_STEPS, ScreenSelector.select(idle, false, false, true, phoneAppMissing = true, askSteps = true))
    // Not asked: as before.
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(idle, false, false, true))
  }

  @Test
  fun theStepsQuestionNeverShowsInAWorkout() {
    assertEquals("rest", WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest), false, false, true, askSteps = true))
    assertEquals("between sets", WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, false, true, askSteps = true))
    assertEquals("Rest over", WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), false, false, true, askSteps = true))
    assertEquals("phone away", WatchScreenKind.PHONE_NOT_CONNECTED, ScreenSelector.select(open, false, false, false, askSteps = true))
  }

  @Test
  fun theStepsQuestionWaitsForTheLockWorkoutSavedAndTheNews() {
    val locked = WatchState.Snapshot(null, false, "MettleUp Plus", locked = true)
    assertEquals(WatchScreenKind.LOCKED, ScreenSelector.select(locked, false, false, true, askSteps = true))
    val saved = WatchState.Snapshot(null, false, "", savedAt = 100_000L)
    assertEquals(WatchScreenKind.WORKOUT_SAVED, ScreenSelector.select(saved, false, false, true, now = 103_999L, askSteps = true))
    assertEquals(WatchScreenKind.PERMISSION_STEPS, ScreenSelector.select(saved, false, false, true, now = 104_000L, askSteps = true))
    val idle = WatchState.Snapshot(null, false, "")
    assertEquals(WatchScreenKind.WHATS_NEW, ScreenSelector.select(idle, false, false, true, news = true, askSteps = true))
  }

  @Test
  fun heartRateAndAlertsAreAskedBeforeSteps() {
    val idle = WatchState.Snapshot(null, false, "")
    assertEquals(WatchScreenKind.PERMISSION_HEART_RATE, ScreenSelector.select(idle, true, true, true, askSteps = true))
    assertEquals(WatchScreenKind.PERMISSION_ALERTS, ScreenSelector.select(idle, false, true, true, askSteps = true))
    assertEquals(WatchScreenKind.PERMISSION_STEPS, ScreenSelector.select(idle, false, false, true, askSteps = true))
  }

  // ---------------------------------------------------------------- F378: the orange line that ends the rest

  private fun nextCard(set: String, goal: String = "") = WatchCopy.card("Bench Press", NextSet(set, "60 kg × 8", goal))

  @Test
  fun theOrangeLineNamesTheNextSetWithItsNumbers() {
    val goal = "62.5 kg × 8"
    assertEquals("Next: 62.5 kg × 8", WatchCopy.restLine(nextCard("Set 3 of 4", goal), warm = false, nextKnown = true, waitedMs = 0L))
    // Every form is the line of the older screen, word for word.
    for (set in listOf("Set 3 of 4", "Set 4 of 4", "Warm-up 1 of 2", "")) for (warm in listOf(false, true)) {
      val c = nextCard(set, goal)
      assertEquals("$set warm=$warm", WatchCopy.restNext(c, warm), WatchCopy.restLine(c, warm, nextKnown = true, waitedMs = 60_000L))
    }
  }

  @Test
  fun theOrangeLineNamesTheNextSetWithoutNumbers() {
    fun line(set: String, warm: Boolean = false) = WatchCopy.restLine(nextCard(set), warm, nextKnown = true, waitedMs = 0L)
    assertEquals("Next: warm-up", line("Warm-up 1 of 2", warm = true))
    // R-1177: never which set it is, also not "final set".
    assertEquals("Next set", line("Set 3 of 3"))
    assertEquals("Next set", line("Set 1 of 3"))
    // The kind of the set: a warm-up first, then a drop set.
    assertEquals("Next: warm-up", line("Set 3 of 3", warm = true))
    assertEquals("Next: warm-up", line("Set 1 of 3", warm = true))
    assertEquals("Next: drop set", line("Set 2 of 2 · drop"))
    assertEquals("Next: drop set", line("Drop set"))
    // The phone named no set.
    assertEquals("End rest", line(""))
  }

  @Test
  fun theOrangeLineSaysEndRestWhenNoSetIsLeft() {
    val done = WatchCopy.card(WatchState.Snapshot(null, true, "Push 1", text = "All sets done · Finish"))
    assertEquals("End rest", WatchCopy.restLine(done, warm = false, nextKnown = true, waitedMs = 0L))
  }

  @Test
  fun theOrangeLineWaitsThreeSecondsForThePhone() {
    // The card still holds the set just done: its words must never show as "Next".
    val old = nextCard("Set 2 of 4", "60 kg × 8")
    for (ms in listOf(-500L, 0L, 1_000L, 2_999L)) assertNull("$ms ms", WatchCopy.restLine(old, warm = false, nextKnown = false, waitedMs = ms))
    for (ms in listOf(3_000L, 60_000L)) assertEquals("$ms ms", "End rest", WatchCopy.restLine(old, warm = false, nextKnown = false, waitedMs = ms))
    assertEquals("End rest", WatchCopy.restLine(old, warm = true, nextKnown = false, waitedMs = 3_000L))
    // The watch's clock went back after the set was sent: up to 3 seconds it still waits, more counts as waited.
    for (ms in listOf(-2_999L, -3_000L)) assertNull("$ms ms", WatchCopy.restLine(old, warm = false, nextKnown = false, waitedMs = ms))
    for (ms in listOf(-3_001L, -3_600_000L)) assertEquals("$ms ms", "End rest", WatchCopy.restLine(old, warm = false, nextKnown = false, waitedMs = ms))
  }

  // ---------------------------------------------------------------- R-269: workout saved

  @Test
  fun workoutSavedShowsForAboutFourSecondsThenNothingOpen() {
    val saved = WatchState.Snapshot(null, false, "", savedAt = 100_000L)
    assertEquals(WatchScreenKind.WORKOUT_SAVED, ScreenSelector.select(saved, false, false, true, now = 100_000L))
    assertEquals(WatchScreenKind.WORKOUT_SAVED, ScreenSelector.select(saved, false, false, true, now = 103_999L))
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(saved, false, false, true, now = 104_000L))
    // A watch clock behind the save time, or no save at all: no "Workout saved".
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(saved, false, false, true, now = 99_000L))
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(saved.copy(savedAt = 0L), false, false, true, now = 100_000L))
    // A new workout already open wins.
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open.copy(savedAt = 100_000L), false, false, true, now = 101_000L))
    assertEquals(4_000L, WorkoutSaved.SHOW_MS)
    assertEquals(3_000L, WorkoutSaved.left(100_000L, 101_000L))
    assertEquals(0L, WorkoutSaved.left(100_000L, 105_000L))
    assertEquals(0L, WorkoutSaved.left(0L, 1L))
  }

  @Test
  fun onlyAFinishOfAnOpenWorkoutIsSaved() {
    assertTrue(WorkoutSaved.justSaved(active = false, saved = true, wasActive = true))
    // A discard, an older phone app (no "saved"), a workout the watch never had open, a new workout.
    assertFalse(WorkoutSaved.justSaved(active = false, saved = false, wasActive = true))
    assertFalse(WorkoutSaved.justSaved(active = false, saved = true, wasActive = false))
    assertFalse(WorkoutSaved.justSaved(active = true, saved = true, wasActive = true))
  }

  // ---------------------------------------------------------------- R-269: no MettleUp on the phone

  @Test
  fun getMettleUpOnlyWhenAConnectedPhoneLacksTheApp() {
    assertTrue(PhoneApp.missing(connected = true, hasCapability = false, seenBefore = false))
    assertFalse(PhoneApp.missing(connected = true, hasCapability = true, seenBefore = false))
    // A phone app older than the capability that already sent a workout: it is there.
    assertFalse(PhoneApp.missing(connected = true, hasCapability = false, seenBefore = true))
    assertFalse(PhoneApp.missing(connected = false, hasCapability = false, seenBefore = false))
    val idle = WatchState.Snapshot(null, false, "")
    assertEquals(WatchScreenKind.PHONE_APP_MISSING, ScreenSelector.select(idle, false, false, true, phoneAppMissing = true))
    // Not connected says so first; an open workout means the app is there.
    assertEquals(WatchScreenKind.PHONE_NOT_CONNECTED, ScreenSelector.select(idle, false, false, false, phoneAppMissing = true))
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, false, true, phoneAppMissing = true))
    // The app is there but no workout: still "Open MettleUp on your phone".
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(idle, false, false, true, phoneAppMissing = false))
  }

  // R-1161 (P1, P2): a check saw the phone app after its last new item, and now the phone does not name it: it was removed.
  @Test
  fun aPhoneAppThatWasDeclaredAndIsGoneIsMissing() {
    assertTrue(PhoneApp.missing(connected = true, hasCapability = false, seenBefore = true, declared = true))
    // The capability is back (he installed it again, or one answer was empty): not missing.
    assertFalse(PhoneApp.missing(connected = true, hasCapability = true, seenBefore = true, declared = true))
  }

  // R-1161 (P3, P5): an older phone app never declares it; a new item clears what a check saw before it.
  @Test
  fun aPhoneAppThatSentItemsButIsNotDeclaredIsNotMissing() {
    assertFalse(PhoneApp.missing(connected = true, hasCapability = false, seenBefore = true, declared = false))
  }

  @Test
  fun noPhoneConnectedIsNeverAMissingPhoneApp() {
    assertFalse(PhoneApp.missing(connected = false, hasCapability = false, seenBefore = true, declared = true))
    assertFalse(PhoneApp.missing(connected = false, hasCapability = false, seenBefore = false, declared = false))
  }

  // R-1161 (P4): the capability is lost during a workout: every workout screen stays.
  @Test
  fun aLostPhoneAppNeverCoversAWorkout() {
    assertEquals(WatchScreenKind.BETWEEN_RESTS, ScreenSelector.select(open, false, false, true, phoneAppMissing = true))
    assertEquals(WatchScreenKind.REST_TIMER, ScreenSelector.select(open.copy(rest = rest), false, false, true, phoneAppMissing = true))
    assertEquals(WatchScreenKind.REST_IS_OVER, ScreenSelector.select(open.copy(overAt = 5L), false, false, true, phoneAppMissing = true))
  }

  @Test
  fun openOnPhoneGoesToMettleUpInThePlayStore() {
    assertEquals("market://details?id=com.mettleup.app", PhoneApp.playStoreUri("com.mettleup.app"))
    assertEquals(WatchCopy.GET_PHONE_APP_REASON, PhoneApp.reason(PhoneApp.Request.IDLE))
    assertEquals(WatchCopy.GET_PHONE_APP_SENT, PhoneApp.reason(PhoneApp.Request.SENT))
    assertEquals(WatchCopy.GET_PHONE_APP_FAILED, PhoneApp.reason(PhoneApp.Request.FAILED))
  }

  /** The phone app must declare the very capability the watch looks for (two files, two apps). */
  @Test
  fun thePhoneAppDeclaresTheCapabilityTheWatchAsksFor() {
    // Gradle runs this module's tests from apps/mobile/android/wear.
    val xml = File("../../modules/forge-rest/android/src/main/res/values/wear.xml")
    assertTrue("missing ${xml.absolutePath}", xml.exists())
    val text = xml.readText()
    assertTrue(text.contains("<item>${PhoneApp.CAPABILITY}</item>"))
    assertTrue(text.contains("name=\"android_wear_capabilities\""))
    assertTrue(text.contains("tools:keep=\"@array/android_wear_capabilities\""))
    // Not the watch's own capability (the phone would then look like a watch with the app).
    assertFalse(text.contains("forgeai_watch_app</item>"))
  }

  // ---------------------------------------------------------------- R-237: rest timer sizes

  @Test
  fun restTimerSizesAreTheApprovedMock() {
    assertEquals(96f, RestTimerSizes.COUNTDOWN, 0f)
    assertEquals(84f, RestTimerSizes.COUNTDOWN_LONG, 0f)
    assertEquals(16f, RestTimerSizes.LIFT, 0f)
    assertEquals(26f, RestTimerSizes.NEXT_SET, 0f)
    assertEquals(24f, RestTimerSizes.NEXT_SET_TWO_LINES, 0f)
    assertEquals(24f, RestTimerSizes.PREVIOUS_NEXT, 0f)
    // The words stay "Previous" / "Next" (owner's hard rule: never "Last" / "Today").
    val c = WatchCopy.card(open)
    assertTrue(c.previous!!.startsWith("Previous "))
    assertTrue(c.next!!.startsWith("Next "))
  }

  // ---------------------------------------------------------------- R-354: logging screens' top row and small text

  @Test
  fun timeRowSitsAboutFivePercentLower() {
    // Owner, 5 Nov 2026: "push that a bit lower, maybe by 5%". 22 px of 456 = 4.8 %.
    val moved = (LogLayout.TOP_BAR - LogLayout.TOP_BAR_BEFORE) / RingMath.DESIGN_PX
    assertTrue("moved ${moved * 100} %", moved in 0.045f..0.055f)
  }

  @Test
  fun smallLinesGrowAtNormalText() {
    // R-1050 (owner, 13 Dec 2026): no large-text tests; his watch is at the normal text size.
    assertEquals(20f, LogLayout.grown(20f, 18f, 1f), 0f)
    assertEquals(22f, LogLayout.topBarText(1f), 0f)
  }

  @Test
  fun theNextSetStackIsNotTightAtNormalText() {
    assertFalse(LogLayout.tight(1f))
    assertTrue(LogLayout.nextSetTop(1f) >= LogLayout.topBarBottom(1f))
  }

  /** R-1177 (F604): the kind of a set, never which set it is. */
  @Test
  fun theKindOfASet() {
    assertEquals("Drop set", WatchCopy.kindOfSet("Set 4 of 4 · drop", false))
    assertEquals("Warm-up", WatchCopy.kindOfSet("Warm-up 1 of 2", false))
    assertEquals("Warm-up", WatchCopy.kindOfSet("Set 1 of 4", true))
    assertEquals("", WatchCopy.kindOfSet("Set 4 of 4", false))
    assertEquals("", WatchCopy.kindOfSet("", false))
  }

  /** R-1177: more space with only the name and one line over the boxes. */
  @Test
  fun theSpaceOverTheBoxes() {
    assertEquals(12f, LogLayout.nextSetGap(1f, 1), 0f)
    assertEquals(4f, LogLayout.nextSetGap(1f, 2), 0f)
    assertEquals(2f, LogLayout.nextSetGap(1.2f, 2), 0f)
  }

  // R-368 (owner, 5 Nov 2026): bigger -15 / +15 he can hit mid-workout, mirrored, on the glass, clear of the digits.
  @Test
  fun restStepButtonsAreBiggerMirroredAndClearOfTheCountdown() {
    assertTrue(LogLayout.STEP_CIRCLE >= 80f)
    assertTrue(LogLayout.STEP_TAP >= 112f)
    val c = RingMath.DESIGN_PX / 2f
    // The far edge of each circle stays 10 px inside the rest ring.
    val far = kotlin.math.hypot(c - LogLayout.STEP_CENTRE_X, c - LogLayout.STEP_CENTRE_Y) + LogLayout.STEP_CIRCLE / 2f
    assertTrue("circle reaches $far px from the centre", far <= RingMath.RADIUS - 10f)
    // The 78 px "1:23" is about 144 px wide (156..300): the circles stay 15 px clear of it.
    assertTrue(LogLayout.STEP_CENTRE_X + LogLayout.STEP_CIRCLE / 2f <= 156f - 15f)
    // R-368: the countdown sits higher in its stack than before (its line top was 120 px); R-370 then moves the
    // whole stack down.
    assertTrue(LogLayout.REST_CLOCK_TOP - LogLayout.REST_SHIFT < 120f)
    // F378 (23 Dec 2026): Skip is gone. The tap area of the orange line lies over neither the countdown nor
    // -15 / +15 nor the two numbers, and the numbers' lowest line (the mark, 5 px, "steps" 54 px) is inside the ring.
    val lineTop = LogLayout.END_REST_TOP
    assertTrue(LogLayout.REST_CLOCK_TOP + 78f <= lineTop)
    assertTrue(LogLayout.STEP_CENTRE_Y + LogLayout.STEP_TAP / 2f <= lineTop)
    assertTrue(lineTop + LogLayout.END_REST_H <= LogLayout.VITAL_TOP)
    val (heartX, stepsX) = LogLayout.vitalPlaces(heartCan = true, stepsCan = true)
    assertEquals(c - heartX!!, stepsX!! - c, 4f)
    val lowest = LogLayout.VITAL_TOP + LogLayout.VITAL_NUMBER_H + 24f
    val half = (18f + 5f + 54f) / 2f
    for (x in listOf(heartX - half, stepsX + half)) {
      assertTrue("x=$x", kotlin.math.hypot(x - c, lowest - c) <= RingMath.RADIUS - RingMath.STROKE / 2f)
    }
  }

  // F378: a second tap on an effort number (the rest screen came between the two) must not end the rest.
  @Test
  fun theOrangeLineTakesATapOnlyAfterOneSecond() {
    val t = 1_761_650_000_000L
    val shown = LogLayout.lineShownAt(startedAt = t - 5_000L, now = t)
    assertEquals(t, shown)
    for (ms in listOf(0L, 300L, 999L)) assertFalse("$ms ms", LogLayout.lineTaps(shown, t + ms))
    for (ms in listOf(1_000L, 60_000L)) assertTrue("$ms ms", LogLayout.lineTaps(shown, t + ms))
    // The first draw carries a time 900 ms old: the rest's own start counts.
    assertEquals(t + 900L, LogLayout.lineShownAt(startedAt = t + 900L, now = t))
    // The phone's clock is ahead: never more than one second.
    assertEquals(t + 1_000L, LogLayout.lineShownAt(startedAt = t + 60_000L, now = t))
    // The watch's clock went back a minute: the line still takes a tap.
    assertTrue(LogLayout.lineTaps(shown, t - 60_000L))
  }

  @Test
  fun effortGridSitsUnderTheTitleAndSkipStaysOnTheGlass() {
    for (step in 0..24) {
      val k = 1f + step / 100f
      assertTrue(LogLayout.effortGridTop(k) >= LogLayout.effortTop(k) + 4f)
      // Skip (80 px tall, 150 px wide) keeps its corners inside the round screen.
      val bottom = LogLayout.effortSkipTop(k) + 80f
      val dy = bottom - RingMath.DESIGN_PX / 2f
      val halfChord = kotlin.math.sqrt((RingMath.DESIGN_PX / 2f) * (RingMath.DESIGN_PX / 2f) - dy * dy)
      assertTrue("k=$k: Skip's bottom row is ${2 * halfChord} px wide", halfChord >= 75f + 16f)
    }
    // The grid (2 rows, 134 px) is centred on the screen at the normal text size.
    assertEquals(RingMath.DESIGN_PX / 2f, LogLayout.effortGridTop(1f) + 134f / 2f, 16f)
  }

  /** R-1170 (openspec watch-small-faults), X2: 6 to 7.5 where they stood before, 8 to 10 under them; whole on each watch. */
  @Test
  fun theEffortGrid() {
    val pills = LogMath.RPE.indices.map { LogLayout.effortPill(it) }
    val first = pills.filter { it.second == 0 }
    val second = pills.filter { it.second == 1 }
    assertEquals(listOf(4, 5), listOf(first.size, second.size))
    assertEquals("the first line is the first four", first, pills.take(4))
    assertEquals("the first line, as before", listOf(51f, 141f, 231f, 321f), first.map { it.first })
    assertTrue("its width, as before", first.all { it.third == 84f })
    assertEquals("the second line starts", 22f, second.first().first, 0f)
    assertEquals("and ends", 434f, second.last().first + second.last().third, 0f)
    fun gaps(line: List<Triple<Float, Int, Float>>) = line.zipWithNext { a, b -> b.first - (a.first + a.third) }.toSet()
    assertEquals(setOf(6f), gaps(first))
    assertEquals(setOf(8f), gaps(second))

    // The ends of the second line are half circles of 32; the ring's inner edge is 218 less half its line of 4.
    val middle = RingMath.DESIGN_PX / 2f
    val sizes = with(WatchSizes) { listOf(SMALL, GALAXY_40_OLD, PIXEL3_41, GALAXY_44_OLD, GALAXY_44_NEW, LARGE, WIDE) }
    for (step in 0..24) {
      val k = 1f + step / 100f
      val dy = LogLayout.effortGridTop(k) + 70f + 32f - middle
      for (centre in listOf(second.first().first + 32f, second.last().first + second.last().third - 32f)) {
        val free = 216f - (kotlin.math.hypot(centre - middle, dy) + 32f)
        for (s in sizes) {
          val px = free * s.px / RingMath.DESIGN_PX
          assertTrue("k=$k, ${s.name}: $px px to the ring", px >= 6f)
        }
      }
    }
  }

  // ---------------------------------------------------------------- ring

  @Test
  fun restSweepIsTheShareLeftOfAFullCircle() {
    assertEquals(360f, RingMath.restSweep(1f), 0.001f)
    assertEquals(249f, RingMath.restSweep(83f / 120f), 0.001f)
    assertEquals(0f, RingMath.restSweep(0f), 0.001f)
    assertEquals(0f, RingMath.restSweep(-0.5f), 0.001f)
    assertEquals(360f, RingMath.restSweep(2f), 0.001f)
    assertEquals(0f, RingMath.restSweep(Float.NaN), 0.001f)
  }

  @Test
  fun ringStartsAtTwelveOClock() {
    assertEquals(-90f, RingMath.START_ANGLE, 0f)
  }

  @Test
  fun scaleIsWidthOver456() {
    assertEquals(1f, RingMath.scale(456f), 0.0001f)
    assertEquals(384f / 456f, RingMath.scale(384f), 0.0001f)
  }

  @Test
  fun fourSegmentsMatchTheHandOff() {
    // Set 2 of 4: one done, one current, two upcoming; each 80 degrees, starting 5 degrees past 12.
    val s = RingMath.segments(2, 4)
    assertEquals(4, s.size)
    assertEquals(listOf(RingMath.SegmentState.DONE, RingMath.SegmentState.CURRENT, RingMath.SegmentState.UPCOMING, RingMath.SegmentState.UPCOMING), s.map { it.state })
    assertEquals(listOf(-85f, 5f, 95f, 185f), s.map { it.startAngle })
    for (seg in s) assertEquals(80f, seg.sweep, 0.0001f)
  }

  @Test
  fun segmentGapsAreTenDegreesAndCloseTheCircle() {
    for (n in 1..12) {
      val s = RingMath.segments(1, n)
      assertEquals(n, s.size)
      for (i in 0 until n - 1) assertEquals(10f, s[i + 1].startAngle - (s[i].startAngle + s[i].sweep), 0.001f)
      val wrap = (s[0].startAngle + 360f) - (s[n - 1].startAngle + s[n - 1].sweep)
      assertEquals(10f, wrap, 0.001f)
    }
  }

  @Test
  fun segmentIndexIsClampedAndUnknownCountDrawsNothing() {
    assertTrue(RingMath.segments(3, 0).isEmpty())
    assertEquals(RingMath.SegmentState.CURRENT, RingMath.segments(0, 3)[0].state)
    assertEquals(RingMath.SegmentState.CURRENT, RingMath.segments(9, 3)[2].state)
    assertEquals(0f, RingMath.segments(1, 40)[0].sweep, 0f) // 9 degrees each: no room after the gap
  }

  // ---------------------------------------------------------------- copy

  @Test
  fun setCardReadsThePhonesLines() {
    val c = WatchCopy.card(open)
    assertEquals(3, c.setIndex)
    assertEquals(5, c.setCount)
    assertEquals("Previous workout 60 kg × 8", c.previous)
    assertEquals("Next 62.5 kg × 8", c.next)
    assertEquals("Next: Set 3 of 5 · Bench Press", WatchCopy.nextSetLine(c))
    assertEquals("Set 3", WatchCopy.setNumber(c))
    assertEquals("of 5", WatchCopy.setOf(c))
  }

  @Test
  fun emptyLinesAreLeftOut() {
    val c = WatchCopy.card("Cable Fly", NextSet("", "", ""))
    assertNull(c.previous)
    assertNull(c.next)
    assertNull(WatchCopy.nextSetLine(c))
    assertNull(WatchCopy.setNumber(c))
    assertNull(WatchCopy.setOf(c))
    assertEquals(0 to 0, WatchCopy.parseSet("All sets done"))
  }

  @Test
  fun longNameRuleIsOverThirtyCharacters() {
    // "Next: Set 3 of 5 · " is 19 characters: an 11-character name is exactly 30, still short.
    assertFalse(WatchCopy.isLongName(WatchCopy.card("Bench Press", NextSet("Set 3 of 5", "", ""))))
    assertTrue(WatchCopy.isLongName(WatchCopy.card("Bench Press 2", NextSet("Set 3 of 5", "", ""))))
    assertFalse(WatchCopy.isLongBetweenName("Incline Bench Pres")) // 18
    assertTrue(WatchCopy.isLongBetweenName("Incline Bench Press")) // 19
  }

  @Test
  fun overtimeCountsUpWithAMinusSign() {
    assertEquals("−0:00", WatchCopy.overtime(1_000L, 1_000L))
    assertEquals("−0:12", WatchCopy.overtime(13_500L, 1_000L))
    assertEquals("−0:00", WatchCopy.overtime(0L, 1_000L))
    assertEquals('−', WatchCopy.overtime(0L, 0L)[0])
  }

  /**
   * R-636 (owner, 28 Nov 2026: "not capturing the heart rate when it's dim"): the dim screen shows the heart line
   * while the sensor reads a real number. Never an old number, never 0; unavailable or no sensor: no line.
   * 30 Nov 2026 G5 feel review round 3 (both reviewers, MUST FIX): words, not a bare dash. Searching says
   * "♥ Reading…" (bright and dim; was "♥ —"). Off the body says "♥ Check strap" (was "♥ Off wrist", which is
   * false for someone wearing a loose watch, and did not say what to do).
   */
  @Test
  fun heartLineSaysWhatIsHappeningInWords() {
    // Bright: the number while it reads.
    assertEquals(WatchCopy.HeartLine("♥ 132", false), WatchCopy.heartLine(true, HeartRate.Status.READING, 132.0, false))
    // Searching: words, bright and dim, never the number left over.
    assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, null, false))
    assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, 128.0, true))
    assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, null, true))
    assertNull(WatchCopy.heartLine(false, HeartRate.Status.READING, 132.0, false))
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.NO_SENSOR, null, false))
    // Dim and reading: the live number.
    assertEquals(WatchCopy.HeartLine("♥ 128", false), WatchCopy.heartLine(true, HeartRate.Status.READING, 128.0, true))
    // Off the body (or too loose to read): what to do, bright and dim; never the number left over.
    for (dim in listOf(true, false)) {
      assertEquals(WatchCopy.HeartLine("♥ Check strap", true), WatchCopy.heartLine(true, HeartRate.Status.OFF_WRIST, 128.0, dim))
      assertEquals(WatchCopy.HeartLine("♥ Check strap", true), WatchCopy.heartLine(true, HeartRate.Status.OFF_WRIST, null, dim))
    }
    assertNull(WatchCopy.heartLine(false, HeartRate.Status.OFF_WRIST, null, false))
    // The old words are gone from every heart spot.
    for (s in HeartRate.Status.values()) for (dim in listOf(true, false)) for (bpm in listOf(null, 128.0)) {
      val t = WatchCopy.heartLine(true, s, bpm, dim)?.text ?: continue
      assertTrue("$s dim=$dim: $t", !t.contains("Off wrist") && (s != HeartRate.Status.WAITING || t != "♥ —"))
    }
    // Dim and unavailable: no line, even with a number left over.
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, 128.0, true))
    // Dim, reading, but 0 or no number yet: no line (never "♥ 0").
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.READING, 0.0, true))
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.READING, null, true))
    // Dim, not allowed or no sensor: no line.
    assertNull(WatchCopy.heartLine(false, HeartRate.Status.READING, 128.0, true))
    assertNull(WatchCopy.heartLine(false, HeartRate.Status.WAITING, null, true))
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.NO_SENSOR, 128.0, true))
  }

  /**
   * Round 4 (30 Nov 2026, code review, important): a one-second sensor drop on the bright logging screen swapped
   * "♥ 140" for "♥ Reading…" and back, several times a minute. The last number now stays, grey, for
   * [WatchCopy.HEART_HOLD_MS] (10 s), then "Reading…". Pre-existing (same review): a number older than that never
   * shows in the live colour, and "unavailable" never keeps the old number.
   */
  @Test
  fun aShortSensorDropKeepsTheLastNumberGrey() {
    val hold = WatchCopy.HEART_HOLD_MS
    assertEquals(10_000L, hold)
    for (dim in listOf(true, false)) {
      // Searching within the hold: the last number, grey.
      for (age in listOf(0L, 3_000L, hold)) {
        assertEquals("dim=$dim age=$age", WatchCopy.HeartLine("♥ 140", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, 140.0, dim, age))
      }
      // After the hold: words.
      assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, 140.0, dim, hold + 1))
      // Reading, fresh: live. Reading, but the number is older than the hold: not live.
      assertEquals(WatchCopy.HeartLine("♥ 140", false), WatchCopy.heartLine(true, HeartRate.Status.READING, 140.0, dim, 900L))
      assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.READING, 140.0, dim, hold + 1))
      // Off the body: says so at once, even within the hold.
      assertEquals(WatchCopy.HeartLine("♥ Check strap", true), WatchCopy.heartLine(true, HeartRate.Status.OFF_WRIST, 140.0, dim, 1_000L))
      // Nothing to hold: words at once.
      assertEquals(WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, null, dim, 1_000L))
    }
    // Unavailable with a number left over: never the old number in the live colour.
    assertEquals(WatchCopy.HeartLine("♥ —", true), WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, 140.0, false, 1_000L))
    assertEquals(WatchCopy.HeartLine("♥ —", true), WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, 140.0, false))
    assertNull(WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, 140.0, true, 1_000L))
    // A live line is never grey; a grey line is never live, in every state and age.
    for (s in HeartRate.Status.values()) for (dim in listOf(true, false)) for (age in listOf(null, 0L, 5_000L, 60_000L)) {
      val l = WatchCopy.heartLine(true, s, 140.0, dim, age) ?: continue
      if (!l.waiting) assertTrue("$s dim=$dim age=$age", s == HeartRate.Status.READING && (age == null || age <= hold))
    }
  }

  /**
   * 30 Nov 2026 (with the dim heart words): a sensor that is off (Always-on ON dim, after a let-go) has no live
   * status, so the dim screen draws no heart line, not words left from "searching" or "off the body".
   */
  @Test
  fun aSensorThatIsOffDrawsNoDimHeartLine() {
    for (s in HeartRate.Status.values()) if (s != HeartRate.Status.READING) assertEquals(s, WatchCopy.shownStatus(true, s))
    assertEquals(HeartRate.Status.WAITING, WatchCopy.shownStatus(true, HeartRate.Status.READING))
    assertEquals(HeartRate.Status.UNAVAILABLE, WatchCopy.shownStatus(false, HeartRate.Status.WAITING))
    assertEquals(HeartRate.Status.UNAVAILABLE, WatchCopy.shownStatus(false, HeartRate.Status.OFF_WRIST))
    assertEquals(HeartRate.Status.UNAVAILABLE, WatchCopy.shownStatus(false, HeartRate.Status.READING))
    assertEquals(HeartRate.Status.NO_SENSOR, WatchCopy.shownStatus(false, HeartRate.Status.NO_SENSOR))
    for (s in HeartRate.Status.values()) {
      assertNull(WatchCopy.heartLine(true, WatchCopy.shownStatus(false, s), null, true))
    }
    // Bright with the sensor off and no number: "♥ —" (not searching, nothing to do), grey.
    assertEquals(WatchCopy.HeartLine("♥ —", true), WatchCopy.heartLine(true, WatchCopy.shownStatus(false, HeartRate.Status.WAITING), null, false))
  }

  /**
   * 30 Nov 2026 G5 feel review: the dim heart was a white filled heart with a bold number on the rest screens and a
   * thin orange outline with a bold white number (brighter than the clock) on the logging screens. Now one style on
   * every dim screen: a filled heart in the dim grey-white (never the gym's accent), the number SemiBold in the dim
   * grey (the logging screens' dim clock colour, so never brighter than the clock).
   * Round 3 (critic: L36 orange heart beside "Off wrist", 18e grey): with no reading the heart is grey on every
   * screen, bright and dim ([HeartInk]); the live colour only while it reads.
   */
  @Test
  fun dimHeartHasOneStyleOnEveryScreen() {
    assertEquals(androidx.compose.ui.text.font.FontWeight.SemiBold, DimHeart.WEIGHT)
    // Round 2 (both reviewers: "about the size of a dot"): the heart's ink (about 17 of its 24 units: lobe tops near 4, the point at 21) is as tall as the
    // number's digits (about 0.70 of the text size). The number keeps its grey and weight (burn-in, clock).
    assertTrue("dim heart ink ${DimHeart.MARK_SHARE * 17f / 24f} of the text size", DimHeart.MARK_SHARE * 17f / 24f >= 0.70f)
    for (brand in listOf(null, 0xFF2A7BF2.toInt(), 0xFFF26B2A.toInt())) {
      val pal = paletteFor(ambient = true, brand = brand)
      assertEquals(AmbientPalette.text, DimHeart.markInk(pal, waiting = false))
      assertEquals(AmbientPalette.grey, DimHeart.markInk(pal, waiting = true))
      assertEquals(AmbientPalette.grey, DimHeart.numberInk(pal))
      assertTrue(DimHeart.markInk(pal, waiting = false) != pal.accent)
    }
  }

  /** Round 3: the bright heart mark is the live colour only while it reads; with no reading, the grey. */
  @Test
  fun aHeartWithNoReadingIsGrey() {
    val live = androidx.compose.ui.graphics.Color(0xFFF26B2A)
    val grey = androidx.compose.ui.graphics.Color(0xFFA0A0A0)
    assertEquals(live, HeartInk.mark(live, grey, waiting = false))
    assertEquals(grey, HeartInk.mark(live, grey, waiting = true))
    for (s in listOf(HeartRate.Status.WAITING, HeartRate.Status.OFF_WRIST)) for (dim in listOf(true, false)) {
      assertTrue("$s dim=$dim", WatchCopy.heartLine(true, s, null, dim)!!.waiting)
    }
  }

  /**
   * Round 3: the logging screens' time + heart row must stay inside the ring and the glass. Words are wider than a
   * number, so where the row has no room (inside the rest screen's ring) the whole row is drawn a little smaller,
   * never over the ring. [LogLayout.topRowSize] is the largest size that fits.
   */
  @Test
  fun theTopRowShrinksOnlyWhenItDoesNotFit() {
    // Fits as it is: unchanged.
    assertEquals(22f, LogLayout.topRowSize(22f, ring = true) { s -> 6f * s }, 0.01f)
    // Too wide inside the ring: the largest size (in 0.5 px steps) whose row fits the room at that size.
    val s = LogLayout.topRowSize(24.8f, ring = true) { size -> 8.5f * size }
    assertTrue("$s", s < 24.8f && s > 24.8f * 0.7f && 8.5f * s <= LogLayout.topRowRoom(s, ring = true) + 0.01f)
    assertTrue("$s", 8.5f * (s + 0.5f) > LogLayout.topRowRoom(s + 0.5f, ring = true))
    // Never below 70 % of the normal size (also at the largest text).
    assertEquals(22f * 0.7f, LogLayout.topRowSize(24.8f, ring = true) { size -> 100f * size }, 0.01f)
    assertEquals(20f * 0.7f, LogLayout.topRowSize(20f, ring = true) { size -> 100f * size }, 0.01f)
    // The ring leaves less room than the glass.
    assertTrue(LogLayout.topRowRoom(22f, ring = true) < LogLayout.topRowRoom(22f, ring = false))
  }

  /**
   * R-636 round 5 (30 Nov 2026, code review, nit 3): in the one case with no room (the largest text, inside the rest
   * ring, "Check strap") the clock and the heart mark may give up some room, never below the normal size (round 4's
   * code let them go to 70 %; its comment and picture test L41 said never below the normal size). The words go no
   * smaller than 70 % of the normal size.
   */
  @Test
  fun theTopRowClockNeverGoesBelowTheNormalSize() {
    val normal = LogLayout.topBarText(1f)
    for (ring in listOf(true, false)) for (full in listOf(normal)) {
      val fit = LogLayout.topRowFit(full, ring, lead = { s -> 4f * s }) { 1_000f }
      assertEquals("ring=$ring full=$full words", normal * 0.7f, fit.words, 0.01f)
      assertEquals("ring=$ring full=$full clock", normal, fit.clock, 0.01f)
    }
  }

  /**
   * R-636 round 5 (code review, nit 4): the heart words are measured against the row's real room. The row is centred
   * and narrowest at the clock's letter tops, so its room is the room at the clock's size (round 4 used the room at
   * the words' own smaller size: 0.5 to 1 px too little, so words that fitted were drawn smaller).
   */
  @Test
  fun theTopRowWordsGetTheRowsRealRoom() {
    val full = LogLayout.topBarText(1f)
    val room = LogLayout.topRowRoom(full, ring = true)
    val lead = { s: Float -> 3f * s }
    val want = full - 2f
    // Words that fit the row's room at [want], and are a hair too wide half a px bigger.
    val fit = LogLayout.topRowFit(full, ring = true, lead = lead) { s -> room - lead(full) - 0.001f + (s - want) * 0.01f }
    assertEquals("words", want, fit.words, 0.01f)
    assertEquals("clock", full, fit.clock, 0.01f)
    assertEquals("most room for the words", room - lead(full) + 1f, fit.maxWords, 0.01f)
  }

  // ---------------------------------------------------------------- R-636 round 5: the app's own heart timing

  private fun line(h: HeartHold, s: HeartRate.Status, nowMs: Long, dim: Boolean) =
    WatchCopy.heartLine(true, s, h.bpm, dim, h.ageMs(nowMs))

  /**
   * R-636 round 5 (30 Nov 2026, code review, important): a slipped strap can make the sensor send 0 instead of going
   * quiet. A 0 (or less, or not a number) is no reading: the last good number and its time stay ([HeartHold], as
   * MainActivity runs it). Round 4 saved the 0: the bright row flipped "♥ 140" / "♥ —", the dim line came and went,
   * and a search after the 0 showed "Reading…" at once instead of the grey 140.
   */
  @Test
  fun aZeroReadingKeepsTheLastGoodNumber() {
    val hold = WatchCopy.HEART_HOLD_MS
    val good = HeartHold().reading(140.0, 5_000L)
    for (bad in listOf(0.0, -1.0, Double.NaN)) for (dim in listOf(false, true)) {
      val h = good.reading(bad, 6_000L)
      assertEquals("after $bad", good.copy(zero = true), h)
      // Live while the sensor says it reads (heartLine alone; G5 round 6: the screen gets WAITING after a 0,
      // aNumberFollowedByZerosIsGreyNotLive), grey through a search, words 10 s after the good one.
      assertEquals("$bad dim=$dim", WatchCopy.HeartLine("♥ 140", false), line(h, HeartRate.Status.READING, 6_000L, dim))
      assertEquals("$bad dim=$dim", WatchCopy.HeartLine("♥ 140", true), line(h, HeartRate.Status.WAITING, 6_500L, dim))
      assertEquals("$bad dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), line(h, HeartRate.Status.READING, 5_000L + hold + 1, dim))
      assertEquals("$bad dim=$dim", hold + 50L - 1_000L, h.wakeInMs(6_000L))
    }
  }

  /**
   * R-636 round 5 (code review: nothing tested the app's own timing): the number stays, grey, for 10 s after the last
   * good reading, then "Reading…"; the screen is woken just after the hold ([HeartHold.wakeInMs]), so the dim screen
   * (redrawn once a minute) swaps the words in on time; a new good reading starts the hold again.
   */
  @Test
  fun findingShowsTenSecondsAfterTheLastGoodReading() {
    val hold = WatchCopy.HEART_HOLD_MS
    val none = HeartHold()
    assertNull(none.ageMs(1_000L))
    assertNull(none.wakeInMs(1_000L))
    val h = none.reading(140.0, 5_000L)
    assertEquals(hold + 50L, h.wakeInMs(5_000L))
    assertEquals(hold + 50L - 4_000L, h.wakeInMs(9_000L))
    assertNull(h.wakeInMs(5_000L + hold + 50L))
    for (dim in listOf(false, true)) {
      assertEquals(WatchCopy.HeartLine("♥ 140", false), line(h, HeartRate.Status.READING, 5_900L, dim))
      assertEquals(WatchCopy.HeartLine("♥ 140", true), line(h, HeartRate.Status.WAITING, 5_000L + hold, dim))
      assertEquals(WatchCopy.HeartLine("♥ Reading…", true), line(h, HeartRate.Status.WAITING, 5_000L + hold + 1, dim))
      assertEquals(WatchCopy.HeartLine("♥ Reading…", true), line(h, HeartRate.Status.READING, 5_000L + hold + 1, dim))
      val again = h.reading(138.0, 20_000L)
      assertEquals(WatchCopy.HeartLine("♥ 138", false), line(again, HeartRate.Status.READING, 20_500L, dim))
      assertEquals(hold + 50L, again.wakeInMs(20_000L))
    }
  }

  /**
   * R-636 round 5 (code review, nit 2): the hold is timed on the watch's clock since start-up
   * (SystemClock.elapsedRealtime in MainActivity), never the wall clock. A network or manual time change moves the
   * wall clock (G5 round 6: a time-zone change does not, as this said before); round 4 timed the hold on it, so a jump
   * back kept an old number grey for up to the jump. The times here are start-up clock times; the wall clock going back an hour between them changes nothing.
   */
  @Test
  fun aWallClockJumpDoesNotChangeTheHold() {
    val hold = WatchCopy.HEART_HOLD_MS
    val h = HeartHold().reading(140.0, 5_000L)
    // 4 s later on the start-up clock (the wall clock went back an hour meanwhile): still the grey 140.
    assertEquals(WatchCopy.HeartLine("♥ 140", true), line(h, HeartRate.Status.WAITING, 9_000L, false))
    // 10 s after the reading: words, as with no jump.
    assertEquals(WatchCopy.HeartLine("♥ Reading…", true), line(h, HeartRate.Status.WAITING, 5_000L + hold + 1, false))
    assertEquals(hold + 50L - 4_000L, h.wakeInMs(9_000L))
  }

  /**
   * R-636 G5 round 6 (30 Nov 2026, fresh code review, important): after a good number the sensor can keep saying it
   * reads while it sends only 0 (a slipped strap). Round 5 kept the number, but in the live colour for 10 s: the
   * member read "♥ 140" as live while no pulse came. Now the number after a 0 is drawn grey (held), as in a search,
   * and turns to "Reading…" 10 s after the last good reading; a good reading makes it live again. With no number
   * before the 0s: "Reading…" too (C-80). A sensor that is off is unchanged.
   */
  @Test
  fun aNumberFollowedByZerosIsGreyNotLive() {
    val hold = WatchCopy.HEART_HOLD_MS
    val r = HeartRate.Status.READING
    val h = HeartHold().reading(140.0, 5_000L).reading(0.0, 6_000L)
    assertEquals(140.0, h.bpm)
    assertEquals(5_000L, h.atMs)
    for (dim in listOf(false, true)) {
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 140", true), line(h, WatchCopy.shownStatus(true, r, h), 6_500L, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), line(h, WatchCopy.shownStatus(true, r, h), 5_000L + hold + 1, dim))
      val back = h.reading(138.0, 7_000L)
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 138", false), line(back, WatchCopy.shownStatus(true, r, back), 7_500L, dim))
    }
    // No number before the 0s: "Reading…" too (C-80).
    assertEquals(HeartRate.Status.WAITING, WatchCopy.shownStatus(true, r, HeartHold().reading(0.0, 1_000L)))
    // A live number: as before.
    assertEquals(r, WatchCopy.shownStatus(true, r, HeartHold().reading(140.0, 1_000L)))
    // The sensor off: as before.
    assertEquals(HeartRate.Status.UNAVAILABLE, WatchCopy.shownStatus(false, r, h))
    assertEquals(HeartRate.Status.WAITING, WatchCopy.shownStatus(true, HeartRate.Status.WAITING, h))
  }

  /** C-80: the sensor reads, but no good number came yet: "Reading…", never a dash and never an empty place. */
  @Test
  fun noGoodNumberYetSaysReading() {
    for (dim in listOf(false, true)) {
      // Negative: a sensor that does not work stays a dash, and dimmed no line.
      val off = WatchCopy.heartLine(true, WatchCopy.shownStatus(true, HeartRate.Status.UNAVAILABLE), null, dim)
      assertEquals("dim=$dim", if (dim) null else WatchCopy.HeartLine("♥ —", true), off)
      for (h in listOf(HeartHold(), HeartHold().reading(0.0, 1_000L))) {
        val s = WatchCopy.shownStatus(true, HeartRate.Status.READING, h)
        assertEquals("dim=$dim $h", WatchCopy.HeartLine("♥ Reading…", true), line(h, s, 1_500L, dim))
      }
    }
  }

  /**
   * R-636 G5 round 7 (30 Nov 2026, the main chat's word pick; the owner lets Claude decide UX): the words while the
   * sensor looks for a pulse are "Reading…" (was "Finding…": the fresh reviewers could not tell what was being found),
   * bright and dim, and after a held number runs out. Off the body keeps "Check strap"; the number, the dash and the
   * no-line cases are unchanged.
   */
  @Test
  fun theSearchingWordsAreReading() {
    val hold = WatchCopy.HEART_HOLD_MS
    for (dim in listOf(false, true)) {
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, null, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.WAITING, 140.0, dim, hold + 1))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), WatchCopy.heartLine(true, HeartRate.Status.READING, 140.0, dim, hold + 1))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Check strap", true), WatchCopy.heartLine(true, HeartRate.Status.OFF_WRIST, 140.0, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 140", false), WatchCopy.heartLine(true, HeartRate.Status.READING, 140.0, dim, 1_000L))
    }
    assertEquals(WatchCopy.HeartLine("♥ —", true), WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, null, false))
    assertEquals(null, WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, null, true))
  }

  /**
   * R-636 G5 round 7 (30 Nov 2026, the main chat's pick; G5 round 6 wrote down that TalkBack read a held grey number
   * like a live one): a screen reader says "last reading 140 beats per minute" for a held number, so a member who
   * cannot see the grey hears that it is not live. A live number, the searching words, "Check strap" and the dash keep
   * what they say today (no words of their own: null).
   */
  @Test
  fun aHeldNumberIsSpokenAsTheLastReading() {
    val hold = WatchCopy.HEART_HOLD_MS
    for (dim in listOf(false, true)) {
      val held = WatchCopy.heartLine(true, HeartRate.Status.WAITING, 140.0, dim, 3_000L)!!
      assertEquals("dim=$dim", "last reading 140 beats per minute", WatchCopy.heartSpoken(held))
      val live = WatchCopy.heartLine(true, HeartRate.Status.READING, 140.0, dim, 1_000L)!!
      assertEquals("dim=$dim", null, WatchCopy.heartSpoken(live))
      assertEquals("dim=$dim", null, WatchCopy.heartSpoken(WatchCopy.heartLine(true, HeartRate.Status.WAITING, 140.0, dim, hold + 1)!!))
      assertEquals("dim=$dim", null, WatchCopy.heartSpoken(WatchCopy.heartLine(true, HeartRate.Status.OFF_WRIST, null, dim)!!))
    }
    assertEquals(null, WatchCopy.heartSpoken(WatchCopy.heartLine(true, HeartRate.Status.UNAVAILABLE, null, false)!!))
    // A number after a 0 with the sensor still saying it reads is held too (G5 round 6): the same words.
    val zero = HeartHold().reading(128.0, 5_000L).reading(0.0, 6_000L)
    val shown = WatchCopy.heartLine(true, WatchCopy.shownStatus(true, HeartRate.Status.READING, zero), zero.bpm, false, zero.ageMs(6_500L))!!
    assertEquals("last reading 128 beats per minute", WatchCopy.heartSpoken(shown))
  }

  // ---------------------------------------------------------------- UAT 1 Nov 2026

  @Test
  fun statusLineSaysWhatToDoWhenThePhoneNamesNoSet() {
    assertEquals(WatchCopy.ALL_SETS_DONE, WatchCopy.statusLine("All sets done · Finish"))
    assertEquals(WatchCopy.ALL_SETS_DONE, WatchCopy.statusLine("Paused · All sets done · Finish"))
    assertEquals(WatchCopy.ADD_AN_EXERCISE, WatchCopy.statusLine("Add an exercise to start"))
    // An older phone app (no set lines): its own set line, as before R-207.
    assertEquals("Set 3 of 5 · 62.5 kg × 8", WatchCopy.statusLine("Set 3 of 5 · 62.5 kg × 8"))
    assertNull(WatchCopy.statusLine(""))
    assertNull(WatchCopy.statusLine("  "))
  }

  @Test
  fun statusShowsOnlyWithoutASetLine() {
    assertNull(WatchCopy.status(open.copy(text = "Set 3 of 5 · 62.5 kg × 8")))
    val done = WatchState.Snapshot(null, true, "Push 1", text = "All sets done · Finish")
    assertEquals(WatchCopy.ALL_SETS_DONE, WatchCopy.status(done))
  }

  /** R-1274, V16: the answers come one by one, as MainActivity.checkPhone counts them. */
  @Test
  fun oneEmptyAnswerIsNotEnough() {
    var there = true
    var empty = 0
    fun answer(phone: Boolean): Boolean {
      empty = PhoneApp.emptyInARow(empty, phone)
      there = PhoneApp.connected(there, empty)
      return there
    }
    assertTrue("one empty answer", answer(false))
    assertFalse("two in a row", answer(false))
    assertFalse("a third one", answer(false))
    assertTrue("one answer with a phone is enough", answer(true))
    assertTrue("the count starts over", answer(false))
    assertTrue(answer(true))
    assertTrue("two empty answers that are not in a row", answer(false))
    assertFalse("not there, and one empty answer: still not there", PhoneApp.connected(before = false, empty = 1))
    assertTrue("not there, and a phone answers", PhoneApp.connected(before = false, empty = 0))
  }

  @Test
  fun bannedMemberWordsNeverShow() {
    val words = listOf(
      WatchCopy.START_A_WORKOUT, WatchCopy.NOTHING_OPEN_HINT, WatchCopy.PHONE_NOT_CONNECTED, WatchCopy.KEEP_PHONE_NEAR,
      WatchCopy.REASON_HEART_RATE, WatchCopy.REASON_ALERTS, WatchCopy.TITLE_ALARMS, WatchCopy.REASON_ALARMS, WatchCopy.ALL_SETS_DONE, WatchCopy.ADD_AN_EXERCISE,
      WatchCopy.GET_PHONE_APP, WatchCopy.GET_PHONE_APP_REASON, WatchCopy.OPEN_ON_PHONE, WatchCopy.GET_PHONE_APP_SENT,
      WatchCopy.GET_PHONE_APP_FAILED, WatchCopy.WORKOUT_SAVED, WatchCopy.WORKOUT_SAVED_REASON,
      WatchCopy.TITLE_STEPS, WatchCopy.REASON_STEPS, WatchCopy.END_REST, WatchCopy.END_REST_SPOKEN,
    ) + WatchAsks.Offer.values().map { WatchCopy.offer(it) }
    val banned = Regex("(^|[^A-Za-z])(volume|pr|prs|session)([^A-Za-z]|$)", RegexOption.IGNORE_CASE)
    for (w in words) assertFalse(w, banned.containsMatchIn(w))
  }

  @Test
  fun aWorkoutThePhoneWentSilentOnIsNotShownForever() {
    val now = 10L * 60 * 60 * 1000
    assertTrue(WorkoutLive.openOnScreen(true, now - 60_000L, now))
    assertFalse(WorkoutLive.openOnScreen(true, now - WorkoutLive.CAP_MS, now))
    assertFalse(WorkoutLive.openOnScreen(false, now, now))
    // Saved by a watch app older than 0.63.0 (no time kept): still open, as before.
    assertTrue(WorkoutLive.openOnScreen(true, 0L, now))
  }

  @Test
  fun everyWordIsTheHandOffsCopy() {
    assertEquals("Rest over", WatchCopy.REST_IS_OVER)
    assertEquals("Start a workout on your phone", WatchCopy.START_A_WORKOUT)
    assertEquals("Phone not connected", WatchCopy.PHONE_NOT_CONNECTED)
    assertEquals("Keep your phone near you with Bluetooth on.", WatchCopy.KEEP_PHONE_NEAR)
    assertEquals("Open MettleUp on your phone. Your rest timer shows up here.", WatchCopy.NOTHING_OPEN_HINT)
    assertEquals("Alerts on time", WatchCopy.TITLE_ALARMS)
    assertEquals("Turn on Alarms & reminders so the buzz is not late.", WatchCopy.REASON_ALARMS)
    assertEquals("Open settings", WatchCopy.OPEN_SETTINGS)
    assertEquals("Allow", WatchCopy.ALLOW)
    assertEquals("Not now", WatchCopy.NOT_NOW)
    assertEquals("Heart rate", WatchCopy.TITLE_HEART_RATE)
    assertEquals("Rest alerts", WatchCopy.TITLE_ALERTS)
    assertEquals("Shows how hard your heart works while you rest.", WatchCopy.REASON_HEART_RATE)
    assertEquals("Your watch buzzes when rest is over.", WatchCopy.REASON_ALERTS)
    assertEquals("Get MettleUp on your phone", WatchCopy.GET_PHONE_APP)
    assertEquals("Your watch needs the MettleUp app on your phone.", WatchCopy.GET_PHONE_APP_REASON)
    assertEquals("Open on phone", WatchCopy.OPEN_ON_PHONE)
    assertEquals("Look at your phone to install MettleUp.", WatchCopy.GET_PHONE_APP_SENT)
    assertEquals("Your phone did not answer. Try again.", WatchCopy.GET_PHONE_APP_FAILED)
    assertEquals("Workout saved", WatchCopy.WORKOUT_SAVED)
    assertEquals("Well done. See the details on your phone.", WatchCopy.WORKOUT_SAVED_REASON)
    // F378: the question about steps and the line that ends the rest.
    assertEquals("Steps", WatchCopy.TITLE_STEPS)
    assertEquals("See your daily steps while you rest.", WatchCopy.REASON_STEPS)
    // The rest after the final set says the same two parts as the screen without a rest.
    assertEquals(WatchCopy.ALL_SETS_DONE, "${WatchCopy.ALL_SETS_DONE_SHORT}. ${WatchCopy.TAP_FINISH}.")
    assertEquals("End rest", WatchCopy.END_REST)
    assertEquals("End the rest and open the next set", WatchCopy.END_REST_SPOKEN)
    // The app-is-there hint is kept as it was.
    assertEquals("Open MettleUp on your phone. Your rest timer shows up here.", WatchCopy.NOTHING_OPEN_HINT)
  }
}
