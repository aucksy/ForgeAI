package com.forgeai.wear

import android.content.Context
import android.util.Log
import androidx.core.content.ContextCompat
import androidx.health.services.client.HealthServices
import androidx.health.services.client.MeasureCallback
import androidx.health.services.client.data.Availability
import androidx.health.services.client.data.DataPointContainer
import androidx.health.services.client.data.DataType
import androidx.health.services.client.data.DataTypeAvailability
import androidx.health.services.client.data.DeltaDataType
import androidx.health.services.client.data.HeartRateAccuracy

/**
 * Live heart rate from the watch's own sensor (Health Services MeasureClient). Registered only
 * while the screen is visible ([start] in onStart, [stop] in onStop): a measure callback keeps the
 * sensor on at a high rate, which costs battery. Callbacks arrive on the main thread.
 */
class HeartRate(
  ctx: Context,
  private val onBpm: (Double) -> Unit,
  private val onStatus: (Status) -> Unit,
) {
  enum class Status { WAITING, READING, OFF_WRIST, UNAVAILABLE, NO_SENSOR }

  private val client = HealthServices.getClient(ctx.applicationContext).measureClient
  private val main = ContextCompat.getMainExecutor(ctx.applicationContext)

  /** The screen wants a reading (between [start] and [stop]). */
  private var wanted = false
  private var registered = false

  /** Does this watch measure heart rate? null = not asked yet (asked once per screen object). */
  private var supported: Boolean? = null

  /** C-80: the log gets the word of the sensor's mark, never the heart rate. */
  private val marks = HeartMarks { Log.i(TAG, "heart: mark $it") }

  private val callback = object : MeasureCallback {
    override fun onAvailabilityChanged(dataType: DeltaDataType<*, *>, availability: Availability) {
      if (!wanted || availability !is DataTypeAvailability) return
      onStatus(heartStatus(availability))
    }

    override fun onDataReceived(data: DataPointContainer) {
      if (!wanted) return
      marks.values(data).forEach(onBpm)
    }

    override fun onRegistrationFailed(throwable: Throwable) {
      Log.w(TAG, "heart rate not available", throwable)
      registered = false
      if (wanted) onStatus(Status.UNAVAILABLE)
    }
  }

  /** Start measuring: an old message ("not on the wrist", ...) is cleared first. */
  fun start() {
    if (wanted) return
    wanted = true
    marks.fresh()
    onStatus(Status.WAITING)
    when (supported) {
      true -> register()
      false -> onStatus(Status.NO_SENSOR)
      null -> checkThenRegister()
    }
  }

  /** Ask Health Services once whether this watch measures heart rate at all. */
  private fun checkThenRegister() {
    val future = try {
      client.getCapabilitiesAsync()
    } catch (e: Exception) {
      Log.w(TAG, "heart-rate capability not asked; trying anyway", e)
      register()
      return
    }
    future.addListener({
      val ok: Boolean? = try {
        DataType.HEART_RATE_BPM in future.get().supportedDataTypesMeasure
      } catch (e: Exception) {
        Log.w(TAG, "heart-rate capability unknown; trying anyway", e)
        null
      }
      if (ok != null) supported = ok
      if (!wanted) return@addListener
      if (ok == false) onStatus(Status.NO_SENSOR) else register()
    }, main)
  }

  private fun register() {
    if (registered || !wanted) return
    try {
      client.registerMeasureCallback(DataType.HEART_RATE_BPM, callback)
      registered = true
    } catch (e: Exception) {
      Log.w(TAG, "heart rate not started", e)
      onStatus(Status.UNAVAILABLE)
    }
  }

  fun stop() {
    wanted = false
    if (!registered) return
    registered = false
    try {
      client.unregisterMeasureCallbackAsync(DataType.HEART_RATE_BPM, callback)
    } catch (e: Exception) {
      Log.w(TAG, "heart rate not stopped", e)
    }
  }

  private companion object {
    const val TAG = "ForgeWear"
  }
}

/** The sensor's own state as the screen knows it. PURE. */
internal fun heartStatus(availability: DataTypeAvailability): HeartRate.Status = when (availability) {
  DataTypeAvailability.AVAILABLE -> HeartRate.Status.READING
  DataTypeAvailability.ACQUIRING, DataTypeAvailability.UNKNOWN -> HeartRate.Status.WAITING
  DataTypeAvailability.UNAVAILABLE_DEVICE_OFF_BODY -> HeartRate.Status.OFF_WRIST
  else -> HeartRate.Status.UNAVAILABLE
}

/**
 * C-80: the readings of one delivery as the screen may use them, oldest first. [say] gets the word of the mark of a
 * number above 0, only when the word changes.
 * Google: a value marked "no contact" or "unreliable" should be thrown away. It counts as the 0 of a slipped strap
 * ([HeartHold.reading]), but only after a good mark since the sensor started ([goodMark], [fresh]): a watch that calls
 * every number bad keeps its numbers. No mark, or an unknown one, is no bad mark.
 */
internal class HeartMarks(private val say: (String) -> Unit) {
  private var goodMark = false
  private var said = ""

  /**
   * The sensor starts (each time the screen lights up). Many watches call their first numbers bad; without this, each
   * look at the watch would say "Reading…" until the first good mark, where a number showed at once before.
   */
  fun fresh() {
    goodMark = false
  }

  fun values(data: DataPointContainer): List<Double> = data.getData(DataType.HEART_RATE_BPM).map { point ->
    val word = when ((point.accuracy as? HeartRateAccuracy)?.sensorStatus) {
      HeartRateAccuracy.SensorStatus.NO_CONTACT -> "no contact"
      HeartRateAccuracy.SensorStatus.UNRELIABLE -> "unreliable"
      HeartRateAccuracy.SensorStatus.ACCURACY_LOW,
      HeartRateAccuracy.SensorStatus.ACCURACY_MEDIUM,
      HeartRateAccuracy.SensorStatus.ACCURACY_HIGH -> "good"
      else -> "none"
    }
    if (word == "good" && point.value > 0.0) goodMark = true // a good mark on a 0 says nothing about the numbers
    if (point.value > 0.0 && word != said) {
      said = word
      say(word)
    }
    val bad = word == "no contact" || word == "unreliable"
    if (bad && goodMark) 0.0 else point.value
  }
}
