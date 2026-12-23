package com.forgeai.phone

import android.content.Context
import android.os.Handler
import android.os.Looper
import com.android.installreferrer.api.InstallReferrerClient
import com.android.installreferrer.api.InstallReferrerStateListener
import java.util.concurrent.atomic.AtomicBoolean

/**
 * R-782: Google Play's install referrer ("gym=RAMS01" when the member came from a gym's QR poster).
 * Answers once: the referrer text, or null (not from Play, no referrer, Play too old, or 3 s passed).
 * Never throws. The connection is always closed after the answer.
 *
 * R-917 / R-912 (F324): [readDetails] also answers when Play began this install
 * (ReferrerDetails.getInstallBeginTimestampSeconds, in ms; null when Play does not say), so the app can
 * tell a "referrer read" mark restored by Android's backup from a mark written on this install.
 */
object InstallReferrer {
  /**
   * The referrer text and when Play began this install (epoch ms), either null when unknown.
   * R-966 (F358): also when the gym link was tapped, and both times on Google's clock, so the app can tell a tap
   * just before THIS install from an old one Play still hands over.
   */
  data class Details(
    val referrer: String?,
    val installBeginMs: Long?,
    val clickMs: Long? = null,
    val installBeginServerMs: Long? = null,
    val clickServerMs: Long? = null,
  )

  /** Seconds -> ms, null when Play says 0 or the call is missing on this Play version. Never throws. */
  private fun ms(what: String, read: () -> Long): Long? = try {
    val sec = read()
    if (sec > 0L) sec * 1000L else null
  } catch (e: Exception) {
    android.util.Log.w("ForgeReferrer", "could not read the Play $what time", e)
    null
  }

  /** join-one-journey A1 (F483): the longest wait for [readAnswer] (a cold phone on slow gym Wi-Fi). */
  const val ANSWER_WAIT_MS = 8_000L
  const val TIMEOUT = "timeout"
  private const val UNAVAILABLE = "unavailable"
  private const val ERROR = "error"

  /**
   * Play's answer with its kind (ok, unavailable, unsupported, timeout, error), so the app never counts a failure as
   * "read". [firstInstallMs] is the phone's own time of the first install, there for every kind.
   */
  data class Answer(val kind: String, val details: Details?, val firstInstallMs: Long?)

  /** Play's response code as the kind of answer. PURE. */
  fun answerKind(code: Int): String = when (code) {
    InstallReferrerClient.InstallReferrerResponse.OK -> "ok"
    InstallReferrerClient.InstallReferrerResponse.SERVICE_UNAVAILABLE,
    InstallReferrerClient.InstallReferrerResponse.SERVICE_DISCONNECTED,
    -> UNAVAILABLE
    InstallReferrerClient.InstallReferrerResponse.FEATURE_NOT_SUPPORTED -> "unsupported"
    else -> ERROR
  }

  private fun firstInstallMs(c: Context): Long? = try {
    c.packageManager.getPackageInfo(c.packageName, 0).firstInstallTime.takeIf { it > 0L }
  } catch (e: Exception) {
    android.util.Log.w("ForgeReferrer", "could not read the first install time", e)
    null
  }

  /** Answers once, within 8 s, always with a kind. Always closes the connection, never throws. */
  fun readAnswer(c: Context, done: (Answer) -> Unit) {
    val answered = AtomicBoolean(false)
    val installed = firstInstallMs(c)
    var client: InstallReferrerClient? = null
    fun finish(kind: String, details: Details? = null) {
      if (!answered.compareAndSet(false, true)) return
      try {
        client?.endConnection()
      } catch (e: Exception) {
        android.util.Log.w("ForgeReferrer", "could not close the Play install link", e)
      }
      done(Answer(kind, details, installed))
    }
    try {
      client = InstallReferrerClient.newBuilder(c).build()
      client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(code: Int) {
          val kind = answerKind(code)
          if (kind != "ok") {
            finish(kind)
            return
          }
          try {
            val d = client?.installReferrer
            if (d == null) {
              finish(ERROR)
              return
            }
            finish(
              kind,
              Details(
                d.installReferrer?.takeIf { it.isNotBlank() },
                ms("install") { d.installBeginTimestampSeconds },
                ms("tap") { d.referrerClickTimestampSeconds },
                ms("server install") { d.installBeginTimestampServerSeconds },
                ms("server tap") { d.referrerClickTimestampServerSeconds },
              ),
            )
          } catch (e: Exception) {
            android.util.Log.w("ForgeReferrer", "could not read the Play install link", e)
            finish(ERROR)
          }
        }

        override fun onInstallReferrerServiceDisconnected() {
          finish(UNAVAILABLE)
        }
      })
      Handler(Looper.getMainLooper()).postDelayed({ finish(TIMEOUT) }, ANSWER_WAIT_MS)
    } catch (e: Exception) {
      android.util.Log.w("ForgeReferrer", "could not start the Play install link read", e)
      finish(ERROR)
    }
  }

  fun read(c: Context, done: (String?) -> Unit) {
    readDetails(c) { done(it?.referrer) }
  }

  /** Answers once: the details, or null (not from Play, Play too old, or 3 s passed). Never throws. */
  fun readDetails(c: Context, done: (Details?) -> Unit) {
    val answered = AtomicBoolean(false)
    var client: InstallReferrerClient? = null
    fun finish(value: Details?) {
      if (!answered.compareAndSet(false, true)) return
      try {
        client?.endConnection()
      } catch (e: Exception) {
        android.util.Log.w("ForgeReferrer", "could not close the Play install link", e)
      }
      done(value)
    }
    try {
      client = InstallReferrerClient.newBuilder(c).build()
      client.startConnection(object : InstallReferrerStateListener {
        override fun onInstallReferrerSetupFinished(code: Int) {
          if (code != InstallReferrerClient.InstallReferrerResponse.OK) {
            finish(null)
            return
          }
          val details = try {
            client?.installReferrer
          } catch (e: Exception) {
            android.util.Log.w("ForgeReferrer", "could not read the Play install link", e)
            null
          }
          if (details == null) {
            finish(null)
            return
          }
          val text = try {
            details.installReferrer
          } catch (e: Exception) {
            android.util.Log.w("ForgeReferrer", "could not read the Play install link text", e)
            null
          }
          finish(
            Details(
              text?.takeIf { it.isNotBlank() },
              ms("install") { details.installBeginTimestampSeconds },
              ms("tap") { details.referrerClickTimestampSeconds },
              ms("server install") { details.installBeginTimestampServerSeconds },
              ms("server tap") { details.referrerClickTimestampServerSeconds },
            ),
          )
        }

        override fun onInstallReferrerServiceDisconnected() {
          finish(null)
        }
      })
      Handler(Looper.getMainLooper()).postDelayed({ finish(null) }, 3000)
    } catch (e: Exception) {
      android.util.Log.w("ForgeReferrer", "could not start the Play install link read", e)
      finish(null)
    }
  }
}
