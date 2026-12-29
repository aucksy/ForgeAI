package com.forgeai.wear

import android.content.Context
import android.content.SharedPreferences
import android.os.Build

/**
 * R-1171 (openspec watch-questions-wait): the watch's first questions (heart rate, rest alerts, "Alarms & reminders")
 * come only with no workout open, each one time, with a number that is true ("2 of 3"). This is what decides about the
 * number, the wait and the answer; which page shows is [ScreenSelector.select], the Android side is [MainActivity].
 *
 * A round = the questions this watch still has plus the ones he answered since the round began. The count of answers
 * stands in the preferences, so the number goes on after a workout and after the app was ended.
 */
object WatchAsks {
  /** How many questions of this round he has answered (preferences forgeai_watch_ui). */
  const val KEY_DONE = "asksDone"

  /** The question for which he was sent to the watch's settings and is not back yet ([sent]); its value is that question's key. */
  const val KEY_SENT = "asksSent"

  /** The alerts question was answered; [KEY_ASKED_OLD] = the old app asked heart rate and alerts at once. */
  const val KEY_ASKED_NOTIF = "askedNotif"
  const val KEY_ASKED_OLD = "asked"

  /** "2 of 3" with [done] answered and [left] still to ask; null = one question only, which has no number. PURE. */
  fun step(done: Int, left: Int): String? = if (done + left < 2) null else "${done + 1} of ${done + left}"

  /**
   * How long a question still waits when the phone's link opened the app [sinceLink] ms ago (null = no link): the
   * workout can come a moment later, and a question would flash up before the first set. R-1175, [again]: MettleUp was
   * opened again on a screen that was kept: 3 seconds, as for the question about steps, because a new workout can still
   * be on its way. PURE.
   */
  fun wait(sinceLink: Long?, again: Boolean = false): Long =
    maxOf(if (again) StepsRule.ASK_AFTER_MS else 0L, if (sinceLink == null) 0L else StepsRule.ASK_AFTER_LINK_MS - sinceLink)

  /**
   * R-1175: is this start a second opening, for [wait]? [opened]: this screen was up before. Not when he is back from the
   * watch's own Allow box ([boxOpen] still says that it stood over MettleUp) or from its settings for a question
   * ([sentKey], see [sent]): the next question then comes at once. PURE.
   */
  fun reopened(opened: Boolean, boxOpen: Boolean, sentKey: String?): Boolean = opened && !boxOpen && sentKey == null

  /**
   * Did the member answer the watch's own box? A box that was closed for him (a workout opened MettleUp) gives an empty
   * [result]: no answer, so the question comes back. [allowed]: the permission is on now. PURE.
   */
  fun isAnswer(result: Map<String, Boolean>, allowed: Boolean): Boolean = allowed || result.isNotEmpty()

  /** Saves [keys] as answered: one answer of this round, also with two keys ("Not now" on "Rest alerts"). */
  fun answered(p: SharedPreferences, vararg keys: String) {
    val edit = p.edit()
    if (keys.any { !p.getBoolean(it, false) }) edit.putInt(KEY_DONE, p.getInt(KEY_DONE, 0) + 1)
    for (key in keys) edit.putBoolean(key, true)
    edit.apply()
  }

  /** The number for the question that shows now, with [left] still to ask. None left: the round is over. */
  fun stepNow(p: SharedPreferences, left: Int): String? {
    if (left == 0) {
      if (p.contains(KEY_DONE)) p.edit().remove(KEY_DONE).apply()
      return null
    }
    return step(p.getInt(KEY_DONE, 0), left)
  }

  /**
   * The watch's settings opened for the question [key]. It counts as answered only when he is back with no workout open
   * ([settle]); a workout that opens first drops it ([dropSent]), and the question comes back after that workout.
   */
  fun sent(p: SharedPreferences, key: String) = p.edit().putString(KEY_SENT, key).apply()

  /** The question he is in the watch's settings for; null = none. */
  fun sentKey(p: SharedPreferences): String? = p.getString(KEY_SENT, null)

  /** He is back from the watch's settings: that question is answered. false = he was not sent there. */
  fun settle(p: SharedPreferences): Boolean {
    val key = sentKey(p) ?: return false
    answered(p, key)
    p.edit().remove(KEY_SENT).apply()
    return true
  }

  /** A workout opened: what he did in the watch's settings is no answer. */
  fun dropSent(p: SharedPreferences) {
    if (p.contains(KEY_SENT)) p.edit().remove(KEY_SENT).apply()
  }

  /**
   * Is there no workout in the saved state either? A workout that brings MettleUp to the front is saved a moment before
   * the screen draws it. Without this look, that drawing would count him as back from the settings ([settle]), and the
   * question would be lost (cloud watch, 24 Dec 2026, K-ask-settings). false also drops what [sent] kept.
   */
  fun stillCalm(ctx: Context): Boolean {
    if (!WatchState.workoutOpen(ctx) && !WatchState.lastLocked(ctx)) return true
    dropSent(ctx.applicationContext.getSharedPreferences("forgeai_watch_ui", Context.MODE_PRIVATE))
    return false
  }

