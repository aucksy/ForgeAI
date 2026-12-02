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
 */
object InstallReferrer {
  fun read(c: Context, done: (String?) -> Unit) {
    val answered = AtomicBoolean(false)
    var client: InstallReferrerClient? = null
    fun finish(value: String?) {
      if (!answered.compareAndSet(false, true)) return
      try {
        client?.endConnection()
      } catch (_: Exception) {
        // quiet: already closed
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
          val text = try {
            client?.installReferrer?.installReferrer
          } catch (_: Exception) {
            null
          }
          finish(text?.takeIf { it.isNotBlank() })
        }

        override fun onInstallReferrerServiceDisconnected() {
          finish(null)
        }
      })
      Handler(Looper.getMainLooper()).postDelayed({ finish(null) }, 3000)
    } catch (_: Exception) {
      finish(null)
    }
  }
}
