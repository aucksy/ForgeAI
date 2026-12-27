# Design: watch-heart-rate-is-now
Short names: WEAR = `apps/mobile/android/wear/src/main/java/com/forgeai/wear`, WEARTEST = `apps/mobile/android/wear/src/test/java/com/forgeai/wear`, FEEL = `scripts/ci/watch_feel.sh`. Code read on 24 Dec 2026 in `D:/Apps/ForgeAI/wt-watch-asks` at 234bb92d2; line numbers are from there. Nothing was built or run.

## 1. The causes, in the code
`HeartRate` listens to the watch's own sensor (Google's Health Services, `MeasureClient`). `MainActivity` keeps the newest good number and its age (`heartNow`, a `HeartHold`), and `WatchCopy.shownStatus` and `heartLine` make the line for every page: set page, effort question, "Not saved", rest, both dimmed screens. The number never leaves the watch, and there is no average or highest heart rate.

- **C-80 as the audit wrote it: repaired** (R-636, 30 Nov 2026): off the wrist clears the number and shows "Check strap"; a number older than 10 seconds never shows.
- **S1, a bad mark.** `HeartRate.kt:51-52` hands on the newest value and never reads its mark (`accuracy`). Google says that such a value should be thrown away (part 2).
- **S1b, more readings at once.** The same line takes only the last reading, so a good reading before a 0 in one delivery is lost.
- **S2, the bare dash before the first number.** `WatchLayout.kt:556` calls "reads, but no number" searching only after a good number. Without one, `heartLine` ends in "—", and dimmed in no line.
- **S2b, the second way to the dash.** `HeartRate.kt:44` turns "unknown" into `UNAVAILABLE`, which draws "—", and dimmed nothing.
- **S4, a late number.** A number that comes while the watch is off the wrist is stored (`MainActivity.kt:301-308`). `onHeartStatus` (984-988) clears only when the state becomes off-wrist, not when it ends. So the number can come back for up to 10 seconds.

**What a member sees:**
| Moment | Today | After |
|---|---|---|
| The sensor sends numbers with a bad mark, and it gave a good mark before | These numbers, in white | The last good number grey for 10 seconds, then "Reading…" |
| The sensor gave only bad marks since it started (MettleUp opens, or the screen lights up) | These numbers, in white | The same (the guard; the limit that stays) |
| The sensor gives 0, or says "unknown", and no number came yet | "—"; dimmed: an empty place | "Reading…" on both |
| Watch off the wrist and back on | "Check strap", then perhaps the old number for up to 10 seconds | "Check strap", "Reading…", then a new number |
| Watch off, and it locks or goes dark; 0 after a number; permission taken away; phone away | As in the spec | The same |

## 2. What Google's pages say (opened 24 Dec 2026)
The app uses `androidx.health:health-services-client:1.1.0` (`apps/mobile/android/wear/build.gradle`), Google's newest stable version. Each name below is "Added in 1.0.0".
Base address D = `https://developer.android.com/reference/kotlin/androidx/health/services/client/`.

| Name | Exact form | Page |
|---|---|---|
| Heart rate type | `val HEART_RATE_BPM: DeltaDataType<Double, SampleDataPoint<Double>>`; "Accuracy ... is represented by `HeartRateAccuracy`" | D + `data/DataType` |
| Mark | `class HeartRateAccuracy : DataPointAccuracy`, `HeartRateAccuracy(sensorStatus: HeartRateAccuracy.SensorStatus)`, `val sensorStatus: HeartRateAccuracy.SensorStatus` | D + `data/HeartRateAccuracy` |
| Words of the mark | Companion values of `HeartRateAccuracy.SensorStatus` (a class, no enum): `ACCURACY_HIGH`, `ACCURACY_MEDIUM`, `ACCURACY_LOW`, `NO_CONTACT`, `UNRELIABLE`, `UNKNOWN` | D + `data/HeartRateAccuracy.SensorStatus` |
| One reading | `<T : Any> SampleDataPoint(dataType: DataType<T, SampleDataPoint<T>>, value: T, timeDurationFromBoot: Duration, metadata: Bundle = Bundle(), accuracy: DataPointAccuracy? = null)`; `val accuracy: DataPointAccuracy?` | D + `data/SampleDataPoint` |
| A delivery | `DataPointContainer(dataPointList: List<DataPoint<*>>)`; `fun <T : Any, D : DataPoint<T>> getData(type: DeltaDataType<T, D>): List<D>` | D + `data/DataPointContainer` |
| State of the sensor | Companion values of `DataTypeAvailability`: `ACQUIRING`, `AVAILABLE`, `UNAVAILABLE`, `UNAVAILABLE_DEVICE_OFF_BODY`, `UNKNOWN` | D + `data/DataTypeAvailability` |
| Callback | `fun onDataReceived(data: DataPointContainer): Unit`, "Data may be batched"; `fun onAvailabilityChanged(dataType: DeltaDataType<*, *>, availability: Availability): Unit` | D + `MeasureCallback` |

