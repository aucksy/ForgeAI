package com.forgeai.rest

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** R-1164: a Done with the app closed, by the plan that the app left (livePlan.ts), without a phone or a watch. */
class OfflinePlanTest {
  private val workout = 1764400000001L

  private fun boxes(w: String = "null", r: String = "null", unit: String = "kg", wOn: Boolean = true, wNeed: Boolean = true): String =
    """{"wOn":$wOn,"rOn":true,"w":$w,"r":$r,"unit":"$unit","step":2.5,"warm":false,"rpe":true,"rest":90,"wNeed":$wNeed}"""

  private val kgForm = """{"setKey":"b1","w":"{w} kg × {r}","bare":null}"""

  /** An open row of the plan, set [n] of 3 of the exercise [ex]. */
  private fun openRow(ex: String, set: String, n: Int, from: String = "null", box: String = boxes()): String =
    """{"exKey":"$ex","setKey":"$set","open":true,"values":null,"label":"Bench Press, set $n","title":"Bench Press",""" +
      """"text":"Set $n of 3 · add reps in the app","image":null,"rest":90,"from":$from,""" +
      """"watch":{"set":"Set $n of 3","last":"","goal":"","entry":$box}}"""

  private val end = """{"exKey":null,"setKey":null,"open":false,"values":null,"label":null,"title":"Workout in progress","text":"All sets done · Finish","image":null,"watch":null,"rest":0}"""

  private fun plan(vararg steps: String): JSONObject = JSONObject("""{"workout":$workout,"steps":[${steps.joinToString(",")}]}""")

  private fun find(plan: JSONObject, ex: String, set: String, log: String?): OfflinePlan.Step? =
    OfflinePlan.find(plan, workout, ex, set, null, log)

  private fun log(w: String?, r: Int, unit: String = "kg"): String =
    if (w == null) """{"r":$r,"unit":"$unit","at":1764400120000}""" else """{"w":$w,"r":$r,"rpe":8,"unit":"$unit","at":1764400120000}"""

  /** What comes after a Done for the row [set] with [log], when [before] waited already. */
  private fun next(plan: JSONObject, ex: String, set: String, log: String, before: JSONArray = JSONArray()): OfflinePlan.Next {
    val step = find(plan, ex, set, log)
    assertNotNull("the plan places $set", step)
    return OfflinePlan.nextRow(step!!, before.put(OfflinePlan.queueEntry(step, 1764400120000L)))
  }

  // ------------------------------------------------------------------ which row
  @Test
  fun aSetWithNoNumbersIsTakenOnlyWithTheNumbersOfTheWatch() {
    val p = plan(openRow("bench", "b1", 1), end)
    assertNull("no numbers", find(p, "bench", "b1", null))
    assertNull("no numbers", find(p, "bench", "b1", ""))
    val s = find(p, "bench", "b1", log("60", 8))
    assertNotNull(s)
    assertEquals("b1", s!!.setKey)
    assertNull(s.values)
    assertEquals(90, s.restSec)
    assertEquals(log("60", 8), s.log)
    assertEquals(true, s.entry?.wNeed)
    // 0 kg is a weight; 0 reps are no reps.
    assertNotNull(find(p, "bench", "b1", log("0", 8)))
    assertNull(find(p, "bench", "b1", log("60", 0)))
  }

  @Test
  fun aSetThatNeedsAWeightIsNotTakenWithRepsAlone() {
    assertNull(find(plan(openRow("bench", "b1", 1), end), "bench", "b1", log(null, 8)))
    // A set that does not need the weight (added weight, reps only) is taken.
    assertNotNull(find(plan(openRow("pull", "u1", 1, box = boxes(wNeed = false)), end), "pull", "u1", log(null, 8)))
    assertTrue(OfflinePlan.canSave(null, log(null, 8)))
    assertTrue(!OfflinePlan.canSave(null, "not json"))
  }

