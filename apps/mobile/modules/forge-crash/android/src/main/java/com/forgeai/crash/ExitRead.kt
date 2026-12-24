package com.forgeai.crash

import android.annotation.TargetApi
import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import android.util.Log
import java.io.InputStream

/**
 * R-1139 (design D1, D4): Android 11 and newer remember why the app closed. The deep crashes, freezes, memory stops
 * on screen and failed starts since the previous read become lines; every other reason is a normal end. Android's
 * own description of an exit is never read.
 */
internal object ExitRead {
  /** One exit, only the fields we use. Its own class, so the rules can be tested without a phone. */
  class Exit(
    val process: String,
    val reason: Int,
    val status: Int,
    val importance: Int,
    val at: Long,
    val summary: ByteArray?,
    val trace: () -> InputStream?,
  )

  const val PREFS = "mettleup_crash"
  const val STAMP = "exits_read_until"
  private const val ON_SCREEN = 100 // RunningAppProcessInfo.IMPORTANCE_FOREGROUND

  fun lines(context: Context): List<String> =
    try {
      if (Build.VERSION.SDK_INT < 30) {
        emptyList()
      } else {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        read(prefs, context.packageName, System.currentTimeMillis()) { fromAndroid(context) }
      }
    } catch (e: Throwable) {
      Log.w("ForgeCrash", "exits not read", e)
      emptyList()
    }

  /** Android answers the newest exit first. */
  @TargetApi(30)
  private fun fromAndroid(context: Context): List<Exit> {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return emptyList()
    return am.getHistoricalProcessExitReasons(context.packageName, 0, 16).map { x: ApplicationExitInfo ->
      Exit(x.processName ?: "", x.reason, x.status, x.importance, x.timestamp, x.processStateSummary) {
        // Android 11 has no file for a deep crash; only Android 12 and newer give one.
        if (x.reason == 5 && Build.VERSION.SDK_INT < 31) null else x.traceInputStream
      }
    }
  }

  /**
   * The lines of the exits after the stamp and up to [now], oldest first. The stamp moves to [now] BEFORE a trace is
   * opened, so a bad trace can break one start and never the next. No stamp yet (no start with this code came as far
   * as this read): only an exit that carries the version that CrashStart left is told, so a crash that ended the very
   * first start is not lost. The exits of older versions carry none.
   */
  fun read(prefs: SharedPreferences, mainProcess: String, now: Long, exits: () -> List<Exit>): List<String> {
    val stamp = if (prefs.contains(STAMP)) prefs.getLong(STAMP, now) else null
    val fresh = exits()
      .filter { it.process == mainProcess && it.at <= now }
      .filter { if (stamp != null) it.at > stamp else versionFrom(it.summary).isNotEmpty() }
      .sortedBy { it.at }
    // Not saved (full phone): open nothing now, the next start reads the same exits again.
    if (!prefs.edit().putLong(STAMP, now).commit()) return emptyList()
    return fresh.mapNotNull { lineOf(it) }
  }

  /** The line of one exit; null for a normal end. */
  fun lineOf(exit: Exit): String? {
    val onScreen = exit.importance == ON_SCREEN
    val kind = when (exit.reason) {
      3, 17 -> if (onScreen) "memory" else return null
      5 -> "native"
      6 -> "frozen"
      7 -> "start"
      else -> return null // 4 (Java crash) too: JavaCrash has told it, with the place
    }
    var name = if (kind == "native") signalName(exit.status) else ""
    var places = emptyList<Places.Place>()
    try {
      if (kind == "native") {
        exit.trace()?.use { input ->
          val crash = Tombstone.read(input)
          if (crash.signal.isNotEmpty()) name = crash.signal
          places = crash.places
        }
      } else if (kind == "frozen") {
        exit.trace()?.use { places = AnrTrace.read(it) }
      }
    } catch (_: Throwable) {
      // quiet: the crash is told without a place.
    }
    val where = if (kind == "start") "" else if (onScreen) "on screen" else "in the background"
    return CrashFiles.line(kind, name, where, Places.pick(places), versionFrom(exit.summary), exit.at)
  }

  /** The version that CrashStart left; "" when the app died before it could. */
  private fun versionFrom(summary: ByteArray?): String {
    val text = summary?.let { String(it, Charsets.US_ASCII) } ?: return ""
    return if (Regex("[0-9A-Za-z.+-]{1,60}").matches(text)) text else ""
  }

  private fun signalName(status: Int): String = when (status) {
    4 -> "SIGILL"
    5 -> "SIGTRAP"
    6 -> "SIGABRT"
    7 -> "SIGBUS"
    8 -> "SIGFPE"
    11 -> "SIGSEGV"
    else -> ""
  }
}