- `NO_CONTACT`: "The heart rate cannot be acquired because the sensor is not properly contacting skin."
- `UNRELIABLE`: "Heart rate data is currently too unreliable to be used."
- `UNKNOWN`, the mark and the state: "The availability is unknown, or is represented by a value too new for this library version to parse."
- The rule, on Android's own page of the sensor (`https://developer.android.com/reference/android/hardware/Sensor`, `TYPE_HEART_RATE`): "when the accuracy is `SENSOR_STATUS_UNRELIABLE` or `SENSOR_STATUS_NO_CONTACT`, the heart rate value should be discarded." `https://developer.android.com/reference/android/hardware/SensorManager` says of both that the values "cannot be trusted".
- Android's page for watch makers (`https://source.android.com/docs/core/interaction/sensors/sensor-types`) says that the first event after a start must be marked unreliable, unless the watch is known to be off the body. So a bad mark right after a start is normal.
- **Not found:** the page of `DataPoints` (with `heartRate`) gives "404", in Kotlin and in Java. The plan does not use it. No page gives the order of the readings in a delivery; the app takes the last as the newest, as today.

**If a name does not compile in the first cloud build:** try no other form. Copy the compiler's line under "Open from build" in tasks.md, stop, and report to the main chat.

## 3. The change
Two commits. Commit 1 moves today's answers into small functions that a test can call, adds one log line and the tests; nothing changes for a member. Commit 2 changes the answers.

### Commit 1
**WEAR/HeartRate.kt.** One new import, after the one of `DeltaDataType`: `androidx.health.services.client.data.HeartRateAccuracy`. In the class, under `private var supported: Boolean? = null`:
```kotlin

  /** C-80: the log gets the word of the sensor's mark, never the heart rate. */
  private val marks = HeartMarks { Log.i(TAG, "heart: mark $it") }
```
In `onAvailabilityChanged` the call `onStatus(when ... )` becomes `onStatus(heartStatus(availability))`. In `onDataReceived` the two lines after `if (!wanted) return` become `marks.values(data).forEach(onBpm)`. Under the class, at the end of the file:
```kotlin

/** The sensor's own state as the screen knows it. PURE. */
internal fun heartStatus(availability: DataTypeAvailability): HeartRate.Status = when (availability) {
  DataTypeAvailability.AVAILABLE -> HeartRate.Status.READING
  DataTypeAvailability.ACQUIRING -> HeartRate.Status.WAITING
  DataTypeAvailability.UNAVAILABLE_DEVICE_OFF_BODY -> HeartRate.Status.OFF_WRIST
  else -> HeartRate.Status.UNAVAILABLE
}

/**
 * C-80: the readings of one delivery as the screen may use them, oldest first. [say] gets the word of the mark of a
 * number above 0, only when the word changes.
 */
internal class HeartMarks(private val say: (String) -> Unit) {
  private var said = ""

  fun values(data: DataPointContainer): List<Double> = data.getData(DataType.HEART_RATE_BPM).takeLast(1).map { point ->
    val word = when ((point.accuracy as? HeartRateAccuracy)?.sensorStatus) {
      HeartRateAccuracy.SensorStatus.NO_CONTACT -> "no contact"
      HeartRateAccuracy.SensorStatus.UNRELIABLE -> "unreliable"
      HeartRateAccuracy.SensorStatus.ACCURACY_LOW,
      HeartRateAccuracy.SensorStatus.ACCURACY_MEDIUM,
      HeartRateAccuracy.SensorStatus.ACCURACY_HIGH -> "good"
      else -> "none"
    }
    if (point.value > 0.0 && word != said) {
      said = word
      say(word)
    }
    point.value
  }
}
```
**WEAR/SelfDim.kt**, directly under `statusOnReading`:
```kotlin

  /** R-636, C-80: does the last heart number go when the sensor's state goes from [old] to [new]? PURE. */
  fun forgetsHeart(old: HeartRate.Status, new: HeartRate.Status): Boolean =
    new == HeartRate.Status.OFF_WRIST || new == HeartRate.Status.UNAVAILABLE
```
**WEAR/MainActivity.kt**, `onHeartStatus`: a new first line, before `hrStatus = status`: `if (SelfDim.forgetsHeart(hrStatus, status)) forgetHeart()`. The old line `if (status == HeartRate.Status.OFF_WRIST || status == HeartRate.Status.UNAVAILABLE) forgetHeart()` goes.