  @Test
  fun aDoneForAnotherWorkoutOrRowIsNeverPlaced() {
    val p = plan(openRow("bench", "b1", 1), end)
    assertNull(OfflinePlan.find(p, workout + 1L, "bench", "b1", null, log("60", 8)))
    assertNull(OfflinePlan.find(p, 0L, "bench", "b1", null, log("60", 8)))
    assertNull(find(p, "push", "b1", log("60", 8)))
    assertNull(find(p, "bench", "b2", log("60", 8)))
    // The card that he tapped named other numbers than the plan.
    assertNull(OfflinePlan.find(p, workout, "bench", "b1", "50|8||", log("60", 8)))
    // The last row of the plan has no row after it: the phone cannot name the next set.
    assertNull(find(plan(openRow("bench", "b1", 1)), "bench", "b1", log("60", 8)))
  }

  // ------------------------------------------------------------------ what comes next
  @Test
  fun theNextSetTakesTheNumbersOfTheSetAbove() {
    val p = plan(openRow("bench", "b1", 1), openRow("bench", "b2", 2, kgForm), end)
    val n = next(p, "bench", "b1", log("60", 8))
    assertEquals("Set 2 of 3 · 60 kg × 8", n.text)
    val lines = WearWire.watchLines(n.doneJson)
    assertEquals("60 kg × 8", lines.goal)
    assertEquals("60", lines.entry!!.w)
    assertEquals(8L, lines.entry!!.r)
    // It is still a set that nobody did: open, with no numbers to save.
    val row = JSONObject(n.doneJson!!)
    assertEquals("b2", row.getString("setKey"))
    assertTrue(row.getBoolean("open"))
    assertTrue(row.isNull("values"))
    // The plan itself is not changed.
    assertTrue(p.getJSONArray("steps").getJSONObject(1).getJSONObject("watch").getJSONObject("entry").isNull("w"))
  }

  @Test
  fun withoutASetAboveNothingChanges() {
    val n = next(plan(openRow("bench", "b1", 1), openRow("bench", "b2", 2), end), "bench", "b1", log("60", 8))
    assertEquals("Set 2 of 3 · add reps in the app", n.text)
    val lines = WearWire.watchLines(n.doneJson)
    assertEquals("", lines.goal)
    assertEquals("", lines.entry!!.w)
    assertEquals(-1L, lines.entry!!.r)
  }

  @Test
  fun otherUnitsAreNeverCopied() {
    val p = plan(openRow("bench", "b1", 1), openRow("bench", "b2", 2, kgForm), end)
    val n = next(p, "bench", "b1", log("135", 5, "lb"))
    assertEquals("Set 2 of 3 · add reps in the app", n.text)
    assertEquals("", WearWire.watchLines(n.doneJson).entry!!.w)
    assertEquals(-1L, WearWire.watchLines(n.doneJson).entry!!.r)
  }

  @Test
  fun addedWeightLeftEmptyStaysEmpty() {
    val from = """{"setKey":"u1","w":"+{w} kg × {r}","bare":"{reps}"}"""
    val box = boxes(wNeed = false)
    val p = plan(openRow("pull", "u1", 1, box = box), openRow("pull", "u2", 2, from, box), end)
    val n = next(p, "pull", "u1", log(null, 8))
    assertEquals("Set 2 of 3 · 8 reps", n.text)
    val lines = WearWire.watchLines(n.doneJson)
    assertEquals("8 reps", lines.goal)
    assertEquals("", lines.entry!!.w)
    assertEquals(8L, lines.entry!!.r)
  }

  @Test
  fun aRowWithANumberOfItsOwnKeepsItAndTakesNothing() {
    // The boxes must never say other numbers than the words.
    val p = plan(openRow("bench", "b1", 1), openRow("bench", "b2", 2, kgForm, boxes(w = "40")), end)
    val n = next(p, "bench", "b1", log("60", 8))
    assertEquals("Set 2 of 3 · add reps in the app", n.text)
    val lines = WearWire.watchLines(n.doneJson)
    assertEquals("", lines.goal)
    assertEquals("40", lines.entry!!.w)
    assertEquals(-1L, lines.entry!!.r)
  }

