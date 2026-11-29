package com.forgeai.wear

import android.content.Context
import android.os.PowerManager
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

/**
 * R-353: the watch's state line reads the watch (Robolectric). R-695 (owner, 27 Nov 2026: remove the watch screen
 * log): the diary is no longer kept on the watch, an old one is deleted, and the /forge/diag item carries only the
 * "watch is here" time the phone's update pop-up reads (R-575), never the diary text.
 */
@RunWith(AndroidJUnit4::class)
class AmbientDiagStoreTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private fun oldStore() = ctx.getSharedPreferences("forgeai_watch_diag", Context.MODE_PRIVATE)

  // R-695 tests first on a shared main: expected red until the build, which removes this expected=.
  @Test(expected = AssertionError::class)
  fun aNoteNoLongerKeepsTheDiaryOnTheWatch() {
    AmbientDiag.note(ctx, "stop", "blackout=1")
    AmbientDiag.note(ctx, "create")
    assertNull(oldStore().getString("log", null))
  }

  // R-695 tests first on a shared main: expected red until the build, which removes this expected=.
  @Test(expected = AssertionError::class)
  fun anOldDiaryIsDeletedWhenTheWatchAppStarts() {
    oldStore().edit().putString("log", "11-10 09:00:00.000 create").commit()
    AmbientDiag.clean(ctx)
    assertNull(oldStore().getString("log", null))
    // Again with nothing there: no harm.
    AmbientDiag.clean(ctx)
    assertNull(oldStore().getString("log", null))
  }

  // R-695 tests first on a shared main: expected red until the build, which removes this expected=.
  @Test(expected = AssertionError::class)
  fun theItemCarriesOnlyTheTime() {
    val req = AmbientDiag.presenceItem(1_700_000_000_000L)
    assertEquals(AmbientDiag.PATH, req.uri.path)
    assertEquals(1_700_000_000_000L, req.dataMap.getLong("at"))
    assertFalse(req.dataMap.containsKey("log"))
  }

  @Test
  fun stateNamesScreenAndBatterySaver() {
    val pm = ctx.getSystemService(Context.POWER_SERVICE) as PowerManager
    shadowOf(pm).turnScreenOn(false)
    shadowOf(pm).setIsPowerSaveMode(true)
    val off = AmbientDiag.state(ctx)
    assertTrue(off, off.contains("screen=0"))
    assertTrue(off, off.contains("saver=1"))
    shadowOf(pm).turnScreenOn(true)
    shadowOf(pm).setIsPowerSaveMode(false)
    val on = AmbientDiag.state(ctx)
    assertTrue(on, on.contains("screen=1"))
    assertTrue(on, on.contains("saver=0"))
  }

  @Test
  fun pushNeverThrowsWithoutPlayServices() {
    AmbientDiag.note(ctx, "stop", "blackout=1")
    AmbientDiag.push(ctx, force = true)
  }
}
