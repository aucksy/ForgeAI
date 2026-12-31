package com.forgeai.crash

import android.content.Context
import android.content.SharedPreferences
import androidx.test.core.app.ApplicationProvider
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.IOException
import java.io.InputStream

/** R-1139 (design D1): which ends of the app are crashes. */
@RunWith(RobolectricTestRunner::class)
class ExitReadTest {
  private val app = "com.mettleup.app"
  private lateinit var prefs: SharedPreferences

  @Before fun start() {
    prefs = ApplicationProvider.getApplicationContext<Context>().getSharedPreferences("test_exits", Context.MODE_PRIVATE)
    prefs.edit().clear().commit()
  }

  private fun exit(
    reason: Int,
    importance: Int = 100,
    at: Long = 150,
    process: String = app,
    status: Int = 0,
    summary: ByteArray? = "0.87.0".toByteArray(),
    trace: () -> InputStream? = { null },
  ) = ExitRead.Exit(process, reason, status, importance, at, summary, trace)

  private fun stamp(at: Long) {
    prefs.edit().putLong(ExitRead.STAMP, at).commit()
  }

  private fun read(now: Long, vararg exits: ExitRead.Exit): List<JSONObject> =
    ExitRead.read(prefs, app, now) { exits.toList() }.map { JSONObject(it) }

  @Test fun each_reason_from_0_to_18_with_the_app_on_the_screen() {
    val told = mapOf(3 to "memory", 5 to "native", 6 to "frozen", 7 to "start", 17 to "memory")
    for (reason in 0..18) {
      val line = ExitRead.lineOf(exit(reason))
      assertEquals("reason $reason", told[reason], line?.let { JSONObject(it).getString("kind") })
    }
  }

  @Test fun memory_full_in_the_background_is_normal() {
    for (reason in listOf(3, 17)) for (importance in listOf(125, 200, 400)) {
      assertNull(ExitRead.lineOf(exit(reason, importance)))
    }
  }

  @Test fun the_place_word_says_whether_the_app_was_on_the_screen() {
    fun where(reason: Int, importance: Int) = JSONObject(ExitRead.lineOf(exit(reason, importance))!!).getString("where")
    assertEquals("on screen", where(5, 100))
    assertEquals("in the background", where(5, 400))
    assertEquals("in the background", where(6, 125))
    assertEquals("", where(7, 100))
  }

  @Test fun no_stamp_tells_no_exit_of_an_older_version_and_sets_it() {
    assertTrue(read(200, exit(5, summary = null), exit(6, summary = ByteArray(0)), exit(5, summary = "not ours".toByteArray())).isEmpty())
    assertEquals(200L, prefs.getLong(ExitRead.STAMP, 0))
  }

  @Test fun no_stamp_tells_the_crash_that_ended_the_first_start_of_this_version_once() {
    val exits = arrayOf(exit(5, at = 150), exit(5, at = 120, summary = null), exit(6, at = 250), exit(5, at = 140, process = "$app:other"))
    val told = read(200, *exits)
    assertEquals(listOf(150L), told.map { it.getLong("at") })
    assertEquals("0.87.0", told[0].getString("app"))
    // The one of 250 lies after this read; the next read tells it, and none a second time.
    assertEquals(listOf(250L), read(300, *exits).map { it.getLong("at") })
    assertTrue(read(400, *exits).isEmpty())
  }

  @Test fun only_new_exits_of_the_main_process_oldest_first_and_each_once() {
    stamp(100)
    val exits = arrayOf(exit(5, at = 180), exit(6, at = 150), exit(5, at = 100), exit(5, at = 160, process = "$app:other"))
    assertEquals(listOf(150L, 180L), read(200, *exits).map { it.getLong("at") })
    assertTrue(read(300, *exits).isEmpty())
  }

  @Test fun the_stamp_is_written_before_a_trace_is_opened() {
    stamp(100)
    var atOpen = 0L
    read(200, exit(6, trace = {
      atOpen = prefs.getLong(ExitRead.STAMP, 0)
      null
    }))
    assertEquals(200L, atOpen)
  }

  @Test fun a_clock_that_was_wrong_heals_and_tells_nothing_twice() {
    stamp(9_000)
    val e = exit(5, at = 150)
    assertTrue(read(200, e).isEmpty())
    assertEquals(1, read(400, e, exit(5, at = 300)).size)
    assertTrue(read(500, e, exit(5, at = 300)).isEmpty())
  }

  @Test fun the_version_comes_from_the_exit_and_a_strange_one_is_dropped() {
    fun version(summary: ByteArray?) = JSONObject(ExitRead.lineOf(exit(5, summary = summary))!!).getString("app")
    assertEquals("0.86.0", version("0.86.0".toByteArray()))
    assertEquals("0.87.0-qa.5", version("0.87.0-qa.5".toByteArray()))
    assertEquals("", version(null))
    assertEquals("", version("Rahul was here".toByteArray()))
  }

  @Test fun a_trace_that_cannot_be_read_still_tells_the_crash() {
    val native = JSONObject(ExitRead.lineOf(exit(5, status = 11, trace = { throw IOException("gone") }))!!)
    assertEquals("SIGSEGV", native.getString("name"))
    assertEquals(0, native.getJSONArray("frames").length())
    val frozen = ExitRead.lineOf(exit(6, trace = { throw IOException("gone") }))!!
    assertFalse(frozen.contains("gone"))
  }

  @Test fun a_freeze_carries_the_places_of_the_main_thread() {
    val text = "\"main\" prio=5 tid=1 Sleeping\n  at com.forgeai.crash.PlannedCrash.freeze(SourceFile:18)\n\n"
    val json = JSONObject(ExitRead.lineOf(exit(6, trace = { text.byteInputStream() }))!!)
    assertEquals("com.forgeai.crash.PlannedCrash.freeze:18", json.getJSONArray("frames").getString(0))
  }

  @Test fun the_real_call_to_android_answers_and_sets_the_stamp() {
    val context = ApplicationProvider.getApplicationContext<Context>()
    assertEquals(emptyList<String>(), ExitRead.lines(context))
    assertTrue(context.getSharedPreferences(ExitRead.PREFS, Context.MODE_PRIVATE).contains(ExitRead.STAMP))
  }
}