  @Test
  fun inASupersetTheNumbersComeFromTheSameExercise() {
    val rowForm = """{"setKey":"r1","w":"{w} kg × {r}","bare":null}"""
    val p = plan(openRow("bench", "b1", 1), openRow("row", "r1", 1), openRow("bench", "b2", 2, kgForm), openRow("row", "r2", 2, rowForm), end)
    val queue = JSONArray()
    // Another workout with the same keys never gives its numbers.
    queue.put(JSONObject("""{"workout":5,"exKey":"bench","setKey":"b1","at":1}""").put("log", log("100", 1)))
    val first = next(p, "bench", "b1", log("60", 8), queue)
    assertEquals("Set 1 of 3 · add reps in the app", first.text)
    val second = next(p, "row", "r1", log("40", 10), queue)
    assertEquals("Set 2 of 3 · 60 kg × 8", second.text)
    assertEquals("60", WearWire.watchLines(second.doneJson).entry!!.w)
    assertEquals("b2", JSONObject(second.doneJson!!).getString("setKey"))
    val third = next(p, "bench", "b2", log("60", 7), queue)
    assertEquals("Set 2 of 3 · 40 kg × 10", third.text)
  }

  @Test
  fun aSetAboveThatDoesNotWaitHereGivesNothing() {
    // The app took it already (and did not give a new plan yet): empty boxes, never a guess.
    val s = find(plan(openRow("bench", "b1", 1), openRow("bench", "b2", 2, kgForm), end), "bench", "b1", log("60", 8))!!
    assertEquals("Set 2 of 3 · add reps in the app", OfflinePlan.nextRow(s, JSONArray()).text)
  }

  /** R-1172: a plan from before the update names the set above of a row with numbers, but not how it changes: nothing changes. */
  @Test
  fun aPlanWithoutTheAnswersStaysAsToday() {
    fun known(set: String, n: Int, from: String): String =
      """{"exKey":"bench","setKey":"$set","open":false,"values":"60|8||","label":"Bench Press, set $n","title":"Bench Press",""" +
        """"text":"Set $n of 3 · 60 kg × 8","image":null,"rest":90,"from":$from,""" +
        """"watch":{"set":"Set $n of 3","last":"","goal":"60 kg × 8","entry":${boxes(w = "60", r = "8")}}}"""
    val n = next(plan(known("b1", 1, "null"), known("b2", 2, kgForm), end), "bench", "b1", log("62.5", 8))
    assertEquals("Set 2 of 3 · 60 kg × 8", n.text)
    assertFalse(n.open)
    assertEquals("60|8||", n.values)
    assertNull(n.log)
    val lines = WearWire.watchLines(n.doneJson)
    assertEquals("60 kg × 8", lines.goal)
    assertEquals("60", lines.entry!!.w)
    assertEquals(8L, lines.entry!!.r)
    val row = JSONObject(n.doneJson!!)
    assertFalse(row.getBoolean("open"))
    assertEquals("60|8||", row.getString("values"))
  }

  // ------------------------------------------------------------------ a second Done for the same set
  private val t0 = 1764400120000L

  /** The numbers of a watch Done at [at]; [w] or [rpe] null = not in it. */
  private fun said(w: Double?, r: Int, at: Long, rpe: Int? = null, unit: String = "kg"): String {
    val o = JSONObject().put("r", r).put("unit", unit).put("at", at)
    if (w != null) o.put("w", w)
    if (rpe != null) o.put("rpe", rpe)
    return o.toString()
  }

  private val needsWeight = WearWire.entry(JSONObject(boxes()))
  private val noWeightNeeded = WearWire.entry(JSONObject(boxes(wNeed = false)))

  private fun step(set: String, log: String?, ex: String = "bench", inWorkout: Long = workout): OfflinePlan.Step =
    OfflinePlan.Step(inWorkout, ex, set, null, "Bench Press", 90, JSONObject(openRow("bench", "b2", 2, kgForm)), log, needsWeight)

  private fun assertSaid(log: String?, w: Double, r: Int, at: Long) {
    assertNotNull("there are numbers", log)
    val o = JSONObject(log!!)
    assertEquals(w, o.getDouble("w"), 0.0)
    assertEquals(r, o.getInt("r"))
    assertEquals(at, o.getLong("at"))
  }

