package com.forgeai.wear

import com.forgeai.wear.RestOnTime.Plan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** R-775 (D-66): who makes a rest's end buzz come on time on the watch. Pure JVM. */
class RestOnTimeTest {
  @Test
  fun exactAlarmsAllowedKeepTheAlarmClock() {
    assertEquals(Plan.ALARM, RestOnTime.plan(exact = true, serviceRunning = false))
    assertEquals(Plan.ALARM, RestOnTime.plan(exact = true, serviceRunning = true))
  }

  @Test
  fun noExactAlarmsDuringAWorkoutTheServiceTimesTheRest() {
    assertEquals(Plan.SERVICE, RestOnTime.plan(exact = false, serviceRunning = true))
  }

  @Test
  fun neitherLetsThePhoneCopyThrough() {
    assertEquals(Plan.BRIDGE, RestOnTime.plan(exact = false, serviceRunning = false))
    assertFalse(RestOnTime.ownOnTime(Plan.BRIDGE))
    assertTrue(RestOnTime.ownOnTime(Plan.SERVICE))
    assertTrue(RestOnTime.ownOnTime(Plan.ALARM))
  }

  @Test
  fun aLateOwnAlarmInTheBridgePlanPostsWithoutASecondBuzz() {
    assertEquals(10_000L, RestOnTime.LATE_MS)
    assertTrue(RestOnTime.buzzOwn(Plan.BRIDGE, 0L))
    assertTrue(RestOnTime.buzzOwn(Plan.BRIDGE, 10_000L))
    assertFalse(RestOnTime.buzzOwn(Plan.BRIDGE, 10_001L))
    assertFalse(RestOnTime.buzzOwn(Plan.BRIDGE, 5 * 60_000L))
  }

  @Test
  fun theWatchOwnBuzzAlwaysComesWhenItIsOnTimeItself() {
    assertTrue(RestOnTime.buzzOwn(Plan.ALARM, 5 * 60_000L))
    assertTrue(RestOnTime.buzzOwn(Plan.SERVICE, 5 * 60_000L))
    // The phone ended the rest first (negative lateness): the watch buzzes now.
    assertTrue(RestOnTime.buzzOwn(Plan.BRIDGE, -3_000L))
  }

  // G5 review: the phone's copy cannot reach a watch whose phone is out of reach, so the late alarm buzzes.
  @Test
  fun aLateOwnAlarmStillBuzzesWhenThePhoneIsOutOfReach() {
    assertTrue(RestOnTime.buzzLate(phoneConnected = false))
    assertFalse(RestOnTime.buzzLate(phoneConnected = true))
  }
}
