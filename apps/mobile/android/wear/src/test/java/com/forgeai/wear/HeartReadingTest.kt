package com.forgeai.wear

import android.os.Bundle
import androidx.health.services.client.data.DataPointContainer
import androidx.health.services.client.data.DataType
import androidx.health.services.client.data.DataTypeAvailability
import androidx.health.services.client.data.HeartRateAccuracy
import androidx.health.services.client.data.HeartRateAccuracy.SensorStatus
import androidx.health.services.client.data.SampleDataPoint
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith

/** C-80 (openspec watch-heart-rate-is-now): what the watch does with the sensor's own mark on a heart reading. */
@RunWith(AndroidJUnit4::class)
class HeartReadingTest {
  private val said = mutableListOf<String>()
  private val marks = HeartMarks { said.add(it) }

  private fun point(bpm: Double, mark: SensorStatus?): SampleDataPoint<Double> =
    SampleDataPoint(DataType.HEART_RATE_BPM, bpm, Duration.ofSeconds(5), Bundle(), mark?.let { HeartRateAccuracy(it) })

  private fun read(vararg points: SampleDataPoint<Double>): List<Double> = marks.values(DataPointContainer(points.toList()))

  private fun line(h: HeartHold, nowMs: Long, dim: Boolean) =
    WatchCopy.heartLine(true, WatchCopy.shownStatus(true, HeartRate.Status.READING, h), h.bpm, dim, h.ageMs(nowMs))

  /** T1 (H1). */
  @Test
  fun aBadMarkAfterAGoodOneIsNoNumber() {
    assertEquals(listOf(140.0), read(point(140.0, SensorStatus.ACCURACY_HIGH)))
    assertEquals(listOf(0.0), read(point(75.0, SensorStatus.NO_CONTACT)))
    assertEquals(listOf(0.0), read(point(75.0, SensorStatus.UNRELIABLE)))
  }

  /** T2 (H1): grey for 10 seconds, then the words, then live again. */
  @Test
  fun aBadNumberAfterAGoodOneIsGreyThenReading() {
    var h = HeartHold()
    for (v in read(point(140.0, SensorStatus.ACCURACY_HIGH))) h = h.reading(v, 5_000L)
    for (v in read(point(75.0, SensorStatus.UNRELIABLE))) h = h.reading(v, 6_000L)
    var back = h
    for (v in read(point(138.0, SensorStatus.ACCURACY_HIGH))) back = back.reading(v, 16_000L)
    for (dim in listOf(false, true)) {
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 140", true), line(h, 6_500L, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), line(h, 15_001L, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 138", false), line(back, 16_500L, dim))
    }
  }

  /** T3 (H7), negative: a watch that calls every number bad keeps its numbers, also after a 0 with a good mark. */
  @Test
  fun aWatchThatCallsEveryNumberBadKeepsThem() {
    assertEquals(listOf(0.0), read(point(0.0, SensorStatus.ACCURACY_HIGH)))
    for (k in 0 until 3) {
      assertEquals(listOf(132.0), read(point(132.0, SensorStatus.UNRELIABLE)))
      assertEquals(listOf(133.0), read(point(133.0, SensorStatus.NO_CONTACT)))
    }
  }

  /** T3b (H7): the screen lights up again; the first numbers, often called bad, show at once as before. */
  @Test
  fun eachStartOfTheSensorBeginsFresh() {
    read(point(140.0, SensorStatus.ACCURACY_HIGH))
    marks.fresh()
    assertEquals(listOf(139.0), read(point(139.0, SensorStatus.UNRELIABLE)))
    assertEquals(listOf(138.0), read(point(138.0, SensorStatus.ACCURACY_LOW)))
    assertEquals(listOf(0.0), read(point(75.0, SensorStatus.UNRELIABLE)))
  }

  /** T4 (H4), negative: no mark, an unknown one and the three good ones, also after a good mark. */
  @Test
  fun aWatchWithNoBadMarkKeepsItsNumber() {
    read(point(140.0, SensorStatus.ACCURACY_HIGH))
    val fine = listOf(null, SensorStatus.UNKNOWN, SensorStatus.ACCURACY_LOW, SensorStatus.ACCURACY_MEDIUM, SensorStatus.ACCURACY_HIGH)
    for (mark in fine) assertEquals("$mark", listOf(132.0), read(point(132.0, mark)))
    assertEquals("no reading", emptyList<Double>(), read())
  }

  /** T5 (H11): a good and then a bad reading in one delivery: the good number is kept, in grey. */
  @Test
  fun aGoodNumberIsNotLostInADelivery() {
    val values = read(point(138.0, SensorStatus.ACCURACY_HIGH), point(75.0, SensorStatus.UNRELIABLE))
    assertEquals(listOf(138.0, 0.0), values)
    var h = HeartHold()
    for (v in values) h = h.reading(v, 5_000L)
    assertEquals(WatchCopy.HeartLine("♥ 138", true), line(h, 5_500L, false))
  }

  /** T6 (H8), negative: the log gets a word when it changes, never a number, and nothing for a 0. */
  @Test
  fun theLogGetsTheWordAndNeverTheNumber() {
    read(point(140.0, SensorStatus.ACCURACY_HIGH))
    read(point(141.0, SensorStatus.ACCURACY_LOW))
    read(point(0.0, SensorStatus.NO_CONTACT))
    read(point(75.0, SensorStatus.UNRELIABLE))
    assertEquals(listOf("good", "unreliable"), said)
  }

  /** T7 (H10): only "unknown" changes; the other four are the negative part. */
  @Test
  fun anUnknownSensorStateIsSearching() {
    assertEquals(HeartRate.Status.READING, heartStatus(DataTypeAvailability.AVAILABLE))
    assertEquals(HeartRate.Status.WAITING, heartStatus(DataTypeAvailability.ACQUIRING))
    assertEquals(HeartRate.Status.OFF_WRIST, heartStatus(DataTypeAvailability.UNAVAILABLE_DEVICE_OFF_BODY))
    assertEquals(HeartRate.Status.UNAVAILABLE, heartStatus(DataTypeAvailability.UNAVAILABLE))
    assertEquals(HeartRate.Status.WAITING, heartStatus(DataTypeAvailability.UNKNOWN))
  }
}
