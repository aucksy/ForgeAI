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

  /**
   * What the app gets for the watch Done [d] while the app is open (takePendingDone, peekPendingDone): the fields that
   * WearSync.actionIntent and RestCard.doneTapped pass on (never `open`), heard at [at], with nothing waiting before it.
   */
  private fun tap(d: WatchDone, at: Long, card: JSONObject): JSONObject {
    val done = RestCard.PendingDone(d.workout, d.exKey, d.setKey, d.endsAt, at, false, d.label, d.values, d.log)
    val kept = OfflinePlan.place(null, done, OfflinePlan.entryOf(card.getString("done"), null, d.exKey, d.setKey))
    val out = JSONObject()
    for ((k, v) in kept.toMap()) out.put(k, v ?: JSONObject.NULL)
    return out
  }

  /** The plan of a card whose state has no `plan` in the file: its row, with the card's words, and the end row. */
  private fun planOfCard(card: JSONObject): JSONObject {
    val row = JSONObject(card.getString("done")).put("title", card.getString("title")).put("text", card.getString("text")).put("rest", 90)
    val steps = path.getJSONObject("plan").getJSONArray("steps")
    return JSONObject()
      .put("workout", row.getLong("workout"))
      .put("steps", JSONArray().put(row).put(steps.getJSONObject(steps.length() - 1)))
  }

  @Test
  fun theCardOfASetWithNoNumbersGoesToTheWatchWithItsRow() {
    check("item1", path.getJSONObject("item1"), itemOfCard(path.getJSONObject("phoneCard")))
    allAsInTheFile()
  }

  /** Phone app open: the Done of set 1 reaches the app with the watch's numbers and its time. */
  @Test
  fun aDoneWithTheAppOpenGoesToTheApp() {
    val d = parsed(path.getJSONObject("message1"))
    assertNotNull("message1 is read", d)
    check("tap1", path.getJSONObject("tap1"), tap(d!!, path.getJSONObject("tap1").getLong("at"), path.getJSONObject("phoneCard")))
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

  /**
   * Design list J, each state: the item that the watch gets, and its Done with the app open and with the app closed.
   * The numbers go on as the watch sent them: no weight is made up, and pounds stay pounds (the app stores kg).
   */
  @Test
  fun theOtherUserStatesGoTheirWay() {
    val states = path.getJSONObject("states")
    assertEquals("the states of list J", 8, states.length())
    for (name in states.keys()) {
      val state = states.getJSONObject(name)
      val card = state.getJSONObject("card")
      check("$name.item", state.getJSONObject("item"), itemOfCard(card))

      val message = state.getJSONObject("message")
      val d = parsed(message)
      if (d == null) {
        wrong.add("$name: the phone does not read the message")
        continue
      }
      val at = state.getJSONObject("saved").getLong("doneAt")
      // What waits for the app is the row and the numbers of the message, and when the phone heard it.
      val waits = JSONObject(message.toString()).put("at", at)
      waits.remove("open")
      val tapped = JSONObject(waits.toString()).put("open", false).put("endsAt", 0)
      if (!tapped.has("log")) tapped.put("log", JSONObject.NULL)
      check("$name with the app open", tapped, tap(d, at, card))

      val s = OfflinePlan.find(state.optJSONObject("plan") ?: planOfCard(card), d.workout, d.exKey, d.setKey, d.values, d.log)
      if (s == null) {
        wrong.add("$name: the plan does not place the message")
        continue
      }
      val entry = OfflinePlan.queueEntry(s, at)
      check("$name with the app closed", waits, entry)
      val then = state.optJSONObject("next") ?: continue
      val next = OfflinePlan.nextRow(s, JSONArray().put(entry))
      check("$name.next", then, item(OfflinePlan.str(s.next, "title")!!, next.text, next.doneJson))
    }
    allAsInTheFile()
  }

  /** List J: 8 reps typed on the phone, and a machine with no weight for this member: no Done before the weight is set. */
  @Test
  fun aSetThatNeedsAWeightIsNotPlacedWithoutIt() {
    for (name in listOf("repsTyped", "otherRoutineMachine")) {
      val state = path.getJSONObject("states").getJSONObject(name)
      val message = JSONObject(state.getJSONObject("message").toString())
      message.getJSONObject("log").remove("w")
      assertNull(name, find(planOfCard(state.getJSONObject("card")), message))
    }
  }

  @Test
  fun aSetWithNumbersGoesItsWayAsBefore() {
    val known = path.getJSONObject("states").getJSONObject("knownThenNew")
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
