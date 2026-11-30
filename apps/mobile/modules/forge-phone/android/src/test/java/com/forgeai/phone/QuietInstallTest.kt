package com.forgeai.phone

import com.forgeai.phone.QuietInstall.Act
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** R-775 (D-66): when the quiet Play install may restart the app. Pure JVM. */
class QuietInstallTest {
  private fun d(allowed: Boolean = true, inFront: Boolean = false, workout: Boolean = false, status: String = "downloaded", tries: Int = 0) =
    QuietInstall.decide(allowed, inFront, workout, status, tries)

  @Test fun waits_15_minutes_away_not_60_seconds() {
    assertEquals(15 * 60 * 1000L, QuietInstall.DELAY_MS)
  }

  @Test fun a_finished_download_installs_when_away_with_no_workout() {
    assertEquals(Act.INSTALL, d())
  }

  @Test fun never_while_the_app_is_in_front_or_was_called_off() {
    assertEquals(Act.STOP, d(inFront = true))
    assertEquals(Act.STOP, d(allowed = false))
  }

  @Test fun a_workout_notification_up_waits_for_the_next_alarm_never_installs() {
    assertEquals(Act.LATER, d(workout = true))
    assertEquals(Act.STOP, d(workout = true, tries = QuietInstall.MAX_TRIES))
  }

  @Test fun a_download_still_running_tries_again_at_most_8_times() {
    assertEquals(Act.LATER, d(status = "downloading", tries = 0))
    assertEquals(Act.LATER, d(status = "pending", tries = 7))
    assertEquals(Act.STOP, d(status = "downloading", tries = 8))
  }

  @Test fun nothing_downloaded_or_a_failed_download_stops() {
    for (s in listOf("none", "failed", "canceled", "installed", "installing")) assertEquals(s, Act.STOP, d(status = s))
  }

  @Test fun the_workout_notifications_are_recognised_by_id_or_channel() {
    assertTrue(QuietInstall.workoutShowing(listOf(41004 to "workout-live")))
    assertTrue(QuietInstall.workoutShowing(listOf(41001 to null)))
    assertTrue(QuietInstall.workoutShowing(listOf(7 to "workout-ongoing")))
    assertFalse(QuietInstall.workoutShowing(listOf(12 to "rest-timer", 3 to null)))
    assertFalse(QuietInstall.workoutShowing(emptyList()))
  }
}
