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
