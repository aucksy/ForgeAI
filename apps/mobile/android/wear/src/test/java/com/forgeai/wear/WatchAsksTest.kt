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

  // ---- R-1274: the button on the calm page (T1, T14)

  private val alerts = WatchAsks.Offer.ALERTS
  private val heartRate = WatchAsks.Offer.HEART_RATE
  private val alarms = WatchAsks.Offer.ALARMS
  private val steps = WatchAsks.Offer.STEPS

  @Test
  fun theOfferIsTheBiggestLossFirst() {
    val all = setOf(steps, alarms, heartRate, alerts)
    val none = emptySet<WatchAsks.Offer>()
    assertEquals(alerts, WatchAsks.offer(all, none))
    assertEquals(heartRate, WatchAsks.offer(all, setOf(alerts)))
    assertEquals(alarms, WatchAsks.offer(all, setOf(alerts, heartRate)))
    assertEquals(steps, WatchAsks.offer(all, setOf(alerts, heartRate, alarms)))
    assertNull("all put off", WatchAsks.offer(all, all))
    assertNull("nothing is off", WatchAsks.offer(none, none))
    assertEquals("only what is off", steps, WatchAsks.offer(setOf(steps), none))
  }

  @Test
  fun notNowToAlertsPutsTheAlarmsOffToo() {
    assertEquals(setOf(alerts, alarms), WatchAsks.putOff(emptySet(), alerts))
    assertEquals(setOf(heartRate), WatchAsks.putOff(emptySet(), heartRate))
    assertEquals("what was put off before stays", setOf(steps, heartRate), WatchAsks.putOff(setOf(steps), heartRate))
  }

  @Test
  fun aNoFasterThanAFingerHadNoBox() {
    assertTrue(WatchAsks.noBox(0L))
    assertTrue(WatchAsks.noBox(999L))
    assertFalse(WatchAsks.noBox(1_000L))
    assertFalse(WatchAsks.noBox(-1L))
  }

  @Test
  fun theButtonWaitsForTheQuestions() {
    fun ready(what: WatchAsks.Offer?, waited: Boolean = true, done: Boolean = false, can: Boolean? = null, stepsWaited: Boolean = false) =
      WatchAsks.offerReady(waited = waited, what = what, stepsDone = done, stepsCan = can, stepsWaited = stepsWaited)
    assertFalse("the first questions still wait", ready(alerts, waited = false, done = true, can = true, stepsWaited = true))
    assertFalse("nothing to offer", ready(null, done = true, can = true, stepsWaited = true))
    assertTrue("the steps question is done", ready(alerts, done = true))
    assertFalse("the steps question still comes", ready(alerts, can = true, stepsWaited = true))
    assertFalse("no word about steps yet", ready(alerts))
    assertTrue("no word about steps after 3 seconds", ready(alerts, stepsWaited = true))
    assertTrue("this watch cannot count", ready(alerts, can = false))
    assertTrue("steps on a watch that can count", ready(steps, done = true, can = true))
    assertFalse("steps with no word yet", ready(steps, done = true, stepsWaited = true))
    assertFalse("steps on a watch that cannot count", ready(steps, done = true, can = false, stepsWaited = true))
  }

  @Test
  fun theButtonSaysWhatItTurnsOn() {
    assertEquals("Turn on rest alerts", WatchCopy.offer(alerts))
    assertEquals("Turn on heart rate", WatchCopy.offer(heartRate))
    assertEquals("Get alerts on time", WatchCopy.offer(alarms))
    assertEquals("Turn on steps", WatchCopy.offer(steps))
    // scripts/ci/watch_feel.sh knows the third question by this beginning.
    for (what in WatchAsks.Offer.values()) assertFalse("$what", WatchCopy.offer(what).startsWith("Turn on Alarms"))
  }

  @Test
  fun aButtonThatRests() {
    val day = 24L * 60 * 60 * 1000
    val putOffAt = 1_761_650_000_000L
    assertTrue("at once", WatchAsks.rests(putOffAt, putOffAt))
    assertTrue("after 29 days", WatchAsks.rests(putOffAt, putOffAt + 29 * day))
    assertFalse("at exactly 30 days", WatchAsks.rests(putOffAt, putOffAt + 30 * day))
    assertFalse("after 31 days", WatchAsks.rests(putOffAt, putOffAt + 31 * day))
    assertFalse("never put off", WatchAsks.rests(0L, putOffAt))
    assertFalse("never put off, on a clock at its start", WatchAsks.rests(0L, 1_000L))
    assertFalse("the clock went back", WatchAsks.rests(putOffAt, putOffAt - 1L))
    assertNull(WatchAsks.restKey(alerts))
    assertNull(WatchAsks.restKey(alarms))
    assertEquals("offerRestHr", WatchAsks.restKey(heartRate))
    assertEquals("offerRestSteps", WatchAsks.restKey(steps))
  }

  /** V17 with what the watch saves: each look reads the date again, as a new start of MettleUp does. */
  @Test
  fun theDateOfNotNowIsSavedReadAndForgotten() {
    val day = 24L * 60 * 60 * 1000
    val at = 1_761_650_000_000L
    for (what in listOf(heartRate, steps)) {
      val other = if (what == steps) heartRate else steps
      assertFalse("$what: never put off", WatchAsks.offerRests(prefs(), what, at))
      WatchAsks.startRest(prefs(), what, at)
      assertTrue("$what: a new start a day later", WatchAsks.offerRests(prefs(), what, at + day))
      assertFalse("$other has its own date", WatchAsks.offerRests(prefs(), other, at + day))
      assertFalse("$what: 31 days later", WatchAsks.offerRests(prefs(), what, at + 31 * day))
      // It was on in between: off again, it is offered at once.
      WatchAsks.forgetRest(prefs(), what)
      assertFalse("$what: on, and off again", WatchAsks.offerRests(prefs(), what, at + day))
    }
    for (what in listOf(alerts, alarms)) {
      WatchAsks.startRest(prefs(), what, at)
      assertFalse("$what never rests", WatchAsks.offerRests(prefs(), what, at))
    }
    assertTrue("nothing is left", prefs().all.isEmpty())
  }

  /** R-1412 (F655): what the rest screen offers. Red when it offers an answered thing, or one that this watch cannot give. */
  @Test
  fun theRestOffersOneThingThatWasNeverAnswered() {
    fun offer(heartLeft: Boolean, stepsLeft: Boolean, sensor: Boolean = true, can: Boolean? = true) =
      WatchAsks.restOffer(heartLeft = heartLeft, heartSensor = sensor, stepsLeft = stepsLeft, stepsCan = can)
    assertEquals("his watch: heart rate is on, steps never answered", steps, offer(heartLeft = false, stepsLeft = true))
    assertEquals("a new watch: heart rate first", heartRate, offer(heartLeft = true, stepsLeft = true))
    assertEquals("steps are answered", heartRate, offer(heartLeft = true, stepsLeft = false))
    assertNull("both are answered", offer(heartLeft = false, stepsLeft = false))
    assertEquals("a watch with no heart sensor", steps, offer(heartLeft = true, stepsLeft = true, sensor = false))
    assertNull("this watch cannot count steps", offer(heartLeft = false, stepsLeft = true, can = false))
    assertNull("no word yet whether it can", offer(heartLeft = false, stepsLeft = true, can = null))
    assertEquals("heart rate does not wait for that word", heartRate, offer(heartLeft = true, stepsLeft = true, can = null))
  }

  /** V2 and V3: the answer of the watch's own box, and the page after it. The tests run on Android 14. */
  @Test
  fun whenAndroidShowsNoBoxAnyMoreThePageLeadsToTheSettings() {
    for ((what, key) in listOf(alerts to "notifBlocked", heartRate to "hrBlocked", steps to "stepsBlocked")) {
      assertEquals(key, WatchAsks.blockedKey(what))
      assertFalse("$what: Android still asks", WatchAsks.needsSettings(prefs(), what))
      assertTrue("$what: a no in the box", WatchAsks.boxSaidNo(prefs(), what, on = false, ms = 3_000L))
      assertTrue("$what: a fast no, and Android still asks", WatchAsks.boxSaidNo(prefs(), what, on = false, ms = 100L))
      assertFalse("$what: a yes", WatchAsks.boxSaidNo(prefs(), what, on = true, ms = 3_000L))
      prefs().edit().putBoolean(key, true).commit()
      assertTrue("$what: Android asks no more", WatchAsks.needsSettings(prefs(), what))
      assertFalse("$what: no box was there, so nobody said no", WatchAsks.boxSaidNo(prefs(), what, on = false, ms = 100L))
      assertTrue("$what: the second no, in the box", WatchAsks.boxSaidNo(prefs(), what, on = false, ms = 3_000L))
    }
    assertTrue("the alarms have only a switch in the settings", WatchAsks.needsSettings(prefs(), alarms))
    prefs().edit().clear().commit()
    assertTrue("alerts before Android 13", WatchAsks.needsSettings(prefs(), alerts, sdk = 32))
    assertFalse("heart rate has a box there", WatchAsks.needsSettings(prefs(), heartRate, sdk = 32))
  }
}
