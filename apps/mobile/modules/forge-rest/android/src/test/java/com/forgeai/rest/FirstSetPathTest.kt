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
 * Before R-1164 the watch got an empty row for such a set, and each Done for it was refused (the commit of task 2.1
 * holds the tests of that fault).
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

  private fun find(plan: JSONObject, message: JSONObject): OfflinePlan.Step? =
    OfflinePlan.find(
      plan,
      message.getLong("workout"),
      message.getString("exKey"),
      message.getString("setKey"),
      OfflinePlan.str(message, "values"),
      WearWire.watchLog(message.optJSONObject("log")),
    )

  @Test
  fun theCardOfASetWithNoNumbersGoesToTheWatchWithItsRow() {
    check("item1", path.getJSONObject("item1"), itemOfCard(path.getJSONObject("phoneCard")))
    allAsInTheFile()
  }

  /** Phone app closed, four Dones: each is read, placed, kept once in order with its own time, and names the next set. */
  @Test
  fun eachDoneIsKeptAndNamesTheNextSetWithTheNumbersOfTheSetAbove() {
    val queue = JSONArray()
    val all = path.getJSONArray("queueAll")
    for (n in 1..4) {
      val message = path.getJSONObject("message$n")
      val d = parsed(message)
      assertNotNull("message$n is read", d)
      assertEquals(message.getString("setKey"), d!!.setKey)
      val s = OfflinePlan.find(path.getJSONObject("plan"), d.workout, d.exKey, d.setKey, d.values, d.log)
      assertNotNull("message$n is placed by the plan", s)
      assertEquals(90, s!!.restSec)
      assertTrue("${d.setKey} waits already", !OfflinePlan.alreadyWaiting(queue, s))
      queue.put(OfflinePlan.queueEntry(s, all.getJSONObject(n - 1).getLong("at")))
      assertTrue("${d.setKey} does not wait", OfflinePlan.alreadyWaiting(queue, s))
      if (n == 1) check("queue1", path.getJSONArray("queue1"), JSONArray(queue.toString()))
      val next = OfflinePlan.nextRow(s, queue)
      check("item${n + 1}", path.getJSONObject("item${n + 1}"), item(OfflinePlan.str(s.next, "title")!!, next.text, next.doneJson))
      if (n == 4) assertNull("no row after the last set", next.doneJson)
    }
    check("queueAll", all, queue)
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
