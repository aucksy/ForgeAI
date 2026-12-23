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

  /** He taps the weight and turns the crown [weightSteps], then the reps and [repsSteps]. */
  private fun dial(weightSteps: Int, repsSteps: Int) {
    val e = snap().entry!!
    val row = key()
    ui = LogFlow.tapWeight(ui, e, row, done1)
    ui = LogFlow.crown(ui, e, row, weightSteps, done1)
    ui = LogFlow.tapReps(ui, e, row, done1)
    ui = LogFlow.crown(ui, e, row, repsSteps, done1)
  }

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
      val d = differences(name, path.getJSONObject(name), got)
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
   * The fault of R-1164: the phone app of today names no row for a set with no numbers. He sets 60 kg and 8 reps with
   * the crown, Done stays grey, and no line says why.
   */
  @Test
  fun todaysItem() {
    give(JSONObject(path.getJSONObject("item1").toString()).put("done", ""))
    assertEquals("Bench Press", snap().title)
    assertNotNull("the boxes show", snap().entry)
    assertNull("an empty weight", weightShown())
    assertNull("empty reps", repsShown())
    assertEquals("Set weight and reps first", missing())
    dial(weightSteps = 24, repsSteps = 8)
    assertEquals(60.0, weightShown()!!, 1e-9)
    assertEquals(8, repsShown())
    assertFalse("Done stays grey", canLog())
    assertNull("and nothing says why", missing())
    assertNull("a tap keeps no set", LogFlow.hold(ui, snap(), done1))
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
}