### Commit 2
**WEAR/HeartRate.kt, `HeartMarks` (S1, S1b):**
1. Above `private var said = ""`: `private var goodMark = false`.
2. `.takeLast(1)` goes.
0. After the review (R1): `fun fresh()` sets `goodMark` to false, and `HeartRate.start()` calls it after `wanted = true`; T3b proves it.
3. Directly after the `}` of the `when`: `if (word == "good" && point.value > 0.0) goodMark = true` (a good mark on a 0 does not count; found in the build).
4. The last line `point.value` becomes:
```kotlin
    val bad = word == "no contact" || word == "unreliable"
    if (bad && goodMark) 0.0 else point.value
```
5. At the end of the comment of the class, before ` */`:
```kotlin
 * Google: a value marked "no contact" or "unreliable" should be thrown away. It counts as the 0 of a slipped strap
 * ([HeartHold.reading]), but only on a watch that gave a good mark before ([goodMark]): a watch that calls every number
 * bad keeps its numbers. No mark, or an unknown one, is no bad mark.
```
The way of a 0 exists already: `HeartHold.reading` keeps the good number and its time, `shownStatus` makes it grey, `wakeInMs` brings "Reading…". When a good and then a bad reading come together, both are handed on in their order: the good number is kept, in grey. `goodMark` lives as long as the screen object; nothing resets it.

**WEAR/HeartRate.kt, `heartStatus` (S2b):** the second line becomes `DataTypeAvailability.ACQUIRING, DataTypeAvailability.UNKNOWN -> HeartRate.Status.WAITING`. In the comment above `statusOnReading` (WEAR/SelfDim.kt) the words ` (Health Services' "unknown" lands there)` go.

**WEAR/WatchLayout.kt, `shownStatus` (S2):** the second line becomes
```kotlin
    status == HeartRate.Status.READING && (hold.zero || hold.bpm == null) -> HeartRate.Status.WAITING
```
In the comment above it, `With no number before the 0s nothing changes.` becomes `C-80: with no good number yet: "Reading…" too.` `heartLine` does not change; its "—" stays for a sensor that does not work (H9).

**WEAR/SelfDim.kt, `forgetsHeart` (S4):** the last line becomes
```kotlin
    old == HeartRate.Status.OFF_WRIST || new == HeartRate.Status.OFF_WRIST || new == HeartRate.Status.UNAVAILABLE
```

## 4. The watch's battery (D-88)
FN-L7-watch-app-02 (the bright rest draws 4 to 5 times a second) is repaired in the watch branch (R-1163), not on main yet. FN-L7-watch-app-01 (the dimmed rest holds the processor) stays by the owner's wish of 5 Nov 2026. No battery number from a real watch exists. The other two findings of the row are not about the watch. Nothing here is built by this plan.

## Who sees what
| Who | What they see | What they can do |
|---|---|---|
| Member with a watch, heart rate allowed | A white number for a reading that the sensor does not call bad; else grey for 10 seconds, "Reading…" or "Check strap" | Make the strap tighter |
| Member whose watch calls every number bad | White numbers, as today | The same |
| Member who said no, or whose watch has no heart sensor | No heart, as today | Allow it in the watch's settings |
| Member without MettleUp Plus on the watch; iPhone member; gym; HQ | Nothing new | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member wears the watch loosely | Nobody else | Nothing: no heart rate leaves the watch | It is not told | Never |
| The sensor of the watch marks a number as bad | The member, on the watch | The previous good number in grey, then "Reading…" | On the page itself, no message | At once, "Reading…" after 10 seconds |

