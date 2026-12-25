package com.forgeai.wear

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAlarmManager

/**
 * The buttons of the watch's own rest card, and what the phone is told when a rest ends on the watch. The real
 * [RestAlerts], [WatchActionReceiver], [WatchActions] and [WatchState] run; the phone is [FakePhone].
 * N12 is a scenario of openspec watch-first-sets, "Tap on the next line" and the "still works" ones of
 * f378-watch-rest-screen. The phone's half of Skip is RestSkipTest in modules/forge-rest.
 */
@RunWith(AndroidJUnit4::class)
class RestCardActionsTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  /** Every message to the phone, as "path text", and every buzz. */
  private val sent = mutableListOf<String>()
  private var buzzes = 0

  @Before
  fun setUp() {
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
    RestAlerts.onBuzz = { buzzes += 1 }
    WatchActions.onSend = { path, bytes ->
      sent.add("$path ${bytes.toString(Charsets.UTF_8)}".trim())
      true
    }
  }

  @After
  fun tearDown() {
    RestAlerts.onBuzz = {}
    WatchActions.onSend = { _, _ -> false }
  }

  private fun card(id: Int): Notification? = shadowOf(nm).getNotification(id)

  private fun buttons(id: Int): List<String> = card(id)?.actions.orEmpty().map { it.title.toString() }

  /** A tap on the button [title] of the rest card: its own intent goes to the receiver that it names. */
  private fun tap(title: String) {
    val pending: PendingIntent = card(RestAlerts.LIVE_ID)!!.actions.first { it.title.toString() == title }.actionIntent
    val intent = shadowOf(pending).savedIntent
    assertEquals(WatchActionReceiver::class.java.name, intent.component?.className)
    WatchActionReceiver().onReceive(ctx, intent)
  }

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  /** N12: a set with numbers of its own has "Complete set"; an open row has none; "Rest over" never has a button. */
  @Test
  fun completeSetIsOnTheRestCardOnlyWithARow() {
    // Letters with accents, quotes and a line break: the text must come back as it is.
    val done = """{"workout":1764400000001,"exKey":"développé","setKey":"s-2","values":"60|8","label":"Set \"2\"\n"}"""
    val now = System.currentTimeMillis()
    val rest = WatchState.Rest(startedAt = now - 1_000L, endsAt = now + 60_000L, next = "Bench Press", done = done)

    RestAlerts.restStarted(ctx, rest)
    assertEquals(listOf("Complete set", "+15s", "Skip"), buttons(RestAlerts.LIVE_ID))
    tap("Complete set")
    assertEquals("the phone gets the row unchanged", listOf("/forge/act/done $done"), sent)

    RestAlerts.restStarted(ctx, rest.copy(done = ""))
    assertEquals("an open row", listOf("+15s", "Skip"), buttons(RestAlerts.LIVE_ID))

    RestAlerts.restOver(ctx, rest, done)
    assertNull("the rest card is gone", card(RestAlerts.LIVE_ID))
    assertNotNull("\"Rest over\" shows", card(RestAlerts.OVER_ID))
    assertEquals("\"Rest over\" has no button", emptyList<String>(), buttons(RestAlerts.OVER_ID))
  }

  /** R-1274, V13: three buttons, three pictures; only the small picture of the card is the MettleUp mark. */
  @Test
  fun eachButtonOfTheRestCardHasItsOwnPicture() {
    val now = System.currentTimeMillis()
    val row = """{"workout":1764400000001,"exKey":"bench","setKey":"s-2","values":"60|8","label":"Set 2"}"""
    RestAlerts.restStarted(ctx, WatchState.Rest(startedAt = now - 1_000L, endsAt = now + 60_000L, next = "Bench Press", done = row))
    val rest = card(RestAlerts.LIVE_ID)!!
    val pictures = rest.actions.map { it.getIcon().resId }
    assertEquals("three buttons", 3, pictures.size)
    assertEquals("the small picture of the card", R.drawable.ic_stat_forge, rest.smallIcon.resId)
    assertFalse("a button has the MettleUp mark: $pictures", R.drawable.ic_stat_forge in pictures)
    assertEquals("the pictures differ: $pictures", 3, pictures.toSet().size)
  }

  /** R-1274, V13, still works: the middle button asks the phone for 15 seconds more. */
  @Test
  fun plusFifteenOnTheRestCardTellsThePhone() {
    val now = System.currentTimeMillis()
    RestAlerts.restStarted(ctx, WatchState.Rest(startedAt = now - 1_000L, endsAt = now + 60_000L, next = "Bench Press"))
    tap("+15s")
    assertEquals(listOf("/forge/act/add"), sent)
  }

  /** f378 "still works: rest card in the notification list": Skip tells the phone, and its answer ends the rest here. */
  @Test
  fun skipOnTheRestCardEndsTheRest() {
    val phone = FakePhone(ctx)
    val ends = System.currentTimeMillis() + 30_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertTrue("the card has Skip", "Skip" in buttons(RestAlerts.LIVE_ID))
    tap("Skip")
    assertEquals(listOf("/forge/act/skip"), sent)
    phone.restGone(ended = false)
    assertNull(snap().rest)
    assertNull("the rest card is gone", card(RestAlerts.LIVE_ID))
    WatchState.onAlarm(ctx, ends)
    assertEquals("no buzz", 0, buzzes)
    assertNull("no \"Rest over\"", card(RestAlerts.OVER_ID))
  }

  /** f378 "Tap on the next line": the rest ends here at once, before any answer, and the phone is told one time. */
  @Test
  fun aTapOnTheNextLineEndsTheRestHereAndTellsThePhone() {
    val phone = FakePhone(ctx)
    phone.sets = listOf(FakePhone.PhoneSet("bench-2", "Bench Press", "Set 2 of 3", 60.0, 8))
    phone.name()
    val began = System.currentTimeMillis() - 30_000L
    val ends = began + 60_000L
    phone.rest(startedAt = began, endsAt = ends)
    fun screen() = LogFlow.screen(
      ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true, now = System.currentTimeMillis()),
      WatchState.snapshot, LogUi(), System.currentTimeMillis(),
    )
    assertEquals("the rest runs", LogScreen.REST, screen())

    WatchActions.endRest(ctx)

    assertEquals("the next set opens at once", LogScreen.NEXT_SET, screen())
    assertFalse("the rest card is gone", card(RestAlerts.LIVE_ID) != null)
    assertEquals(listOf("/forge/act/skip"), sent)
    phone.restGone(ended = false)
    WatchState.onAlarm(ctx, ends)
    assertEquals("no buzz for this rest", 0, buzzes)
  }
}
