package com.forgeai.phone

import com.android.installreferrer.api.InstallReferrerClient.InstallReferrerResponse
import org.junit.Assert.assertEquals
import org.junit.Test

/** join-one-journey A1 (F483): Play's code as the kind of answer; only `ok` is an answer the app may mark as read. Pure JVM. */
class InstallReferrerTest {
  @Test fun ok() {
    assertEquals("ok", InstallReferrer.answerKind(InstallReferrerResponse.OK))
  }

  @Test fun no_service_or_a_lost_service_is_unavailable() {
    assertEquals("unavailable", InstallReferrer.answerKind(InstallReferrerResponse.SERVICE_UNAVAILABLE))
    assertEquals("unavailable", InstallReferrer.answerKind(InstallReferrerResponse.SERVICE_DISCONNECTED))
  }

  @Test fun an_old_play_is_unsupported() {
    assertEquals("unsupported", InstallReferrer.answerKind(InstallReferrerResponse.FEATURE_NOT_SUPPORTED))
  }

  @Test fun a_developer_or_permission_error_and_any_other_code_is_an_error() {
    assertEquals("error", InstallReferrer.answerKind(InstallReferrerResponse.DEVELOPER_ERROR))
    assertEquals("error", InstallReferrer.answerKind(4)) // PERMISSION_ERROR
    assertEquals("error", InstallReferrer.answerKind(99))
    assertEquals("error", InstallReferrer.answerKind(-7))
  }

  @Test fun play_gets_8_seconds() {
    assertEquals(8_000L, InstallReferrer.ANSWER_WAIT_MS)
    assertEquals("timeout", InstallReferrer.TIMEOUT)
  }
}
