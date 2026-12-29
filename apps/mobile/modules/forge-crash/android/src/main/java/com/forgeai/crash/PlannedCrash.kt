package com.forgeai.crash

import android.os.Handler
import android.os.Looper
import android.os.Process
import android.util.Log

/**
 * R-1139 (design D8): crashes made on purpose on a cloud phone. JS calls this only in a test build (the stand-in
 * word "crashTest"), never in a store build. The log line lets the test tell a planned crash from a real one.
 */
internal class PlannedCrash : RuntimeException("planned crash") {
  /** Runs on the main thread, so the app stands still. */
  fun freeze() {
    Thread.sleep(40_000)
  }

  companion object {
    private const val SIGSEGV = 11

    fun make(kind: String) {
      if (kind !in setOf("java", "native", "freeze", "js")) return
      Log.i("ForgeCrashTest", "[QA] planned crash pid=${Process.myPid()} kind=$kind")
      when (kind) {
        "java" -> Handler(Looper.getMainLooper()).post { throw PlannedCrash() }
        "native" -> Process.sendSignal(Process.myPid(), SIGSEGV)
        "freeze" -> Handler(Looper.getMainLooper()).post { PlannedCrash().freeze() }
        // "js": only the log line; JS throws by itself.
      }
    }
  }
}
