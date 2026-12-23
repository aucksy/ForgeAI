package com.forgeai.wear

import android.util.Log

/** The set as it was when he tapped Done. */
data class HeldSet(
  val row: String,
  val key: String,
  val workout: Long,
  val entry: SetEntry?,
  val weight: Double?,
  val reps: Int?,
  /** When he tapped Done (ms): the set carries it and the rest starts from it, not from the effort's end (R-674). */
  val at: Long,
  /** He changed this box on the watch: a number typed on the phone later does not replace it. */
  val wMine: Boolean = false,
  val rMine: Boolean = false,
)

/**
 * Sends a set logged on the watch. No screen in here, so a JVM test drives it with a fake phone (SetSenderTest).
 *
 * R-1160: Done keeps the set it was tapped for ([LogUi.held]). Before, the end of the effort question read the newest
 * row again: when the phone had ticked the set in those 4 seconds, the watch sent the NEXT set as done.
 */
internal class SetSender(
  private val snapshot: () -> WatchState.Snapshot,
  private val ui: () -> LogUi,
  private val setUi: (LogUi) -> Unit,
  private val now: () -> Long,
  private val startRest: (sec: Int, startedAt: Long) -> Unit,
  private val transmit: (row: String, onSent: (Boolean) -> Unit) -> Unit,
  private val notSaved: (why: String, keepKey: Boolean) -> Unit,
  /** true: keep the CPU awake until the set is sent; false: let it go. */
  private val awake: (Boolean) -> Unit,
) {
  /**
   * Done on "Next set": the effort question when the phone asks for it, else the set goes now. R-873: a late second tap,
   * in the first [LogMath.DONE_WAKE_MS] after "Saved", does nothing: with no rest the next set is there already.
   */
  fun doneTapped() {
    val u = ui()
    if (u.phase == LogPhase.SENDING || u.phase == LogPhase.EFFORT) return
    val t = now()
    if (u.savedAt > 0L && t - u.savedAt in 0L until LogMath.DONE_WAKE_MS) return
    val held = LogFlow.hold(u, snapshot(), t) ?: return
    setUi(LogFlow.done(u, held.entry, held.at).copy(held = held))
    if (ui().phase == LogPhase.EFFORT) awake(true) else send(null)
  }

  /** The screen goes away: the set goes now. A rebuild of the screen keeps the question. */
  fun onStop(rebuild: Boolean) {
    if (rebuild || ui().phase != LogPhase.EFFORT) return
    Log.i(TAG, "set sent without effort: the screen closed")
    send(null)
  }

  /**
   * The kept set goes to the phone ([LogMath.withLog]), whatever set the phone names by now; the rest starts here at
   * once when the phone has not started one (it still runs if the phone does not answer). [rpe]: the effort picked, or
   * null. Nothing kept (it went already): nothing happens.
   */
  fun send(rpe: Double?) {
    val snap = snapshot()
    val held = LogFlow.heldNow(ui().held ?: return, snap)
    val t = now()
    if (!LogFlow.sameWorkout(held, snap)) {
      Log.i(TAG, "set not sent: its workout is closed")
      LogBus.waiting = false
      setUi(LogFlow.closed(ui(), t))
      awake(false)
      return
    }
    val e = held.entry
    val at = if (held.at in 1L..t) held.at else t
    // R-1164: the set stays known until it is saved, so that "Not saved" gives his numbers back.
    val sentSet = held.copy(entry = if (LogMath.setKeyOf(snap.row) == held.key) snap.entry ?: e else e)
    setUi(LogFlow.sent(ui(), held.key, t).copy(sentSet = sentSet))
    LogBus.waiting = true
    if (e != null && LogFlow.startsOwnRest(held, snap)) startRest(e.rest, at)
    if (LogMath.confirmed(held.key, snap.row, true)) {
      // The phone named another set before this one went: no later row can confirm it, so it counts as taken now.
      Log.i(TAG, "set kept from Done sent: the phone named another set first")
      LogBus.waiting = false
      setUi(LogFlow.confirmed(ui(), t))
    }
    transmit(LogMath.withLog(held.row, e, held.weight, held.reps, rpe, at = at)) { ok ->
      awake(false)
      if (!ok && ui().phase == LogPhase.SENDING && ui().sentAt == t) notSaved("not sent", false)
    }
  }

  /**
   * R-1160: [LogMath.CONFIRM_MS] after the set went at [sentAt]. With the screen away this can run before the screen has
   * drawn the phone's newest row, so that row is read here: the phone took the set = Saved, else "Not saved".
   */
  fun timeUp(sentAt: Long) {
    val u = ui()
    if (u.phase != LogPhase.SENDING || u.sentAt != sentAt) return
    val snap = snapshot()
    if (LogMath.confirmed(u.sentKey, snap.row, snap.workoutActive)) {
      LogBus.waiting = false
      setUi(LogFlow.confirmed(u, now()))
    } else {
      notSaved("no answer from the phone", true)
    }
  }

  private companion object {
    const val TAG = "ForgeWear"
  }
}
