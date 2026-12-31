package com.forgeai.rest

import android.content.Context
import android.content.Intent
import java.io.File
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

/**
 * R-1175 (openspec watch-kept-sets), scenarios S2 and S7, the phone's native part: a Done comes with the phone app open,
 * and the app ends before its own save. The real [OfflineTick.keep], [OfflineTick.forget] and [RestActionReceiver] run on
 * Android 14 with its real preferences; what the ended app leaves is read from the file on the phone's storage.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class OfflineTickKeepTest {
  private val ctx: Context = RuntimeEnvironment.getApplication()
  private val workout = 1764400000001L
  private val file = File(ctx.dataDir, "shared_prefs/forgeai_offline_ticks.xml")

  @Before
  fun aClosedAppAndNoWearOs() {
    for (name in listOf("forgeai_offline_ticks", "forgeai_workout_card", "forgeai_rest_done")) {
      ctx.getSharedPreferences(name, Context.MODE_PRIVATE).edit().clear().commit()
    }
    // No code of the app runs, so a Done is handled on the phone.
    RestCard.listener = null
    // As on a phone with no Wear OS: the link is paused, so nothing goes to Google Play services.
    WearSync::class.java.getDeclaredField("unavailableUntil").apply { isAccessible = true }
      .setLong(null, System.currentTimeMillis() + 3_600_000L)
  }

  private fun log(w: Double, r: Int, rpe: Double): String =
    JSONObject().put("w", w).put("r", r).put("rpe", rpe).put("unit", "kg").toString()

  /** The Done of the watch for [set], as WearActionService sends it on. */
  private fun done(set: String, log: String): Intent =
    Intent(RestCard.ACTION_DONE)
      .putExtra(RestCard.EXTRA_DONE_WORKOUT, workout)
      .putExtra(RestCard.EXTRA_DONE_EX, "bench")
      .putExtra(RestCard.EXTRA_DONE_SET, set)
      .putExtra(RestCard.EXTRA_DONE_LABEL, "Bench Press, $set")
      .putExtra(RestCard.EXTRA_DONE_LOG, log)

  /** What the open app hands over before it takes the Done (restCard.ts keepQueuedTick). */
  private fun byTheApp(set: String, at: Long, log: String): String =
    JSONObject().put("workout", workout).put("exKey", "bench").put("setKey", set).put("at", at)
      .put("label", "Bench Press, $set").put("values", "60|8||").put("log", log).toString()

  private fun waiting(): List<JSONObject> {
    val a = JSONArray(OfflineTick.peek(ctx) ?: "[]")
    return (0 until a.length()).map { a.getJSONObject(it) }
  }

  private fun assertNumbers(q: JSONObject, w: Double, r: Int, rpe: Double) {
    val l = JSONObject(q.getString("log"))
    assertEquals(w, l.getDouble("w"), 0.0)
    assertEquals(r, l.getInt("r"))
    assertEquals(rpe, l.getDouble("rpe"), 0.0)
  }

  /** The plan that the app left: sets s2 and s3 of 3, with 90 seconds of rest. */
  private fun leavePlan() {
    fun row(set: String, n: Int): String =
      """{"exKey":"bench","setKey":"$set","open":false,"values":"60|8||","label":"Bench Press, set $n","title":"Bench Press",""" +
        """"text":"Set $n of 3 · 60 kg × 8","image":null,"rest":90,"watch":{"set":"Set $n of 3","last":"","goal":"60 kg × 8",""" +
        """"entry":{"wOn":true,"rOn":true,"w":60,"r":8,"unit":"kg","step":2.5,"warm":false,"rpe":true,"rest":90,"wNeed":true}}}"""
    val end = """{"exKey":null,"setKey":null,"open":false,"values":null,"label":null,"title":"Workout in progress","text":"All sets done · Finish","image":null,"watch":null,"rest":0}"""
    val now = System.currentTimeMillis()
    ctx.getSharedPreferences("forgeai_workout_card", Context.MODE_PRIVATE).edit()
      .putString("title", "Bench Press").putString("text", "Set 2 of 3 · 60 kg × 8").putLong("at", now)
      .putString("plan", """{"workout":$workout,"steps":[${row("s2", 2)},${row("s3", 3)},$end]}""").putLong("planAt", now)
      .commit()
  }

  /** S2: at each moment of a Done with the app open, the set stands on the phone's storage. */
  @Test
  fun aDoneWithTheAppOpenStandsOnTheStorageBeforeTheAppTakesIt() {
    val said = log(62.5, 7, 9.0)
    val heard = RestCard.doneTapped(ctx, done("s2", said))
    assertNotNull(heard)
    assertTrue(OfflineTick.keep(ctx, byTheApp("s2", heard!!.at, said)))
    // Now the app takes it. Before R-1175 the set was only in the app's memory from here to its save.
    assertEquals("s2", RestCard.takePending(ctx)?.setKey)
    assertNull(RestCard.peekPending(ctx))

    // The app ends here: what the next start finds is on the storage, not in the memory of the ended app.
    val stored = file.readText(Charsets.UTF_8)
    assertTrue(stored, stored.contains("byApp") && stored.contains("s2") && stored.contains("62.5"))
    val left = waiting()
    assertEquals(1, left.size)
    assertEquals("s2", left[0].getString("setKey"))
    assertEquals(workout, left[0].getLong("workout"))
    assertEquals("the time of Done", heard.at, left[0].getLong("at"))
    assertTrue(left[0].getBoolean("byApp"))
    assertNumbers(left[0], 62.5, 7, 9.0)

    // The next start saves it and lets it go: nothing is left that could come back.
    assertTrue(OfflineTick.forget(ctx, JSONArray().put(left[0].put("done", true)).toString()))
    assertNull(OfflineTick.peek(ctx))
    assertFalse(file.readText(Charsets.UTF_8).contains("62.5"))
  }

  /** S7: the app ended before its save, the watch said "Not saved", and they tap Done again with the app closed. */
  @Test
  fun doneAgainWithTheAppClosedLeavesTheSetOneTime() {
    leavePlan()
    val first = log(60.0, 8, 8.0)
    assertTrue(OfflineTick.keep(ctx, byTheApp("s2", System.currentTimeMillis(), first)))

    val before = System.currentTimeMillis()
    RestActionReceiver().onReceive(ctx, done("s2", log(62.5, 7, 9.0)))
    val after = System.currentTimeMillis()

    val left = waiting()
    assertEquals("one time", 1, left.size)
    assertEquals("s2", left[0].getString("setKey"))
    assertNumbers(left[0], 62.5, 7, 9.0)
    assertTrue("the time of the new Done", left[0].getLong("at") in before..after)
    assertFalse("the closed phone took it", left[0].optBoolean("byApp", false))
    assertNull("no Done waits beside it", RestCard.peekPending(ctx))
    // As for a first Done: its rest runs and names the next set.
    val rest = RestCard.load(ctx)
    assertNotNull("the rest runs", rest)
    assertEquals(90_000L, rest!!.endsAt - rest.startedAt)
    assertEquals("Bench Press, set 3", rest.next)
    assertEquals("s3", RestCard.doneTarget(ctx)?.setKey)

    // The app saves it. A late copy of the same Done brings nothing back.
    assertTrue(OfflineTick.forget(ctx, JSONArray().put(left[0].put("done", true)).toString()))
    RestActionReceiver().onReceive(ctx, done("s2", log(62.5, 7, 9.0)))
    assertNull("not a second time", OfflineTick.peek(ctx))
    assertNull(RestCard.peekPending(ctx))
  }

  /** The same Done again, number for number, is also there one time; another set beside it stays as it is. */
  @Test
  fun theSameDoneAgainIsThereOneTimeAndTheOtherSetStays() {
    leavePlan()
    val said = log(60.0, 6, 8.0)
    assertTrue(OfflineTick.keep(ctx, byTheApp("s1", 1_000L, log(57.5, 9, 7.0))))
    assertTrue(OfflineTick.keep(ctx, byTheApp("s2", 2_000L, said)))
    RestActionReceiver().onReceive(ctx, done("s2", said))
    RestActionReceiver().onReceive(ctx, done("s2", said))
    val left = waiting()
    assertEquals(listOf("s1", "s2"), left.map { it.getString("setKey") })
    assertNumbers(left[0], 57.5, 9, 7.0)
    assertEquals(1_000L, left[0].getLong("at"))
    assertNumbers(left[1], 60.0, 6, 8.0)
  }

  /** What the phone cannot keep it says so, and the list that waits stays whole. */
  @Test
  fun aSetThatCannotBeReadIsNotKeptAndTheOthersStay() {
    assertTrue(OfflineTick.keep(ctx, byTheApp("s1", 1_000L, log(57.5, 9, 7.0))))
    assertFalse(OfflineTick.keep(ctx, "no json"))
    assertFalse("no row", OfflineTick.keep(ctx, """{"workout":$workout,"at":5}"""))
    assertEquals(listOf("s1"), waiting().map { it.getString("setKey") })
  }
}
