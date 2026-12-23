package com.forgeai.rest

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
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
