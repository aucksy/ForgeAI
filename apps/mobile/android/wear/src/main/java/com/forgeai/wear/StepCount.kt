package com.forgeai.wear

import android.content.Context
import android.os.SystemClock
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.health.services.client.HealthServices
import androidx.health.services.client.PassiveListenerCallback
import androidx.health.services.client.data.DataPointContainer
import androidx.health.services.client.data.DataType
import androidx.health.services.client.data.PassiveListenerConfig

/**
 * F378 (R-1173): the watch's own step count of this day (Health Services PassiveMonitoringClient, STEPS_DAILY: since
 * midnight, needs no phone). It listens only between [start] and [stop] ([StepsRule.listen] decides: the screen is up,
 * steps are allowed, a workout is open and not locked). Callbacks arrive on the main thread, as in [HeartRate].
 * The number goes to [onSteps] and nowhere else: no log line here holds it.
 */
class StepCount(
  ctx: Context,
  private val onSteps: (DaySteps) -> Unit,
  private val onCan: (Boolean) -> Unit,
  private val onLost: () -> Unit,
) {
  private val client = HealthServices.getClient(ctx.applicationContext).passiveMonitoringClient
  private val main = ContextCompat.getMainExecutor(ctx.applicationContext)

  /** The watch said whether it can count steps ([ask] asks no more). */
  private var answered = false

  /** The screen wants the steps (between [start] and [stop]). */
  private var wanted = false
  private var registered = false

  private val callback = object : PassiveListenerCallback {
    override fun onRegistered() {
      // A late answer: [stop] has already sent the clear, after this registration. Never clear here: Health Services
      // keeps one callback for the whole app, and by now it can belong to the next screen (MainActivity.recreate).
      if (!wanted) return
      registered = true
      Log.i(TAG, "steps: listening")
      flush()
    }

    override fun onRegistrationFailed(throwable: Throwable) {
      Log.w(TAG, "steps: not available", throwable)
      registered = false
    }

    override fun onNewDataPointsReceived(dataPoints: DataPointContainer) {
      if (!wanted) return
      val boot = System.currentTimeMillis() - SystemClock.elapsedRealtime()
      val points = dataPoints.getData(DataType.STEPS_DAILY).map { DaySteps(it.value, boot + it.endDurationFromBoot.toMillis()) }
      StepsRule.newest(points)?.let { onSteps(it) }
    }

    override fun onPermissionLost() {
      Log.i(TAG, "steps: permission lost")
      registered = false
      onLost()
    }
  }

  /** Ask Health Services whether this watch counts steps: one answer is enough; after an error the next call asks again. */
  fun ask() {
    if (answered) return
    val future = try {
      client.getCapabilitiesAsync()
    } catch (e: Exception) {
      Log.w(TAG, "steps: not available", e)
      return
    }
    future.addListener({
      val ok: Boolean? = try {
        DataType.STEPS_DAILY in future.get().supportedDataTypesPassiveMonitoring
      } catch (e: Exception) {
        Log.w(TAG, "steps: not available", e)
        null
      }
      if (ok == null || answered) return@addListener
      answered = true
      if (!ok) Log.i(TAG, "steps: not available")
      onCan(ok)
    }, main)
  }

  /** Start listening; the count comes at once after [flush] in onRegistered, then with each new step count. */
  fun start() {
    if (wanted) return
    wanted = true
    try {
      val config = PassiveListenerConfig.builder().setDataTypes(setOf(DataType.STEPS_DAILY)).build()
      client.setPassiveListenerCallback(config, callback)
    } catch (e: Exception) {
      Log.w(TAG, "steps: not available", e)
    }
  }

  /** Ask for the count of this moment (a new rest). Nothing while the watch does not listen. */
  fun flush() {
    if (!registered) return
    try {
      client.flushAsync()
    } catch (e: Exception) {
      Log.w(TAG, "steps: not asked again", e)
    }
  }

  /** Stop listening. It clears the callback also when Health Services has not answered [start] yet. */
  fun stop() {
    if (!wanted) return
    wanted = false
    registered = false
    clear()
  }

  /** "steps: stopped" is written only when Health Services has really let the callback go. */
  private fun clear() {
    try {
      val future = client.clearPassiveListenerCallbackAsync()
      future.addListener({
        try {
          future.get()
          Log.i(TAG, "steps: stopped")
        } catch (e: Exception) {
          Log.w(TAG, "steps: not stopped", e)
        }
      }, main)
    } catch (e: Exception) {
      Log.w(TAG, "steps: not stopped", e)
    }
  }

  private companion object {
    const val TAG = "ForgeWear"
  }
}
