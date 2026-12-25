package com.forgeai.wear

import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataMap
import java.io.File
import kotlin.math.abs
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAlarmManager

/**
 * R-1164 (openspec watch-first-sets): the watch's side of the path of a set with no numbers on the phone. The items and
 * the messages come from the one path file, test/fixtures/first-set-path.json (design.md section 6): what the phone's
 * tests write is what the watch reads here, and what the watch writes here is what the phone's tests read.
 * The real [WatchSync], [WatchState], [LogFlow] and [LogMath] run.
 */
@RunWith(AndroidJUnit4::class)
class FirstSetPathTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val path = JSONObject(File("../../test/fixtures/first-set-path.json").readText())

  /** The first Done of the path file. */
  private val done1 = 1_764_400_120_000L

  /** The watch's time in these tests; a case moves it to the moment of each Done. */
  private var clock = done1
  private var ui = LogUi()
  private var seq = 0L

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  private fun key(): String = LogMath.setKeyOf(snap().row)

  private fun weightShown(): Double? = LogMath.weight(ui, snap().entry!!, key())

  private fun repsShown(): Int? = LogMath.repsNow(ui, snap().entry!!, key())

  private fun canLog(): Boolean = LogMath.canLog(snap().row, snap().entry, weightShown(), repsShown())

  private fun missing(): String? = LogMath.missing(snap().entry!!, weightShown(), repsShown())

  /** An item of the path file reaches the watch as the Data Layer hands it over. */
  private fun give(item: JSONObject) {
    val m = DataMap()
    for (k in item.keys()) {
      when (val v = item.get(k)) {
        is Boolean -> m.putBoolean(k, v)
        is Number -> m.putLong(k, v.toLong())
        else -> m.putString(k, v.toString())
      }
    }
    seq += 1L
    WatchSync.workout(ctx, m, seq)
  }

  /** He taps the weight (when the set has that box) and turns the crown [weightSteps], then the reps and [repsSteps]. */
  private fun dial(weightSteps: Int, repsSteps: Int) {
    val e = snap().entry!!
    val row = key()
    if (e.wOn) {
      ui = LogFlow.tapWeight(ui, e, row, clock)
      ui = LogFlow.crown(ui, e, row, weightSteps, clock)
    }
    ui = LogFlow.tapReps(ui, e, row, clock)
    ui = LogFlow.crown(ui, e, row, repsSteps, clock)
  }

  /** A step of the path file by its name, with "." for one level deeper: "message1", "states.warmUp.message". */
  private fun step(name: String): JSONObject = name.split(".").fold(path) { at, key -> at.getJSONObject(key) }

  // ---- compare parsed JSON, never text

  private fun parsed(v: Any?): Any? {
    val t = (v as? String)?.trim() ?: return v
    return try {
      when {
        t.startsWith("{") -> JSONObject(t)
        t.startsWith("[") -> JSONArray(t)
        else -> v
      }
    } catch (_: Exception) {
      v // quiet: a text that only looks like JSON is compared as text
    }
  }

  /** Every place where [got] is not [want]; numbers by value, JSON inside a text as JSON. */
  private fun differences(at: String, want: Any?, got: Any?): List<String> {
    val a = parsed(want)
    val b = parsed(got)
    return when {
      a is JSONObject && b is JSONObject ->
        (a.keys().asSequence().toSet() + b.keys().asSequence().toSet()).sorted().flatMap { k ->
          when {
            !a.has(k) -> listOf("$at.$k: not in the path file, the watch wrote ${b.get(k)}")
            !b.has(k) -> listOf("$at.$k: in the path file ${a.get(k)}, the watch wrote none")
            else -> differences("$at.$k", a.get(k), b.get(k))
          }
        }
      a is JSONArray && b is JSONArray ->
        if (a.length() != b.length()) {
          listOf("$at: ${a.length()} in the path file, ${b.length()} here")
        } else {
          (0 until a.length()).flatMap { i -> differences("$at[$i]", a.get(i), b.get(i)) }
        }
      a is Number && b is Number ->
        if (abs(a.toDouble() - b.toDouble()) < 1e-9) emptyList() else listOf("$at: $a in the path file, $b here")
      a == b -> emptyList()
      else -> listOf("$at: $a in the path file, $b here")
    }
  }

  /** Every step in [steps] (its name -> what the watch wrote) is checked first; one failure names them all. */
  private fun assertSteps(steps: Map<String, String>) {
    val wrong = steps.flatMap { (name, got) ->
      val d = differences(name, step(name), got)
      if (d.isNotEmpty()) println("first-set-path, the real JSON of $name: $got")
      d
    }
    assertTrue(wrong.joinToString("\n"), wrong.isEmpty())
  }

  @Before
  fun setUp() {
    ctx.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE).edit().clear().commit()
    WatchState.load(ctx)
    snap()
    LogBus.waiting = false
    ui = LogUi()
    seq = 0L
  }

  /** The comparison itself: a wrong value, a missing key and an extra key are found, also inside a text. */
  @Test
  fun theComparisonFindsAFault() {
    val want = JSONObject("""{"a":60,"s":"{\"r\":8}","n":null}""")
    assertEquals(emptyList<String>(), differences("x", want, """{"a":60.0,"n":null,"s":"{\"r\": 8}"}"""))
    assertEquals(1, differences("x", want, """{"a":62.5,"n":null,"s":"{\"r\":8}"}""").size)
    assertEquals(1, differences("x", want, """{"a":60,"n":null,"s":"{\"r\":9}"}""").size)
    assertEquals(2, differences("x", want, """{"a":60,"s":"{\"r\":8}","b":1}""").size)
  }

  /**
   * F1, F2, F11: the whole path of the file on the watch, from the empty boxes of set 1 to "All sets done". Each item of
   * the phone is read, each set goes once with its own numbers and the time of its own Done, and the next set shows the
   * numbers of the set above. (A phone app from before names no row: [anOldPhoneAppStaysAsToday].)
   */
  @Test
  fun thePathToItsEnd() {
    val wrote = linkedMapOf<String, String>()
    give(step("item1"))
    assertShows("Bench Press", "Set 1 of 3", "b1", w = null, r = null, line = "Set weight and reps first")
    assertNull("no numbers to name yet", restLine())
    dial(weightSteps = 24, repsSteps = 8)
    assertBoxes(60.0, 8)
    wrote["message1"] = logSet("message1", done1, effort = 8.0)

    phoneNames("item2")
    assertShows("Bench Press", "Set 2 of 3", "b2", w = 60.0, r = 8, line = null)
    assertEquals("Next: 60 kg × 8", restLine())
    dial(weightSteps = 1, repsSteps = 0)
    assertBoxes(62.5, 8)
    wrote["message2"] = logSet("message2", 1_764_400_260_000L, effort = 8.0)

    phoneNames("item3")
    assertShows("Bench Press", "Set 3 of 3", "b3", w = 62.5, r = 8, line = null)
    assertEquals("Next: 62.5 kg × 8", restLine())
    dial(weightSteps = 0, repsSteps = -2)
    assertBoxes(62.5, 6)
    wrote["message3"] = logSet("message3", 1_764_400_400_000L, effort = 9.0)

    phoneNames("item4")
    // R-873 (F309, F585): the next exercise opens at its boxes, with no screen before them.
    assertEquals(LogScreen.NEXT_SET, screen())
    assertShows("Push-up", "Set 1 of 1", "p1", w = null, r = null, line = "Set reps first")
    dial(weightSteps = 0, repsSteps = 12)
    assertEquals(12, repsShown())
    wrote["message4"] = logSet("message4", 1_764_400_540_000L, effort = 8.0)

    phoneNames("item5")
    assertNull("no boxes", snap().entry)
    assertEquals("no set is named", "", snap().row)
    assertEquals("", snap().title)
    assertEquals("All sets done · Finish", snap().text)
    assertTrue("the workout is still open", snap().workoutActive)
    assertNull("a tap keeps no set", LogFlow.hold(ui, snap(), clock))

    assertSteps(wrote)
  }

  /**
   * L25: the same set when the phone names its row (item1 of the path file). The logging code of the watch is the same
   * since 0.81.0 (4 Dec 2026), so a watch app from then on logs it without an update.
   */
  @Test
  fun theWatchAppOfTodayLogsAnOpenRow() {
    give(path.getJSONObject("item1"))
    assertEquals("b1", key())
    assertFalse("Done is grey while the boxes are empty", canLog())
    assertEquals("Set weight and reps first", missing())
    dial(weightSteps = 24, repsSteps = 8)
    assertTrue("Done lights up", canLog())
    assertNull(missing())
    val held = LogFlow.hold(ui, snap(), done1)
    assertNotNull(held)
    val message = LogMath.withLog(held!!.row, held.entry, held.weight, held.reps, 8.0, at = held.at)
    assertSteps(mapOf("message1" to message))
    assertFalse("no \"Saved\" while the phone names the same set", LogMath.confirmed("b1", snap().row, snap().workoutActive))
  }

  // ---- the other states of a first-time set (design.md section 8, list H); the phone is [FakePhone]

  private val sent = mutableListOf<String>()

  /** The rests that the watch started itself: seconds to the moment that it counts from. */
  private val rests = mutableListOf<Pair<Int, Long>>()

  private fun sender(): SetSender = SetSender(
    snapshot = { snap() },
    ui = { ui },
    setUi = { ui = it },
    now = { clock },
    startRest = { sec, at -> rests.add(sec to at) },
    transmit = { row, onSent ->
      sent.add(row)
      onSent(true)
    },
    notSaved = { why, _ -> throw AssertionError("not saved: $why") },
    awake = { },
  )

  /** As MainActivity: a new item reaches the boxes, and another set (or none) is the phone's yes to the set sent. */
  private fun phoneSpoke() {
    val s = snap()
    s.entry?.let { ui = LogFlow.fromPhone(ui, it, LogMath.setKeyOf(s.row), LogMath.typedOnPhone(s.row, it)) }
    val waiting = ui.phase == LogPhase.SENDING || ui.phase == LogPhase.NOT_SAVED
    if (waiting && LogMath.confirmed(ui.sentKey, s.row, s.workoutActive)) ui = LogFlow.confirmed(ui, clock)
  }

  /** The logging screen that shows between two sets. */
  private fun screen(): LogScreen? = LogFlow.screen(WatchScreenKind.BETWEEN_RESTS, snap(), ui, clock)

  /** The line of the rest screen that names the next set. */
  private fun restLine(): String? = WatchCopy.restNext(WatchCopy.card(snap()), warm = snap().entry?.warm == true)

  /** The set on the screen. [line] says what is missing: Done is grey then, and a tap sends nothing; null: Done is lit. */
  private fun assertShows(title: String, set: String, setKey: String, w: Double?, r: Int?, line: String?) {
    assertEquals(title, snap().title)
    assertEquals(set, snap().next.set)
    assertEquals(setKey, key())
    assertEquals("$setKey: the weight", w, weightShown())
    assertEquals("$setKey: the reps", r, repsShown())
    assertEquals("$setKey: the line at Done", line, missing())
    assertEquals("$setKey: is Done lit", line == null, canLog())
    if (line != null) {
      val before = sent.size
      // R-873: past the second in which Done sleeps after "Saved", so the missing number is what stops it.
      clock += LogMath.DONE_WAKE_MS
      sender().doneTapped()
      assertEquals("$setKey: a grey Done sends nothing", before, sent.size)
      assertEquals("$setKey: a grey Done asks nothing", LogPhase.IDLE, ui.phase)
    }
  }

  /**
   * He taps Done at [at] and picks [effort] 3 seconds later (null: the watch does not ask for this set). The set goes one
   * time, also when he taps again, and the rest counts from Done. Gives what the watch wrote for the step [name].
   */
  private fun logSet(name: String, at: Long, effort: Double?): String {
    sent.clear()
    rests.clear()
    clock = at
    val sender = sender()
    sender.doneTapped()
    if (effort != null) {
      assertEquals("$name: the effort question", LogPhase.EFFORT, ui.phase)
      assertTrue("$name: nothing goes before the answer", sent.isEmpty())
      clock = at + 3_000L
      sender.send(effort)
    }
    assertEquals("$name: on its way", LogPhase.SENDING, ui.phase)
    sender.doneTapped()
    assertEquals("$name goes one time", 1, sent.size)
    assertEquals("$name: the rest counts from Done", listOf(90 to at), rests)
    assertEquals("$name: no \"Saved\" before the phone's answer", 0L, ui.savedAt)
    return sent.single()
  }

  /** The phone's item [name] comes 1 second after the set went: another set (or none) means "Saved". */
  private fun phoneNames(name: String) {
    clock += 1_000L
    give(step(name))
    phoneSpoke()
    assertEquals("$name: \"Saved\"", clock, ui.savedAt)
    assertEquals(LogPhase.IDLE, ui.phase)
  }

  private fun firstTime(n: Int) = FakePhone.PhoneSet("bench-$n", "Bench Press", "Set $n of 3", null, null)

  /** A new exercise is the next one; its three sets have no numbers. */
  private fun newExercise(old: Boolean = false): FakePhone {
    val phone = FakePhone(ctx, old = old)
    phone.sets = listOf(firstTime(1), firstTime(2), firstTime(3))
    phone.name()
    return phone
  }

  private fun assertBoxes(w: Double, r: Int) {
    assertNotNull("a weight", weightShown())
    assertEquals(w, weightShown()!!, 1e-9)
    assertEquals(r, repsShown())
  }

  /** N19, a guard: "Rest over" stays when he types the numbers of the same set on the phone, and goes with another set. */
  @Test
  fun typedNumbersKeepRestOver() {
    ShadowAlarmManager.setCanScheduleExactAlarms(true) // off, a late rest asks for the phone before it buzzes
    val phone = newExercise()
    val ends = System.currentTimeMillis() - 2_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertEquals("\"Rest over\" shows", ends, snap().overAt)
    phone.set("bench-1").w = 60.0
    phone.set("bench-1").r = 8
    phone.name()
    assertBoxes(60.0, 8)
    assertEquals("the same set: it stays", ends, snap().overAt)
    phone.tick("bench-1")
    assertEquals("bench-2", key())
    assertEquals("another set: it goes", 0L, snap().overAt)
  }

  /** L28: the workout is sent again (a switch changed on the phone) while he sets the numbers, and while the set is on its way. */
  @Test
  fun aSwitchChangesWhileAFirstTimeSetShows() {
    val phone = newExercise()
    dial(weightSteps = 24, repsSteps = 8)
    phone.ringThroughDnd = true
    phone.name()
    phoneSpoke()
    assertBoxes(60.0, 8)
    assertTrue("Done stays lit", canLog())

    val sender = sender()
    sender.doneTapped()
    sender.send(8.0)
    assertEquals(1, sent.size)
    assertEquals(LogPhase.SENDING, ui.phase)
    phone.ringThroughDnd = false
    phone.name()
    phoneSpoke()
    assertEquals("the same set again is no yes", LogPhase.SENDING, ui.phase)
    assertEquals("no \"Saved\"", 0L, ui.savedAt)
    phone.tick("bench-1")
    phoneSpoke()
    assertEquals("another set is the yes", done1, ui.savedAt)
  }

  /** L26: a phone app from before this change names no row for the set: Done stays grey and nothing is sent. */
  @Test
  fun anOldPhoneAppStaysAsToday() {
    newExercise(old = true)
    dial(weightSteps = 24, repsSteps = 8)
    assertBoxes(60.0, 8)
    assertFalse(canLog())
    assertNull("no line says why, as today", missing())
    assertNull("no new words for a set with boxes", LogMath.onPhone(snap()))
    sender().doneTapped()
    assertTrue("nothing is sent", sent.isEmpty())
    assertEquals(LogPhase.IDLE, ui.phase)
  }

  // ---- the other user states of the path file (design.md section 8, list J): what the watch reads and writes in each

  /** A state that comes into the path file later needs its own case here. */
  @Test
  fun everyStateOfThePathFileHasItsCase() {
    assertEquals(
      setOf("warmUp", "repsOnly", "addedWeight", "pounds", "knownThenNew", "repsTyped", "otherRoutineMachine", "timedHold"),
      path.getJSONObject("states").keys().asSequence().toSet(),
    )
  }

  /** F4: 20 kg x 10 as a warm-up: no effort question, and the first working set starts empty. */
  @Test
  fun aWarmUpWithNoNumbers() {
    give(step("states.warmUp.item"))
    assertShows("Bench Press", "Warm-up 1 of 1", "w1", w = null, r = null, line = "Set weight and reps first")
    dial(weightSteps = 8, repsSteps = 10)
    assertBoxes(20.0, 10)
    val message = logSet("states.warmUp.message", done1, effort = null)
    phoneNames("states.warmUp.next")
    assertShows("Bench Press", "Set 1 of 2", "b1", w = null, r = null, line = "Set weight and reps first")
    assertSteps(mapOf("states.warmUp.message" to message))
  }

  /** F5: only a reps box: Done lights up with the reps. */
  @Test
  fun aSetWithOnlyReps() {
    give(step("states.repsOnly.item"))
    assertShows("Push-up", "Set 1 of 2", "p1", w = null, r = null, line = "Set reps first")
    dial(weightSteps = 0, repsSteps = 12)
    assertTrue("Done lights up", canLog())
    assertSteps(mapOf("states.repsOnly.message" to logSet("states.repsOnly.message", done1, effort = 8.0)))
  }

  /** F5: the added weight may stay empty: the message then has no weight, none is made up. */
  @Test
  fun anAddedWeightThatStaysEmpty() {
    give(step("states.addedWeight.item"))
    assertShows("Weighted Pull-up", "Set 1 of 2", "u1", w = null, r = null, line = "Set reps first")
    dial(weightSteps = 0, repsSteps = 8)
    assertNull("no weight is made up", weightShown())
    assertTrue("Done lights up", canLog())
    assertSteps(mapOf("states.addedWeight.message" to logSet("states.addedWeight.message", done1, effort = 8.0)))
  }

  /** F6: 135 lb x 5, in steps of 5 lb: the message says lb, and the number is not changed into kg. */
  @Test
  fun aMemberWhoUsesPounds() {
    give(step("states.pounds.item"))
    assertShows("Bench Press", "Set 1 of 2", "b1", w = null, r = null, line = "Set weight and reps first")
    dial(weightSteps = 27, repsSteps = 5)
    assertBoxes(135.0, 5)
    assertSteps(mapOf("states.pounds.message" to logSet("states.pounds.message", done1, effort = 8.0)))
  }

  /** A member with 500 workouts: the exercise that he knows is logged with one tap as today, then a new one is empty. */
  @Test
  fun aKnownExerciseThenANewOne() {
    give(step("states.knownThenNew.item"))
    assertShows("Barbell Row", "Set 1 of 1", "r1", w = 70.0, r = 10, line = null)
    val message = logSet("states.knownThenNew.message", done1, effort = 8.0)
    phoneNames("states.knownThenNew.next")
    assertShows("Bench Press", "Set 1 of 1", "b1", w = null, r = null, line = "Set weight and reps first")
    assertSteps(mapOf("states.knownThenNew.message" to message))
  }

  /** F2: 8 reps typed on the phone and no weight: "Set weight first" until he sets it; the reps stay his. */
  @Test
  fun repsTypedOnThePhoneAndNoWeight() {
    give(step("states.repsTyped.item"))
    assertShows("Bench Press", "Set 1 of 2", "b1", w = null, r = 8, line = "Set weight first")
    dial(weightSteps = 16, repsSteps = 0)
    assertBoxes(40.0, 8)
    assertSteps(mapOf("states.repsTyped.message" to logSet("states.repsTyped.message", done1, effort = 8.0)))
  }

  /** A machine from another routine with no weight for this member: both boxes are empty. */
  @Test
  fun aMachineFromAnotherRoutine() {
    give(step("states.otherRoutineMachine.item"))
    assertShows("Leg Press", "Set 1 of 2", "l1", w = null, r = null, line = "Set weight and reps first")
    dial(weightSteps = 12, repsSteps = 12)
    assertBoxes(30.0, 12)
    assertSteps(
      mapOf("states.otherRoutineMachine.message" to logSet("states.otherRoutineMachine.message", done1, effort = 8.0)),
    )
  }

  /**
   * F7, its second half: a hold with its own time has no boxes and is logged with Done as today (the row goes as it came).
   * R-1170, X8: the phone asks for the effort ("eRpe"), but a set with no box has no question on the watch.
   */
  @Test
  fun aHoldWithItsOwnTime() {
    give(step("states.timedHold.item"))
    assertShows("Plank", "Set 1 of 1", "h1", w = null, r = null, line = null)
    assertNull("it is logged here, not on the phone", LogMath.onPhone(snap()))
    assertSteps(mapOf("states.timedHold.message" to logSet("states.timedHold.message", done1, effort = null)))
  }
}