  @Test
  fun theSameRowWaitsOnce() {
    val queue = JSONArray().put(OfflinePlan.queueEntry(step("b1", said(60.0, 8, t0)), t0))
    assertTrue(OfflinePlan.alreadyWaiting(queue, step("b1", said(60.0, 8, t0))))
    assertFalse("another set", OfflinePlan.alreadyWaiting(queue, step("b2", said(60.0, 8, t0))))
    assertFalse("another exercise", OfflinePlan.alreadyWaiting(queue, step("b1", said(60.0, 8, t0), ex = "row")))
    assertFalse("another workout", OfflinePlan.alreadyWaiting(queue, step("b1", said(60.0, 8, t0), inWorkout = workout + 1L)))
    assertFalse("nothing waits", OfflinePlan.alreadyWaiting(JSONArray(), step("b1", said(60.0, 8, t0))))
  }

  @Test
  fun newNumbersKeepTheTimeOfTheFirstDone() {
    val first = said(60.0, 8, t0, rpe = 8)
    assertSaid(OfflinePlan.fixLog(needsWeight, first, said(62.5, 8, t0 + 40_000L, rpe = 9)), 62.5, 8, t0)
    // Other numbers and no effort this time: the first effort stays.
    val noEffort = OfflinePlan.fixLog(needsWeight, first, said(62.5, 8, t0 + 40_000L))
    assertSaid(noEffort, 62.5, 8, t0)
    assertEquals(8.0, JSONObject(noEffort!!).getDouble("rpe"), 0.0)
    // Only the effort is another one, or only the units.
    assertEquals(9.0, JSONObject(OfflinePlan.fixLog(needsWeight, first, said(60.0, 8, t0 + 1L, rpe = 9))!!).getDouble("rpe"), 0.0)
    assertEquals("lb", JSONObject(OfflinePlan.fixLog(needsWeight, first, said(60.0, 8, t0 + 1L, unit = "lb"))!!).getString("unit"))
  }

  @Test
  fun theSameNumbersOrAMissingOneCorrectNothing() {
    val first = said(60.0, 8, t0, rpe = 8)
    assertNull("the same numbers at another time", OfflinePlan.fixLog(needsWeight, first, said(60.0, 8, t0 + 40_000L, rpe = 8)))
    assertNull("the same numbers and no effort now", OfflinePlan.fixLog(needsWeight, first, said(60.0, 8, t0 + 40_000L)))
    assertNull("no watch numbers", OfflinePlan.fixLog(needsWeight, first, null))
    assertNull("no weight, and this set needs one", OfflinePlan.fixLog(needsWeight, first, said(null, 9, t0 + 40_000L)))
    assertNotNull("no weight, and this set needs none", OfflinePlan.fixLog(noWeightNeeded, first, said(null, 9, t0 + 40_000L)))
  }

  @Test
  fun firstNumbersThatAreNotThereOrDoNotReadBackAreCorrected() {
    assertSaid(OfflinePlan.fixLog(needsWeight, null, said(60.0, 8, t0)), 60.0, 8, t0)
    assertSaid(OfflinePlan.fixLog(needsWeight, "not json", said(60.0, 8, t0)), 60.0, 8, t0)
  }

  @Test
  fun aSecondDoneCorrectsTheSetThatWaits() {
    val queue = JSONArray().put(OfflinePlan.queueEntry(step("b1", said(60.0, 8, t0)), t0))
    val again = step("b1", said(62.5, 8, t0 + 40_000L))
    val fixed = OfflinePlan.corrected(queue, again, t0 + 40_000L)
    assertNotNull(fixed)
    assertEquals("one set, not two", 1, fixed!!.length())
    assertSaid(fixed.getJSONObject(0).getString("log"), 62.5, 8, t0)
    assertEquals("its own time stays", t0, fixed.getJSONObject(0).getLong("at"))
    assertEquals("b1", fixed.getJSONObject(0).getString("setKey"))
    // The next set follows the corrected numbers.
    val next = OfflinePlan.nextRow(again, fixed)
    assertEquals("Set 2 of 3 · 62.5 kg × 8", next.text)
    assertEquals("62.5", WearWire.watchLines(next.doneJson).entry!!.w)
    assertEquals(8L, WearWire.watchLines(next.doneJson).entry!!.r)
    // The queue that was read is not changed: it counts when the new one is written.
    assertSaid(queue.getJSONObject(0).getString("log"), 60.0, 8, t0)
  }

