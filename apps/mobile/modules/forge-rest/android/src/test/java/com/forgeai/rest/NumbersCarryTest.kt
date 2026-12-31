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

/**
 * R-1172 (openspec watch-numbers-carry): the next set after a set that was done with other numbers than planned, with
 * the phone app closed. The cases stand in test/fixtures/numbers-carry.json: the app's test (numbersCarry.test.ts) makes
 * `plan` and `from` of each line with the app's own rule, and this test makes `closed` from them. Each line that differs
 * is printed, so that one run shows them all.
 */
class NumbersCarryTest {
  private val table = JSONObject(File("../../../test/fixtures/numbers-carry.json").readText(Charsets.UTF_8))
  private val workout = 1764400000001L
  private val t0 = 1764400120000L

  private fun cases(): List<JSONObject> = table.getJSONArray("cases").let { a -> (0 until a.length()).map { a.getJSONObject(it) } }

  private fun number(o: JSONObject, k: String): Double? = if (o.isNull(k)) null else o.getDouble(k)

  /** The boxes of a set of this case; [w] and [r] null = an empty box. */
  private fun boxes(c: JSONObject, w: Double?, r: Double?): JSONObject {
    val input = c.getJSONObject("input")
    val type = table.getJSONObject("exercises").getJSONObject(input.getString("exercise")).optString("logType", "weight_reps")
    return JSONObject()
      .put("wOn", type in listOf("weight_reps", "weighted", "assisted"))
      .put("rOn", type != "time")
      .put("w", w ?: JSONObject.NULL)
      .put("r", r?.toLong() ?: JSONObject.NULL)
      .put("unit", if (input.getString("units") == "imperial") "lb" else "kg")
      .put("step", 2.5)
      .put("warm", false)
      .put("rpe", false)
      .put("rest", 90)
      .put("wNeed", type == "weight_reps")
  }

  /** The set above as the plan has it, and the row after it, as livePlan.ts writes them. */
  private fun plan(c: JSONObject, set: String): JSONObject {
    val p = c.getJSONObject("plan")
    val text = p.getString("text")
    val above = JSONObject()
      .put("exKey", set.take(1)).put("setKey", set).put("open", false).put("values", JSONObject.NULL).put("label", "Move, the set above")
      .put("title", "Move").put("text", "The set above").put("image", JSONObject.NULL).put("rest", 90)
      .put("watch", JSONObject().put("set", "The set above").put("last", "").put("goal", "").put("entry", boxes(c, 1.0, 1.0)))
    val row = JSONObject()
      .put("exKey", p.getString("set").take(1)).put("setKey", p.getString("set")).put("open", false).put("values", p.getString("values"))
      .put("label", "Move, the next set").put("title", "Move").put("text", text).put("image", JSONObject.NULL).put("rest", 90)
      .put(
        "watch",
        JSONObject().put("set", text.substringBeforeLast(" · ")).put("last", "").put("goal", text.substringAfterLast(" · "))
          .put("entry", boxes(c, number(p, "w"), number(p, "r"))),
      )
    c.optJSONObject("from")?.let { row.put("from", it) }
    return JSONObject().put("workout", workout).put("steps", JSONArray().put(above).put(row))
  }

  /** The numbers of a Done as the phone keeps them; null for a timed set (a Done with no numbers). */
  private fun log(c: JSONObject, d: JSONObject, at: Long): String? {
    if (d.isNull("r")) return null
    val o = JSONObject().put("r", d.getLong("r")).put("unit", if (c.getJSONObject("input").getString("units") == "imperial") "lb" else "kg").put("at", at)
    number(d, "w")?.let { o.put("w", it) }
    return WearWire.watchLog(o)
  }

