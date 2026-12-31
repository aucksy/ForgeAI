package com.forgeai.wear

import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataMap
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

/**
 * R-1160 (openspec watch-and-phone-agree): a Done on the watch, the effort question, and what the phone does in those
 * seconds. The real [SetSender], [WatchSync] and [WatchState] run; the phone is [FakePhone] and the test moves the clock.
 * D1 to D13 are the scenarios of the change's specs/watch-workout/spec.md.
 */
@RunWith(AndroidJUnit4::class)
class SetSenderTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()

  /** The Done time. Ten seconds ago: [WatchState] reads the real clock, so no step of a test lies in its future. */
  private val t0 = System.currentTimeMillis() - 10_000L
  private var clock = t0
  private var ui = LogUi()
  private var phone = FakePhone(ctx)

  /** false: no phone takes the message. */
  private var reachable = true

  /** true: the message goes out, and the phone names no other set after it; the rows are in [lost]. */
  private var silent = false
  private val lost = mutableListOf<String>()

  /** true: the answer to a message waits in [answers]. */
  private var holdAnswer = false
  private val answers = mutableListOf<(Boolean) -> Unit>()

  /** Every rest the watch started itself: its seconds and its start. */
  private val rests = mutableListOf<Pair<Int, Long>>()
  private val whyNot = mutableListOf<String>()
  private val awakes = mutableListOf<Boolean>()

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  private fun newSender(): SetSender = SetSender(
    snapshot = { snap() },
    ui = { ui },
    setUi = { ui = it },
    now = { clock },
    startRest = { sec, at -> rests.add(sec to at) },
    transmit = { row, onSent ->
      if (silent) lost.add(row) else if (reachable) phone.receive(row)
      if (holdAnswer) answers.add(onSent) else onSent(silent || reachable)
    },
    // As MainActivity.notSaved.
    notSaved = { why, keepKey ->
      whyNot.add(why)
      LogBus.waiting = false
      ui = LogFlow.notSaved(ui, clock, keepKey)
    },
    awake = { on -> awakes.add(on) },
    keep = { HeldStore.save(ctx, it) },
    drop = { HeldStore.drop(ctx, it) },
  )

  private val sender = newSender()

  private fun bench(n: Int, w: Double, r: Int, ticked: Boolean = false) =
    FakePhone.PhoneSet("bench-$n", "Bench Press", "Set $n of 4", w, r, ticked = ticked)

  /** Set 1 is done; set 2 (60 kg × 8) is the next one, then set 3 (62.5 kg × 6). */
  private fun benchSets() = listOf(bench(1, 60.0, 8, ticked = true), bench(2, 60.0, 8), bench(3, 62.5, 6), bench(4, 62.5, 6))

  private fun squat() = FakePhone.PhoneSet("squat-1", "Squat", "Set 1 of 3", 100.0, 5)

  private fun keyOf(row: String): String = JSONObject(row).getString("setKey")

  private fun logOf(row: String): JSONObject = JSONObject(row).getJSONObject("log")

  private fun after(ms: Long) {
    clock = t0 + ms
  }

  /** The phone names set 2, and he taps Done on it at 0 s: the effort question is open. */
  private fun askedOnSetTwo() {
    phone.sets = benchSets()
    phone.name()
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
  }

  /** One message went, for [key] with these numbers, that effort (null = none) and the Done time. */
  private fun assertSentOnce(key: String, w: Double, r: Int, rpe: Double?) {
    assertEquals("one message", 1, phone.sent.size)
    assertEquals(key, keyOf(phone.sent[0]))
    val log = logOf(phone.sent[0])
    assertEquals(w, log.getDouble("w"), 1e-9)
    assertEquals(r, log.getInt("r"))
    if (rpe == null) assertFalse("no effort", log.has("rpe")) else assertEquals(rpe, log.getDouble("rpe"), 1e-9)
    assertEquals("the Done time", t0, log.getLong("at"))
  }

  @Before
  fun setUp() = startOver()

  /** Nothing saved, nothing on screen. The screen's copy lives in an object, so what a test left there goes too. */
  private fun startOver() {
    ctx.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE).edit().clear().commit()
    HeldStore.drop(ctx)
    WatchState.load(ctx)
    snap()
    LogBus.waiting = false
    clock = t0
    ui = LogUi()
    phone = FakePhone(ctx)
    reachable = true
    silent = false
    lost.clear()
    holdAnswer = false
    answers.clear()
    rests.clear()
    whyNot.clear()
    awakes.clear()
  }

  /** D1 */
  @Test
  fun aNormalSetWithAnEffortAnswer() {
    askedOnSetTwo()
    assertTrue("nothing goes before the answer", phone.sent.isEmpty())
    after(2_000L)
    sender.send(8.0)
    assertSentOnce("bench-2", 60.0, 8, 8.0)
    val saved = phone.set("bench-2")
    assertTrue(saved.ticked)
    assertEquals(8.0, saved.effort!!, 1e-9)
    assertFalse("set 3 stays open", phone.set("bench-3").ticked)
    assertEquals("the rest runs from Done", listOf(60 to t0), rests)
    // The phone names set 3 now: the screen's own check turns this into "Saved".
    assertTrue(LogMath.confirmed(ui.sentKey, snap().row, true))
  }

  /** D2: before R-1160 the watch sent set 3 here, as done, with 62.5 kg × 6 (commit 1's oldCodeSendsTheNextSet). */
  @Test
  fun theSetTickedOnThePhoneDuringTheQuestionIsTheOneThatIsSent() {
    askedOnSetTwo()
    after(2_000L)
    phone.tick("bench-2")
    phone.rest(startedAt = clock, endsAt = clock + 60_000L)
    after(4_000L)
    sender.send(8.0)
    assertSentOnce("bench-2", 60.0, 8, 8.0)
    assertFalse("set 3 stays open", phone.set("bench-3").ticked)
    assertTrue("the phone's rest is kept, no second one", rests.isEmpty())
    assertNotEquals(LogPhase.NOT_SAVED, ui.phase)
    assertTrue(whyNot.isEmpty())
    assertFalse("nothing waits for the phone", LogBus.waiting)
  }

  /** D3 */
  @Test
  fun theEffortAnswerIsIgnoredByAPhoneThatTickedTheSet() {
    askedOnSetTwo()
    after(2_000L)
    phone.tick("bench-2")
    after(3_000L)
    sender.send(9.0)
    assertEquals(phone.sent, phone.ignored)
    assertEquals(1, phone.ignored.size)
    assertNull("the phone stores no effort", phone.set("bench-2").effort)
  }

  /** D4 */
  @Test
  fun theLastSetTickedOnThePhone() {
    phone.sets = listOf(bench(4, 62.5, 6), squat())
    phone.name()
    sender.doneTapped()
    after(2_000L)
    phone.tick("bench-4")
    assertEquals("Squat", snap().title)
    after(4_000L)
    sender.send(8.0)
    assertSentOnce("bench-4", 62.5, 6, 8.0)
    assertFalse("no Squat set is sent or ticked", phone.set("squat-1").ticked)
    // What he sees then: the boxes of Squat (R-873).
    assertEquals(LogScreen.NEXT_SET, screenNow())
    assertEquals("Squat", WatchCopy.card(snap()).exercise)
  }

  /** What the watch shows now, with the phone near and nothing to ask. */
  private fun screenNow(): LogScreen? {
    val s = snap()
    val kind = ScreenSelector.select(s, askHeartRate = false, askAlerts = false, phoneConnected = true)
    return LogFlow.screen(kind, s, ui, clock)
  }

  /** The final set of Bench Press goes from the watch and is saved; Incline Press with 3 sets of [kg] comes next. */
  private fun benchDoneThenIncline(kg: Double?) {
    startOver()
    val incline = (1..3).map { FakePhone.PhoneSet("incline-$it", "Incline Press", "Set $it of 3", kg, 8) }
    phone.sets = listOf(bench(4, 62.5, 6)) + incline
    phone.name()
    sender.doneTapped()
    sender.send(8.0)
    assertEquals("the phone took it", listOf("bench-4"), phone.sent.map { keyOf(it) })
    ui = LogFlow.confirmed(ui, clock)
  }

  /**
   * R-873 (F309, F585; the owner thought that a raised suggested weight is the cause), W1 and W2: the set after the final
   * set of an exercise opens at its weight and reps, with a higher, an equal, a lower and an empty weight.
   */
  @Test
  fun theNextExerciseOpensAtItsWeightAndReps() {
    val weights = listOf("higher" to 65.0, "equal" to 62.5, "lower" to 60.0, "empty" to null)
    val shown = weights.map { (what, kg) ->
      benchDoneThenIncline(kg)
      "$what: ${screenNow()}"
    }
    assertEquals(weights.map { (what, _) -> "$what: ${LogScreen.NEXT_SET}" }, shown)
  }

  /** R-873, W3: the sets of the next exercise are ticked on the phone: after each one the watch shows the next boxes. */
  @Test
  fun setsTickedOnThePhoneLeadToTheNextBoxes() {
    benchDoneThenIncline(65.0)
    val shown = mutableListOf(screenNow())
    phone.tick("incline-1")
    shown.add(screenNow())
    phone.tick("incline-2")
    shown.add(screenNow())
    assertEquals(List(3) { LogScreen.NEXT_SET }, shown)
  }

  /** R-873, W2: a raised weight stands in the box, he turns it back, and Done sends his number. */
  @Test
  fun aRaisedWeightCanBeTurnedBack() {
    phone.sets = listOf(FakePhone.PhoneSet("incline-1", "Incline Press", "Set 1 of 3", 25.0, 8))
    phone.name()
    assertBoxes("incline-1", 25.0, 8)
    dial(22.5, 8)
    assertBoxes("incline-1", 22.5, 8)
    sender.doneTapped()
    sender.send(null)
    assertSentOnce("incline-1", 22.5, 8, null)
  }

  /** R-873, W4: he ends the rest with a tap on its bottom line: the boxes of the next exercise come at once. */
  @Test
  fun aRestEndedByATapLeadsToTheBoxes() {
    benchDoneThenIncline(65.0)
    val real = System.currentTimeMillis()
    phone.rest(startedAt = real - 5_000L, endsAt = real + 60_000L)
    assertEquals(LogScreen.REST, screenNow())
    WatchState.skipRest(ctx)
    assertEquals(LogScreen.NEXT_SET, screenNow())
    assertEquals("Incline Press", snap().title)
  }

  /** The final set of an exercise and the first one of the next, with no effort question and no rest. */
  private fun twoExercisesWithNoRest() = listOf(
    FakePhone.PhoneSet("bench-4", "Bench Press", "Set 4 of 4", 62.5, 6, rpe = false, rest = 0),
    FakePhone.PhoneSet("incline-1", "Incline Press", "Set 1 of 3", 25.0, 8, rpe = false, rest = 0),
  )

  /** R-873, W5: a second tap on Done never logs the next set: not on the way, and not in the first second after "Saved". */
  @Test
  fun aSecondTapOnDoneNeverLogsTheNextSet() {
    phone.sets = twoExercisesWithNoRest()
    phone.name()
    silent = true
    sender.doneTapped()
    after(300L)
    sender.doneTapped()
    assertEquals("one message on the way", listOf("bench-4"), lost.map { keyOf(it) })
    // The phone takes it and names the next exercise; its Done stands where his finger is.
    silent = false
    after(600L)
    phone.receive(lost.single())
    phoneSpoke()
    assertEquals("saved", clock, ui.savedAt)
    assertEquals(LogScreen.NEXT_SET, screenNow())
    after(600L + LogMath.DONE_WAKE_MS - 1L)
    sender.doneTapped()
    assertEquals("a late tap sends nothing", listOf("bench-4"), phone.sent.map { keyOf(it) })
    after(600L + LogMath.DONE_WAKE_MS)
    sender.doneTapped()
    assertEquals("Done works again", listOf("bench-4", "incline-1"), phone.sent.map { keyOf(it) })
  }

  /** R-873, W5: Skip on the effort question lies over Done: with the set ticked on the phone, a second tap there does nothing. */
  @Test
  fun aSecondTapOnSkipNeverLogsTheNextSet() {
    askedOnSetTwo()
    phone.tick("bench-2")
    after(2_000L)
    sender.send(null)
    assertEquals("it counts as saved at once", clock, ui.savedAt)
    after(2_300L)
    sender.doneTapped()
    assertEquals("no question for set 3", LogPhase.IDLE, ui.phase)
    assertNull(ui.held)
    after(3_000L)
    sender.doneTapped()
    assertEquals("Done works again", LogPhase.EFFORT, ui.phase)
  }

  /** R-873, W11: "Not saved" goes when he logs that set on the phone, and stays while the phone names the same set. */
  @Test
  fun notSavedGoesWhenHeLogsTheSetOnThePhone() {
    askedOnSetTwo()
    reachable = false
    sender.send(8.0)
    assertEquals(LogScreen.NOT_SAVED, screenNow())
    val before = snap()
    phone.name()
    assertEquals("the same set again", ui, LogFlow.movedOn(ui, before, snap(), clock))
    assertEquals("the first item of all", ui, LogFlow.movedOn(ui, null, snap(), clock))
    phone.tick("bench-2")
    ui = LogFlow.movedOn(ui, before, snap(), clock)
    assertEquals(LogScreen.NEXT_SET, screenNow())
    assertBoxes("bench-3", 62.5, 6)
  }

  /** R-873, W11: the workout closes while "Not saved" shows: the next workout starts at its boxes. */
  @Test
  fun notSavedDoesNotReachTheNextWorkout() {
    askedOnSetTwo()
    reachable = false
    sender.send(8.0)
    val before = snap()
    phone.close(saved = true)
    ui = LogFlow.movedOn(ui, before, snap(), clock)
    assertEquals(LogPhase.IDLE, ui.phase)
    phone.start(clock, listOf(squat()))
    assertEquals(LogScreen.NEXT_SET, screenNow())
  }

  /** R-873, still works: no answer in time, then the phone names the next set: "Saved", as before. */
  @Test
  fun aLateAnswerStillSaysSaved() {
    askedOnSetTwo()
    silent = true
    sender.send(8.0)
    noAnswer()
    val before = snap()
    phone.tick("bench-2")
    assertEquals("the answer decides", ui, LogFlow.movedOn(ui, before, snap(), clock))
    phoneSpoke()
    assertEquals(LogPhase.IDLE, ui.phase)
    assertEquals(clock, ui.savedAt)
  }

  /** D5 */
  @Test
  fun thePhoneNamesAnEarlierSet() {
    askedOnSetTwo()
    after(2_000L)
    phone.untick("bench-1")
    after(4_000L)
    sender.send(null)
    assertSentOnce("bench-2", 60.0, 8, null)
    assertTrue("the set he finished is ticked", phone.set("bench-2").ticked)
    assertFalse("the earlier set stays open", phone.set("bench-1").ticked)
  }

  /** D6 */
  @Test
  fun theWorkoutIsClosedDuringTheQuestion() {
    askedOnSetTwo()
    after(2_000L)
    phone.close()
    LogBus.waiting = true
    after(4_000L)
    sender.send(null)
    assertTrue("nothing is sent", phone.sent.isEmpty())
    assertTrue("no rest", rests.isEmpty())
    assertEquals(LogPhase.IDLE, ui.phase)
    assertNull(ui.held)
    assertFalse(LogBus.waiting)
    assertTrue("no \"Not saved\"", whyNot.isEmpty())
  }

  /** R-1270, E2: he erases his data on the phone during the question; its "forget" comes before the closed workout. */
  @Test
  fun anEraseDuringTheQuestion() {
    askedOnSetTwo()
    assertTrue("the set is kept", onStorage())
    after(2_000L)
    val m = DataMap()
    m.putLong("upTo", phone.seq)
    m.putString("upToLink", phone.link)
    m.putLong("at", System.currentTimeMillis())
    m.putString("link", phone.link)
    WatchSync.clear(ctx, m, 1_000_000L)
    assertFalse("the storage lets it go at once", onStorage())
    assertFalse(snap().workoutActive)
    LogBus.waiting = true
    after(4_000L)
    sender.send(8.0)
    assertTrue("nothing is sent", phone.sent.isEmpty())
    assertTrue("no rest", rests.isEmpty())
    assertEquals("the question is gone", LogPhase.IDLE, ui.phase)
    assertNull(ui.held)
    assertFalse(LogBus.waiting)
    assertTrue("no \"Not saved\"", whyNot.isEmpty())
    assertNull("nothing stays for the next start", kept())
    // The next start of the app finds nothing to send.
    newSender().resume(kept())
    assertTrue(phone.sent.isEmpty())
  }

  /** D10, with a phone app that names the workout's start and with an older one, where only the row names it. */
  @Test
  fun anotherWorkoutIsOpenWhenTheQuestionCloses() {
    for (old in listOf(false, true)) {
      startOver()
      phone = FakePhone(ctx, old = old)
      askedOnSetTwo()
      after(2_000L)
      phone.start(clock, listOf(squat()))
      assertEquals("Squat", snap().title)
      after(4_000L)
      sender.send(8.0)
      assertTrue("old=$old: nothing is sent", phone.sent.isEmpty())
      assertTrue("old=$old: no rest", rests.isEmpty())
      assertEquals("old=$old", LogPhase.IDLE, ui.phase)
      assertEquals("old=$old: no \"Saved\"", 0L, ui.savedAt)
      assertTrue("old=$old: no \"Not saved\"", whyNot.isEmpty())
      assertFalse("old=$old: the new workout's set stays open", phone.set("squat-1").ticked)
    }
  }

  /** D10, the rule alone: the start time comes first, then the row; with neither, the set goes as before. */
  @Test
  fun theStartTimeOrTheRowNamesTheWorkout() {
    askedOnSetTwo()
    val held = ui.held!!
    val now = snap()
    assertEquals(phone.workoutStart, held.workout)
    assertTrue(LogFlow.sameWorkout(held, now.copy(workoutStart = held.workout)))
    assertFalse(LogFlow.sameWorkout(held, now.copy(workoutStart = held.workout + 1L)))
    assertTrue("nothing names a workout", LogFlow.sameWorkout(held, now.copy(workoutStart = 0L, row = "")))
    assertFalse("no workout is open", LogFlow.sameWorkout(held, now.copy(workoutActive = false)))
  }

  /** D7 */
  @Test
  fun thePhoneIsAway() {
    askedOnSetTwo()
    reachable = false
    after(4_000L)
    sender.send(null)
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    assertEquals(listOf("not sent"), whyNot)
    assertEquals("one rest, from the Done time", listOf(60 to t0), rests)
  }

  /**
   * The screen was away for 11 seconds and drew nothing, so its own check of the phone's row did not run before the
   * 10-second timer: the timer itself reads the newest row.
   */
  @Test
  fun elevenSecondsAwayWithTheRowMovedOnIsSaved() {
    phone.sets = listOf(bench(4, 62.5, 6), squat())
    phone.name()
    sender.doneTapped()
    after(1_000L)
    sender.onStop(rebuild = false)
    val sentAt = ui.sentAt
    assertEquals(LogPhase.SENDING, ui.phase)
    assertTrue(phone.set("bench-4").ticked)
    after(12_000L)
    sender.timeUp(sentAt)
    assertEquals(LogPhase.IDLE, ui.phase)
    assertEquals("Saved, now", clock, ui.savedAt)
    assertTrue("no \"Not saved\"", whyNot.isEmpty())
    assertFalse(LogBus.waiting)
    assertEquals("the boxes of Squat", LogScreen.NEXT_SET, screenNow())
    // The timer of a set that is settled does nothing more.
    val settled = ui
    sender.timeUp(sentAt)
    assertEquals(settled, ui)
  }

  @Test
  fun elevenSecondsAwayWithTheSameRowIsNotSaved() {
    askedOnSetTwo()
    // The message is on its way and the phone does nothing with it.
    reachable = false
    holdAnswer = true
    after(1_000L)
    sender.onStop(rebuild = false)
    assertEquals(LogPhase.SENDING, ui.phase)
    after(12_000L)
    // A timer of another set changes nothing.
    sender.timeUp(ui.sentAt - 1L)
    assertEquals(LogPhase.SENDING, ui.phase)
    sender.timeUp(ui.sentAt)
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    assertEquals(listOf("no answer from the phone"), whyNot)
    assertEquals(0L, ui.savedAt)
    assertEquals("a late answer can still turn it into Saved", "bench-2", ui.sentKey)
  }

  /**
   * R-1179, Z7: Done with no rest and a phone that never answers: the page of the boxes is on its way for the whole 10
   * seconds, then "Not saved". The clock that calls [SetSender.timeUp] is MainActivity's own; here the test calls it.
   */
  @Test
  fun aSilentPhoneWithNoRestEndsInNotSaved() {
    assertEquals("the longest wait", 10_000L, LogMath.CONFIRM_MS)
    for (taken in listOf(false, true)) {
      startOver()
      phone.sets = twoExercisesWithNoRest()
      phone.name()
      silent = true
      sender.doneTapped()
      val sentAt = ui.sentAt
      assertEquals("the wait begins at Done", t0, sentAt)
      for (ms in listOf(0L, 1_000L, 5_000L, 9_999L)) {
        after(ms)
        assertEquals("after $ms ms", LogPhase.SENDING, ui.phase)
        assertEquals("after $ms ms", LogScreen.NEXT_SET, screenNow())
        assertFalse("no \"Saved\" after $ms ms", LogFlow.showSaved(ui, clock))
      }
      assertEquals("one message on the way", listOf("bench-4"), lost.map { keyOf(it) })
      // Negative: the phone takes the set just before the end, so "Not saved" never comes.
      if (taken) phone.receive(lost.single())
      after(LogMath.CONFIRM_MS)
      sender.timeUp(sentAt)
      assertEquals("taken: $taken", if (taken) LogPhase.IDLE else LogPhase.NOT_SAVED, ui.phase)
      assertEquals("taken: $taken", if (taken) LogScreen.NEXT_SET else LogScreen.NOT_SAVED, screenNow())
      assertEquals("taken: $taken", if (taken) emptyList<String>() else listOf("no answer from the phone"), whyNot)
      assertEquals("taken: $taken", taken, LogFlow.showSaved(ui, clock))
    }
  }

  /** D8 */
  @Test
  fun theKeptSetSurvivesARebuild() {
    askedOnSetTwo()
    after(1_000L)
    sender.onStop(rebuild = true)
    assertTrue("a rebuild sends nothing", phone.sent.isEmpty())
    assertEquals(LogPhase.EFFORT, ui.phase)
    val rebuilt = newSender()
    after(4_000L)
    rebuilt.send(7.5)
    sender.send(null)
    assertSentOnce("bench-2", 60.0, 8, 7.5)
    assertEquals(listOf(60 to t0), rests)
  }

  /** D11 */
  @Test
  fun theScreenIsClosedDuringTheQuestion() {
    askedOnSetTwo()
    after(1_500L)
    sender.onStop(rebuild = false)
    assertSentOnce("bench-2", 60.0, 8, null)
    assertEquals(listOf(60 to t0), rests)
    assertNotEquals("the question is gone", LogPhase.EFFORT, ui.phase)
    after(4_000L)
    sender.send(null)
    sender.onStop(rebuild = false)
    assertEquals("nothing more is sent", 1, phone.sent.size)
    assertEquals(1, rests.size)
    assertFalse(phone.set("bench-3").ticked)
  }

  /** D11: closing the screen with no question open sends nothing. */
  @Test
  fun theScreenIsClosedWithNoQuestion() {
    phone.sets = benchSets()
    phone.name()
    snap()
    sender.onStop(rebuild = false)
    assertTrue(phone.sent.isEmpty())
    assertEquals(LogPhase.IDLE, ui.phase)
  }

  /** D12 */
  @Test
  fun theWatchStaysAwakeUntilTheSetIsSent() {
    for (ok in listOf(true, false)) {
      startOver()
      holdAnswer = true
      askedOnSetTwo()
      assertEquals(listOf(true), awakes)
      after(4_000L)
      sender.send(null)
      assertEquals("ok=$ok: awake until the message is answered", listOf(true), awakes)
      answers.single()(ok)
      assertEquals("ok=$ok", listOf(true, false), awakes)
    }
    // Nothing is sent (D6): it is let go too.
    startOver()
    askedOnSetTwo()
    phone.close()
    sender.send(null)
    assertEquals(listOf(true, false), awakes)
    // No question: never held.
    startOver()
    phone.sets = listOf(FakePhone.PhoneSet("warm-1", "Bench Press", "Warm-up 1 of 2", 20.0, 10, warm = true), bench(1, 60.0, 8))
    phone.name()
    sender.doneTapped()
    assertEquals(1, phone.sent.size)
    assertFalse("never kept awake without the question", awakes.contains(true))
  }

  /** D13 */
  @Test
  fun aNumberTypedOnThePhoneDuringTheQuestionWins() {
    askedOnSetTwo()
    after(2_000L)
    phone.set("bench-2").r = 10
    phone.name()
    after(4_000L)
    sender.send(null)
    assertSentOnce("bench-2", 60.0, 10, null)

    // He set the reps to 9 on the watch before Done: his 9 stays.
    startOver()
    phone.sets = benchSets()
    phone.name()
    val e = snap().entry!!
    ui = LogFlow.crown(LogFlow.tapReps(ui, e, "bench-2", clock), e, "bench-2", 1, clock)
    assertEquals(9, ui.reps)
    sender.doneTapped()
    after(2_000L)
    phone.set("bench-2").r = 10
    phone.name()
    after(4_000L)
    sender.send(null)
    assertSentOnce("bench-2", 60.0, 9, null)
  }

  /** D13: a box emptied on the phone changes nothing. R-1164: the phone still names the row then; an older one names none. */
  @Test
  fun aBoxEmptiedOnThePhoneChangesNothing() {
    for (old in listOf(false, true)) {
      startOver()
      phone = FakePhone(ctx, old = old)
      askedOnSetTwo()
      val held = ui.held!!
      val same = snap()
      assertEquals("the same row with empty reps", 8, LogFlow.heldNow(held, same.copy(entry = same.entry!!.copy(r = null))).reps)
      assertEquals("the same row with no weight", 60.0, LogFlow.heldNow(held, same.copy(entry = same.entry!!.copy(w = null))).weight!!, 1e-9)
      after(2_000L)
      phone.set("bench-2").r = null
      phone.name()
      assertEquals("old=$old", if (old) "" else "bench-2", LogMath.setKeyOf(snap().row))
      after(4_000L)
      sender.send(null)
      assertSentOnce("bench-2", 60.0, 8, null)
    }
  }

  @Test
  fun aRestFromThePhoneAfterDoneIsKept() {
    askedOnSetTwo()
    // The rest came first; the row is still the old one.
    phone.rest(startedAt = t0 + 1_000L, endsAt = t0 + 61_000L)
    after(4_000L)
    sender.send(null)
    assertEquals(1, phone.sent.size)
    assertTrue("no second rest", rests.isEmpty())

    // An older rest that still runs is not this set's rest: the watch starts its own.
    startOver()
    phone.sets = benchSets()
    phone.name()
    phone.rest(startedAt = t0 - 30_000L, endsAt = t0 + 90_000L)
    snap()
    sender.doneTapped()
    after(4_000L)
    sender.send(null)
    assertEquals(listOf(60 to t0), rests)
  }

  @Test
  fun doneTwice() {
    askedOnSetTwo()
    after(1_000L)
    sender.doneTapped()
    assertTrue("the second tap sends nothing", phone.sent.isEmpty())
    after(4_000L)
    sender.send(null)
    assertSentOnce("bench-2", 60.0, 8, null)
  }

  @Test
  fun aWarmUpGoesAtOnce() {
    phone.sets = listOf(FakePhone.PhoneSet("warm-1", "Bench Press", "Warm-up 1 of 2", 20.0, 10, warm = true), bench(1, 60.0, 8))
    phone.name()
    sender.doneTapped()
    assertSentOnce("warm-1", 20.0, 10, null)
    assertEquals(LogPhase.SENDING, ui.phase)
    assertFalse(phone.set("bench-1").ticked)
  }

  @Test
  fun anEmptyWeightCannotBeSent() {
    val s = bench(2, 60.0, 8)
    phone.sets = listOf(s)
    val noWeight = SetEntry(wOn = true, rOn = true, w = null, r = 8, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 60, wNeed = true)
    phone.workout(title = "Bench Press", text = "Set 2 of 4", done = phone.row(s), lines = NextSet("Set 2 of 4", "", "8"), entry = noWeight)
    snap()
    sender.doneTapped()
    assertEquals("no question", LogPhase.IDLE, ui.phase)
    assertNull(ui.held)
    assertTrue(phone.sent.isEmpty())
    assertTrue(awakes.isEmpty())
  }

  // ---- R-1170 (openspec watch-small-faults): 9.5, and a set that outlives the app. X1, X5 and X6 are its scenarios.

  /** The phone names one set of 137.5 lb × 5, and he taps Done on it at 0 s. */
  private fun askedInPounds() {
    val s = FakePhone.PhoneSet("lb-1", "Bench Press", "Set 1 of 3", 137.5, 5)
    phone.sets = listOf(s)
    val lb = SetEntry(wOn = true, rOn = true, w = 137.5, r = 5, unit = "lb", step = 2.5, warm = false, rpe = true, rest = 60, wNeed = true)
    phone.workout(title = s.exercise, text = s.label, done = phone.row(s), lines = NextSet(s.label, "", ""), entry = lb)
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
  }

  /** The system ended the app: its memory is gone. It starts again at [ms] and has read the phone's stored items. */
  private fun startAgain(ms: Long) {
    ui = LogUi()
    after(ms)
    newSender().resume(HeldStore.read(ctx, clock))
  }

  private fun kept(): HeldSet? = HeldStore.read(ctx, clock)

  /** What is really on the storage, read or not. */
  private fun onStorage(): Boolean = ctx.getSharedPreferences("forgeai_watch_done", Context.MODE_PRIVATE).contains("held")

  private fun assertNothingWent(what: String) {
    assertTrue("$what: nothing is sent", phone.sent.isEmpty())
    assertTrue("$what: no rest", rests.isEmpty())
    assertTrue("$what: no \"Not saved\"", whyNot.isEmpty())
    assertEquals(what, LogPhase.IDLE, ui.phase)
    assertFalse("$what: the storage is empty", onStorage())
  }

  /** X1 */
  @Test
  fun nineAndAHalfIsSavedOnThePhone() {
    askedOnSetTwo()
    after(2_000L)
    sender.send(9.5)
    assertSentOnce("bench-2", 60.0, 8, 9.5)
    assertEquals(9.5, phone.set("bench-2").effort!!, 1e-9)

    startOver()
    askedInPounds()
    after(2_000L)
    sender.send(9.5)
    assertSentOnce("lb-1", 137.5, 5, 9.5)
    assertEquals("lb", logOf(phone.sent[0]).getString("unit"))
    assertEquals(9.5, phone.set("lb-1").effort!!, 1e-9)
  }

  /** X5, with kg, with lb, and with a box that is empty on the phone. */
  @Test
  fun theAppIsEndedDuringTheQuestion() {
    askedOnSetTwo()
    assertTrue("kept from Done", onStorage())
    startAgain(60_000L)
    assertSentOnce("bench-2", 60.0, 8, null)
    assertTrue(phone.set("bench-2").ticked)
    assertFalse("set 3 stays open", phone.set("bench-3").ticked)
    assertEquals("the rest counts from Done", listOf(60 to t0), rests)
    assertNotEquals("no question comes back", LogPhase.EFFORT, ui.phase)
    assertFalse("it reached the phone", onStorage())
    startAgain(70_000L)
    assertEquals("once", 1, phone.sent.size)

    startOver()
    askedInPounds()
    startAgain(60_000L)
    assertSentOnce("lb-1", 137.5, 5, null)
    assertEquals("lb", logOf(phone.sent[0]).getString("unit"))
    assertFalse(onStorage())

    startOver()
    phone.sets = (1..3).map { FakePhone.PhoneSet("new-$it", "Bench Press", "Set $it of 3", null, null) }
    phone.name()
    dial(60.0, 8)
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
    startAgain(60_000L)
    assertSentOnce("new-1", 60.0, 8, null)
    assertFalse(onStorage())
  }

  /** X5: the phone is away at the next start. */
  @Test
  fun theAppIsEndedAndThePhoneIsAway() {
    phone.sets = benchSets()
    phone.name()
    dial(62.5, 9)
    sender.doneTapped()
    reachable = false
    startAgain(60_000L)
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    assertEquals(listOf("not sent"), whyNot)
    assertBoxes("bench-2", 62.5, 9)
    assertTrue("it stays kept", onStorage())
    startAgain(120_000L)
    assertEquals("tried again", listOf("not sent", "not sent"), whyNot)
    // As MainActivity: OK on "Not saved".
    ok()
    HeldStore.drop(ctx)
    reachable = true
    startAgain(180_000L)
    assertTrue("after OK nothing goes", phone.sent.isEmpty())
  }

  /** X5: the phone was away as his arm went down; then the app was ended; at the next start the phone is near. */
  @Test
  fun aFailureKeepsTheSet() {
    askedOnSetTwo()
    reachable = false
    after(1_500L)
    sender.onStop(rebuild = false)
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    assertTrue(onStorage())
    reachable = true
    startAgain(60_000L)
    assertSentOnce("bench-2", 60.0, 8, null)
    assertFalse(onStorage())
  }

  /** X6: too old, its workout closed (the closing item came with this start), or another workout open. */
  @Test
  fun nothingGoesTooLateOrIntoAnotherWorkout() {
    askedOnSetTwo()
    startAgain(LogMath.DONE_AT_MAX_MS + 1L)
    assertNothingWent("10 minutes and 1 ms")

    startOver()
    askedOnSetTwo()
    assertTrue("the watch's own copy says open", snap().workoutActive)
    phone.close()
    startAgain(60_000L)
    assertNothingWent("closed")

    startOver()
    askedOnSetTwo()
    phone.start(t0 + 2_000L, listOf(squat()))
    startAgain(60_000L)
    assertNothingWent("another workout")
    assertFalse(phone.set("squat-1").ticked)
  }

  /** X6: a set that went already does not go again. */
  @Test
  fun nothingGoesTwice() {
    askedOnSetTwo()
    after(2_000L)
    sender.send(8.0)
    assertFalse("it reached the phone", onStorage())
    startAgain(60_000L)
    assertSentOnce("bench-2", 60.0, 8, 8.0)
  }

  /** The phone names [s] next, whatever is open before it (the real phone goes on after the newest tick). */
  private fun phoneNames(s: FakePhone.PhoneSet) {
    val entry = SetEntry(wOn = true, rOn = true, w = s.w, r = s.r, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 60, wNeed = true)
    phone.workout(title = s.exercise, text = s.label, done = phone.row(s), lines = NextSet(s.label, "", ""), entry = entry)
  }

  /** X6: he went on with the phone before the app started again, so the phone asks for another set: the kept one goes away. */
  @Test
  fun aKeptSetIsLetGoWhenThePhoneWentOn() {
    val wentOn = mapOf<String, () -> Unit>(
      "he logged that set on the phone" to { phone.tick("bench-2") },
      "he logged set 3 and left this one open" to {
        phone.set("bench-3").ticked = true
        phoneNames(phone.set("bench-4"))
      },
      "he deleted the row" to {
        phone.sets = phone.sets.filter { it.setKey != "bench-2" }
        phone.name()
      },
    )
    for ((what, act) in wentOn) {
      startOver()
      askedOnSetTwo()
      act()
      startAgain(60_000L)
      assertNothingWent(what)
      assertEquals("$what: no \"Saved\"", 0L, ui.savedAt)
    }
  }

  /** X6: the phone still names the set (a superset can do that), but a rest that began after Done runs: it is left alone. */
  @Test
  fun aKeptSetNeverTouchesANewerRest() {
    askedOnSetTwo()
    phone.rest(startedAt = t0 + 2_000L, endsAt = t0 + 62_000L)
    startAgain(30_000L)
    assertNothingWent("a newer rest runs")
    assertEquals("the rest runs on", t0 + 62_000L, WatchState.rest(ctx)?.endsAt)

    // The rest before this set, and the rest that the watch started itself at this Done, do not stop it.
    for (startedAt in listOf(t0 - 30_000L, t0)) {
      startOver()
      askedOnSetTwo()
      phone.rest(startedAt = startedAt, endsAt = t0 + 62_000L)
      startAgain(30_000L)
      assertSentOnce("bench-2", 60.0, 8, null)
    }
  }

  /** X6: the answer for set 2 comes when set 3 is kept already. A question that is open is left alone at a start. */
  @Test
  fun aLateAnswerLeavesTheNextSetKept() {
    holdAnswer = true
    askedOnSetTwo()
    after(2_000L)
    sender.send(null)
    phoneSpoke()
    after(5_000L)
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
    answers.single()(true)
    assertEquals("bench-3", kept()?.key)
    sender.resume(kept())
    assertEquals("the question goes on", LogPhase.EFFORT, ui.phase)
    assertEquals(1, phone.sent.size)
  }

  /** X5: the watch's clock went back 5 seconds between Done and the next start: the set goes, with the time of now. */
  @Test
  fun aClockThatWentBackALittleLosesNothing() {
    askedOnSetTwo()
    startAgain(-5_000L)
    assertEquals(listOf("bench-2"), phone.sent.map { keyOf(it) })
    assertEquals("the time of now", clock, logOf(phone.sent[0]).getLong("at"))
    assertEquals(listOf(60 to clock), rests)
    assertFalse(onStorage())
  }

  /** The storage gives back the set as it was, and deletes what it refuses. */
  @Test
  fun whatTheStorageKeeps() {
    askedOnSetTwo()
    val held = ui.held!!.copy(wMine = true)
    HeldStore.save(ctx, held)
    assertEquals(held, HeldStore.read(ctx, t0 + LogMath.DONE_AT_MAX_MS))
    // The watch's clock was set back: up to a minute it is the same Done, beyond that it is deleted.
    assertEquals(held, HeldStore.read(ctx, t0 - 60_000L))
    assertNull("a Done more than a minute after now", HeldStore.read(ctx, t0 - 60_001L))
    assertFalse(onStorage())
    val empty = held.copy(weight = null, entry = held.entry!!.copy(w = null, r = null))
    HeldStore.save(ctx, empty)
    assertEquals("an empty number stays empty", empty, HeldStore.read(ctx, t0))
    for (bad in listOf("", "no set", "{}", "{\"row\":\"{}\",\"at\":$t0}")) {
      ctx.getSharedPreferences("forgeai_watch_done", Context.MODE_PRIVATE).edit().putString("held", bad).commit()
      assertNull(bad, HeldStore.read(ctx, t0))
      assertFalse("$bad is deleted", onStorage())
    }
  }

  // ---- R-1164 (openspec watch-first-sets): "Not saved" keeps his numbers. F9, F14 and F16 are its scenarios.

  /** A new exercise is the next one: three sets with no numbers on the phone. No message is answered. */
  private fun newExercise() {
    phone.sets = (1..3).map { FakePhone.PhoneSet("new-$it", "Bench Press", "Set $it of 3", null, null) }
    phone.name()
    snap()
    silent = true
  }

  /** He taps the weight and turns the crown to [w], then the reps to [r]. */
  private fun dial(w: Double, r: Int) {
    val s = snap()
    val e = s.entry!!
    val key = LogMath.setKeyOf(s.row)
    ui = LogFlow.tapWeight(ui, e, key, clock)
    ui = LogFlow.crown(ui, e, key, Math.round((w - (ui.weight ?: 0.0)) / e.step).toInt(), clock)
    ui = LogFlow.tapReps(ui, e, key, clock)
    ui = LogFlow.crown(ui, e, key, r - (ui.reps ?: 0), clock)
  }

  private fun doneWithEffort() {
    sender.doneTapped()
    assertEquals("Done was lit", LogPhase.EFFORT, ui.phase)
    clock += 2_000L
    sender.send(8.0)
    assertEquals(LogPhase.SENDING, ui.phase)
  }

  /** As MainActivity: 10 seconds with no other set from the phone. */
  private fun noAnswer() {
    assertEquals(LogPhase.SENDING, ui.phase)
    clock += LogMath.CONFIRM_MS
    ui = LogFlow.notSaved(ui, clock, keepKey = true)
  }

  /** As MainActivity: OK on "Not saved". */
  private fun ok() {
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    ui = LogFlow.dismiss(ui, clock)
  }

  /** As MainActivity: a new item reaches the boxes, and another set is the phone's yes to the set sent. */
  private fun phoneSpoke() {
    val s = snap()
    s.entry?.let { ui = LogFlow.fromPhone(ui, it, LogMath.setKeyOf(s.row), LogMath.typedOnPhone(s.row, it)) }
    if (LogFlow.awaits(ui) && LogMath.confirmed(ui.sentKey, s.row, s.workoutActive)) ui = LogFlow.confirmed(ui, clock)
  }

  private fun assertBoxes(key: String, w: Double, r: Int) {
    val s = snap()
    assertEquals(key, LogMath.setKeyOf(s.row))
    assertEquals("the weight", w, LogMath.weight(ui, s.entry!!, key) ?: -1.0, 1e-9)
    assertEquals("the reps", r, LogMath.repsNow(ui, s.entry!!, key))
  }

  /** The numbers of the newest message that got no answer. */
  private fun assertLost(count: Int, key: String, w: Double, r: Int) {
    assertEquals(count, lost.size)
    assertEquals(key, keyOf(lost.last()))
    assertEquals(w, logOf(lost.last()).getDouble("w"), 1e-9)
    assertEquals(r, logOf(lost.last()).getInt("r"))
  }

  /** The phone names set 2 with [w] and [r]: it has set 1. */
  private fun setTwoComes(w: Double, r: Int) {
    phone.set("new-2").w = w
    phone.set("new-2").r = r
    phone.tick("new-1")
    phoneSpoke()
  }

  /** F9: no answer in time, and a refusal: after OK his numbers are there, and a second Done sends them. */
  @Test
  fun notSavedKeepsTheNumbersOfAFirstTimeSet() {
    for (refused in listOf(false, true)) {
      startOver()
      newExercise()
      dial(60.0, 8)
      doneWithEffort()
      if (refused) ui = LogFlow.notSaved(ui, clock) else noAnswer()
      ok()
      assertBoxes("new-1", 60.0, 8)
      doneWithEffort()
      assertLost(2, "new-1", 60.0, 8)
    }
  }

  /** F9: the phone names set 2 after all, before or after OK: set 2's own numbers show. */
  @Test
  fun aLateAnswerShowsTheNextSetsNumbers() {
    for (okFirst in listOf(false, true)) {
      startOver()
      newExercise()
      dial(60.0, 8)
      doneWithEffort()
      noAnswer()
      if (okFirst) ok()
      setTwoComes(62.5, 6)
      assertBoxes("new-2", 62.5, 6)
      assertNull(ui.sentSet)
      assertEquals("\"Saved\" comes, also after OK (okFirst = $okFirst)", clock, ui.savedAt)
      assertFalse("set 1's numbers are gone", ui.edited)
      // R-1177: his finger comes to Done again, because he read "Not saved": set 2 is not logged.
      clock += LogMath.DONE_WAKE_MS - 1L
      sender.doneTapped()
      assertEquals("a late tap opens nothing (okFirst = $okFirst)", LogPhase.IDLE, ui.phase)
    }
  }

  /** R-1177, negative: a set that can never arrive (the phone refused it) gets no "Saved" when he logs it on the phone. */
  @Test
  fun aRefusedSetNeverSaysSaved() {
    newExercise()
    dial(60.0, 8)
    doneWithEffort()
    ui = LogFlow.notSaved(ui, clock)
    ok()
    setTwoComes(62.5, 6)
    assertBoxes("new-2", 62.5, 6)
    assertEquals("no \"Saved\"", 0L, ui.savedAt)
  }

  /** R-1177: a late answer for set 1 does not close the effort question of the next Done. */
  @Test
  fun aLateAnswerLeavesTheNextQuestionOpen() {
    newExercise()
    dial(60.0, 8)
    doneWithEffort()
    noAnswer()
    ok()
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
    setTwoComes(62.5, 6)
    assertEquals("the question stays", LogPhase.EFFORT, ui.phase)
  }

  /** F9: a number typed on the phone after "Not saved" wins for that box; the other box keeps his. */
  @Test
  fun aNumberTypedOnThePhoneAfterNotSavedWins() {
    newExercise()
    dial(60.0, 8)
    doneWithEffort()
    noAnswer()
    ok()
    phone.set("new-1").w = 65.0
    phone.name()
    phoneSpoke()
    assertBoxes("new-1", 65.0, 8)
  }

  /** F9: a set with its own numbers keeps the change that he made on the watch. */
  @Test
  fun notSavedKeepsAChangedNumber() {
    phone.sets = benchSets()
    phone.name()
    silent = true
    dial(62.5, 8)
    doneWithEffort()
    noAnswer()
    ok()
    assertBoxes("bench-2", 62.5, 8)
  }

  /** F14: a second Done for the same set gets no answer either: the numbers of the second one are there. */
  @Test
  fun aSecondDoneWithNoAnswerKeepsItsOwnNumbers() {
    newExercise()
    dial(65.0, 6)
    doneWithEffort()
    noAnswer()
    ok()
    dial(70.0, 5)
    doneWithEffort()
    assertLost(2, "new-1", 70.0, 5)
    noAnswer()
    assertEquals(LogPhase.NOT_SAVED, ui.phase)
    ok()
    assertBoxes("new-1", 70.0, 5)
  }

  /** F16: a corrected number after "Not saved", and then the phone names set 2: "Saved", with set 2's numbers. */
  @Test
  fun aCorrectedNumberIsSaved() {
    newExercise()
    dial(60.0, 8)
    doneWithEffort()
    noAnswer()
    ok()
    dial(62.5, 8)
    doneWithEffort()
    assertLost(2, "new-1", 62.5, 8)
    setTwoComes(62.5, 8)
    assertEquals("\"Saved\" shows", clock, ui.savedAt)
    assertBoxes("new-2", 62.5, 8)
  }

  /** R-1274, V18: the reps turned from 8 to 10, then MettleUp opens on the phone and names the same set with 9: Done saves 10. */
  @Test
  fun aTurnedNumberIsSentAfterTheAppOpened() {
    phone.sets = benchSets()
    phone.name()
    dial(60.0, 10)
    phone.set("bench-2").r = 9
    phone.name()
    phoneSpoke()
    assertBoxes("bench-2", 60.0, 10)
    doneWithEffort()
    assertSentOnce("bench-2", 60.0, 10, 8.0)
  }

  /**
   * R-1274: they turn 60 kg to 62.5 and tap Done, and the phone changes to pounds during the effort question. The set goes as
   * 62.5 kg. No answer: the box then has the phone's 132.3 lb, never 62.5 lb, and the turned reps are still there.
   */
  @Test
  fun aChangeToPoundsDuringTheQuestionNeverMakesPoundsOfKilos() {
    phone.sets = benchSets()
    phone.name()
    silent = true
    dial(62.5, 10)
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
    val set = phone.set("bench-2")
    val pounds = snap().entry!!.copy(w = 132.3, unit = "lb", step = 5.0)
    phone.workout(title = set.exercise, text = set.label, done = phone.row(set), lines = NextSet(set.label, "", ""), entry = pounds)
    phoneSpoke()
    clock += 2_000L
    sender.send(8.0)
    assertLost(1, "bench-2", 62.5, 10)
    assertEquals("kg", logOf(lost.last()).getString("unit"))
    noAnswer()
    ok()
    assertBoxes("bench-2", 132.3, 10)
    // The same after the phone names the set again.
    phoneSpoke()
    assertBoxes("bench-2", 132.3, 10)
    assertFalse("the weight of now is the phone's", ui.mineW)
  }

  /** An assisted pull-up of 8 reps on the watch: [values] = the hint in its row (null = an open row), [w] = its box of help. */
  private fun pullUp(values: String?, w: Double?) {
    val row = JSONObject()
      .put("workout", phone.workoutStart)
      .put("exKey", "Assisted Pull-up")
      .put("setKey", "pull-1")
      .put("open", values == null)
      .put("values", values ?: JSONObject.NULL)
      .put("label", "Set 1 of 3")
      .toString()
    val e = SetEntry(wOn = true, rOn = true, w = w, r = 8, unit = "kg", step = 2.5, warm = false, rpe = true, rest = 60, wNeed = false)
    phone.workout(title = "Assisted Pull-up", text = "Set 1 of 3", done = row, lines = NextSet("Set 1 of 3", "", ""), entry = e)
    phoneSpoke()
  }

  /**
   * R-1274, V14: the box of help is empty at Done. MettleUp opens on the phone during the effort question and names the same set
   * with the 5 kg of the workout before: the set goes with no weight, in the row of Done, so the phone saves no help. No answer:
   * the box then shows the phone's 5 kg, so that the next Done saves only what they see.
   */
  @Test
  fun anEmptyBoxAtDoneIsNeverFilledByThePhone() {
    for (atDone in listOf("0|8||", null)) {
      startOver()
      silent = true
      pullUp(atDone, null)
      sender.doneTapped()
      assertEquals("$atDone", LogPhase.EFFORT, ui.phase)
      pullUp("5|8||", 5.0)
      clock += 2_000L
      sender.send(8.0)
      assertEquals("$atDone: one message", 1, lost.size)
      assertFalse("$atDone: no weight in it", logOf(lost[0]).has("w"))
      assertEquals(8, logOf(lost[0]).getInt("r"))
      val row = JSONObject(lost[0])
      assertEquals("$atDone: the row of Done", atDone, if (row.isNull("values")) null else row.getString("values"))
      noAnswer()
      ok()
      assertBoxes("pull-1", 5.0, 8)
    }
  }

  /** R-1274, still works: help that they typed on the phone during the effort question fills the empty box. */
  @Test
  fun helpTypedOnThePhoneDuringTheQuestionFillsTheEmptyBox() {
    silent = true
    pullUp("0|8||", null)
    sender.doneTapped()
    pullUp("0|8||", 7.0)
    clock += 2_000L
    sender.send(8.0)
    assertLost(1, "pull-1", 7.0, 8)
  }
}