  @Test
  fun aSecondDoneCorrectsForFortyFiveSeconds() {
    val queue = JSONArray().put(OfflinePlan.queueEntry(step("b1", said(60.0, 8, t0)), t0))
    val again = step("b1", said(62.5, 8, t0 + 40_000L))
    assertNotNull("exactly 45 seconds", OfflinePlan.corrected(queue, again, t0 + 45_000L))
    assertNull("1 ms more", OfflinePlan.corrected(queue, again, t0 + 45_001L))
    assertNull("90 seconds", OfflinePlan.corrected(queue, again, t0 + 90_000L))
    assertNull("the clock went back", OfflinePlan.corrected(queue, again, t0 - 1L))
    assertNull("the same numbers", OfflinePlan.corrected(queue, step("b1", said(60.0, 8, t0 + 40_000L)), t0 + 40_000L))
    assertNull("nothing waits", OfflinePlan.corrected(JSONArray(), again, t0 + 40_000L))
  }

  @Test
  fun onlyTheNewestSetIsCorrected() {
    val queue = JSONArray()
      .put(OfflinePlan.queueEntry(step("b1", said(60.0, 8, t0)), t0))
      .put(OfflinePlan.queueEntry(step("b2", said(60.0, 7, t0 + 10_000L)), t0 + 10_000L))
    assertNull("set 1 again", OfflinePlan.corrected(queue, step("b1", said(62.5, 8, t0 + 20_000L)), t0 + 20_000L))
    assertNull("another workout", OfflinePlan.corrected(queue, step("b2", said(62.5, 7, t0 + 20_000L), inWorkout = workout + 1L), t0 + 20_000L))
    val fixed = OfflinePlan.corrected(queue, step("b2", said(62.5, 7, t0 + 20_000L)), t0 + 20_000L)
    assertSaid(fixed!!.getJSONObject(0).getString("log"), 60.0, 8, t0)
    assertSaid(fixed.getJSONObject(1).getString("log"), 62.5, 7, t0 + 10_000L)
  }

  // ------------------------------------------------------------------ a set that he unticked
  @Test
  fun aTakenSetThatTheNewPlanNamesMayBeLoggedAgain() {
    val b1 = OfflineTick.keyOf(workout, "bench", "b1")
    val b2 = OfflineTick.keyOf(workout, "bench", "b2")
    val otherWorkout = OfflineTick.keyOf(workout + 1L, "bench", "b2")
    val otherExercise = OfflineTick.keyOf(workout, "row", "b2")
    // He unticked set 2: the app names it again. The end row of the plan names no set.
    val p = plan(openRow("bench", "b2", 2), openRow("bench", "b3", 3), end)
    assertEquals(listOf(b1, otherWorkout, otherExercise), OfflinePlan.forgetTaken(listOf(b1, b2, otherWorkout, otherExercise), p))
    assertEquals("nothing of the plan was taken", listOf(b1), OfflinePlan.forgetTaken(listOf(b1), p))
    assertEquals("a plan with no rows", listOf(b1, b2), OfflinePlan.forgetTaken(listOf(b1, b2), JSONObject("""{"workout":$workout}""")))
    assertEquals(emptyList<String>(), OfflinePlan.forgetTaken(emptyList(), p))
  }

  // ------------------------------------------------------------------ a set stays until the app has saved it (R-1175)
  /** A set in the list; [byApp] = the open app put it there. */
  private fun entry(set: String, at: Long, byApp: Boolean = false, inWorkout: Long = workout): JSONObject =
    OfflinePlan.queueEntry(step(set, said(60.0, 8, at), inWorkout = inWorkout), at).apply { if (byApp) put("byApp", true) }

  private fun listOfSets(vararg sets: JSONObject): JSONArray = JSONArray().apply { sets.forEach { put(it) } }

  /** The sets of [queue] as "row at", with "app" behind the ones of the open app. */
  private fun names(queue: JSONArray): List<String> = (0 until queue.length()).map {
    val q = queue.getJSONObject(it)
    "${q.getString("setKey")} ${q.getLong("at") - t0}" + if (q.optBoolean("byApp", false)) " app" else ""
  }

