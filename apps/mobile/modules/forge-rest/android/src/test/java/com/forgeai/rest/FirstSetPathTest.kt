package com.forgeai.rest

import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * R-1164: the path of a set with no numbers on the phone, the phone's native steps. The input of each step is what the
 * step before it wrote: test/fixtures/first-set-path.json, which the app's test (firstSetPath.test.ts) and the watch's
 * test read too. JSON is compared by value, never as text, and each step that differs is printed with its real JSON.
 *
 * The first four tests are the fault as it is TODAY (task 2.1): the watch gets no row, and a Done for it is refused.
 */
class FirstSetPathTest {
  private val path = JSONObject(File("../../../test/fixtures/first-set-path.json").readText(Charsets.UTF_8))
  private val wrong = ArrayList<String>()

  /** JSON as plain values: numbers by value, and the JSON that stands as text in `done` and `log` read too. */
  private fun plain(v: Any?, key: String = ""): Any? = when (v) {
    null, JSONObject.NULL -> null
    is JSONObject -> {
      val out = LinkedHashMap<String, Any?>()
      for (k in v.keys()) out[k] = plain(v.get(k), k)
      out
    }
    is JSONArray -> (0 until v.length()).map { plain(v.get(it)) }
    is Number -> v.toDouble()
    is String -> if ((key == "done" || key == "log") && v.startsWith("{")) plain(JSONObject(v)) else v
    else -> v
  }

  private fun check(step: String, expected: Any, actual: Any) {
    if (plain(expected) != plain(actual)) wrong.add("$step is now $actual\n  and the path file says $expected")
  }

  /** At the end of a test, so that one run shows every step that differs. */
  private fun allAsInTheFile() = assertTrue(wrong.joinToString("\n", prefix = "\n"), wrong.isEmpty())

  /** The item that WorkoutCard.keep and WearSync.workout make of a card (no gym colour, no settings). */
  private fun item(title: String, text: String, doneJson: String?): JSONObject {
    val lines = WearWire.watchLines(doneJson)
    val row = WearWire.watchRow(doneJson, lines)
    val out = JSONObject()
    for ((k, v) in WearWire.workoutItem(true, WearWire.watchTitle(title, lines, row), text, row, lines, "", false)) out.put(k, v)
    return out
  }

  private fun itemOfCard(card: JSONObject): JSONObject = item(card.getString("title"), card.getString("text"), card.getString("done"))

  private fun parsed(message: JSONObject): WatchDone? = WearWire.parseDone(message.toString().toByteArray(Charsets.UTF_8))

  private fun steps(): JSONArray = path.getJSONObject("plan").getJSONArray("steps")

  private fun find(plan: JSONObject, message: JSONObject): OfflinePlan.Step? =
    OfflinePlan.find(
      plan,
      message.getLong("workout"),
      message.getString("exKey"),
      message.getString("setKey"),
      OfflinePlan.str(message, "values"),
      WearWire.watchLog(message.optJSONObject("log")),
    )

  /** The step of row [at] of the plan, made by hand: today's [OfflinePlan.find] refuses it. */
  private fun step(at: Int): OfflinePlan.Step {
    val s = steps().getJSONObject(at)
    return OfflinePlan.Step(
      path.getJSONObject("plan").getLong("workout"), s.getString("exKey"), s.getString("setKey"),
      null, s.getString("label"), s.getInt("rest"), steps().getJSONObject(at + 1),
      WearWire.watchLog(path.getJSONObject("message${at + 1}").getJSONObject("log")),
    )
  }

  // ------------------------------------------------------------------ the fault as it is today
  @Test
  fun todayTheWatchGetsNoRowForASetWithNoNumbers() {
    val card = path.getJSONObject("phoneCard")
    val done = card.getString("done")
    assertEquals("", WearWire.watchRow(done, WearWire.watchLines(done)))
    // All the rest of the item is right already: only the row is missing.
    check("item1 with an empty row", JSONObject(path.getJSONObject("item1").toString()).put("done", ""), itemOfCard(card))
    allAsInTheFile()
  }

  @Test
  fun todayADoneForASetWithNoNumbersIsRefused() {
    for (n in 1..4) assertNull("message$n", parsed(path.getJSONObject("message$n")))
  }

  @Test
  fun todayThePlanRefusesASetWithNoNumbers() {
    for (n in 1..4) assertNull("message$n", find(path.getJSONObject("plan"), path.getJSONObject("message$n")))
  }

  @Test
  fun todayTheNextRowHasNoNumbersFromTheSetAbove() {
    val s = step(0)
    val next = OfflinePlan.nextRow(s, JSONArray().put(OfflinePlan.queueEntry(s, 1764400120000L)))
    assertEquals("Set 2 of 3 · add reps in the app", next.text)
    val lines = WearWire.watchLines(next.doneJson)
    assertEquals("", lines.goal)
    assertEquals("", lines.entry!!.w)
    assertEquals(-1L, lines.entry!!.r)
  }

  // ------------------------------------------------------------------ right already, and it stays so
  @Test
  fun theQueueKeepsEachDoneOnceInOrderWithItsOwnTime() {
    val queue = JSONArray()
    for (at in 0..3) {
      val s = step(at)
      assertTrue("set ${s.setKey} waits already", !OfflinePlan.alreadyWaiting(queue, s))
      queue.put(OfflinePlan.queueEntry(s, path.getJSONArray("queueAll").getJSONObject(at).getLong("at")))
      if (at == 0) check("queue1", path.getJSONArray("queue1"), JSONArray(queue.toString()))
      assertTrue("set ${s.setKey} does not wait", OfflinePlan.alreadyWaiting(queue, s))
    }
    check("queueAll", path.getJSONArray("queueAll"), queue)
    allAsInTheFile()
  }

  @Test
  fun afterTheLastSetTheWatchGetsAllSetsDone() {
    val s = step(3)
    val next = OfflinePlan.nextRow(s, JSONArray())
    assertNull(next.doneJson)
    check("item5", path.getJSONObject("item5"), item(s.next.getString("title"), next.text, next.doneJson))
    allAsInTheFile()
  }

  @Test
  fun aSetWithNumbersGoesItsWayAsBefore() {
    val states = path.getJSONObject("states")
    val known = states.getJSONObject("knownThenNew")
    check("knownThenNew.item", known.getJSONObject("item"), itemOfCard(known.getJSONObject("card")))
    val hold = states.getJSONObject("timedHold")
    check("timedHold.item", hold.getJSONObject("item"), itemOfCard(hold.getJSONObject("card")))
    allAsInTheFile()
    val message = known.getJSONObject("message")
    val d = parsed(message)
    assertNotNull(d)
    assertEquals("70|10||", d!!.values)
    val s = find(known.getJSONObject("plan"), message)
    assertNotNull(s)
    assertEquals("r1", s!!.setKey)
    assertEquals(90, s.restSec)
    assertEquals("b1", OfflinePlan.str(s.next, "setKey"))
    // Another workout, other numbers than the plan's, or a row that is not in the plan: not placed.
    assertNull(find(known.getJSONObject("plan"), JSONObject(message.toString()).put("workout", 5L)))
    assertNull(find(known.getJSONObject("plan"), JSONObject(message.toString()).put("values", "60|10||")))
    assertNull(find(known.getJSONObject("plan"), JSONObject(message.toString()).put("setKey", "r9")))
  }
}
