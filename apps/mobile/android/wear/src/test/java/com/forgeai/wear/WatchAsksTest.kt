package com.forgeai.wear

import android.content.Context
import android.content.SharedPreferences
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataMap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/** R-1171 (openspec watch-questions-wait), T3 and T4: the number on a question, the wait after the link, the answer. */
@RunWith(AndroidJUnit4::class)
class WatchAsksTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()

  /** Read again each time, as a new start of the app does. */
  private fun prefs(): SharedPreferences = ctx.getSharedPreferences("forgeai_watch_ui", Context.MODE_PRIVATE)

  @Before
  fun setUp() {
    prefs().edit().clear().commit()
  }

  // ---- T3: the number

  @Test
  fun threeQuestionsCountToThree() {
    assertEquals("1 of 3", WatchAsks.stepNow(prefs(), 3))
    WatchAsks.answered(prefs(), "askedHr")
    assertTrue("the answer is saved", prefs().getBoolean("askedHr", false))
    assertEquals("2 of 3", WatchAsks.stepNow(prefs(), 2))
    WatchAsks.answered(prefs(), "askedHr")
    assertEquals("the same answer again counts one time", "2 of 3", WatchAsks.stepNow(prefs(), 2))
    WatchAsks.answered(prefs(), "askedNotif")
    assertEquals("3 of 3", WatchAsks.stepNow(prefs(), 1))
    WatchAsks.answered(prefs(), "askedExact")
    assertNull(WatchAsks.stepNow(prefs(), 0))
    assertFalse("the round is over", prefs().contains(WatchAsks.KEY_DONE))
    assertNull("one question months later has no number", WatchAsks.stepNow(prefs(), 1))
  }

  @Test
  fun twoQuestionsCountToTwoAndOneHasNoNumber() {
    assertEquals("1 of 2", WatchAsks.stepNow(prefs(), 2))
    WatchAsks.answered(prefs(), "askedHr")
    assertEquals("2 of 2", WatchAsks.stepNow(prefs(), 1))
    assertNull(WatchAsks.step(done = 0, left = 1))
  }

  @Test
  fun allowedInTheWatchsSettingsCountsOneLess() {
    assertEquals("1 of 3", WatchAsks.stepNow(prefs(), 3))
    // He allowed one there, with no page of ours: it is only gone.
    assertEquals("1 of 2", WatchAsks.stepNow(prefs(), 2))
  }

  @Test
  fun notNowOnAlertsIsOneAnswerForTwoKeys() {
    WatchAsks.answered(prefs(), "askedNotif", "askedExact")
    assertTrue(prefs().getBoolean("askedNotif", false) && prefs().getBoolean("askedExact", false))
    assertEquals(1, prefs().getInt(WatchAsks.KEY_DONE, 0))
    // Only the second key is new: still an answer.
    prefs().edit().clear().putBoolean("askedNotif", true).commit()
    WatchAsks.answered(prefs(), "askedNotif", "askedExact")
    assertEquals(1, prefs().getInt(WatchAsks.KEY_DONE, 0))
  }

  // ---- T4: the wait after the phone's link, and what counts as an answer

  @Test
  fun aQuestionWaitsFifteenSecondsAfterTheLink() {
    assertEquals("no link", 0L, WatchAsks.wait(null))
    assertEquals(15_000L, WatchAsks.wait(0L))
    assertEquals(11_000L, WatchAsks.wait(4_000L))
    assertEquals("an old link", 0L, WatchAsks.wait(3_600_000L))
  }

  /** R-1175 (openspec watch-kept-sets), T5. */
  @Test
  fun aSecondOpeningWaitsThreeSeconds() {
    assertEquals("no link", 3_000L, WatchAsks.wait(null, again = true))
    assertEquals("the link counts longer", 11_000L, WatchAsks.wait(4_000L, again = true))
    assertEquals("an old link", 3_000L, WatchAsks.wait(3_600_000L, again = true))
    assertEquals("the first opening asks at once", 0L, WatchAsks.wait(null, again = false))
    assertEquals("the first opening after the link", 11_000L, WatchAsks.wait(4_000L, again = false))
  }

  /**
   * R-1175 (openspec watch-kept-sets), Q1: how long the question waits at each kind of start, as onStart and the screen
   * ask it. Red when a way back from the watch's settings or its Allow box counts as a second opening, or when a normal
   * second opening does not.
   */
  @Test
  fun backFromTheSettingsTheNextQuestionComesAtOnce() {
    fun waits(opened: Boolean, boxOpen: Boolean): Long =
      WatchAsks.wait(null, WatchAsks.reopened(opened, boxOpen, WatchAsks.sentKey(prefs())))
    assertEquals("the first opening", 0L, waits(opened = false, boxOpen = false))
    assertEquals("a normal second opening", 3_000L, waits(opened = true, boxOpen = false))
    assertEquals("back from the watch's own Allow box", 0L, waits(opened = true, boxOpen = true))
    WatchAsks.sent(prefs(), WatchAsks.KEY_ASKED_NOTIF)
    assertEquals("back from the watch's settings", 0L, waits(opened = true, boxOpen = false))
    assertTrue("that question is answered", WatchAsks.settle(prefs()))
    assertEquals("the opening after that one", 3_000L, waits(opened = true, boxOpen = false))
  }

  @Test
  fun aBoxThatWasClosedForHimIsNoAnswer() {
    assertFalse("closed, not allowed", WatchAsks.isAnswer(emptyMap(), allowed = false))
    assertTrue("allowed already", WatchAsks.isAnswer(emptyMap(), allowed = true))
    assertTrue("refused", WatchAsks.isAnswer(mapOf("p" to false), allowed = false))
    assertTrue("allowed", WatchAsks.isAnswer(mapOf("p" to true), allowed = true))
  }

  // ---- T13: "Open settings", and the alerts question that is left

  @Test
  fun backFromTheWatchsSettingsIsOneAnswer() {
    WatchAsks.sent(prefs(), "askedExact")
    assertEquals("askedExact", WatchAsks.sentKey(prefs()))
    assertFalse("nothing is saved while he is there", prefs().getBoolean("askedExact", false))
    assertTrue(WatchAsks.settle(prefs()))
    assertTrue("the answer is saved", prefs().getBoolean("askedExact", false))
    assertEquals(1, prefs().getInt(WatchAsks.KEY_DONE, 0))
    assertNull(WatchAsks.sentKey(prefs()))
    assertFalse("a second time there is nothing to settle", WatchAsks.settle(prefs()))
    assertEquals("one answer", 1, prefs().getInt(WatchAsks.KEY_DONE, 0))
  }

  @Test
  fun aWorkoutWhileHeIsInTheSettingsIsNoAnswer() {
    WatchAsks.sent(prefs(), "askedExact")
    WatchAsks.dropSent(prefs())
    assertFalse(WatchAsks.settle(prefs()))
    assertFalse("the question comes back", prefs().getBoolean("askedExact", false))
    assertFalse(prefs().contains(WatchAsks.KEY_DONE))
  }

  /** K-ask-settings, 24 Dec 2026: the workout is saved, and the screen still draws the state from before it. */
  @Test
  fun theSavedWorkoutCountsBeforeTheScreenDrawsIt() {
    WatchAsks.sent(prefs(), "askedExact")
    assertTrue("no workout: he is back from the settings", WatchAsks.stillCalm(ctx))
    assertEquals("and it is still to settle", "askedExact", WatchAsks.sentKey(prefs()))

    // The main thread does not run here, so [WatchState.snapshot] is the old one, as in the first drawing.
    val drawn = WatchState.snapshot
    WatchSync.workout(ctx, workoutItem(locked = false), 1L)
    assertSame("the screen still draws the old state", drawn, WatchState.snapshot)
    assertFalse("a workout is open", WatchAsks.stillCalm(ctx))
    assertNull("what he did in the settings is no answer", WatchAsks.sentKey(prefs()))
    assertFalse("the question comes back", prefs().getBoolean("askedExact", false))
  }

  @Test
  fun aLockedWorkoutIsNoCalmMomentEither() {
    WatchSync.workout(ctx, workoutItem(locked = true), 1L)
    assertFalse(WatchAsks.stillCalm(ctx))
  }

  private fun workoutItem(locked: Boolean) = DataMap().apply {
    putBoolean("active", true)
    putString("title", "Bench Press")
    putString("set", "Set 2 of 4")
    if (locked) putBoolean("locked", true)
  }

  /** The tests run on Android 14 (robolectric.properties). */
  @Test
  fun theAlertsQuestionIsLeftUntilItsAnswer() {
    assertTrue("a new install", WatchAsks.alertsLeft(ctx))
    WatchAsks.answered(prefs(), "askedHr")
    assertTrue("another answer changes nothing", WatchAsks.alertsLeft(ctx))
    WatchAsks.answered(prefs(), "askedNotif")
    assertFalse("answered", WatchAsks.alertsLeft(ctx))
    prefs().edit().clear().putBoolean("asked", true).commit()
    assertFalse("the old app asked it", WatchAsks.alertsLeft(ctx))
  }
}
