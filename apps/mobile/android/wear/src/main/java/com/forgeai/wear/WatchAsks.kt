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
    if (!WatchState.lastLocked(ctx)) return true // RED PROOF ONLY (R-1175 Q1): the open workout is not looked at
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
}
