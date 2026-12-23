package com.forgeai.wear

import android.content.SharedPreferences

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

  /** "2 of 3" with [done] answered and [left] still to ask; null = one question only, which has no number. PURE. */
  fun step(done: Int, left: Int): String? = if (done + left < 2) null else "${done + 1} of ${done + left}"

  /**
   * How long a question still waits when the phone's link opened the app [sinceLink] ms ago (null = no link): the
   * workout can come a moment later, and a question would flash up before the first set. PURE.
   */
  fun wait(sinceLink: Long?): Long = if (sinceLink == null) 0L else maxOf(0L, StepsRule.ASK_AFTER_LINK_MS - sinceLink)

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
}
