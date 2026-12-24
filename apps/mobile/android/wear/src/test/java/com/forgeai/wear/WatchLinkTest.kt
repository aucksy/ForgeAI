package com.forgeai.wear

import android.Manifest
import android.app.AlarmManager
import android.app.Application
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.google.android.gms.wearable.DataItem
import com.google.android.gms.wearable.DataMap
import com.google.android.gms.wearable.PutDataMapRequest
import java.lang.reflect.Proxy
import java.util.concurrent.TimeUnit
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
import org.robolectric.shadows.ShadowLog

/**
 * R-1161, R-1162 (openspec watch-and-phone-agree): what the watch does with the phone's items and messages. The real
 * [WatchSync], [WatchState], [WorkoutStarted] and [RestAlerts] run; the phone is [FakePhone]. S, R, P and N are the
 * scenarios of the change's specs/watch-workout/spec.md, L those of specs/watch-phone-link/spec.md.
 *
 * Two clocks: the app reads the real one (System.currentTimeMillis), which a test cannot move. [pass] moves only the
 * main looper's clock, which times the "Workout started" card. So "a rest is over now" is [endRestNow].
 */
@RunWith(AndroidJUnit4::class)
class WatchLinkTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val app = ctx as Application
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  /** The workout started 2 seconds ago. */
  private val start = System.currentTimeMillis() - 2_000L
  private var phone = FakePhone(ctx, workoutStart = start)

  /** Every end buzz: true = through Do Not Disturb. */
  private val buzzes = mutableListOf<Boolean>()
  private var opened = 0

  @Before
  fun setUp() {
    // Off, a rest that is more than 10 s late asks for the phone's connection before it buzzes.
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
    RestAlerts.onBuzz = { through -> buzzes.add(through) }
    startOver()
  }

  @After
  fun tearDown() {
    RestAlerts.onBuzz = {}
    MainActivity.boxOpen = false
  }

  /** Nothing saved, nothing on screen, no card and no opening left from before. */
  private fun startOver() {
    pass(10_000L) // a card that still waits comes now, not in the next case
    prefs().edit().clear().commit()
    ctx.getSharedPreferences("forgeai_watch_open", Context.MODE_PRIVATE).edit().clear().commit()
    WatchState.load(ctx)
    snap()
    nm.cancelAll()
    openings()
    opened = 0
    buzzes.clear()
    phone = FakePhone(ctx, workoutStart = start)
  }

  // ---- what the test reads

  private fun prefs(): SharedPreferences = ctx.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE)

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  /** The set the watch would tick now. */
  private fun setOnWatch(): String = LogMath.setKeyOf(snap().row)

  /** How often the watch tried to open MettleUp in this case. */
  private fun openings(): Int {
    opened += generateSequence { shadowOf(app).nextStartedActivity }
      .count { it.component?.className == MainActivity::class.java.name }
    return opened
  }

  private fun card(id: Int): Notification? = shadowOf(nm).getNotification(id)

  private fun shown(id: Int): Boolean = card(id) != null

  // ---- what the test does

  private fun now(): Long = System.currentTimeMillis()

  private fun pass(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)

  /** The phone's /forge/open message. */
  private fun message(startedAt: Long) = WorkoutStarted.onRequest(ctx, startedAt.toString().toByteArray())

  /** Set 1 is done; set 2 is the next one, then set 3. */
  private fun sets() = listOf(
    FakePhone.PhoneSet("bench-1", "Bench Press", "Set 1 of 3", 60.0, 8, ticked = true),
    FakePhone.PhoneSet("bench-2", "Bench Press", "Set 2 of 3", 60.0, 8),
    FakePhone.PhoneSet("bench-3", "Bench Press", "Set 3 of 3", 62.5, 6),
  )

  /** The phone sends a rest that ended [ago] ms ago. Its end. */
  private fun restThatEnded(ago: Long): Long {
    val ends = now() - ago
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    return ends
  }

  /** The saved rest is over now: its end is moved here (the real clock cannot be), and its alarm goes off. */
  private fun endRestNow() {
    assertNotNull("a rest runs", WatchState.rest(ctx))
    val ends = now()
    prefs().edit().putLong("startedAt", ends - 60_000L).putLong("endsAt", ends).commit()
    WatchState.onAlarm(ctx, ends)
  }

  /** The watch app was stopped while this rest was saved. */
  private fun saveRest(endsAt: Long) {
    prefs().edit().putLong("startedAt", endsAt - 60_000L).putLong("endsAt", endsAt).commit()
  }

  /** The "Workout started" card comes, once: taken away, it does not come back. */
  private fun assertOneCard(what: String, wait: Long = 4_500L) {
    pass(wait)
    assertTrue("$what: the card comes", shown(WorkoutStarted.ID))
    nm.cancel(WorkoutStarted.ID)
    pass(5_000L)
    assertFalse("$what: no second card", shown(WorkoutStarted.ID))
  }

  private fun assertNoCard(what: String, wait: Long = 5_000L) {
    pass(wait)
    assertFalse("$what: no card", shown(WorkoutStarted.ID))
  }

  // ---- a real Data Layer item, for a stored one that is read again ([FakePhone] only delivers new ones)

  /** /forge/workout as [from] would write it with the counter [seq]; [set] null = no set named. */
  private fun workoutItem(
    from: FakePhone,
    seq: Long,
    set: FakePhone.PhoneSet?,
    active: Boolean = true,
    locked: Boolean = false,
    switches: Boolean = true,
  ): DataMap {
    val m = DataMap()
    m.putBoolean("active", active)
    m.putString("title", set?.exercise ?: "")
    m.putString("text", set?.label ?: "")
    m.putString("done", if (set == null) "" else from.row(set))
    m.putString("set", set?.label ?: "")
    m.putBoolean("logFlow", true)
    m.putLong("workoutStart", from.workoutStart)
    if (locked) m.putBoolean("locked", true)
    if (switches) {
      m.putBoolean("openOnWatch", from.openOnWatch)
      m.putBoolean("ringThroughDnd", from.ringThroughDnd)
    }
    m.putLong("seq", seq)
    m.putString("link", from.link)
    return m
  }

  private fun restItem(from: FakePhone, seq: Long, endsAt: Long): DataMap {
    val m = DataMap()
    m.putLong("startedAt", endsAt - 60_000L)
    m.putLong("endsAt", endsAt)
    m.putBoolean("ringThroughDnd", from.ringThroughDnd)
    m.putLong("seq", seq)
    m.putString("link", from.link)
    return m
  }

  /** Through [WatchSync.apply], as the listener ([fresh]) or the read of the stored items hands it over. */
  private fun hand(path: String, m: DataMap, fresh: Boolean) {
    val request = PutDataMapRequest.create(path)
    request.dataMap.putAll(m)
    val put = request.asPutDataRequest()
    val item = Proxy.newProxyInstance(DataItem::class.java.classLoader, arrayOf<Class<*>>(DataItem::class.java)) { self, method, _ ->
      when (method.name) {
        "getUri" -> put.uri
        "getData" -> put.data
        "getAssets" -> emptyMap<String, Any>()
        "freeze" -> self
        "isDataValid" -> true
        else -> null
      }
    } as DataItem
    WatchSync.apply(ctx, item, fresh)
  }

  private fun readBackWorkout(m: DataMap) = hand(WatchSync.PATH_WORKOUT, m, fresh = false)

  private fun readBackRest(m: DataMap) = hand(WatchSync.PATH_REST, m, fresh = false)

  // ---- R-1270 (openspec erase-clears-the-watch): the phone's "forget", and what the watch keeps outside "forgeai_watch"

  /** The next "forget" gets this number: always higher than the one of any workout, as when it is sent last. */
  private var clearSeq = 1_000_000L

  /** /forge/clear: [upTo] = the last number that [from] gave before the erase at [at]. */
  private fun clearItem(from: FakePhone, upTo: Long = from.seq, upToLink: String = from.link, at: Long = now()): DataMap {
    val m = DataMap()
    m.putLong("upTo", upTo)
    m.putString("upToLink", upToLink)
    m.putLong("at", at)
    m.putLong("seq", clearSeq++)
    m.putString("link", from.link)
    return m
  }

  private fun forget(m: DataMap, fresh: Boolean = true) = hand("/forge/clear", m, fresh)

  /** As [startOver], with no kept set and no diary either. */
  private fun emptyWatch() {
    startOver()
    HeldStore.drop(ctx)
    ctx.getSharedPreferences("forgeai_watch_diag", Context.MODE_PRIVATE).edit().clear().commit()
  }

  /** He taps Done on the set that the watch names, and the effort question keeps it. */
  private fun keepASet() {
    val held = LogFlow.hold(LogUi(), snap(), now())
    assertNotNull("the set can be logged", held)
    HeldStore.save(ctx, held!!)
  }

  private fun keptSet(): HeldSet? = HeldStore.read(ctx, now())

  private fun openStore(): SharedPreferences = ctx.getSharedPreferences("forgeai_watch_open", Context.MODE_PRIVATE)

  // ------------------------------------------------------------------ onRest

  @Test
  fun aRestSetsTheCountdown() {
    val ends = now() + 60_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertEquals(ends, snap().rest!!.endsAt)
    assertTrue("the countdown is up", shown(RestAlerts.LIVE_ID))
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    assertEquals("its alarm is set", ends, am.nextAlarmClock?.triggerTime)
    assertTrue("no buzz at the start", buzzes.isEmpty())
    assertFalse("no \"Rest over\"", shown(RestAlerts.OVER_ID))
  }

  @Test
  fun theSameRestTwiceGivesOneCountdown() {
    val ends = now() + 60_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    WatchState.skipRest(ctx)
    phone.seq -= 1L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertNull("the skipped rest does not come back", snap().rest)
    assertFalse(shown(RestAlerts.LIVE_ID))
    assertTrue(buzzes.isEmpty())
  }

  @Test
  fun aRestTwoSecondsOverBuzzesOnce() {
    val ends = restThatEnded(2_000L)
    assertEquals(1, buzzes.size)
    assertTrue(shown(RestAlerts.OVER_ID))
    assertNull("no countdown", snap().rest)
    WatchState.onAlarm(ctx, ends)
    assertEquals("a late alarm does not buzz again", 1, buzzes.size)
  }

  @Test
  fun aRestTenSecondsOverDoesNotBuzz() {
    restThatEnded(10_000L)
    assertTrue(buzzes.isEmpty())
    assertFalse(shown(RestAlerts.OVER_ID))
    assertNull(snap().rest)
    assertEquals(0L, snap().overAt)
  }

  @Test
  fun aRestThatEndsOnThePhoneFirstBuzzesOnce() {
    val ends = now() + 30_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    phone.restGone(ended = true)
    assertEquals(1, buzzes.size)
    WatchState.onAlarm(ctx, ends)
    phone.restGone(ended = true)
    assertEquals("no second buzz", 1, buzzes.size)
    assertNull(snap().rest)
  }

  @Test
  fun aSkippedRestDoesNotBuzz() {
    val ends = now() + 30_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    phone.restGone(ended = false)
    WatchState.onAlarm(ctx, ends)
    assertTrue(buzzes.isEmpty())
    assertNull(snap().rest)
    assertFalse("the countdown is gone", shown(RestAlerts.LIVE_ID))
    assertFalse(shown(RestAlerts.OVER_ID))
  }

  // ------------------------------------------------------------------ one opening for each workout

  /** S1, the message first. */
  @Test
  fun theMessageThenTheItemOpenOnce() {
    message(start)
    assertEquals(1, openings())
    pass(1_000L)
    phone.start(start, sets())
    assertEquals("the item does not open it again", 1, openings())
    assertOneCard("message, item", wait = 3_500L)
    assertEquals(1, openings())
  }

  /** S1, the item first. */
  @Test
  fun theItemThenTheMessageOpenOnce() {
    phone.start(start, sets())
    assertEquals(1, openings())
    pass(1_000L)
    message(start)
    phone.name()
    assertEquals("the message and the next item do not open it again", 1, openings())
    assertOneCard("item, message", wait = 3_500L)
    assertEquals(1, openings())
  }

  /** S2 */
  @Test
  fun theSwitchOffOpensNothing() {
    phone.openOnWatch = false
    phone.start(start, sets())
    assertNoCard("switch off")
    assertEquals(0, openings())
    assertTrue("no buzz", buzzes.isEmpty())
    assertTrue("he sees the workout when he opens the app himself", snap().workoutActive)
    assertTrue("the quiet icon is on the watch face", shown(WorkoutLive.ID))
  }

  /**
   * R-1171, T9: the watch's own Allow box is open, "Open MettleUp on my watch" is off, and a workout comes: MettleUp opens
   * itself one time, which closes the box. The link's address makes the questions wait.
   */
  @Test
  fun aWorkoutClosesTheAllowBoxWithoutTheLink() {
    fun started() = generateSequence { shadowOf(app).nextStartedActivity }
      .filter { it.component?.className == MainActivity::class.java.name }.toList()
    phone.openOnWatch = false
    MainActivity.boxOpen = true
    phone.start(start, sets())
    val one = started()
    assertEquals("MettleUp comes to the front one time", 1, one.size)
    assertEquals("mettleup-watch", one[0].data?.scheme)
    assertTrue("the workout is saved", snap().workoutActive)
    // Negative: no box open, nothing is started.
    startOver()
    MainActivity.boxOpen = false
    phone.openOnWatch = false
    phone.start(start, sets())
    assertEquals(0, started().size)
  }

  /**
   * R-1171, T14: the watch opens itself for a workout, and the "Workout started" card does it with a tap: both carry the
   * address of the phone's link, which makes the questions wait 15 seconds.
   */
  @Test
  fun theWatchsOwnOpeningCountsAsALinkStart() {
    message(start)
    val one = shadowOf(app).nextStartedActivity
    assertEquals(MainActivity::class.java.name, one?.component?.className)
    assertEquals("mettleup-watch", one?.data?.scheme)
    pass(4_500L)
    assertEquals("mettleup-watch", shadowOf(card(WorkoutStarted.ID)!!.contentIntent).savedIntent.data?.scheme)
    // Negative: the rest's own card is no start of a workout, so it has no address.
    phone.rest(startedAt = now() - 10_000L, endsAt = now() + 60_000L)
    assertNull(shadowOf(card(RestAlerts.LIVE_ID)!!.contentIntent).savedIntent.data)
  }

  /** S3, with and without the item that closed the first workout, and with the message before the second item. */
  @Test
  fun aSecondWorkoutOpensAgain() {
    for (closed in listOf(true, false)) for (messageFirst in listOf(true, false)) {
      val what = "closed=$closed messageFirst=$messageFirst"
      startOver()
      phone.start(start - 60_000L, sets())
      assertEquals(what, 1, openings())
      pass(5_000L)
      nm.cancel(WorkoutStarted.ID)
      if (closed) phone.close()
      if (messageFirst) message(start)
      phone.start(start, sets())
      assertEquals("$what: the second workout opens", 2, openings())
      message(start)
      assertEquals("$what: once", 2, openings())
      assertOneCard(what)
    }
  }

  /** S4: after the workout was finished. */
  @Test
  fun aMessageForAFinishedWorkoutDoesNothing() {
    phone.start(start, sets())
    phone.close(saved = true)
    assertEquals(1, openings())
    message(start)
    assertEquals("nothing more", 1, openings())
    assertNoCard("finished")
  }

  /** S4: a workout older than the one the phone named, and a message that is far too late. */
  @Test
  fun aMessageForAnOlderWorkoutDoesNothing() {
    phone.start(start, sets())
    assertEquals(1, openings())
    message(start - 60_000L)
    assertEquals("the older workout opens nothing", 1, openings())
    assertOneCard("the newer workout's own card")

    startOver()
    message(now() - 11L * 60_000L)
    assertEquals(0, openings())
    assertNoCard("11 minutes late")
  }

  /** S5 */
  @Test
  fun thePhoneAppIsUpdatedDuringAWorkout() {
    val before = FakePhone(ctx, old = true, workoutStart = start)
    before.start(start, sets())
    assertEquals("the older phone app opened it", 1, openings())
    assertOneCard("the start")
    // The updated phone app speaks for the first time: its link and the start time are new, the workout is not.
    phone.seq = before.seq
    phone.start(start, sets())
    message(start)
    assertEquals("no second opening", 1, openings())
    assertNoCard("updated")
    assertEquals("the start time is noted", start, snap().workoutStart)
  }

  /** S6 */
  @Test
  fun unlockedDuringAWorkoutOpensOnce() {
    hand(WatchSync.PATH_WORKOUT, workoutItem(phone, 1L, null, locked = true), fresh = true)
    assertTrue(snap().locked)
    assertEquals("locked: not opened", 0, openings())
    phone.seq = 1L
    phone.start(start, sets())
    assertFalse(snap().locked)
    assertEquals(1, openings())
    phone.name()
    assertEquals("once", 1, openings())
    assertOneCard("unlocked")
  }

  /** S7 */
  @Test
  fun theWatchComesBackThreeMinutesAfterTheStart() {
    val began = now() - 3L * 60_000L
    phone.start(began, sets())
    phone.name()
    assertEquals("switch on: once", 1, openings())
    assertOneCard("switch on")

    startOver()
    phone.openOnWatch = false
    phone.start(began, sets())
    assertEquals("switch off", 0, openings())
    assertNoCard("switch off")
    assertTrue(snap().workoutActive)
  }

  /** L9 */
  @Test
  fun clocksFifteenMinutesApartOpenOnce() {
    for (apart in listOf(-15L, 15L)) for (messageFirst in listOf(true, false)) {
      val what = "$apart minutes, messageFirst=$messageFirst"
      startOver()
      val began = now() + apart * 60_000L
      if (messageFirst) message(began)
      phone.start(began, sets())
      assertEquals(what, 1, openings())
      message(began)
      assertEquals("$what: the message does not open it again", 1, openings())
      assertOneCard(what)
    }
  }

  // ------------------------------------------------------------------ S8: closed before the card

  /** S8: thrown away 2 seconds after the start, told by the message or by the item. */
  @Test
  fun closedBeforeTheCardNoCard() {
    message(start)
    assertEquals(1, openings())
    pass(2_000L)
    phone.close()
    assertNoCard("message, closed", wait = 3_000L)
    assertNoCard("message, closed, later")

    startOver()
    phone.start(start, sets())
    pass(2_000L)
    phone.close()
    assertNoCard("item, closed", wait = 3_000L)
    assertEquals(1, openings())
  }

  /** S8: the closed item came first. */
  @Test
  fun theMessageAfterTheClosedItemOpensNothing() {
    phone.close()
    message(start)
    assertEquals(0, openings())
    assertNoCard("closed, message")
  }

  /** S8 with an older phone app, which names no start time. */
  @Test
  fun oldPhoneClosedBeforeTheCardNoCard() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    message(start)
    assertEquals(1, openings())
    pass(2_000L)
    phone.close()
    assertNoCard("old phone app", wait = 3_000L)
  }

  /** S8: an earlier workout's closed item does not stop the card of a new one. */
  @Test
  fun oldPhoneYesterdaysClosedItemDoesNotStopTheCard() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    phone.close()
    prefs().edit().putLong("workoutAt", now() - 24L * 3_600_000L).commit()
    message(start)
    assertEquals(1, openings())
    assertOneCard("closed yesterday")
  }

  // ------------------------------------------------------------------ the link

  /** L10: the same install; its saved counter rises on, though the phone's clock went back a day. */
  @Test
  fun thePhoneClockGoesBackAndTheWatchFollows() {
    val counter = now()
    phone.seq = counter
    phone.start(start, sets())
    phone.rest(startedAt = now(), endsAt = now() + 30_000L)
    // Android restarted the phone app.
    val again = FakePhone(ctx, link = phone.link, workoutStart = start)
    again.seq = phone.seq
    again.sets = sets()
    again.tick("bench-2")
    assertEquals("the next set", "bench-3", setOnWatch())
    val ends = now() + 90_000L
    again.rest(startedAt = ends - 90_000L, endsAt = ends)
    assertEquals("the next rest", ends, snap().rest!!.endsAt)
    // An older item of the same install still changes nothing.
    readBackWorkout(workoutItem(phone, counter + 1L, sets()[1]))
    assertEquals("bench-3", setOnWatch())
  }

  /** L11: a new install whose counter starts a day lower. */
  @Test
  fun thePhoneAppIsInstalledAgainAfterItsClockWentBack() {
    phone.seq = now()
    phone.start(start - 60_000L, sets())
    phone.rest(startedAt = now(), endsAt = now() + 30_000L)
    val again = FakePhone(ctx, link = "install-b")
    again.seq = now() - 24L * 3_600_000L
    val newSets = sets()
    newSets[1].ticked = true
    again.start(start, newSets)
    assertEquals("the first workout item", "bench-3", setOnWatch())
    assertEquals(start, snap().workoutStart)
    val ends = now() + 90_000L
    again.rest(startedAt = ends - 90_000L, endsAt = ends)
    assertEquals("the first rest item", ends, snap().rest!!.endsAt)
    again.untick("bench-2")
    assertEquals("and the ones after it", "bench-2", setOnWatch())
    again.restGone(ended = false)
    assertNull(snap().rest)
    assertTrue(buzzes.isEmpty())
  }

  /** L12: no second buzz. */
  @Test
  fun theSameEndedRestTwiceBuzzesOnce() {
    val ends = restThatEnded(2_000L)
    assertEquals(1, buzzes.size)
    phone.seq -= 1L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertEquals("delivered twice", 1, buzzes.size)
    readBackRest(restItem(phone, phone.seq, ends))
    assertEquals("read again", 1, buzzes.size)
  }

  /** L12: no second opening and no older set on the screen. */
  @Test
  fun theSameWorkoutItemTwiceChangesNothing() {
    phone.start(start, sets())
    val older = phone.seq
    assertEquals(1, openings())
    phone.seq -= 1L
    phone.name()
    assertEquals("delivered twice", 1, openings())
    phone.tick("bench-2")
    val m = workoutItem(phone, older, sets()[1])
    readBackWorkout(m)
    assertEquals("read again: no older set", "bench-3", setOnWatch())
    hand(WatchSync.PATH_WORKOUT, m, fresh = true)
    assertEquals("delivered late: no older set", "bench-3", setOnWatch())
    assertEquals(1, openings())
  }

  /** L13: the old install's stored items have the higher counter. */
  @Test
  fun aStoredItemOfTheOldInstallIsDropped() {
    val high = now()
    phone.seq = high
    phone.start(start - 60_000L, sets())
    phone.rest(startedAt = now(), endsAt = now() + 30_000L)
    val again = FakePhone(ctx, link = "install-b")
    val newSets = sets()
    newSets[1].ticked = true
    again.start(start, newSets)
    val ends = now() + 90_000L
    again.rest(startedAt = ends - 90_000L, endsAt = ends)
    assertTrue("the old counter is higher", high > again.seq)
    val before = openings()

    readBackWorkout(workoutItem(phone, high + 5L, sets()[1]))
    readBackRest(restItem(phone, high + 5L, now() + 30_000L))
    assertEquals("the new install's set stays", "bench-3", setOnWatch())
    assertEquals(start, snap().workoutStart)
    assertEquals("the new install's rest stays", ends, snap().rest!!.endsAt)
    assertEquals("nothing opens", before, openings())
    // The new install still counts: no way back and forth.
    again.untick("bench-2")
    assertEquals("bench-2", setOnWatch())
  }

  /** L14 */
  @Test
  fun aNewWatchAppReadsTheStoredItems() {
    val ends = now() + 60_000L
    readBackWorkout(workoutItem(phone, 41L, sets()[1]))
    readBackRest(restItem(phone, 42L, ends))
    assertTrue(snap().workoutActive)
    assertEquals("bench-2", setOnWatch())
    assertEquals(ends, snap().rest!!.endsAt)
    // The next time the screen comes up they are known.
    WatchState.skipRest(ctx)
    readBackRest(restItem(phone, 42L, ends))
    assertNull("a skipped rest does not come back", snap().rest)
  }

  /** L23 */
  @Test
  fun theWatchMovesToANewPhone() {
    val high = now()
    phone.seq = high
    phone.start(start - 60_000L, sets())
    phone.rest(startedAt = now(), endsAt = now() + 30_000L)
    val other = FakePhone(ctx, link = "phone-2") // its clock is far behind: its counter starts at 1
    val ends = now() + 90_000L
    other.rest(startedAt = ends - 90_000L, endsAt = ends)
    assertEquals("its first rest", ends, snap().rest!!.endsAt)
    val newSets = sets()
    newSets[1].ticked = true
    other.start(start, newSets)
    assertEquals("its first set", "bench-3", setOnWatch())
    other.close()
    assertFalse(snap().workoutActive)
    val before = openings()

    readBackWorkout(workoutItem(phone, high + 5L, sets()[1]))
    readBackRest(restItem(phone, high + 5L, now() + 30_000L))
    assertFalse("the old phone's workout does not come back", snap().workoutActive)
    assertNull("nor its rest", snap().rest)
    assertEquals(before, openings())
  }

  // ------------------------------------------------------------------ the two switches

  /** L6: turned on in the middle of a workout, the open switch opens nothing; the next workout opens. */
  @Test
  fun theOpenSwitchTurnedOnDuringAWorkoutOpensNothing() {
    phone.openOnWatch = false
    phone.start(start - 60_000L, sets())
    phone.openOnWatch = true
    phone.name()
    assertNoCard("turned on")
    assertEquals(0, openings())
    phone.close()
    phone.start(start, sets())
    assertEquals("the new value is kept", 1, openings())
  }

  /** L6: the rest that runs follows "Ring through Do Not Disturb", on and off. */
  @Test
  fun theDndSwitchChangesDuringARest() {
    phone.start(start, sets())
    phone.rest(startedAt = now(), endsAt = now() + 60_000L)
    assertFalse(snap().rest!!.ringThroughDnd)
    phone.ringThroughDnd = true
    phone.name()
    assertTrue(snap().rest!!.ringThroughDnd)
    endRestNow()
    assertEquals(listOf(true), buzzes)
    phone.rest(startedAt = now(), endsAt = now() + 60_000L)
    phone.ringThroughDnd = false
    phone.name()
    endRestNow()
    assertEquals("one buzz for each rest", listOf(true, false), buzzes)
  }

  /** L8 */
  @Test
  fun theWatchKeepsItsValuesUntilTheNextItem() {
    phone.openOnWatch = false
    phone.ringThroughDnd = true
    phone.start(start - 60_000L, sets())
    // He changes both while the watch is away: nothing reaches it.
    phone.openOnWatch = true
    phone.ringThroughDnd = false
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    assertEquals("the watch keeps \"through\"", listOf(true), buzzes)
    // An item that names no switch changes neither.
    phone.workoutStart = start - 30_000L
    phone.seq += 1L
    hand(WatchSync.PATH_WORKOUT, workoutItem(phone, phone.seq, sets()[1], switches = false), fresh = true)
    assertEquals(start - 30_000L, snap().workoutStart)
    assertEquals("the watch keeps \"do not open\"", 0, openings())
    // The next item that reaches it brings both.
    phone.start(start, sets())
    assertEquals(1, openings())
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    assertEquals(listOf(true, false), buzzes)
  }

  /** R3 */
  @Test
  fun aRestTheWatchStartedFollowsTheSwitch() {
    phone.ringThroughDnd = true
    phone.start(start, sets())
    restThatEnded(2_000L)
    assertFalse("the earlier rest is gone", prefs().contains("endsAt"))
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    assertEquals("through Do Not Disturb, once each", listOf(true, true), buzzes)
    assertEquals(Notification.CATEGORY_ALARM, card(RestAlerts.OVER_ID)?.category)
  }

  /** R4: never heard, and turned off. */
  @Test
  fun theSwitchOffOrNeverHeardStaysBehindDnd() {
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    assertEquals("never heard", listOf(false), buzzes)
    assertEquals(Notification.CATEGORY_REMINDER, card(RestAlerts.OVER_ID)?.category)

    startOver()
    phone.ringThroughDnd = true
    phone.start(start, sets())
    phone.ringThroughDnd = false
    phone.name()
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    restThatEnded(2_000L)
    assertEquals("turned off", listOf(false, false), buzzes)
  }

  // ------------------------------------------------------------------ the phone app is gone

  /** What the watch says after [empty] empty answers in a row, as MainActivity.checkPhoneApp asks it. */
  private fun goneAfter(empty: Int): Boolean =
    PhoneApp.missingAfter(empty, seenBefore = WatchState.phoneAppSeen(ctx), declared = WatchState.phoneAppDeclared(ctx))

  private fun goneAfterTwoEmptyAnswers(): Boolean = goneAfter(2)

  private fun aCheckSawThePhoneApp() {
    WatchState.markPhoneAppSeen(ctx)
    WatchState.markPhoneAppDeclared(ctx)
  }

  /** P1 */
  @Test
  fun thePhoneAppIsRemoved() {
    val closed = workoutItem(phone, 7L, null, active = false)
    val rest = restItem(phone, 8L, now() - 60_000L)
    hand(WatchSync.PATH_REST, rest, fresh = true)
    hand(WatchSync.PATH_WORKOUT, closed, fresh = true)
    assertTrue(WatchState.phoneAppSeen(ctx))
    assertFalse("no check saw it yet", goneAfterTwoEmptyAnswers())
    aCheckSawThePhoneApp()
    // He removes it and opens MettleUp on the watch: the stored items are read again.
    readBackWorkout(closed)
    readBackRest(rest)
    assertTrue("a stored item does not keep the screen away", goneAfterTwoEmptyAnswers())
    assertEquals(
      WatchScreenKind.PHONE_APP_MISSING,
      ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true, phoneAppMissing = true),
    )
  }

  /** P2: the answers come one by one, and each one goes through the count of MainActivity.checkPhoneApp. */
  @Test
  fun oneEmptyAnswerIsNotARemovedPhoneApp() {
    aCheckSawThePhoneApp()
    var empty = 0
    fun answer(has: Boolean): Boolean {
      empty = PhoneApp.emptyInARow(empty, has)
      return goneAfter(empty)
    }
    assertFalse("the phone app is there", answer(true))
    assertFalse("one empty answer", answer(false))
    assertFalse("the next answer names the app again", answer(true))
    assertFalse("one empty answer again: the count began anew", answer(false))
    assertTrue("two empty answers in a row", answer(false))
    assertTrue("and it stays", answer(false))
    assertFalse("the app is back", answer(true))
  }

  /** P5 */
  @Test
  fun aNewItemAfterTheCheckKeepsTheScreenAway() {
    for (path in listOf(WatchSync.PATH_WORKOUT, WatchSync.PATH_REST)) {
      startOver()
      aCheckSawThePhoneApp()
      assertTrue("$path: the check counts", goneAfterTwoEmptyAnswers())
      val m = if (path == WatchSync.PATH_REST) restItem(phone, 1L, now() + 60_000L) else workoutItem(phone, 1L, null, active = false)
      hand(path, m, fresh = true)
      assertFalse("$path: the phone app is there", goneAfterTwoEmptyAnswers())
    }
  }

  // ------------------------------------------------------------------ "Rest over"

  /** Set 2 is next and its rest is over: the card and the screen are up. */
  private fun restOverBeforeSetTwo() {
    phone.start(start, sets())
    val ends = restThatEnded(2_000L)
    assertTrue(shown(RestAlerts.OVER_ID))
    assertEquals(ends, snap().overAt)
    assertEquals(1, buzzes.size)
  }

  /** R1 */
  @Test
  fun restOverGoesWhenTheSetIsTicked() {
    restOverBeforeSetTwo()
    phone.tick("bench-2")
    assertFalse("the card", shown(RestAlerts.OVER_ID))
    assertEquals("the screen", 0L, snap().overAt)
    assertEquals("no second buzz", 1, buzzes.size)
  }

  /** R1's rule in full: a new rest or the end of the workout takes both away too. */
  @Test
  fun restOverGoesWithANewRestAndWithTheWorkout() {
    restOverBeforeSetTwo()
    phone.rest(startedAt = now(), endsAt = now() + 60_000L)
    assertFalse("a new rest: the card", shown(RestAlerts.OVER_ID))
    assertEquals("a new rest: the screen", 0L, snap().overAt)

    startOver()
    restOverBeforeSetTwo()
    phone.close()
    assertFalse("closed: the card", shown(RestAlerts.OVER_ID))
    assertEquals("closed: the screen", 0L, snap().overAt)
    assertEquals(1, buzzes.size)
  }

  /** R2 */
  @Test
  fun restOverStaysWhenOnlyTheWeightChanges() {
    restOverBeforeSetTwo()
    val over = snap().overAt
    phone.set("bench-2").w = 65.0
    phone.name()
    assertEquals("the new weight came", 65.0, snap().entry!!.w!!, 1e-9)
    assertTrue("the card stays", shown(RestAlerts.OVER_ID))
    assertEquals("the screen stays", over, snap().overAt)
    assertEquals("no second buzz", 1, buzzes.size)
  }

  // ------------------------------------------------------------------ the restart

  /** R5 */
  @Test
  fun aRestThatEndedTwoSecondsBeforeTheRestartBuzzesOnce() {
    val ends = now() - 2_000L
    saveRest(ends)
    WatchState.recover(ctx)
    assertEquals(1, buzzes.size)
    assertFalse("the rest is deleted", prefs().contains("endsAt"))
    assertTrue("\"Rest over\" shows", shown(RestAlerts.OVER_ID))
    WatchState.recover(ctx)
    WatchState.onAlarm(ctx, ends)
    WatchState.load(ctx)
    assertEquals("a second start and a late alarm do not buzz", 1, buzzes.size)
    assertEquals(ends, snap().overAt)
    assertNull(snap().rest)
  }

  /** R6 */
  @Test
  fun aRestThatEndedAMinuteBeforeTheRestartIsQuiet() {
    val ends = now() - 60_000L
    saveRest(ends)
    WatchState.recover(ctx)
    WatchState.onAlarm(ctx, ends)
    assertTrue(buzzes.isEmpty())
    assertFalse("the rest is deleted", prefs().contains("endsAt"))
    assertFalse(shown(RestAlerts.OVER_ID))
    assertEquals(0L, snap().overAt)
  }

  /** R7 */
  @Test
  fun aRunningRestComesBackAfterARestart() {
    val ends = now() + 40_000L
    saveRest(ends)
    assertFalse(shown(RestAlerts.LIVE_ID))
    WatchState.load(ctx)
    assertEquals(ends, snap().rest!!.endsAt)
    assertTrue("the countdown is back", shown(RestAlerts.LIVE_ID))
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    assertEquals("its alarm is set again", ends, am.nextAlarmClock?.triggerTime)
    WatchState.onAlarm(ctx, ends)
    assertTrue("nothing buzzes before the end", buzzes.isEmpty())
    endRestNow()
    WatchState.recover(ctx)
    assertEquals("one buzz at the end", 1, buzzes.size)
  }

  /**
   * R-1171, T5: the first workout of a new watch, with nothing allowed yet (exact alarms, alerts, heart rate). The rest
   * clock of the open app calls onAlarm 0.3 s after the end: one buzz, with no permission.
   */
  @Test
  fun theFirstWorkoutWithoutPermissionsBuzzes() {
    ShadowAlarmManager.setCanScheduleExactAlarms(false)
    shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS, Manifest.permission.BODY_SENSORS)
    shadowOf(nm).setNotificationsEnabled(false)
    assertFalse("alerts are not allowed", Bridging.canPost(ctx))
    assertEquals(RestOnTime.Plan.BRIDGE, RestAlerts.plan(ctx))
    val ends = now() - 300L
    saveRest(ends)
    WatchState.onAlarm(ctx, ends)
    assertEquals("one buzz at the end", 1, buzzes.size)
    assertFalse("the rest is deleted", prefs().contains("endsAt"))
    WatchState.onAlarm(ctx, ends)
    assertEquals("the late alarm does not buzz again", 1, buzzes.size)
  }

  /** R-1171, T10: MettleUp is closed and the phone is away: the alarm that comes late buzzes, up to 5 minutes. */
  @Test
  fun aLateAlarmStillBuzzes() {
    val ends = now() - 90_000L
    saveRest(ends)
    assertNull("a rest that is over so long never shows as running", WatchState.rest(ctx))
    WatchState.onAlarm(ctx, ends)
    assertEquals("90 seconds late: one buzz", 1, buzzes.size)
    assertTrue("\"Rest over\" shows", shown(RestAlerts.OVER_ID))
    assertEquals(ends, snap().overAt)
    assertFalse("the rest is deleted", prefs().contains("endsAt"))
    WatchState.onAlarm(ctx, ends)
    assertEquals("a second alarm does not buzz", 1, buzzes.size)

    // Negative: 5 minutes and 1 second late.
    startOver()
    val old = now() - 5L * 60_000L - 1_000L
    saveRest(old)
    WatchState.onAlarm(ctx, old)
    assertTrue("later than 5 minutes: no buzz", buzzes.isEmpty())
    assertFalse("no card", shown(RestAlerts.OVER_ID))
    assertEquals(0L, snap().overAt)
    assertFalse("the rest is deleted", prefs().contains("endsAt"))

    // Negative: an alarm for another rest than the saved one.
    startOver()
    saveRest(now() - 90_000L)
    WatchState.onAlarm(ctx, now() - 200_000L)
    assertTrue("another rest: no buzz", buzzes.isEmpty())
  }

  /** R-1171: the workout is closed while a late alarm is on its way: the rest is gone, so nothing buzzes after Finish. */
  @Test
  fun aLateAlarmAfterFinishIsQuiet() {
    phone.start(start, sets())
    val ends = now() - 90_000L
    saveRest(ends)
    phone.close(saved = true)
    assertFalse("the rest is deleted", prefs().contains("endsAt"))
    WatchState.onAlarm(ctx, ends)
    assertTrue("no buzz after Finish", buzzes.isEmpty())
    assertFalse(shown(RestAlerts.OVER_ID))
  }

  /** R8 */
  @Test
  fun minusFifteenPlusFifteenAndSkip() {
    val ends = now() + 10_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    WatchState.shiftRest(ctx, 15_000L)
    assertEquals("+15: 25 seconds", ends + 15_000L, WatchState.rest(ctx)!!.endsAt)

    startOver()
    phone.rest(startedAt = now() - 50_000L, endsAt = now() + 10_000L)
    val before = now()
    WatchState.shiftRest(ctx, -15_000L)
    val left = prefs().getLong("endsAt", 0L)
    assertTrue("-15: one second from now", left in (before + 1_000L)..(now() + 1_000L))
    assertTrue("-15 does not end it", buzzes.isEmpty())

    startOver()
    val skipped = now() + 10_000L
    phone.rest(startedAt = skipped - 60_000L, endsAt = skipped)
    WatchState.skipRest(ctx)
    assertNull(WatchState.rest(ctx))
    assertFalse("the countdown is gone", shown(RestAlerts.LIVE_ID))
    WatchState.onAlarm(ctx, skipped)
    assertTrue("skip: no buzz", buzzes.isEmpty())
  }

  /**
   * R-1170 (openspec watch-small-faults): he taps "-15" with 10 seconds left, and the second that is left runs out on
   * the watch. Only the end is moved here (the real clock cannot be): the start stays the one that the phone sent.
   * The start of that rest and its end on the watch.
   */
  private fun minusFifteenRanOut(): Pair<Long, Long> {
    val began = now() - 50_000L
    phone.rest(startedAt = began, endsAt = now() + 10_000L)
    WatchState.shiftRest(ctx, -15_000L)
    val ended = now()
    prefs().edit().putLong("endsAt", ended).commit()
    WatchState.onAlarm(ctx, ended)
    assertEquals("the watch's own end buzzes", 1, buzzes.size)
    return Pair(began, ended)
  }

  /** X3: the phone's answer to "-15" ends a little later, a little before now, or up to 7.5 seconds after the watch's end. */
  @Test
  fun minusFifteenNearTheEndBuzzesOnce() {
    for (later in listOf(800L, -300L, 7_000L)) {
      startOver()
      val (began, ended) = minusFifteenRanOut()
      phone.rest(startedAt = began, endsAt = ended + later)
      assertNull("$later: no countdown again", WatchState.rest(ctx))
      phone.restGone(ended = true)
      assertEquals("$later: one buzz", 1, buzzes.size)
      assertNull("$later: no rest", WatchState.rest(ctx))
      assertEquals("$later: the screen stays at \"Rest over\"", ended, snap().overAt)
      assertTrue("$later: the card stays", shown(RestAlerts.OVER_ID))
    }
  }

  /** X4: "+15 s" on the phone (its rest still ran), or the next set's rest, right after the watch's end: it runs and buzzes. */
  @Test
  fun plusFifteenOrTheNextRestRunsAfterTheEnd() {
    for ((later, sameStart) in listOf(8_000L to true, 15_000L to true, 60_000L to false)) {
      startOver()
      val (began, ended) = minusFifteenRanOut()
      phone.rest(startedAt = if (sameStart) began else ended, endsAt = ended + later)
      assertEquals("$later: the countdown runs", ended + later, WatchState.rest(ctx)?.endsAt)
      assertEquals("$later: \"Rest over\" is gone", 0L, snap().overAt)
      endRestNow()
      assertEquals("$later: it buzzes at its end", 2, buzzes.size)
    }
  }

  /** R-1172 M2: "-15" and then the end, on the watch. The phone's answer to "-15" comes after the end: the rest stays ended. */
  @Test
  fun anEndedRestStaysEnded() {
    val began = now() - 20_000L
    phone.rest(startedAt = began, endsAt = now() + 40_000L)
    WatchState.shiftRest(ctx, -15_000L)
    val ends = WatchState.rest(ctx)!!.endsAt
    WatchState.skipRest(ctx)
    assertNull(WatchState.rest(ctx))
    phone.rest(startedAt = began, endsAt = ends)
    assertNull("no countdown again", WatchState.rest(ctx))
    assertFalse("no countdown card", shown(RestAlerts.LIVE_ID))
    assertTrue("no buzz", buzzes.isEmpty())
  }

  /** R-1172 M3: they ended a rest here, and then the phone made it longer, or the next set's rest starts: it counts down. */
  @Test
  fun anEndedRestThatThePhoneMadeLongerRuns() {
    for (sameStart in listOf(true, false)) {
      startOver()
      val began = now() - 20_000L
      val ends = now() + 40_000L
      phone.rest(startedAt = began, endsAt = ends)
      WatchState.skipRest(ctx)
      val later = ends + 15_000L
      phone.rest(startedAt = if (sameStart) began else began + 10_000L, endsAt = later)
      assertEquals("same start $sameStart: the countdown runs", later, WatchState.rest(ctx)?.endsAt)
      assertTrue("same start $sameStart: no buzz yet", buzzes.isEmpty())
    }
  }

  /** R-1172 M3: the end was lost, "+15" on the phone brings the rest back, and "-15" on the phone counts for it too. */
  @Test
  fun anEndedRestThatRunsAgainTakesMinus15() {
    val began = now() - 20_000L
    val ends = now() + 40_000L
    phone.rest(startedAt = began, endsAt = ends)
    WatchState.skipRest(ctx)
    phone.rest(startedAt = began, endsAt = ends + 15_000L)
    phone.rest(startedAt = began, endsAt = ends)
    assertEquals("the countdown has the end of the phone", ends, WatchState.rest(ctx)?.endsAt)
    // They end it here once more: it stays ended.
    WatchState.skipRest(ctx)
    phone.rest(startedAt = began, endsAt = ends)
    assertNull("ended again: no countdown", WatchState.rest(ctx))
    assertTrue("no buzz", buzzes.isEmpty())
  }

  /** R-1172 M2, the other way round: a late answer about the ended rest never touches the rest of the next set. */
  @Test
  fun aLateAnswerAboutAnEndedRestLeavesTheNextRestAlone() {
    val began = now() - 20_000L
    val ends = now() + 40_000L
    phone.rest(startedAt = began, endsAt = ends)
    WatchState.skipRest(ctx)
    phone.rest(startedAt = began + 10_000L, endsAt = ends + 60_000L)
    phone.rest(startedAt = began, endsAt = ends)
    assertEquals("the next rest runs on", ends + 60_000L, WatchState.rest(ctx)?.endsAt)
    assertTrue("no buzz", buzzes.isEmpty())
  }

  /** R8: with no rest running a tap changes nothing. */
  @Test
  fun theRestButtonsWithNoRestChangeNothing() {
    WatchState.shiftRest(ctx, 15_000L)
    WatchState.shiftRest(ctx, -15_000L)
    WatchState.skipRest(ctx)
    assertNull(WatchState.rest(ctx))
    assertFalse(prefs().contains("endsAt"))
    assertFalse(shown(RestAlerts.LIVE_ID))
    assertTrue(buzzes.isEmpty())
  }

  // ------------------------------------------------------------------ L5: an old phone app

  @Test
  fun oldPhoneMessageThenItemOpensOnce() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    message(start)
    pass(1_000L)
    phone.start(start, sets())
    assertEquals(1, openings())
    assertOneCard("old: message, item", wait = 3_500L)
  }

  @Test
  fun oldPhoneItemThenMessageOpensOnce() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    phone.start(start, sets())
    pass(1_000L)
    message(start)
    phone.name()
    assertEquals(1, openings())
    assertOneCard("old: item, message", wait = 3_500L)
  }

  @Test
  fun oldPhoneRestWorks() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    phone.start(start, sets())
    val ends = now() + 60_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertEquals(ends, snap().rest!!.endsAt)
    endRestNow()
    assertEquals("one buzz, the switch is off", listOf(false), buzzes)
    // The same rest again: without a link the higher counter wins, as before.
    phone.seq -= 1L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    assertNull("the ended rest does not come back", snap().rest)
    phone.tick("bench-2")
    assertEquals("the watch follows its next set", "bench-3", setOnWatch())
    assertEquals(1, buzzes.size)
  }

  @Test
  fun oldPhoneSwitchHoldsForARestTheWatchStarted() {
    phone = FakePhone(ctx, old = true, workoutStart = start)
    phone.ringThroughDnd = true
    phone.start(start, sets())
    phone.rest(startedAt = now(), endsAt = now() + 60_000L)
    phone.restGone(ended = false)
    assertTrue("a skipped rest is quiet", buzzes.isEmpty())
    WatchState.startLocalRest(ctx, 60)
    endRestNow()
    assertEquals(listOf(true), buzzes)
  }

  // ------------------------------------------------------------------ the neighbours

  /** N1 */
  @Test
  fun finishStillShowsWorkoutSaved() {
    fun screen(at: Long) = ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true, now = at)
    phone.start(start, sets())
    val ends = now() + 30_000L
    phone.rest(startedAt = ends - 60_000L, endsAt = ends)
    phone.close(saved = true)
    val saved = snap().savedAt
    assertTrue(saved > 0L)
    assertEquals(WatchScreenKind.WORKOUT_SAVED, screen(saved + 3_000L))
    assertEquals("about 4 seconds", WatchScreenKind.NOTHING_OPEN, screen(saved + 4_000L))
    WatchState.onAlarm(ctx, ends)
    assertTrue("no rest buzzes after it", buzzes.isEmpty())
    assertNull(snap().rest)

    startOver()
    phone.start(start, sets())
    phone.close(saved = false)
    assertEquals("thrown away: not \"saved\"", 0L, snap().savedAt)
  }

  /** L19 */
  @Test
  fun lockedItemWithNewKeysOpensNothing() {
    phone.ringThroughDnd = true
    hand(WatchSync.PATH_WORKOUT, workoutItem(phone, 1L, null, locked = true), fresh = true)
    assertTrue(snap().locked)
    assertFalse(snap().workoutActive)
    assertEquals(
      WatchScreenKind.LOCKED,
      ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true),
    )
    // The phone sends no start message while locked; one that comes late opens nothing.
    message(start)
    pass(5_000L)
    assertEquals(0, openings())
    assertNull("no workout service", shadowOf(app).nextStartedService)
    assertTrue("no card and no icon", shadowOf(nm).allNotifications.isEmpty())
    assertNull(snap().rest)
    assertTrue(buzzes.isEmpty())
  }

  // ------------------------------------------------------------------ R-1270: the data on the phone was erased

  /** E1, E3: everything that the watch holds is there first, and nothing of it after the "forget". */
  @Test
  fun anEraseClearsTheWatch() {
    val am = ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager
    val ui = ctx.getSharedPreferences("forgeai_watch_ui", Context.MODE_PRIVATE)
    for (fresh in listOf(true, false)) {
      val what = if (fresh) "just delivered" else "a stored one"
      emptyWatch()
      ui.edit().putBoolean("r1270", true).commit()
      phone.start(start, sets())
      assertEquals(what, 1, openings())
      pass(5_000L)
      keepASet()
      phone.seq += 1L
      val green = workoutItem(phone, phone.seq, sets()[1])
      green.putString("accent", "#16A34A")
      hand(WatchSync.PATH_WORKOUT, green, fresh = true)
      val ends = now() + 60_000L
      phone.rest(startedAt = now(), endsAt = ends)
      AmbientDiag.note(ctx, "stop", "blackout=1")
      // All of it is there.
      assertTrue(what, snap().workoutActive)
      assertEquals(what, ends, snap().rest?.endsAt)
      assertEquals(what, ends, am.nextAlarmClock?.triggerTime)
      assertNotNull(what, snap().accent)
      assertNotNull(what, keptSet())
      assertTrue(what, AmbientDiag.text(ctx).contains("blackout=1"))
      assertEquals(what, start, openStore().getLong("handled", 0L))

      forget(clearItem(phone), fresh)
      assertFalse("$what: the workout", snap().workoutActive)
      assertEquals("$what: its name", "", snap().title)
      assertEquals("$what: its start", 0L, snap().workoutStart)
      assertNull("$what: the rest", snap().rest)
      assertNull("$what: its alarm", am.nextAlarmClock)
      assertNull("$what: the gym's colour", snap().accent)
      assertNull("$what: the kept set", keptSet())
      assertEquals("$what: the diary", "", AmbientDiag.text(ctx))
      assertTrue("$what: the workout that opened the watch", openStore().all.isEmpty())
      WatchState.onAlarm(ctx, ends)
      pass(5_000L)
      assertTrue("$what: no buzz", buzzes.isEmpty())
      for (id in listOf(WorkoutStarted.ID, WorkoutLive.ID, RestAlerts.LIVE_ID, RestAlerts.OVER_ID)) {
        assertFalse("$what: no card $id", shown(id))
      }
      assertEquals(
        what,
        WatchScreenKind.NOTHING_OPEN,
        ScreenSelector.select(snap(), askHeartRate = false, askAlerts = false, phoneConnected = true),
      )
      assertTrue("$what: which questions were asked stays", ui.getBoolean("r1270", false))
    }
  }

  /** E4: the "forget" (F), the new workout (W) and its rest (R) come in each order, with a kept set of the old and of the new one. */
  @Test
  fun aNewWorkoutSurvivesTheForget() {
    for (order in listOf("FWR", "FRW", "WFR", "WRF", "RFW", "RWF")) for (keptIsNew in listOf(false, true)) {
      val what = "$order, a kept set of the ${if (keptIsNew) "new" else "old"} workout"
      emptyWatch()
      phone.start(start - 60_000L, sets())
      phone.rest(startedAt = now(), endsAt = now() + 90_000L)
      AmbientDiag.note(ctx, "stop", "blackout=1")
      if (!keptIsNew) keepASet()
      assertEquals(what, 1, openings())
      pass(5_000L)
      // Made at the erase, so with the last number of then; it is sent later.
      val at = now() - 3_000L
      val item = clearItem(phone, at = at)
      val began = at + 1_000L
      val ends = now() + 60_000L
      for (step in order) {
        when (step) {
          'F' -> forget(item)
          'W' -> {
            phone.start(began, sets())
            if (keptIsNew) keepASet()
          }
          else -> phone.rest(startedAt = now(), endsAt = ends)
        }
      }
      assertTrue("$what: the new workout is open", snap().workoutActive)
      assertEquals(what, began, snap().workoutStart)
      assertNotNull("$what: its set can be logged", LogFlow.hold(LogUi(), snap(), now()))
      assertEquals("$what: its rest", ends, snap().rest?.endsAt)
      pass(5_000L)
      assertEquals("$what: the watch opened one time for each workout", 2, openings())
      assertEquals("$what: the diary", "", AmbientDiag.text(ctx))
      assertEquals("$what: the kept set", if (keptIsNew) began else null, keptSet()?.workout)
      assertTrue("$what: no buzz yet", buzzes.isEmpty())
      endRestNow()
      assertEquals("$what: one buzz", 1, buzzes.size)
    }
  }

  /** E4: a rest that the watch began itself has no number of its own: with a new workout open it stays. */
  @Test
  fun aRestThatTheWatchBeganSurvivesTheForget() {
    emptyWatch()
    phone.start(start - 60_000L, sets())
    phone.rest(startedAt = now(), endsAt = now() + 90_000L)
    val item = clearItem(phone, at = now() - 3_000L)
    phone.start(start, sets())
    WatchState.startLocalRest(ctx, 60)
    val ends = snap().rest!!.endsAt
    forget(item)
    assertTrue(snap().workoutActive)
    assertEquals("the rest runs on", ends, snap().rest?.endsAt)
    endRestNow()
    assertEquals("one buzz", 1, buzzes.size)
  }

  /** E4: the start message of the new workout, then the "forget", then the workout's item: the watch opens one time. */
  @Test
  fun aStartBeforeTheForgetOpensOnce() {
    emptyWatch()
    phone.seq = 5L
    val at = now() - 3_000L
    val item = clearItem(phone, at = at)
    message(at + 1_000L)
    forget(item)
    phone.start(at + 1_000L, sets())
    assertTrue(snap().workoutActive)
    assertEquals("one opening", 1, openings())
  }

  /** E1: they start a workout, throw it away and erase, all within 4 seconds: the card that still waits never comes. */
  @Test
  fun aCardThatWaitsGoesWithTheErase() {
    phone.start(start, sets())
    pass(1_000L)
    phone.close()
    forget(clearItem(phone))
    assertNoCard("erased", wait = 4_000L)
  }

  /** E4: the item that ends the old rest comes after the "forget" and is read, so that rest does not run on in the new workout. */
  @Test
  fun theOldRestEndsAlsoAfterTheForget() {
    emptyWatch()
    phone.start(start - 60_000L, sets())
    val ends = now() + 90_000L
    phone.rest(startedAt = now(), endsAt = ends) // number 2; the phone then ended the rest (3) and the workout (4)
    val item = clearItem(phone, upTo = 5L, at = now() - 3_000L)
    phone.seq = 5L
    phone.start(start, sets())
    forget(item)
    phone.seq = 2L
    phone.restGone(ended = false)
    assertNull("the old rest is over", snap().rest)
    WatchState.onAlarm(ctx, ends)
    assertTrue("no buzz", buzzes.isEmpty())
    assertTrue("the new workout stays", snap().workoutActive)
  }

  /** E4: the same "forget" counts one time, delivered twice or read again when the watch app opens. */
  @Test
  fun anOldForgetNeverComesBack() {
    emptyWatch()
    phone.start(start - 60_000L, sets())
    val item = clearItem(phone, at = now() - 3_000L)
    forget(item)
    assertFalse("the old workout is gone", snap().workoutActive)
    phone.start(start, sets())
    val ends = now() + 60_000L
    phone.rest(startedAt = now(), endsAt = ends)
    keepASet()
    AmbientDiag.note(ctx, "stop", "blackout=1")
    for (fresh in listOf(true, false)) {
      forget(item, fresh)
      assertTrue("fresh $fresh", snap().workoutActive)
      assertEquals("fresh $fresh", start, snap().workoutStart)
      assertEquals("fresh $fresh", ends, snap().rest?.endsAt)
      assertEquals("fresh $fresh", "bench-2", keptSet()?.key)
      assertTrue("fresh $fresh: not read a second time", AmbientDiag.text(ctx).contains("blackout=1"))
    }
  }

  /**
   * E5: phone and watch belong to two people (or MettleUp was installed again): the workout, the rest and the kept set of
   * install b stay, whenever that workout began and however high the number of the "forget" of install a is. [backup]: a
   * backup brought that "forget" to install b, which sends it with its own link.
   */
  @Test
  fun aForgetNeverTouchesAnotherPhone() {
    for (before in listOf(true, false)) for (backup in listOf(true, false)) for (fresh in listOf(true, false)) {
      val what = "began before the erase $before, from a backup $backup, fresh $fresh"
      emptyWatch()
      phone.start(start - 120_000L, sets())
      phone.rest(startedAt = now(), endsAt = now() + 90_000L)
      val at = now() - 30_000L
      val other = FakePhone(ctx, link = "install-b")
      val began = if (before) at - 10_000L else at + 10_000L
      other.start(began, sets())
      val ends = now() + 60_000L
      other.rest(startedAt = now(), endsAt = ends)
      keepASet()
      AmbientDiag.note(ctx, "stop", "blackout=1")
      val item = clearItem(phone, upTo = other.seq + 1_000L, at = at)
      if (backup) item.putString("link", other.link)
      forget(item, fresh)
      assertEquals("$what: the \"forget\" was read", "", AmbientDiag.text(ctx))
      assertTrue("$what: the workout", snap().workoutActive)
      assertEquals(what, began, snap().workoutStart)
      assertEquals("$what: the rest", ends, snap().rest?.endsAt)
      assertEquals("$what: the kept set", began, keptSet()?.workout)
      other.tick("bench-2")
      assertEquals("$what: the next set comes", "bench-3", setOnWatch())
      assertNotNull("$what: and can be logged", LogFlow.hold(LogUi(), snap(), now()))
      endRestNow()
      assertEquals("$what: one buzz", 1, buzzes.size)
    }
  }

  /**
   * E2: two paths have no order, so the open workout and the rest of before can come after the "forget", with their old
   * numbers: they are not read. Also on a new watch, which reads the "forget" as its first item of this phone.
   */
  @Test
  fun anOldStateAfterTheForgetIsNotRead() {
    for (newWatch in listOf(false, true)) for (fresh in listOf(true, false)) {
      val what = "new watch $newWatch, fresh $fresh"
      emptyWatch()
      if (!newWatch) {
        phone.seq = 10L
        phone.start(start, sets()) // 11
        assertEquals(what, 1, openings())
        pass(5_000L)
      }
      val before = openings()
      forget(clearItem(phone, upTo = 40L), fresh)
      nm.cancelAll()
      hand(WatchSync.PATH_WORKOUT, workoutItem(phone, 38L, sets()[1]), fresh)
      hand(WatchSync.PATH_REST, restItem(phone, 39L, now() + 60_000L), fresh)
      assertFalse("$what: no workout", snap().workoutActive)
      assertNull("$what: no rest", snap().rest)
      assertEquals("$what: nothing opens", before, openings())
      assertNoCard(what)
      // The next workout of this phone, and its rest, are read.
      phone.seq = 41L
      phone.start(now(), sets())
      val ends = now() + 60_000L
      phone.rest(startedAt = now(), endsAt = ends)
      assertTrue("$what: the next workout", snap().workoutActive)
      assertEquals("$what: its rest", ends, snap().rest?.endsAt)
      assertEquals("$what: it opens the watch", before + 1, openings())
      assertTrue("$what: no buzz", buzzes.isEmpty())
    }
  }

  /** E2: with a new workout open, a rest of before the erase that comes late starts nothing. */
  @Test
  fun anOldRestStartsNothingInANewWorkout() {
    emptyWatch()
    phone.seq = 10L
    phone.start(start - 60_000L, sets()) // 11
    val item = clearItem(phone, upTo = 40L, at = now() - 3_000L)
    phone.seq = 41L
    phone.start(start, sets()) // 42
    forget(item)
    hand(WatchSync.PATH_REST, restItem(phone, 39L, now() + 60_000L), fresh = true)
    assertNull("no rest", snap().rest)
    assertFalse("no countdown", shown(RestAlerts.LIVE_ID))
    assertTrue("the new workout stays", snap().workoutActive)
    assertTrue("no buzz", buzzes.isEmpty())
  }

  /** E6: an older watch app wrote the state with no link; after its update it reads the stored "forget" for the first time. */
  @Test
  fun aWatchAppThatWasUpdated() {
    for (after in listOf(true, false)) {
      emptyWatch()
      val older = FakePhone(ctx, old = true, workoutStart = start)
      older.seq = 10L
      older.start(start, sets())
      val ends = now() + 60_000L
      older.rest(startedAt = now(), endsAt = ends)
      assertEquals("no link is stored", "", prefs().getString("workoutLink", ""))
      forget(clearItem(phone, upTo = if (after) 10L else older.seq), fresh = false)
      assertEquals("began after the erase $after: the workout", after, snap().workoutActive)
      assertEquals("began after the erase $after: the rest", if (after) ends else null, snap().rest?.endsAt)
    }
  }

  // ------------------------------------------------------------------ G1: the system log

  private fun lines(text: String): Int = ShadowLog.getLogsForTag("ForgeWear").count { it.msg == text }

  /** G1: one line for each decision, with no exercise and no weight in any of them. */
  @Test
  fun oneLogLineForEachDecision() {
    ShadowLog.clear()
    phone.start(start, sets())
    message(start)
    assertEquals(1, lines("workout start: opening the watch app"))
    assertEquals(1, lines("workout start: not opened, same workout"))
    pass(5_000L)
    assertEquals(1, lines("watch app did not open: posting Workout started"))
    restThatEnded(2_000L)
    assertEquals(1, lines("rest buzz: through Do Not Disturb off"))
    phone.tick("bench-2")
    assertEquals(1, lines("rest over card removed"))
    phone.seq -= 1L
    phone.name()
    assertEquals(1, lines("phone item dropped: /forge/workout seq ${phone.seq} is not newer"))

    startOver()
    phone.openOnWatch = false
    phone.start(start, sets())
    assertEquals(1, lines("workout start: not opened, switch off"))

    startOver()
    FakePhone(ctx, old = true).name()
    phone.seq = 1L
    phone.start(start, sets())
    assertEquals(1, lines("workout start: not opened, workout already open here"))

    startOver()
    phone.close()
    message(start)
    assertEquals(1, lines("workout start: not opened, finished or older workout"))

    startOver()
    message(start)
    pass(2_000L)
    phone.close()
    pass(3_000L)
    assertEquals(1, lines("workout start: no card, the workout is closed"))

    startOver()
    saveRest(now() - 2_000L)
    WatchState.recover(ctx)
    val all = ShadowLog.getLogsForTag("ForgeWear").map { it.msg ?: "" }
    assertEquals(1, all.count { it.startsWith("rest ended ") && it.endsWith(" ms before the restart: one buzz") })
    assertTrue("no exercise, no weight", all.none { it.contains("Bench") || it.contains("60 kg") || it.contains("62.5") })
  }
}
