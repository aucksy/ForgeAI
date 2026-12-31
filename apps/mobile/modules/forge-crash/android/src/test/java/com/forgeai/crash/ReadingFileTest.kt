package com.forgeai.crash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

/** R-1139: a crash is never lost between the two files. Pure JVM. */
class ReadingFileTest {
  @get:Rule val folder = TemporaryFolder()
  private val dir get() = folder.root
  private val waiting get() = File(dir, CrashFiles.WAITING)
  private val reading get() = File(dir, CrashFiles.READING)
  private fun collect(vararg exits: String) = CrashFiles.collect(dir) { exits.toList() }

  @Test fun nothing_happened_gives_nothing_and_makes_no_file() {
    assertEquals(emptyList<String>(), collect())
    assertFalse(reading.exists())
  }

  @Test fun a_crash_written_after_collect_stays_after_done() {
    CrashFiles.saveWaiting(dir, "one")
    assertEquals(listOf("one"), collect())
    CrashFiles.saveWaiting(dir, "two")
    CrashFiles.done(dir)
    assertEquals(listOf("two"), collect())
  }

  @Test fun collect_twice_without_done_gives_the_lines_again() {
    CrashFiles.saveWaiting(dir, "one")
    assertEquals(listOf("exit", "one"), collect("exit"))
    assertEquals(listOf("exit", "one"), collect())
    assertFalse(waiting.exists())
  }

  @Test fun done_deletes_only_the_reading_file() {
    CrashFiles.saveWaiting(dir, "one")
    collect()
    CrashFiles.saveWaiting(dir, "two")
    val other = File(dir, "mettleup-backup.json").apply { writeText("keep") }
    CrashFiles.done(dir)
    assertFalse(reading.exists())
    assertTrue(waiting.exists())
    assertTrue(other.exists())
  }

  @Test fun the_newest_10_stay() {
    collect(*(1..8).map { "a$it" }.toTypedArray())
    val all = collect(*(1..5).map { "b$it" }.toTypedArray())
    assertEquals((4..8).map { "a$it" } + (1..5).map { "b$it" }, all)
    assertEquals(all, reading.readLines())
  }

  @Test fun when_the_reading_file_cannot_be_written_the_crash_stays_waiting() {
    CrashFiles.saveWaiting(dir, "one")
    File(dir, "${CrashFiles.READING}.new").mkdirs() // a folder in the way
    assertEquals(listOf("one"), collect())
    assertTrue(waiting.exists())
  }
}