  /**
   * Is the question about alerts still to come on this watch? Before Android 13 there is none, and nobody asks a member
   * whose newest workout was locked ([WatchState.lastLocked]): else the phone's countdown would stay off his watch for good.
   */
  fun alertsLeft(ctx: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || WatchState.lastLocked(ctx)) return false
    val p = ctx.applicationContext.getSharedPreferences("forgeai_watch_ui", Context.MODE_PRIVATE)
    return !p.getBoolean(KEY_ASKED_NOTIF, false) && !p.getBoolean(KEY_ASKED_OLD, false)
  }

  /** R-1274: what the calm page can open again, in the order of what its loss costs in a rest. */
  enum class Offer { ALERTS, HEART_RATE, ALARMS, STEPS }

  /** The one offer of the calm page: the first that is [off] and not put off in this opening ([later]). PURE. */
  fun offer(off: Set<Offer>, later: Set<Offer>): Offer? = Offer.values().firstOrNull { it in off && it !in later }

  /**
   * R-1412: the one thing that the rest screen may offer: heart rate first, then steps. [heartLeft], [stepsLeft]: not
   * allowed, and never answered. [heartSensor]: this watch has a heart sensor. [stepsCan]: this watch can count steps
   * (null = no word yet: nothing is offered). PURE.
   */
  fun restOffer(heartLeft: Boolean, heartSensor: Boolean, stepsLeft: Boolean, stepsCan: Boolean?): Offer? = when {
    heartLeft && heartSensor -> Offer.HEART_RATE
    stepsLeft && stepsCan == true -> Offer.STEPS
    else -> null
  }

  /** "Not now" on a page that they opened again: [what] waits for the next opening. Alerts take the alarms with them, as on the first day. PURE. */
  fun putOff(later: Set<Offer>, what: Offer): Set<Offer> = if (what == Offer.ALERTS) later + Offer.ALERTS + Offer.ALARMS else later + what

  /** A "no" [ms] after the question went to Android: faster than a finger, so Android showed no box. PURE. */
  fun noBox(ms: Long): Boolean = ms in 0L until NO_BOX_MS

  const val NO_BOX_MS = 1_000L

  /** How long the button for heart rate or steps rests after "Not now" on a page that they opened by it. */
  const val OFFER_REST_MS = 30L * 24 * 60 * 60 * 1000

  /** Where the date of that "Not now" stands; null = this button does not rest: a rest with no alert is the biggest loss. PURE. */
  fun restKey(what: Offer): String? = when (what) {
    Offer.HEART_RATE -> "offerRestHr"
    Offer.STEPS -> "offerRestSteps"
    Offer.ALERTS, Offer.ALARMS -> null
  }

  /** Does a button that was put off at [putOffAt] still rest [now]? 0 = never put off. A clock that went back ends the rest. PURE. */
  fun rests(putOffAt: Long, now: Long): Boolean = putOffAt > 0L && now - putOffAt in 0L until OFFER_REST_MS

  /** "Not now" to [what] at [now]: its date is saved, also for the next start of MettleUp. Alerts and alarms save none. */
  fun startRest(p: SharedPreferences, what: Offer, now: Long) {
    restKey(what)?.let { p.edit().putLong(it, now).apply() }
  }

  /** Does the button for [what] rest [now], by its saved date ([startRest])? */
  fun offerRests(p: SharedPreferences, what: Offer, now: Long): Boolean = restKey(what)?.let { rests(p.getLong(it, 0L), now) } == true

  /** [what] is on: an old "Not now" does not count when it goes off again. */
  fun forgetRest(p: SharedPreferences, what: Offer) {
    restKey(what)?.let { if (p.contains(it)) p.edit().remove(it).apply() }
  }

  /** Where the watch's word stands that Android shows no box for [what] any more; null = the alarms never have a box. PURE. */
  fun blockedKey(what: Offer): String? = when (what) {
    Offer.ALERTS -> "notifBlocked"
    Offer.HEART_RATE -> "hrBlocked"
    Offer.STEPS -> "stepsBlocked"
    Offer.ALARMS -> null
  }

  /** Does the page of [what] say "Open settings"? When Android shows no box (any more): before Android 13 it has none for alerts. */
  fun needsSettings(p: SharedPreferences, what: Offer, sdk: Int = Build.VERSION.SDK_INT): Boolean {
    if (what == Offer.ALERTS && sdk < Build.VERSION_CODES.TIRAMISU) return true
    return blockedKey(what)?.let { p.getBoolean(it, false) } ?: true
  }

  /**
   * The watch's own box for [what] gave its answer [ms] after the question: was it a "Not now"? Not when the thing is [on], and not
   * when Android showed no box ([noBox]) and will show none any more: then the next tap leads to "Open settings".
   */
  fun boxSaidNo(p: SharedPreferences, what: Offer, on: Boolean, ms: Long): Boolean =
    !on && !(noBox(ms) && blockedKey(what)?.let { p.getBoolean(it, false) } == true)

  /** How long the button waits for the watch's word whether it can count steps. */
  const val STEPS_WORD_MS = 3_000L

  /**
   * May the button be drawn? Its place is kept before that, so no text moves and nothing flashes up. [waited]: the waiting time of
   * the first questions is over. [stepsDone]: the question about steps cannot come in this opening. [stepsCan]: can this watch
   * count steps, null = no word yet ([stepsWaited]: for [STEPS_WORD_MS]). PURE.
   */
  fun offerReady(waited: Boolean, what: Offer?, stepsDone: Boolean, stepsCan: Boolean?, stepsWaited: Boolean): Boolean = when {
    !waited || what == null -> false
    what == Offer.STEPS -> stepsCan == true
    stepsDone -> true
    else -> stepsCan == false || (stepsCan == null && stepsWaited)
  }
}
