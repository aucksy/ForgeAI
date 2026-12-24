package com.forgeai.crash

import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * R-1139 (design D4): the two files. A new Java crash goes into the waiting file. [collect] moves it into the
 * reading file and answers every line there; [done] deletes only the reading file. So a crash is never lost between
 * the two; at worst a line comes twice, and JS drops the second. Both names start with "mettleup" and sit in the
 * cache folder, so "Erase all data" removes them.
 */
internal object CrashFiles {
  const val WAITING = "mettleup-crash-java.txt"
  const val READING = "mettleup-crash-reading.txt"
  const val KEEP = 10

  /** One lock for every copy of the module (the app can load it twice after a reload). */
  private val lock = ReentrantLock()

  /** One crash as one line. Only these fields ever leave the phone part (design D3). */
  fun line(kind: String, name: String, where: String, frames: List<String>, app: String, at: Long): String =
    JSONObject()
      .put("kind", kind)
      .put("name", name)
      .put("where", where)
      .put("frames", JSONArray(frames))
      .put("app", app)
      .put("at", at)
      .toString()

  /**
   * Called while the app is dying: waits at most half a second for the lock, then writes anyway, so a slow read
   * can never keep a crashed app on the screen.
   */
  fun saveWaiting(dir: File, line: String) {
    val held = try {
      lock.tryLock(500, TimeUnit.MILLISECONDS)
    } catch (_: InterruptedException) {
      // quiet: the app is dying; the line is written without the lock
      false
    }
    try {
      dir.mkdirs()
      File(dir, WAITING).writeText(line)
    } finally {
      if (held) lock.unlock()
    }
  }

  /** Every line that JS has not saved yet, oldest first. [exits] answers the new exits of the app. */
  fun collect(dir: File, exits: () -> List<String>): List<String> = lock.withLock {
    val waiting = File(dir, WAITING)
    val reading = File(dir, READING)
    val fresh = exits() + linesOf(waiting)
    val all = (linesOf(reading) + fresh).takeLast(KEEP)
    if (fresh.isNotEmpty() && save(reading, all)) waiting.delete()
    all
  }

  fun done(dir: File) {
    lock.withLock { File(dir, READING).delete() }
  }

  private fun linesOf(file: File): List<String> =
    try {
      if (file.exists()) file.readLines().filter { it.isNotBlank() } else emptyList()
    } catch (_: Exception) {
      // quiet: a file that cannot be read now is read again at the next start
      emptyList()
    }

  /** Through a second file, so an app that dies here keeps the old lines. False (full phone) = the crash stays waiting. */
  private fun save(file: File, lines: List<String>): Boolean =
    try {
      val next = File(file.parentFile, "${file.name}.new")
      next.writeText(lines.joinToString("\n"))
      next.renameTo(file)
    } catch (_: Exception) {
      // quiet: false says it; the crash stays in the waiting file for the next start
      false
    }
}