No message between watch and phone changes, so old and new versions work together as today.

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `HeartRate.onDataReceived`, `HeartMarks` | A steady pulse: one drawing (R-1175, `HeartHold`) | still works: a steady pulse | HeartRedrawTest, unchanged; T4; FEEL K-rest-mix, K-heart-now |
| `WatchCopy.shownStatus` | Set page, effort question, "Not saved", the app's own dimmed screen, the watch's own dimmed screen | still works: the set page, the effort question and "Not saved"; still works: the app's own dimmed screen; still works: the watch's own dimmed screen | WatchLayoutTest `heartLineSaysWhatIsHappeningInWords` and `dimHeartHasOneStyleOnEveryScreen`, WatchLogRenderTest `heartRateHeldThroughADrop`, all unchanged; WatchLayoutTest `aSensorThatIsOffDrawsNoDimHeartLine` (one line changed); FEEL K-rest-mix-dim |
| The places of the rest screen (F378, not changed) | Heart rate and steps in the rest | still works: heart rate and steps in the rest | WatchLogSmallRoundTest, DayStepsTest, unchanged; FEEL K-rest-mix, K-steps-listen, K-steps-gone |
| `MainActivity.onHeartStatus`, `forgetsHeart` | The minute off the wrist and the 12 minutes (`countsChange`, not changed) | still works: a phone change while the watch lies on a bench | SelfDimTest `aShortTimeOffTheWristStillCounts`, `aReadingMeansTheSensorReads`, unchanged |
| `WatchCopy.heartSpoken` (not changed) | The screen reader | still works: a screen reader | WatchLayoutTest `aHeldNumberIsSpokenAsTheLastReading`, unchanged |
| When the sensor runs (`measureHeart`, `DisposableEffect(measure)`, not changed) | Leaving MettleUp, the lock of MettleUp Plus, the watch's own Allow box | still works: leaving MettleUp; still works: without MettleUp Plus, and no workout; still works: the watch's own Allow box | SelfDimTest `theHeartSensorRunsBrightAndWhileHeldDimOnly`, unchanged; FEEL part E, K-ask-allow |

## 5. Test cases
### WEARTEST/HeartReadingTest.kt (new file, whole text)
```kotlin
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
    val back = h.reading(138.0, 16_000L)
    for (dim in listOf(false, true)) {
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 140", true), line(h, 6_500L, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ Reading…", true), line(h, 15_001L, dim))
      assertEquals("dim=$dim", WatchCopy.HeartLine("♥ 138", false), line(back, 16_500L, dim))
    }
  }

  /** T3 (H7), negative: a watch that calls every number bad keeps its numbers. */
  @Test
  fun aWatchThatCallsEveryNumberBadKeepsThem() {
    for (k in 0 until 3) {
      assertEquals(listOf(132.0), read(point(132.0, SensorStatus.UNRELIABLE)))
      assertEquals(listOf(133.0), read(point(133.0, SensorStatus.NO_CONTACT)))
    }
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
```
Red on commit 1: T1, T2, T5, T7. Green on both: T3, T4, T6.

