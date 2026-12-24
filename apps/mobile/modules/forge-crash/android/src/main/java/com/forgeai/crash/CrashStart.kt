package com.forgeai.crash

import android.annotation.TargetApi
import android.app.ActivityManager
import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.net.Uri
import android.os.Build
import android.util.Log

/**
 * R-1139 (design D4): Android creates a provider before the app's own start code, so an error while React Native
 * starts is kept too. It holds no data. Nothing here may stop the app: each step catches everything.
 */
class CrashStart : ContentProvider() {
  override fun onCreate(): Boolean {
    try {
      context?.let { JavaCrash.install(it) }
    } catch (e: Throwable) {
      Log.w(TAG, "crash handler not set", e)
    }
    try {
      if (Build.VERSION.SDK_INT >= 30) context?.let { rememberVersion(it) }
    } catch (e: Throwable) {
      Log.w(TAG, "version not left for the exit record", e)
    }
    return true
  }

  /** Android hands these bytes back with the exit, so a report carries the version that crashed. */
  @TargetApi(30)
  private fun rememberVersion(context: Context) {
    val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return
    // The system takes at most 128 bytes.
    am.setProcessStateSummary(versionOf(context).take(60).toByteArray(Charsets.US_ASCII))
  }

  override fun query(uri: Uri, projection: Array<String>?, selection: String?, selectionArgs: Array<String>?, sortOrder: String?): Cursor? = null
  override fun getType(uri: Uri): String? = null
  override fun insert(uri: Uri, values: ContentValues?): Uri? = null
  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?): Int = 0
  override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?): Int = 0

  companion object {
    private const val TAG = "ForgeCrash"

    /** This build's version name, or "" when Android does not answer. */
    internal fun versionOf(context: Context): String =
      try {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: ""
      } catch (_: Exception) {
        // quiet: the report goes out without a version
        ""
      }
  }
}
