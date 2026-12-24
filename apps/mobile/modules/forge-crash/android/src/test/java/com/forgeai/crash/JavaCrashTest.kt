package com.forgeai.crash

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File

/** R-1139: an uncaught Java error leaves one line, and the old handler always runs. */
@RunWith(RobolectricTestRunner::class)
class JavaCrashTest {
  @get:Rule val folder = TemporaryFolder()

  /** Same ending as React Native's class for an error of the screen code. */
  private class JavascriptException(text: String) : RuntimeException(text)

  private class Old : Thread.UncaughtExceptionHandler {
    val seen = mutableListOf<Throwable>()
    override fun uncaughtException(t: Thread, e: Throwable) {
      seen += e
    }
  }

  private fun place(cls: String, method: String, line: Int) = StackTraceElement(cls, method, "SourceFile", line)

  private fun crash(dir: File, error: Throwable): Old {
    val old = Old()
    JavaCrash({ dir }, "0.87.0", old).uncaughtException(Thread.currentThread(), error)
    return old
  }

  private fun waiting(dir: File) = File(dir, CrashFiles.WAITING)

  @Test fun the_file_holds_the_deepest_cause_its_places_and_the_version_but_no_message() {
    val cause = IllegalStateException("Rahul 9876543210")
    cause.stackTrace = arrayOf(place("java.util.ArrayList", "get", 437), place("com.forgeai.rest.RestCard", "show", 120))
    val error = RuntimeException("Rahul again", cause)
    val before = System.currentTimeMillis()

    val old = crash(folder.root, error)

    val text = waiting(folder.root).readText()
    val json = JSONObject(text)
    assertEquals("java", json.getString("kind"))
    assertEquals("java.lang.IllegalStateException", json.getString("name"))
    assertEquals("", json.getString("where"))
    assertEquals("0.87.0", json.getString("app"))
    assertTrue(json.getLong("at") >= before)
    val frames = json.getJSONArray("frames")
    assertEquals("com.forgeai.rest.RestCard.show:120", frames.getString(0)) // our own line comes first
    assertEquals("java.util.ArrayList.get:437", frames.getString(1))
    assertEquals(setOf("kind", "name", "where", "frames", "app", "at"), json.keys().asSequence().toSet())
    assertFalse(text.contains("Rahul"))
    assertFalse(text.contains("9876543210"))
    assertFalse(text.contains("\n"))
    assertSame(error, old.seen.single())
  }

  @Test fun at_most_12_places_and_4_of_our_own_first() {
    val e = RuntimeException()
    e.stackTrace = Array(30) { i -> if (i >= 10) place("com.forgeai.A", "own", i) else place("android.os.Looper", "loop", i + 1) }
    val frames = JSONObject(JavaCrash.lineOf(e, "1", 1)!!).getJSONArray("frames")
    val lines = (0 until frames.length()).map { frames.getString(it) }
    assertEquals(12, lines.size)
    assertEquals((10..13).map { "com.forgeai.A.own:$it" }, lines.take(4))
    assertEquals((1..8).map { "android.os.Looper.loop:$it" }, lines.drop(4))
  }

  @Test fun a_screen_code_error_is_skipped_also_as_a_cause_and_the_old_handler_still_runs() {
    for (e in listOf(JavascriptException("x"), RuntimeException("outer", JavascriptException("x")))) {
      val old = crash(folder.root, e)
      assertFalse(waiting(folder.root).exists())
      assertSame(e, old.seen.single())
    }
  }

  @Test fun a_new_crash_replaces_the_old_file() {
    crash(folder.root, IllegalStateException())
    crash(folder.root, IllegalArgumentException())
    val lines = waiting(folder.root).readLines()
    assertEquals("java.lang.IllegalArgumentException", JSONObject(lines.single()).getString("name"))
  }

  @Test fun the_old_handler_runs_when_the_write_fails() {
    val aFile = folder.newFile("not-a-folder")
    val e = RuntimeException()
    assertSame(e, crash(aFile, e).seen.single())
  }

  @Test fun the_old_handler_runs_when_there_is_no_memory_left() {
    val old = Old()
    val e = RuntimeException()
    JavaCrash({ throw OutOfMemoryError() }, "1", old).uncaughtException(Thread.currentThread(), e)
    assertSame(e, old.seen.single())
  }

  @Test fun an_interrupted_thread_still_writes() {
    Thread.currentThread().interrupt()
    try {
      crash(folder.root, IllegalStateException())
    } finally {
      Thread.interrupted()
    }
    assertTrue(waiting(folder.root).exists())
  }

  @Test fun causes_that_point_in_a_circle_end() {
    val a = RuntimeException("a")
    val b = RuntimeException("b", a)
    a.initCause(b)
    assertTrue(JavaCrash.lineOf(a, "1", 1)!!.contains("java.lang.RuntimeException"))
    assertNull(JavaCrash.lineOf(RuntimeException(JavascriptException("x")), "1", 1))
  }
}
