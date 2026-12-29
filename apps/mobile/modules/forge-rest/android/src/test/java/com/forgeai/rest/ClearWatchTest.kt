package com.forgeai.rest

import android.content.Context
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/**
 * R-1270 (openspec erase-clears-the-watch), E1 and E7: what the phone leaves for the watch when its data is erased. The
 * real [WearSync], [WearOutbox] and [WearLink] run; the sending is paused, so all of it waits in the outbox.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ClearWatchTest {
  private val ctx: Context = RuntimeEnvironment.getApplication()

  @Before
  fun aPhoneWithNoWearOs() {
    ctx.getSharedPreferences("forgeai_wear_sync", Context.MODE_PRIVATE).edit().clear().commit()
    // As in ClosedAppDoneTest: what goes to the watch waits in the outbox, where [toWatch] reads it.
    WearSync::class.java.getDeclaredField("unavailableUntil").apply { isAccessible = true }
      .setLong(null, System.currentTimeMillis() + 3_600_000L)
    WearSync.sendNextAgain()
  }

  @After
  fun noLock() = WearSync.setLock(ctx, null, null)

  /** The newest item that waits for the watch on [path]. */
  private fun toWatch(path: String): JSONObject {
    val box = ctx.getSharedPreferences("forgeai_wear_sync", Context.MODE_PRIVATE).getString("outbox", null)
    assertNotNull("something waits for the watch", box)
    return JSONObject(box!!).getJSONObject("items").getJSONObject(path)
  }

  /** A workout with a rest in a gym with a colour. */
  private fun aWorkoutWithARest(startedAt: Long) {
    WearSync.setAccent(ctx, "#16A34A")
    WearSync.setWorkoutStart(ctx, startedAt)
    WearSync.workout(ctx, true, "Bench Press", "Set 2 of 3")
    val now = System.currentTimeMillis()
    WearSync.rest(ctx, RestCard.Rest(now, now + 90_000L, "Bench Press, set 2"))
  }

  private fun assertNothingIsLeft(what: String) {
    val rest = toWatch("/forge/rest")
    assertEquals("$what: the rest is over", 0L, rest.getLong("endsAt"))
    assertFalse("$what: with no buzz", rest.getBoolean("ended"))
    val workout = toWatch("/forge/workout")
    assertFalse("$what: the workout is closed", workout.getBoolean("active"))
    assertFalse("$what: not \"Workout saved\"", workout.getBoolean("saved"))
    assertEquals("$what: no name", "", workout.getString("title"))
    assertEquals("$what: no colour", "", workout.getString("accent"))
    assertFalse("$what: no start time", workout.has("workoutStart"))
  }

  @Test
  fun anEraseLeavesOnlyClosedStatesAndTheForget() {
    val before = System.currentTimeMillis()
    val start = before - 600_000L
    aWorkoutWithARest(start)
    assertTrue(toWatch("/forge/workout").getBoolean("active"))
    assertEquals("#16A34A", toWatch("/forge/workout").getString("accent"))
    assertEquals(start, toWatch("/forge/workout").getLong("workoutStart"))
    assertTrue(toWatch("/forge/rest").getLong("endsAt") > before)
    val last = WearLink.next(ctx)

    WearSync.clearWatch(ctx)

    assertNothingIsLeft("erased")
    val forget = toWatch("/forge/clear")
    val next = WearLink.next(ctx)
    assertTrue("a number after the one of before", forget.getLong("upTo") > last.seq)
    assertTrue("and before the next one", forget.getLong("upTo") < next.seq)
    assertEquals("the install that gave it", next.id, forget.getString("upToLink"))
    assertTrue("when", forget.getLong("at") in before..System.currentTimeMillis())
  }

  /** E8: also for a member without MettleUp Plus, whose watch holds the words of the lock. */
  @Test
  fun aLockedWatchIsToldToo() {
    aWorkoutWithARest(System.currentTimeMillis() - 600_000L)
    WearSync.setLock(ctx, "MettleUp Plus", "The watch app is part of Plus.")
    WearSync.resendWorkout(ctx)
    assertTrue("the lock went", toWatch("/forge/workout").getBoolean("locked"))

    WearSync.clearWatch(ctx)

    assertNothingIsLeft("locked")
    assertTrue(toWatch("/forge/clear").getLong("upTo") > 0L)
  }

  /** E4: a workout that begins after the erase stands beside the "forget" and does not take its place. */
  @Test
  fun aNewWorkoutWaitsBesideTheForget() {
    aWorkoutWithARest(System.currentTimeMillis() - 600_000L)
    WearSync.clearWatch(ctx)
    val upTo = toWatch("/forge/clear").getLong("upTo")
    val start = System.currentTimeMillis()

    WearSync.setWorkoutStart(ctx, start)
    WearSync.workout(ctx, true, "Squat", "Set 1 of 3")

    val workout = toWatch("/forge/workout")
    assertTrue(workout.getBoolean("active"))
    assertEquals("Squat", workout.getString("title"))
    assertEquals(start, workout.getLong("workoutStart"))
    assertEquals("the \"forget\" still names the number of the erase", upTo, toWatch("/forge/clear").getLong("upTo"))
    assertTrue("the workout gets a higher one", WearLink.next(ctx).seq > upTo)
  }

  /** The app was closed and starts again: its memory is empty, its storage is not. */
  private fun aFreshStart(): WearOutbox {
    val sync = WearSync::class.java
    val box = sync.getDeclaredField("outbox").apply { isAccessible = true }.get(null) as WearOutbox
    for (name in listOf("latest", "inFlight")) {
      (WearOutbox::class.java.getDeclaredField(name).apply { isAccessible = true }.get(box) as MutableMap<*, *>).clear()
    }
    sync.getDeclaredField("restored").apply { isAccessible = true }.setBoolean(null, false)
    return box
  }

  /** E7: nothing could be sent for 7 hours. The next start of the app sends the "forget", and no state that is too old. */
  @Test
  fun aForgetOfSevenHoursAgoGoesAtTheNextStartOfTheApp() {
    aWorkoutWithARest(System.currentTimeMillis() - 600_000L)
    WearSync.clearWatch(ctx)
    val upTo = toWatch("/forge/clear").getLong("upTo")
    val p = ctx.getSharedPreferences("forgeai_wear_sync", Context.MODE_PRIVATE)
    val saved = JSONObject(p.getString("outbox", null)!!)
    assertTrue("the rest and the workout waited too", saved.getJSONObject("items").run { has("/forge/rest") && has("/forge/workout") })
    p.edit().putString("outbox", saved.put("at", System.currentTimeMillis() - 7L * 3_600_000L).toString()).commit()
    val box = aFreshStart()

    // What ForgeRestModule calls when the app starts.
    WearSync.probeWatch(ctx)

    val due = box.takeDue()
    due.forEach { box.failed(it) }
    assertEquals("only the \"forget\" goes", listOf("/forge/clear"), due.map { it.path })
    assertEquals("with the number of the erase", upTo, due.single().values["upTo"])
  }
}
