package com.forgeai.wear

import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Shadows.shadowOf

/**
 * R-1160 (openspec watch-and-phone-agree): a Done on the watch, the effort question, and what the phone does in those
 * seconds. The real [SetSender], [WatchSync] and [WatchState] run; the phone is [FakePhone] and the test moves the clock.
 */
@RunWith(AndroidJUnit4::class)
class SetSenderTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()

  /** The Done time. Ten seconds ago: [WatchState] reads the real clock, so no step of a test lies in its future. */
  private val t0 = System.currentTimeMillis() - 10_000L
  private var clock = t0
  private var ui = LogUi()
  private val phone = FakePhone(ctx)

  /** Every rest the watch started itself: its seconds and its start. */
  private val rests = mutableListOf<Pair<Int, Long>>()
  private val notSaved = mutableListOf<String>()

  private fun snap(): WatchState.Snapshot {
    shadowOf(Looper.getMainLooper()).idle()
    return WatchState.snapshot
  }

  private fun newSender(): SetSender = SetSender(
    snapshot = { snap() },
    ui = { ui },
    setUi = { ui = it },
    now = { clock },
    startRest = { sec, at -> rests.add(sec to at) },
    transmit = { row, onSent ->
      phone.receive(row)
      onSent(true)
    },
    notSaved = { why -> notSaved.add(why) },
    awake = { },
  )

  private val sender = newSender()

  private fun bench(n: Int, w: Double, r: Int, ticked: Boolean = false) =
    FakePhone.PhoneSet("bench-$n", "Bench Press", "Set $n of 4", w, r, ticked = ticked)

  /** Set 1 is done; set 2 (60 kg × 8) is the next one, then set 3 (62.5 kg × 6). */
  private fun benchSets() = listOf(bench(1, 60.0, 8, ticked = true), bench(2, 60.0, 8), bench(3, 62.5, 6), bench(4, 62.5, 6))

  private fun keyOf(row: String): String = JSONObject(row).getString("setKey")

  private fun logOf(row: String): JSONObject = JSONObject(row).getJSONObject("log")

  @Before
  fun setUp() {
    // The screen's copy lives in an object: what another test left there goes first.
    ctx.getSharedPreferences("forgeai_watch", Context.MODE_PRIVATE).edit().clear().commit()
    WatchState.load(ctx)
    LogBus.waiting = false
    snap()
  }

  /** D2 as it is TODAY (task 1.3): the set of the effort question is lost and the next one is sent as done. */
  @Test
  fun oldCodeSendsTheNextSet() {
    phone.sets = benchSets()
    phone.name()
    sender.doneTapped()
    assertEquals(LogPhase.EFFORT, ui.phase)
    clock = t0 + 2_000L
    phone.tick("bench-2")
    phone.rest(startedAt = clock, endsAt = clock + 60_000L)
    clock = t0 + 4_000L
    sender.send(8.0)
    assertEquals(1, phone.sent.size)
    val log = logOf(phone.sent[0])
    assertEquals("bench-3", keyOf(phone.sent[0]))
    assertEquals(62.5, log.getDouble("w"), 1e-9)
    assertEquals(6, log.getInt("r"))
    assertEquals(8.0, log.getDouble("rpe"), 1e-9)
    assertTrue("set 3 is ticked although nobody did it", phone.set("bench-3").ticked)
  }
}