  @Test
  fun aKeptDoneStandsOnceAtTheEnd() {
    val queue = listOfSets(entry("b1", t0), entry("b2", t0 + 1L))
    assertEquals(listOf("b1 0", "b2 1", "b3 5 app"), names(OfflinePlan.kept(queue, entry("b3", t0 + 5L), 100)!!))
    assertEquals("one entry for each row", listOf("b2 1", "b1 9 app"), names(OfflinePlan.kept(queue, entry("b1", t0 + 9L), 100)!!))
    assertEquals("the same keys in another workout are another row", 3, OfflinePlan.kept(queue, entry("b1", t0, inWorkout = workout + 1L), 100)!!.length())
    assertNull("no row", OfflinePlan.kept(queue, JSONObject().put("workout", workout).put("setKey", "b1"), 100))
  }

  @Test
  fun aFullListKeepsNoMore() {
    val queue = listOfSets(entry("b1", t0), entry("b2", t0 + 1L))
    assertNull(OfflinePlan.kept(queue, entry("b3", t0 + 5L), 2))
    assertEquals("a row that is there already takes no new place", listOf("b1 0", "b2 9 app"), names(OfflinePlan.kept(queue, entry("b2", t0 + 9L), 2)!!))
  }

  /** What the app says about a set that it saved ([done]) or will not save. */
  private fun given(set: String, at: Long, done: Boolean): JSONObject =
    JSONObject().put("workout", workout).put("exKey", "bench").put("setKey", set).put("at", at).put("done", done)

  @Test
  fun forgetTakesOnlyTheGivenOnes() {
    val queue = listOfSets(entry("b1", t0), entry("b2", t0 + 1L), entry("b2", t0 + 2L), entry("b3", t0 + 3L))
    val (left, ticked) = OfflinePlan.forget(queue, listOfSets(given("b1", t0, true), given("b2", t0 + 1L, true)))
    assertEquals("another time is another Done", listOf("b2 2", "b3 3"), names(left))
    assertEquals(listOf(OfflineTick.keyOf(workout, "bench", "b1"), OfflineTick.keyOf(workout, "bench", "b2")), ticked)
    assertEquals("nothing given: all stay", 4, OfflinePlan.forget(queue, JSONArray()).first.length())
  }

  @Test
  fun anUntickedSetMayBeLoggedAgain() {
    val (left, ticked) = OfflinePlan.forget(listOfSets(entry("b1", t0)), listOfSets(given("b1", t0, false)))
    assertEquals(0, left.length())
    assertTrue("it is not remembered as taken", ticked.isEmpty())
  }

  @Test
  fun anEntryWithNoRowGoes() {
    val noRow = JSONObject().put("workout", workout).put("setKey", "b1").put("at", t0)
    val noWorkout = JSONObject().put("exKey", "bench").put("setKey", "b1").put("at", t0)
    assertEquals(listOf("b2 1"), names(OfflinePlan.forget(listOfSets(noRow, noWorkout, entry("b2", t0 + 1L)), JSONArray()).first))
  }

  @Test
  fun aNewDoneTakesThePlaceOfTheAppsOwn() {
    val again = step("b1", said(62.5, 8, t0 + 20_000L))
    val queue = listOfSets(entry("b1", t0, byApp = true), entry("b2", t0 + 1L, byApp = true), entry("b3", t0 + 2L))
    val left = OfflinePlan.withoutApps(queue, again)
    assertEquals(listOf("b2 1 app", "b3 2"), names(left))
    assertFalse("so it is a first Done, with its rest", OfflinePlan.alreadyWaiting(left, again))
    assertNull("and not a correction", OfflinePlan.corrected(left, again, t0 + 20_000L))
    // The closed phone took the first Done itself: it stays, and the second one corrects it, as before.
    val own = OfflinePlan.withoutApps(listOfSets(entry("b1", t0)), again)
    assertEquals(listOf("b1 0"), names(own))
    assertNotNull(OfflinePlan.corrected(own, again, t0 + 20_000L))
  }

