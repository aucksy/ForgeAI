package com.forgeai.phone

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** R-775: the quiet install's alarm (QuietInstall). Not exported: only MettleUp's own alarm reaches it. */
class QuietInstallReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != QuietInstall.ACTION) return
    val result = goAsync()
    QuietInstall.fire(context.applicationContext) { result.finish() }
  }
}
