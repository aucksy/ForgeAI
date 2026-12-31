package com.forgeai.wear

import android.app.Application
import android.app.NotificationManager
import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataMap
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

/**
 * R-730 (30 Nov 2026, R-724's cloud picture): the phone's "needs MettleUp Plus" item reached the watch as an
 * ordinary open workout, so the locked watch drew the between-sets screen (its words cut to one line), read the
 * heart rate, held the screen on, ran the workout service and opened itself. The lock item now says so
 * (locked = true) and the watch treats it as no workout, with its own screen.
 */
@RunWith(AndroidJUnit4::class)
class WatchLockTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  /** The item the phone puts while locked (WearWire.lockedItem), as the Data Layer hands it to the watch. */
  private fun lockedItem(locked: Boolean = true) = DataMap().apply {
    putBoolean("active", true)
    putString("title", TITLE)
    putString("text", WORDS)
    putString("done", "")
    putString("set", "")
    putString("last", "")
    putString("goal", "")
    putString("accent", "")
    putBoolean("saved", false)
    putBoolean("logFlow", false)
    putBoolean("eOn", false)
    if (locked) putBoolean("locked", true)
  }

  private fun workoutItem() = DataMap().apply {
    putBoolean("active", true)
    putString("title", "Bench Press")
    putString("set", "Set 2 of 4")
  }

  @Test
  fun aLockedItemIsNoWorkoutOnTheWatch() {
    WatchSync.workout(ctx, lockedItem(), 1L)
    val s = snap()
    assertTrue("the watch knows it is locked", s.locked)
    assertFalse("a locked workout is not a workout on the watch", s.workoutActive)
    assertFalse("nothing keeps the workout service or notice up", WatchState.workoutOpen(ctx))
    assertEquals(TITLE, s.title)
    assertEquals(WORDS, s.text)
  }

  @Test
  fun aLockedItemStartsNothingOnTheWatch() {
    WatchSync.workout(ctx, lockedItem(), 1L)
    snap()
    val app = shadowOf(ctx as Application)
    assertNull("the locked watch does not open itself", app.nextStartedActivity)
    assertNull("no workout service for a locked watch", app.nextStartedService)
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    assertTrue("no 'Workout in progress' or 'Workout started' notice", shadowOf(nm).allNotifications.isEmpty())
  }

  @Test
  fun unlockingMidWorkoutOpensTheWorkoutAndClosingClearsTheLock() {
    WatchSync.workout(ctx, lockedItem(), 1L)
    assertTrue(snap().locked)
    // The gym joins Plus mid-workout: the phone sends the workout again (R-633), with no lock.
    WatchSync.workout(ctx, workoutItem(), 2L)
    val open = snap()
    assertFalse(open.locked)
    assertTrue(open.workoutActive)
    assertTrue(WatchState.workoutOpen(ctx))
    // Locked again, then the workout is finished on the phone: a closed item clears the lock too.
    WatchSync.workout(ctx, lockedItem(), 3L)
    assertTrue(snap().locked)
    WatchSync.workout(ctx, DataMap().apply { putBoolean("active", false); putBoolean("saved", true) }, 4L)
    val closed = snap()
    assertFalse(closed.locked)
    assertFalse(closed.workoutActive)
    // G2 (inline): the watch ran no workout, so it does not say "Workout saved" either.
    assertEquals(0L, closed.savedAt)
  }

  /** R-1171, T12: after a locked workout the watch asks nothing, until a workout opens without the lock. */
  @Test
  fun afterALockedWorkoutNothingIsAsked() {
    val closing = DataMap().apply { putBoolean("active", false); putBoolean("saved", true) }
    WatchSync.workout(ctx, lockedItem(), 1L)
    assertTrue(snap().lastLocked)
    WatchSync.workout(ctx, closing, 2L)
    val closed = snap()
    assertFalse("the lock page is gone", closed.locked)
    assertTrue("his newest workout was locked", closed.lastLocked)
    // Negative: an open workout with no lock, and the item that closes it.
    WatchSync.workout(ctx, workoutItem(), 3L)
    assertFalse(snap().lastLocked)
    WatchSync.workout(ctx, closing, 4L)
    assertFalse("the questions may come", snap().lastLocked)
  }

  /**
   * R-1171, T15 (code review, find 1): nobody asks a locked member about alerts, so that question must not keep the
   * phone's countdown off his watch. The tests run on Android 14 (robolectric.properties).
   */
  @Test
  fun aLockedMemberKeepsThePhonesCountdown() {
    val closing = DataMap().apply { putBoolean("active", false); putBoolean("saved", true) }
    assertTrue("a new install: the question is left", WatchAsks.alertsLeft(ctx))
    WatchSync.workout(ctx, lockedItem(), 1L)
    assertFalse("locked: the question cannot come", WatchAsks.alertsLeft(ctx))
    WatchSync.workout(ctx, closing, 2L)
    assertFalse("nor after that workout", WatchAsks.alertsLeft(ctx))
    // Negative: a workout with no lock. The question comes after it, so the copy stays away until then.
    WatchSync.workout(ctx, workoutItem(), 3L)
    assertTrue(WatchAsks.alertsLeft(ctx))
  }

  /** R-1270, E8: his newest workout was locked, it is closed, and he erases his data: the watch still asks him nothing. */
  @Test
  fun anEraseLeavesALockedMemberInPeace() {
    val closing = DataMap().apply { putBoolean("active", false) }
    fun forget(upTo: Long, seq: Long) = WatchSync.clear(
      ctx,
      DataMap().apply {
        putLong("upTo", upTo)
        putString("upToLink", "install-a")
        putLong("at", System.currentTimeMillis())
        putString("link", "install-a")
      },
      seq,
    )
    WatchSync.workout(ctx, lockedItem(), 1L)
    WatchSync.workout(ctx, closing, 2L)
    forget(upTo = 3L, seq = 1_000_000L)
    assertTrue("his newest workout was locked", snap().lastLocked)
    assertFalse("no question about alerts", WatchAsks.alertsLeft(ctx))
    assertEquals(
      WatchScreenKind.NOTHING_OPEN,
      ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true),
    )
    // Negative: a newest workout with no lock.
    WatchSync.workout(ctx, workoutItem(), 4L)
    WatchSync.workout(ctx, closing, 5L)
    forget(upTo = 6L, seq = 1_000_001L)
    assertFalse("as today", snap().lastLocked)
  }

  @Test
  fun anOlderPhoneAppWithNoLockKeyIsAWorkoutAsBefore() {
    WatchSync.workout(ctx, lockedItem(locked = false), 1L)
    val s = snap()
    assertFalse(s.locked)
    assertTrue(s.workoutActive)
  }

  @Test
  fun theLockComesFirstOnTheWatch() {
    val locked = WatchState.Snapshot(null, false, TITLE, WORDS, locked = true)
    // Before the permission asks (the locked app uses neither) and before "phone not connected" (the words
    // came from the phone and stay true while it is away).
    assertEquals(WatchScreenKind.LOCKED, ScreenSelector.select(locked, askHeartRate = true, askAlerts = true, phoneConnected = false))
    assertEquals(WatchScreenKind.LOCKED, ScreenSelector.select(locked, askHeartRate = false, askAlerts = false, phoneConnected = true))
    // Not locked: as before.
    assertEquals(WatchScreenKind.NOTHING_OPEN, ScreenSelector.select(locked.copy(locked = false), false, false, true))
  }

  @Test
  fun theHeartSensorStaysOffWhileLocked() {
    val locked = WatchState.Snapshot(null, false, TITLE, WORDS, locked = true)
    val workout = WatchState.Snapshot(null, true, "Bench Press")
    assertTrue(SelfDim.measureHeart(onScreen = true, systemDim = false, selfDim = false, held = false, allowed = true, snap = workout))
    assertFalse(SelfDim.measureHeart(onScreen = true, systemDim = false, selfDim = false, held = false, allowed = true, snap = locked))
    // A locked snapshot that still says a workout is open (belt and braces): still off.
    assertFalse(SelfDim.measureHeart(onScreen = true, systemDim = false, selfDim = false, held = false, allowed = true, snap = locked.copy(workoutActive = true)))
  }

  @Test
  fun theWordsSplitIntoOneBlockPerSentence() {
    assertEquals(
      listOf("The watch app is part of Plus.", "It is free if your gym uses MettleUp.", "Keep logging on your phone."),
      WatchCopy.lockLines(WORDS),
    )
    // The older words (one long sentence pair) split too; a text with no full stop stays whole; blank = none.
    assertEquals(2, WatchCopy.lockLines("Your watch needs MettleUp Plus. It is free if your gym uses MettleUp.").size)
    assertEquals(listOf("Needs Plus"), WatchCopy.lockLines("  Needs Plus "))
    assertEquals(emptyList<String>(), WatchCopy.lockLines("   "))
    // Never more blocks than the screen has room for: the rest joins the last one.
    val many = WatchCopy.lockLines("A. B. C. D. E. F.")
    assertEquals(WatchCopy.LOCK_MAX_LINES, many.size)
    assertEquals("D. E. F.", many.last())
  }

  companion object {
    const val TITLE = "MettleUp Plus"
    const val WORDS = "The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone."
  }
}
