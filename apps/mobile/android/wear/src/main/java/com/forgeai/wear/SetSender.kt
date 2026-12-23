package com.forgeai.wear

/** Sends a set logged on the watch. No screen in here, so a JVM test drives it with a fake phone. */
internal class SetSender(
  private val snapshot: () -> WatchState.Snapshot,
  private val ui: () -> LogUi,
  private val setUi: (LogUi) -> Unit,
  private val now: () -> Long,
  private val startRest: (sec: Int, startedAt: Long) -> Unit,
  private val transmit: (row: String, onSent: (Boolean) -> Unit) -> Unit,
  private val notSaved: (why: String) -> Unit,
  /** true: keep the CPU awake until the set is sent; false: let it go. */
  private val awake: (Boolean) -> Unit,
) {
  /** R-674: when he pressed Done; the set carries it ("at") and the rest starts from it, not from the effort's end. */
  private var doneAt = 0L

  /** Done on "Next set": the effort question when the phone asks for it, else the set goes now. */
  fun doneTapped() {
    val snap = snapshot()
    val e = snap.entry
    val key = LogMath.setKeyOf(snap.row)
    val u = ui()
    if (u.phase == LogPhase.SENDING || u.phase == LogPhase.EFFORT) return
    val w = e?.let { LogMath.weight(u, it, key) }
    val r = e?.let { LogMath.repsNow(u, it, key) }
    if (!LogMath.canLog(snap.row, e, w, r)) return
    doneAt = now()
    val next = LogFlow.done(u, e, doneAt)
    setUi(next)
    if (next.phase != LogPhase.EFFORT) send(null)
  }

  /** The screen goes away. Nothing yet: the effort question's timer is the screen's own. */
  @Suppress("UNUSED_PARAMETER")
  fun onStop(rebuild: Boolean) = Unit

  /**
   * The set goes to the phone with the numbers shown ([LogMath.withLog]); the rest starts here at
   * once (it still runs if the phone does not answer). [rpe]: the effort picked, or null.
   */
  fun send(rpe: Double?) {
    val snap = snapshot()
    val e = snap.entry
    val key = LogMath.setKeyOf(snap.row)
    val u = ui()
    val w = e?.let { LogMath.weight(u, it, key) }
    val r = e?.let { LogMath.repsNow(u, it, key) }
    val t = now()
    // R-674: the Done time, so the phone's rest and the watch's own rest start when he finished the set.
    val at = if (doneAt in 1L..t) doneAt else t
    val payload = LogMath.withLog(snap.row, e, w, r, rpe, at = at)
    val card = WatchCopy.card(snap)
    val last = e != null && !e.warm && card.setCount > 0 && card.setIndex == card.setCount
    setUi(LogFlow.sent(u, key, t, last, snap.title, card.setCount))
    LogBus.waiting = true
    if (e != null) startRest(e.rest, at)
    transmit(payload) { ok ->
      if (!ok && ui().phase == LogPhase.SENDING && ui().sentAt == t) notSaved("not sent")
    }
  }
}