### T8 in WEARTEST/WatchLayoutTest.kt, directly before the comment of `theSearchingWordsAreReading` (H2, H9); red on commit 1
```kotlin
  /** C-80: the sensor reads, but no good number came yet: "Reading…", never a dash and never an empty place. */
  @Test
  fun noGoodNumberYetSaysReading() {
    for (dim in listOf(false, true)) {
      // Negative: a sensor that does not work stays a dash, and dimmed no line.
      val off = WatchCopy.heartLine(true, WatchCopy.shownStatus(true, HeartRate.Status.UNAVAILABLE), null, dim)
      assertEquals("dim=$dim", if (dim) null else WatchCopy.HeartLine("♥ —", true), off)
      for (h in listOf(HeartHold(), HeartHold().reading(0.0, 1_000L))) {
        val s = WatchCopy.shownStatus(true, HeartRate.Status.READING, h)
        assertEquals("dim=$dim $h", WatchCopy.HeartLine("♥ Reading…", true), line(h, s, 1_500L, dim))
      }
    }
  }

```
**Old lines of this file that change in commit 2, on purpose.** No other old expectation changes.
- In `aSensorThatIsOffDrawsNoDimHeartLine` the first line becomes two:
```kotlin
    for (s in HeartRate.Status.values()) if (s != HeartRate.Status.READING) assertEquals(s, WatchCopy.shownStatus(true, s))
    assertEquals(HeartRate.Status.WAITING, WatchCopy.shownStatus(true, HeartRate.Status.READING))
```
- In `aNumberFollowedByZerosIsGreyNotLive` the two lines from `// No number before the 0s: as before.` become:
```kotlin
    // No number before the 0s: "Reading…" too (C-80).
    assertEquals(HeartRate.Status.WAITING, WatchCopy.shownStatus(true, r, HeartHold().reading(0.0, 1_000L)))
```
- In the comment above that test `before the 0s, nothing changes.` becomes `before the 0s: "Reading…" too (C-80).`

### T9 in WEARTEST/SelfDimTest.kt, directly before the comment of `aReadingWhileUnavailableMeansTheSensorReads` (H5); red on commit 1
```kotlin
  /** C-80: a number that came while the watch was off the wrist is gone when it is back on. */
  @Test
  fun aLateNumberFromOffTheWristIsForgotten() {
    // Negative: a search between two readings keeps the number for its 10 seconds.
    assertFalse(SelfDim.forgetsHeart(HeartRate.Status.READING, HeartRate.Status.WAITING))
    assertFalse(SelfDim.forgetsHeart(HeartRate.Status.WAITING, HeartRate.Status.READING))
    for (s in HeartRate.Status.values()) {
      assertTrue("$s", SelfDim.forgetsHeart(s, HeartRate.Status.OFF_WRIST))
      assertTrue("$s", SelfDim.forgetsHeart(s, HeartRate.Status.UNAVAILABLE))
    }
    assertTrue(SelfDim.forgetsHeart(HeartRate.Status.OFF_WRIST, HeartRate.Status.WAITING))
    assertTrue(SelfDim.forgetsHeart(HeartRate.Status.OFF_WRIST, HeartRate.Status.READING))
  }

```

### T10 in FEEL, the cloud check K-heart-now (after the review: never FAIL, and PASS only with bad marks alone; the text in the script is the valid one)
The function goes directly before `d_rest_mix() {`. Its call, `  d_heart_now "${h#*$'\t'}"`, goes in `d_rest_mix` directly before the first line `  d_arm "$D_DOWN"` (after the `fi` of the bright part).
```bash
d_heart_now() { # words over "bpm". C-80, K-heart-now: a watch that calls every number bad still shows its numbers
  local h="$1"
  if grep -qE '^[0-9]+$' <<< "$h"; then
    result K-heart-now PASS "a heart number shows: $h"
    return
  fi
  if ! d_line 'heart: mark (no contact|unreliable)'; then
    result K-heart-now INFO "not decided: no heart number (\"$h\"), and the log has no number with a bad mark"
    return
  fi
  d_look d-heart-now
  h="$(d_vital d-heart-now bpm)"; h="${h#*$'\t'}"
  d_pic d-heart-now
  if grep -qE '^[0-9]+$' <<< "$h"; then
    result K-heart-now PASS "a heart number shows, one look later: $h"
  elif [ "$D_IS" != "rest" ] || [ "$h" != "Reading…" ] || d_line 'heart: mark good'; then
    result K-heart-now INFO "not decided: $D_IS, \"$h\"; the watch gave a good mark too, or it said something else than Reading"
  else
    result K-heart-now FAIL "the watch gave only numbers with a bad mark, and the screen says \"$h\" in place of them"
  fi
}
```
It costs no run of its own and at most one more look. An old watch app writes no "heart: mark", so it gives INFO or PASS. It has not run, and its syntax was not checked; task 1.4 does that.

**Not provable in the cloud:** a loose strap, a watch off the wrist, a real bad mark, the battery. For the real wrist: task 3.3.