  @Test
  fun anEmptyEffortIsNoEffort() {
    val first = """{"w":60,"r":8,"rpe":null,"unit":"kg","at":$t0}"""
    val fixed = OfflinePlan.fixLog(needsWeight, first, said(62.5, 8, t0 + 20_000L))
    assertSaid(fixed, 62.5, 8, t0)
    assertTrue(JSONObject(fixed!!).isNull("rpe"))
    val queue = listOfSets(entry("b1", t0).put("log", first))
    val left = OfflinePlan.corrected(queue, step("b1", said(62.5, 8, t0 + 20_000L)), t0 + 20_000L)
    assertSaid(left!!.getJSONObject(0).getString("log"), 62.5, 8, t0)
    assertNull("the same numbers", OfflinePlan.fixLog(needsWeight, first, said(60.0, 8, t0 + 20_000L)))
  }

  // ------------------------------------------------------------------ a Done that the plan cannot place
  private fun waits(set: String, log: String?, at: Long, ex: String = "bench", inWorkout: Long = workout, open: Boolean = false): RestCard.PendingDone =
    RestCard.PendingDone(inWorkout, ex, set, 0L, at, open, "Bench Press, $set", null, log)

  @Test
  fun aSecondDoneSoonAfterCorrectsTheOneThatWaits() {
    val first = waits("b4", said(65.0, 6, t0), t0)
    val kept = OfflinePlan.place(first, waits("b4", said(65.0, 5, t0 + 40_000L), t0 + 40_000L), needsWeight)
    assertSaid(kept.log, 65.0, 5, t0)
    assertEquals(t0, kept.at)
    // Exactly 45 seconds counts as a correction, 1 ms more does not.
    assertSaid(OfflinePlan.place(first, waits("b4", said(65.0, 5, t0 + 45_000L), t0 + 45_000L), needsWeight).log, 65.0, 5, t0)
    assertEquals(first, OfflinePlan.place(first, waits("b4", said(65.0, 5, t0 + 45_001L), t0 + 45_001L), needsWeight))
    // The same numbers again: nothing changes.
    assertEquals(first, OfflinePlan.place(first, waits("b4", said(65.0, 6, t0 + 40_000L), t0 + 40_000L), needsWeight))
  }

  @Test
  fun theFirstCompleteDoneStays() {
    val first = waits("b4", said(65.0, 6, t0), t0)
    assertEquals("90 seconds later", first, OfflinePlan.place(first, waits("b4", said(70.0, 5, t0 + 90_000L), t0 + 90_000L), needsWeight))
    assertEquals("another set", first, OfflinePlan.place(first, waits("b5", said(70.0, 5, t0 + 20_000L), t0 + 20_000L), needsWeight))
    assertEquals("another exercise", first, OfflinePlan.place(first, waits("b4", said(70.0, 5, t0 + 20_000L), t0 + 20_000L, ex = "row"), needsWeight))
    for (after in listOf(20_000L, 180_000L)) {
      assertEquals("one without watch numbers", first, OfflinePlan.place(first, waits("b4", null, t0 + after), needsWeight))
      assertEquals("one that only opens the app", first, OfflinePlan.place(first, waits("b4", null, t0 + after, open = true), needsWeight))
    }
    // A hold without watch numbers can be saved, so another set does not take its place.
    val hold = waits("h1", null, t0, ex = "plank")
    assertEquals(hold, OfflinePlan.place(hold, waits("b4", said(65.0, 6, t0 + 60_000L), t0 + 60_000L), needsWeight))
  }

  @Test
  fun theNewDoneTakesThePlaceOfOneThatIsOver() {
    val first = waits("b4", said(65.0, 6, t0), t0)
    val other = waits("c1", said(20.0, 10, t0 + 60_000L), t0 + 60_000L, inWorkout = workout + 1L)
    assertEquals("nothing waits", first, OfflinePlan.place(null, first, needsWeight))
    assertEquals("another workout", other, OfflinePlan.place(first, other, needsWeight))
    val threeHours = 3L * 60L * 60_000L
    val old = waits("b5", said(70.0, 5, t0 + threeHours + 1L), t0 + threeHours + 1L)
    assertEquals("older than 3 hours", old, OfflinePlan.place(first, old, needsWeight))
    assertEquals("exactly 3 hours", first, OfflinePlan.place(first, old.copy(at = t0 + threeHours), needsWeight))
    val back = waits("b5", said(70.0, 5, t0 - 1L), t0 - 1L)
    assertEquals("the clock went back", back, OfflinePlan.place(first, back, needsWeight))
    val opened = waits("b4", null, t0, open = true)
    val next = waits("b5", said(70.0, 5, t0 + 60_000L), t0 + 60_000L)
    assertEquals("the first one only opens the app", next, OfflinePlan.place(opened, next, needsWeight))
  }