  /** What the phone names next after the Dones of the case. */
  private fun next(c: JSONObject): OfflinePlan.Next {
    val done = c.getJSONArray("done")
    var queue = JSONArray()
    var step: OfflinePlan.Step? = null
    for (k in 0 until done.length()) {
      val d = done.getJSONObject(k)
      val set = d.getString("set")
      val at = t0 + k * 120_000L
      val first = c.optJSONObject("first")
      val s = OfflinePlan.find(plan(c, set), workout, set.take(1), set, null, log(c, first ?: d, at))
      assertNotNull("${c.getString("about")}: the plan places $set", s)
      queue.put(OfflinePlan.queueEntry(s!!, at))
      step = s
      if (first != null) {
        step = OfflinePlan.find(plan(c, set), workout, set.take(1), set, null, log(c, d, at + 30_000L))
        val fixed = OfflinePlan.corrected(queue, step!!, at + 30_000L)
        assertNotNull("${c.getString("about")}: the second Done corrects the first", fixed)
        queue = fixed!!
      }
    }
    return OfflinePlan.nextRow(step!!, queue)
  }

  /** The line of the case that the phone makes now; null = as in the table. */
  private fun differs(c: JSONObject): String? {
    val closed = c.getJSONObject("closed")
    val p = c.getJSONObject("plan")
    val changed = closed.getString("text") != p.getString("text")
    val n = next(c)
    val row = JSONObject(n.doneJson!!)
    val entry = row.getJSONObject("watch").getJSONObject("entry")
    val is_ = listOf(n.text, number(entry, "w"), number(entry, "r"), row.getJSONObject("watch").getString("goal"), row.getBoolean("open"), OfflinePlan.str(row, "values"))
    // A changed set is only shown: it is open, with no numbers of the plan to save.
    val says = listOf(
      closed.getString("text"), number(closed, "w"), number(closed, "r"), closed.getString("text").substringAfterLast(" · "),
      changed, if (changed) null else p.getString("values"),
    )
    return if (is_ == says) null else "${c.getString("about")} is now $is_\n  and the table says $says"
  }

  private fun allAsInTheTable(list: List<JSONObject>) {
    val wrong = list.mapNotNull { differs(it) }
    assertTrue(wrong.joinToString("\n", prefix = "\n"), wrong.isEmpty())
  }

  @Test
  fun theNextSetTakesTheNumbersThatWereUsed() {
    val list = cases().filter { it.has("from") }
    assertEquals(33, list.size)
    allAsInTheTable(list)
  }

  /** A back-off set, a typed set, a drop set with its own previous drop, a warm-up and a hold never change. */
  @Test
  fun aSetWithItsOwnNumbersStaysAsPlanned() {
    val list = cases().filter { !it.has("from") }
    assertEquals(listOf("back-off", "typed", "own drop set", "warm-up", "hold"), list.map { it.getString("about") })
    allAsInTheTable(list)
  }

  private fun case(about: String): JSONObject = cases().first { it.getString("about") == about }

  /** N11: "Complete set" in the watch's rest notification gets the numbers that the next set shows. */
  @Test
  fun theButtonGetsTheChangedNumbers() {
    for ((about, w, r) in listOf(Triple("C1", 62.5, 8L), Triple("corrected", 57.5, 8L))) {
      val n = next(case(about))
      assertTrue("$about: he sees the numbers before he saves them", n.open)
      assertNull("$about: not the numbers of the plan", n.values)
      assertNotNull("$about: the button has numbers", n.log)
      val log = JSONObject(n.log!!)
      assertEquals(about, w, log.getDouble("w"), 1e-9)
      assertEquals(about, r, log.getLong("r"))
      assertEquals(about, "kg", log.getString("unit"))
    }
    // Reps only: the numbers name no weight.
    val reps = JSONObject(next(case("C12")).log!!)
    assertFalse(reps.has("w"))
    assertEquals(41L, reps.getLong("r"))
  }

  @Test
  fun aSetThatStaysAsPlannedGivesTheButtonNothingNew() {
    for (about in listOf("C5", "back-off")) {
      val c = case(about)
      val n = next(c)
      assertNull(about, n.log)
      assertFalse(about, n.open)
      assertEquals(about, c.getJSONObject("plan").getString("values"), n.values)
    }
  }
}
