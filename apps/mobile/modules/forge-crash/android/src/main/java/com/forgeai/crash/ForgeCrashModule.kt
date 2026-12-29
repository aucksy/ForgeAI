package com.forgeai.crash

import android.content.Context
import android.util.Log
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * R-1139: JS side of the crashes that our screen code cannot see (design D4).
 *  - collect() -> JSON lines, one for each crash that JS has not saved yet; [] when there is none.
 *  - done() -> forget the lines that collect gave. JS calls it after it saved them.
 *  - testCrash(kind) -> only for a test build, see PlannedCrash.
 * Reading runs on its own background thread: the Expo queue is shared by all parts of the app.
 */
class ForgeCrashModule : Module() {
  private val ctx: Context?
    get() = appContext.reactContext?.applicationContext

  override fun definition() = ModuleDefinition {
    Name("ForgeCrash")

    AsyncFunction("collect") Coroutine { ->
      withContext(Dispatchers.IO) { readCrashes() }
    }

    AsyncFunction("done") Coroutine { ->
      withContext(Dispatchers.IO) { forgetCrashes() }
    }

    Function("testCrash") { kind: String ->
      PlannedCrash.make(kind)
    }
  }

  private fun readCrashes(): List<String> =
    try {
      ctx?.let { c -> CrashFiles.collect(c.cacheDir) { ExitRead.lines(c) } } ?: emptyList()
    } catch (e: Throwable) {
      Log.w("ForgeCrash", "crashes not read", e)
      emptyList()
    }

  private fun forgetCrashes() {
    try {
      ctx?.let { CrashFiles.done(it.cacheDir) }
    } catch (e: Throwable) {
      Log.w("ForgeCrash", "read crashes not removed", e)
    }
  }
}