  @Test
  fun aDoneThatCouldNotBeSavedGivesWayToACompleteOne() {
    val complete = waits("b4", said(60.0, 8, t0 + 180_000L), t0 + 180_000L)
    val noWeight = waits("b4", said(null, 8, t0), t0)
    assertEquals("the first one lacks the weight", complete, OfflinePlan.place(noWeight, complete, needsWeight))
    assertEquals("the first one has no watch numbers", complete, OfflinePlan.place(waits("b4", null, t0), complete, needsWeight))
    // The weight is not needed: the first one is complete, and it stays.
    assertEquals(noWeight, OfflinePlan.place(noWeight, complete, noWeightNeeded))
  }

  @Test
  fun theBoxesOfASetComeFromTheCardAndElseFromThePlan() {
    val p = plan(openRow("bench", "b1", 1), openRow("pull", "u1", 1, box = boxes(wNeed = false)), end)
    assertEquals(true, OfflinePlan.entryOf(null, p, "bench", "b1")?.wNeed)
    assertEquals(false, OfflinePlan.entryOf("not json", p, "pull", "u1")?.wNeed)
    // The card still names a set that the plan does not have.
    assertEquals(true, OfflinePlan.entryOf(openRow("bench", "b9", 9), p, "bench", "b9")?.wNeed)
    assertEquals("the card names another set", false, OfflinePlan.entryOf(openRow("bench", "b9", 9), p, "pull", "u1")?.wNeed)
    assertNull(OfflinePlan.entryOf(null, p, "bench", "b7"))
    assertNull(OfflinePlan.entryOf(null, null, "bench", "b1"))
  }

  // ------------------------------------------------------------------ the words
  @Test
  fun theWordsAreTheOnesOfTheApp() {
    val lines = JSONObject(File("../../../test/fixtures/first-set-path.json").readText(Charsets.UTF_8)).getJSONArray("words")
    assertTrue(lines.length() > 0)
    val wrong = ArrayList<String>()
    for (k in 0 until lines.length()) {
      val line = lines.getJSONObject(k)
      val said = OfflinePlan.words(line.getJSONObject("form"), line)
      if (said != line.getString("out")) wrong.add("line $k says \"$said\" and the path file says \"${line.getString("out")}\"")
    }
    assertTrue(wrong.joinToString("\n", prefix = "\n"), wrong.isEmpty())
  }

  @Test
  fun aWeightHasAtMostTwoDecimalsInKgAndOneInLb() {
    val kg = JSONObject(kgForm)
    assertEquals("61.24 kg × 5", OfflinePlan.words(kg, JSONObject("""{"w":61.2352,"r":5,"unit":"kg"}""")))
    val lb = JSONObject("""{"setKey":"b1","w":"{w} lb × {r}","bare":null}""")
    assertEquals("134.5 lb × 5", OfflinePlan.words(lb, JSONObject("""{"w":134.48,"r":5,"unit":"lb"}""")))
    assertEquals("135 lb × 5", OfflinePlan.words(lb, JSONObject("""{"w":134.99,"r":5,"unit":"lb"}""")))
  }

  @Test
  fun noWordsWithoutTheNumberThatTheyNeed() {
    assertEquals("", OfflinePlan.words(JSONObject(kgForm), JSONObject("""{"r":8,"unit":"kg"}""")))
    assertEquals("", OfflinePlan.words(JSONObject(kgForm), JSONObject("""{"w":60,"unit":"kg"}""")))
    assertEquals("", OfflinePlan.words(JSONObject("""{"setKey":"h1","w":null,"bare":null}"""), JSONObject("""{"r":8,"unit":"kg"}""")))
  }
}
