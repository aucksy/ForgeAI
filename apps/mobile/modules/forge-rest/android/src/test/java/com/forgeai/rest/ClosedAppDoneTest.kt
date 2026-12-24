package com.forgeai.rest

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.os.Looper
import java.time.Duration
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
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * A Done from the watch while the phone app is closed, from the broadcast to what the phone then keeps and shows: the real
 * [RestActionReceiver], [OfflineTick], [RestCard] and [WorkoutCard] on Android 14, with a locked phone.
 * R-1164 (openspec watch-first-sets): F15, N13, N17. R-1172 (openspec watch-numbers-carry): N11, N12, no rest.
 * The app and Android read the real clock, so a rest that must end soon begins with a Done of 88.6 seconds ago.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ClosedAppDoneTest {
  private val ctx: Context = RuntimeEnvironment.getApplication()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val workout = 1764400000001L

  @Before
  fun aLockedPhoneWithTheAppClosedAndNoWearOs() {
    for (name in listOf("offline_ticks", "workout_card", "rest_card", "rest_done", "rest_over", "rest_note", "rest_quiet", "wear_sync")) {
      ctx.getSharedPreferences("forgeai_$name", Context.MODE_PRIVATE).edit().clear().commit()
    }
    RestCard.listener = null
    // As on a phone with no Wear OS: what goes to the watch waits in the outbox, where [toWatch] reads it.
    WearSync::class.java.getDeclaredField("unavailableUntil").apply { isAccessible = true }
      .setLong(null, System.currentTimeMillis() + 3_600_000L)
    WearSync.sendNextAgain()
    shadowOf(ctx.getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager).setKeyguardLocked(true)
  }

  // ------------------------------------------------------------------ what the app left, and the watch's Done
  private fun row(set: String, n: Int, rest: Int, open: Boolean = false, from: String = ""): String {
    val numbers = if (open) "\"w\":null,\"r\":null" else "\"w\":60,\"r\":8"
    val goal = if (open) "" else "60 kg × 8"
    val text = if (open) "Set $n of 3" else "Set $n of 3 · $goal"
    val values = if (open) "null" else "\"60|8||\""
    return """{"exKey":"bench","setKey":"$set","open":$open,"values":$values,"label":"Bench Press, set $n","title":"Bench Press",""" +
      """"text":"$text","image":null,"rest":$rest,"watch":{"set":"Set $n of 3","last":"","goal":"$goal","entry":{"wOn":true,"rOn":true,""" +
      """$numbers,"unit":"kg","step":2.5,"warm":false,"rpe":true,"rest":$rest,"wNeed":true}}$from}"""
  }

  private val end =
    """{"exKey":null,"setKey":null,"open":false,"values":null,"label":null,"title":"Workout in progress","text":"All sets done · Finish","image":null,"watch":null,"rest":0}"""

  /** Set 3 follows the numbers of set 2, as livePlan.ts writes it. */
  private val carry =
    ""","from":{"setKey":"s2","w":"{w} kg × {r}","bare":null,"carry":{"w":60,"r":8,"goal":8,"target":60,"own":{"w":60,"goal":8,"least":7},"extra":0}}"""

  private fun planJson(vararg rows: String): String = """{"workout":$workout,"steps":[${(rows.toList() + end).joinToString(",")}]}"""

  private fun leave(plan: String, clock: String? = null) {
    val now = System.currentTimeMillis()
    ctx.getSharedPreferences("forgeai_workout_card", Context.MODE_PRIVATE).edit()
      .putString("title", "Bench Press").putString("text", "Set 2 of 3").putLong("at", now)
      .putString("plan", plan).putLong("planAt", now).putString("clock", clock).commit()
  }

  private fun log(w: Double, r: Int, at: Long? = null): String =
    JSONObject().put("w", w).put("r", r).put("unit", "kg").apply { at?.let { put("at", it) } }.toString()

  private fun done(set: String, log: String) = RestActionReceiver().onReceive(
    ctx,
    Intent(RestCard.ACTION_DONE)
      .putExtra(RestCard.EXTRA_DONE_WORKOUT, workout)
      .putExtra(RestCard.EXTRA_DONE_EX, "bench")
      .putExtra(RestCard.EXTRA_DONE_SET, set)
      .putExtra(RestCard.EXTRA_DONE_LABEL, "Bench Press, $set")
      .putExtra(RestCard.EXTRA_DONE_LOG, log),
  )

  // ------------------------------------------------------------------ what the phone keeps and shows
  /** The sets that wait for the app: "s2 62.5 x 8". */
  private fun waiting(): List<String> {
    val a = JSONArray(OfflineTick.peek(ctx) ?: "[]")
    return (0 until a.length()).map { k ->
      val l = JSONObject(a.getJSONObject(k).getString("log"))
      "${a.getJSONObject(k).getString("setKey")} ${l.getDouble("w")} x ${l.getInt("r")}"
    }
  }

  private fun shown(id: Int): Notification? = nm.activeNotifications.firstOrNull { it.id == id }?.notification

  private fun title(id: Int): String? = shown(id)?.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString()

  private fun text(id: Int): String? = shown(id)?.extras?.getCharSequence(Notification.EXTRA_TEXT)?.toString()

  /** The newest item that waits for the watch on [path]. */
  private fun toWatch(path: String): JSONObject {
    val box = ctx.getSharedPreferences("forgeai_wear_sync", Context.MODE_PRIVATE).getString("outbox", null)
    assertNotNull("something waits for the watch", box)
    return JSONObject(box!!).getJSONObject("items").getJSONObject(path)
  }

  private fun assertButton(w: Double, r: Int) {
    val t = RestCard.doneTarget(ctx)
    assertEquals("s3", t?.setKey)
    val l = JSONObject(t!!.log!!)
    assertEquals(w, l.getDouble("w"), 0.0)
    assertEquals(r, l.getInt("r"))
  }

  // ------------------------------------------------------------------ R-1164
  /** F15: the app saved the set; then he unticks it (the new plan names it) and closes the app. */
  @Test
  fun aSetThatHeUntickedIsLoggedAgainWithTheNewNumbers() {
    val plan = planJson(row("s2", 2, 90), row("s3", 3, 90))
    leave(plan)
    done("s2", log(60.0, 8))
    assertEquals(listOf("s2 60.0 x 8"), waiting())
    val taken = JSONArray(OfflineTick.peek(ctx)!!).apply { getJSONObject(0).put("done", true) }
    assertTrue(OfflineTick.forget(ctx, taken.toString()))
    RestCard.clear(ctx, dismissOver = true)

    // Ticked: a plan without this set, and a Done for it changes nothing.
    OfflineTick.forgetTaken(ctx, planJson(row("s3", 3, 90)))
    done("s2", log(65.0, 5))
    assertEquals(emptyList<String>(), waiting())
    assertNull(RestCard.load(ctx))

    // Unticked: the app's next plan names the set again.
    OfflineTick.forgetTaken(ctx, plan)
    done("s2", log(65.0, 5))
    assertEquals(listOf("s2 65.0 x 5"), waiting())
    assertEquals("Bench Press, set 3", RestCard.load(ctx)?.next)
  }

  /** N13: 20 minutes trained, paused by the member, and a first-time set comes from the watch. */
  @Test
  fun aSetEndsThePauseOfTheWorkoutClock() {
    val min = 60_000L
    val paused = WorkoutCard.Clock.Paused(20 * min, title = "Workout paused", text = "You paused after {time}.", idleText = "No sets for an hour. It stopped after {time}.")
    leave(planJson(row("s2", 2, 90, open = true), row("s3", 3, 90, open = true)), WorkoutCard.clockJson(paused))
    WorkoutCard.restore(ctx)
    assertEquals("Workout paused", title(WorkoutCard.ID))

    val before = System.currentTimeMillis()
    done("s2", log(60.0, 8))
    val after = System.currentTimeMillis()

    val c = WorkoutCard.clock(ctx)
    assertTrue("$c", c is WorkoutCard.Clock.Running)
    // 20 minutes at the moment of the set, and it runs on from there.
    assertTrue("$c", (c as WorkoutCard.Clock.Running).base in (before - 20 * min)..(after - 20 * min))
    assertEquals(listOf("s2 60.0 x 8"), waiting())
    // The card that comes back after the rest names the next set, not the pause.
    RestCard.clear(ctx, dismissOver = true)
    assertEquals("Bench Press", title(WorkoutCard.ID))
    assertTrue(text(WorkoutCard.ID), text(WorkoutCard.ID)!!.startsWith("Set 3 of 3"))
  }

  /** N17: the rest card, and "Rest is over" one time, with the sound of the rest. */
  @Test
  fun theRestCardShowsAndTheEndRingsOnce() {
    leave(planJson(row("s2", 2, 90), row("s3", 3, 90)))
    // The rest ends 1.4 s after this line: room for a slow machine, and soon enough for the alarm (RestCard.EARLY_MS). A
    // Done with no set in it does nothing, but it loads the code that the real one needs, before that time runs.
    assertFalse(OfflineTick.run(ctx, Intent(RestCard.ACTION_DONE)))
    assertNull(RestCard.load(ctx))
    val at = System.currentTimeMillis() - 88_600L
    done("s2", log(60.0, 8, at))
    val rest = RestCard.load(ctx)!!
    assertEquals("from the moment of Done", at, rest.startedAt)
    assertEquals(at + 90_000L, rest.endsAt)
    assertTrue(title(RestCard.CARD_ID), title(RestCard.CARD_ID)!!.startsWith("Rest "))
    assertEquals("Next: Bench Press, set 3", text(RestCard.CARD_ID))
    assertNull("one card at a time", title(WorkoutCard.ID))
    assertNull("not over yet", title(RestCard.OVER_ID))

    // The alarm at the end.
    val alarm = Intent(RestCard.ACTION_END).putExtra(RestCard.EXTRA_ENDS, rest.endsAt)
    RestActionReceiver().onReceive(ctx, alarm)
    assertEquals("Rest is over", title(RestCard.OVER_ID))
    assertEquals("Next: Bench Press, set 3", text(RestCard.OVER_ID))
    assertNull(title(RestCard.CARD_ID))
    val channel = nm.getNotificationChannel(shown(RestCard.OVER_ID)!!.channelId)
    assertEquals(RestCard.CH_OVER, channel.id)
    assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.importance)
    assertTrue("${channel.sound}", channel.sound.toString().endsWith("/raw/forge_rest_done"))

    // The alarm a second time, and the app's own timer: nothing more.
    nm.cancel("over-${rest.endsAt}", RestCard.OVER_ID)
    assertNull(title(RestCard.OVER_ID))
    RestActionReceiver().onReceive(ctx, alarm)
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(10))
    assertNull("one time", title(RestCard.OVER_ID))
  }

  // ------------------------------------------------------------------ R-1172
  /** N11: the button of the rest has the used numbers; a correction changes them and nothing else; the button saves them. */
  @Test
  fun aCorrectionChangesTheButtonAndStartsNoSecondRest() {
    leave(planJson(row("s2", 2, 90), row("s3", 3, 90, from = carry)))
    done("s2", log(62.5, 8))
    val rest = RestCard.load(ctx)!!
    assertButton(62.5, 8)
    nm.cancel(RestCard.CARD_ID) // so a second post of the card is seen

    done("s2", log(57.5, 8))
    assertEquals(listOf("s2 57.5 x 8"), waiting())
    assertButton(57.5, 8)
    assertEquals("the same rest", rest, RestCard.load(ctx))
    assertEquals("no notification came again", 0, nm.activeNotifications.size)
    val item = toWatch("/forge/rest")
    assertEquals(rest.startedAt, item.getLong("startedAt"))
    assertEquals(rest.endsAt, item.getLong("endsAt"))
    assertFalse(item.getBoolean("ended"))

    // "Complete set" on the watch sends the row of this item back.
    val button = WearSync.actionIntent(ctx, "/forge/act/done", item.getString("done").toByteArray(Charsets.UTF_8))
    assertNotNull(button)
    RestActionReceiver().onReceive(ctx, button!!)
    assertEquals(listOf("s2 57.5 x 8", "s3 57.5 x 8"), waiting())
  }

  /** N12: the app opens in that rest and shows other numbers: only the button changes. */
  @Test
  fun theOpenAppChangesTheButtonAndTheRestRunsOn() {
    leave(planJson(row("s2", 2, 90), row("s3", 3, 90, from = carry)))
    done("s2", log(62.5, 8))
    val rest = RestCard.load(ctx)!!
    nm.cancel(RestCard.CARD_ID)

    val appRow = """{"workout":$workout,"exKey":"bench","setKey":"s3","open":false,"values":"50|10||","label":"Bench Press, set 3"}"""
    assertTrue(RestCard.followApp(ctx, appRow))
    assertEquals(RestCard.DoneTarget(workout, "bench", "s3", false, "50|10||"), RestCard.doneTarget(ctx))
    assertEquals("the same rest", rest, RestCard.load(ctx))
    assertEquals("no notification came again", 0, nm.activeNotifications.size)
    val item = toWatch("/forge/rest")
    assertEquals(rest.startedAt, item.getLong("startedAt"))
    assertEquals(rest.endsAt, item.getLong("endsAt"))
    val button = JSONObject(item.getString("done"))
    assertEquals("50|10||", button.getString("values"))
    assertFalse("not the numbers from before", button.has("log"))
  }

  /** Still works: a routine with the rest off. */
  @Test
  fun withTheRestOffNoRestStartsAndTheNextSetShowsAtOnce() {
    leave(planJson(row("s2", 2, 0), row("s3", 3, 0)))
    done("s2", log(60.0, 8))
    assertEquals(listOf("s2 60.0 x 8"), waiting())
    assertNull("no rest", RestCard.stored(ctx))
    assertNull(title(RestCard.CARD_ID))
    assertEquals("Bench Press", title(WorkoutCard.ID))
    assertEquals("Set 3 of 3 · 60 kg × 8", text(WorkoutCard.ID))
    val item = toWatch("/forge/workout")
    assertEquals("Set 3 of 3", item.getString("set"))
    assertEquals("s3", JSONObject(item.getString("done")).getString("setKey"))
    val noRest = toWatch("/forge/rest")
    assertEquals(0L, noRest.getLong("endsAt"))
    assertFalse("so the watch does not buzz", noRest.getBoolean("ended"))
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(120))
    assertNull("nothing rings later", title(RestCard.OVER_ID))
  }
}
