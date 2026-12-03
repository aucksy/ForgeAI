package com.forgeai.phone

import android.content.Context
import android.content.pm.PackageManager
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager

/**
 * R-878: the phone's cameras, read BEFORE the gym QR scanner starts expo-camera. CameraX checks at start that
 * every camera the phone declares (PackageManager camera features) really exists and throws "Device reporting
 * less cameras than anticipated" on the main thread when one is missing, which closes the app. JS compares
 * these facts (src/lib/cameraCheck.ts) and never mounts the camera view when CameraX would throw.
 * Reads only whether cameras exist; never opens one. Never throws.
 */
object CameraFacts {
  fun read(c: Context): Map<String, Any?> {
    val pm = c.packageManager
    val saysBack = try { pm.hasSystemFeature(PackageManager.FEATURE_CAMERA) } catch (e: Throwable) { android.util.Log.w("ForgeCamera", "back camera feature could not be read", e); false }
    val saysFront = try { pm.hasSystemFeature(PackageManager.FEATURE_CAMERA_FRONT) } catch (e: Throwable) { android.util.Log.w("ForgeCamera", "front camera feature could not be read", e); false }
    var back = 0
    var front = 0
    var total = 0
    var error: String? = null
    try {
      val cm = c.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
      if (cm == null) {
        error = "no camera service"
      } else {
        for (id in cm.cameraIdList) {
          total++
          val facing = try {
            cm.getCameraCharacteristics(id).get(CameraCharacteristics.LENS_FACING)
          } catch (e: Throwable) {
            android.util.Log.w("ForgeCamera", "camera $id facing could not be read", e)
            null
          }
          when (facing) {
            CameraCharacteristics.LENS_FACING_BACK -> back++
            CameraCharacteristics.LENS_FACING_FRONT -> front++
          }
        }
      }
    } catch (e: Throwable) {
      error = "${e.javaClass.simpleName}: ${e.message ?: ""}"
    }
    return mapOf(
      "saysBack" to saysBack,
      "saysFront" to saysFront,
      "back" to back,
      "front" to front,
      "total" to total,
      "error" to error,
    )
  }
}
