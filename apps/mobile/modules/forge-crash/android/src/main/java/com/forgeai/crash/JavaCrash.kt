package com.forgeai.crash

import android.content.Context
import android.os.Process
import java.io.File
import kotlin.system.exitProcess

/**
 * R-1139 (design D4): an uncaught Java or Kotlin error leaves one line in the waiting file, then the handler that
 * was there before ALWAYS runs (Android's own one closes the app and tells Google Play). The message of the error
 * is never read: it can hold a member's words.
 */
internal class JavaCrash(
  private val dir: () -> File,
  private val app: String,
  private val before: Thread.UncaughtExceptionHandler?,
) : Thread.UncaughtExceptionHandler {

  override fun uncaughtException(thread: Thread, error: Throwable) {
    try {
      lineOf(error, app, System.currentTimeMillis())?.let { CrashFiles.saveWaiting(dir(), it) }
    } catch (_: Throwable) {
      // quiet: nothing may keep the old handler from running, also no memory left.
    } finally {
      if (before != null) {
        before.uncaughtException(thread, error)
      } else {
        // Android always sets one. Without it the app would stay open, frozen.
        Process.killProcess(Process.myPid())
        exitProcess(10)
      }
    }
  }

  companion object {
    fun install(context: Context) {
      val app = CrashStart.versionOf(context)
      Thread.setDefaultUncaughtExceptionHandler(JavaCrash({ context.cacheDir }, app, Thread.getDefaultUncaughtExceptionHandler()))
    }

    /** The line of one error; null for an error of our screen code, which JS has told already (design D2). PURE. */
    fun lineOf(error: Throwable, app: String, at: Long): String? {
      // The error, then its causes. At most 20: a cause can point back to an earlier one.
      val chain = generateSequence(error) { it.cause }.take(20).toList()
      if (chain.any { it.javaClass.name.endsWith("JavascriptException") }) return null
      val deepest = chain.last()
      val places = deepest.stackTrace.map { Places.java(it.className, it.methodName, it.lineNumber) }
      return CrashFiles.line("java", deepest.javaClass.name, "", Places.pick(places), app, at)
    }
  }
}
