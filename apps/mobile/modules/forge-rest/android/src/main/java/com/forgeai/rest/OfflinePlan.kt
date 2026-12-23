package com.forgeai.rest

import org.json.JSONArray
import org.json.JSONObject

/**
 * R-1164: the rules for a Done with the app closed: which row of the app's plan (livePlan.ts) it is for,
 * how it waits for the app, and what comes next. Pure (JSON in, JSON out), so a JVM test drives it with the
 * same path file as the app and the watch (test/fixtures/first-set-path.json). [OfflineTick] keeps the
 * preferences, the clock and the cards.
 */
internal object OfflinePlan {
  /** What the plan says about the tapped row and the one after it. */
  class Step(
    val workout: Long,
    val exKey: String,
    val setKey: String,
    val values: String?,
    val label: String?,
    val restSec: Int,
    val next: JSONObject,
    /** Watch logging: the numbers logged on the watch (JSON); null = the card's numbers. */
    val log: String? = null,
  )

  /** The row after the tapped one: [doneJson] as the live card's row (null = all sets are done), [text] its set line. */
  class Next(val doneJson: String?, val text: String)

  /** A text of [o], or null when it is missing, null or empty. PURE. */
  fun str(o: JSONObject, k: String): String? =
    if (o.isNull(k)) null else o.optString(k, "").ifEmpty { null }

  /** The tapped row in the kept [plan], or null when the plan cannot place it. PURE. */
  fun find(plan: JSONObject, workout: Long, exKey: String, setKey: String, tappedValues: String?, log: String?): Step? {
    if (workout <= 0L) return null
    if (plan.optLong("workout", 0L) != workout) return null
    val steps = plan.optJSONArray("steps") ?: return null
    var at = -1
    for (k in 0 until steps.length()) {
      val s = steps.optJSONObject(k) ?: continue
      if (str(s, "exKey") == exKey && str(s, "setKey") == setKey) {
        at = k
        break
      }
    }
    if (at < 0 || at + 1 >= steps.length()) return null
    val step = steps.optJSONObject(at) ?: return null
    val next = steps.optJSONObject(at + 1) ?: return null
    if (step.optBoolean("open", false)) return null
    val values = str(step, "values")
    // The button carries the hint it was posted with: a card older than the plan never ticks
    // other numbers than the ones it showed.
    if (tappedValues != null && tappedValues != values) return null
    return Step(workout, exKey, setKey, values, str(step, "label"), step.optInt("rest", 0), next, log)
  }

  /** Is the waiting Done [q] for the row of [step]? The same keys in another workout are another row. PURE. */
  fun sameRow(q: JSONObject, step: Step): Boolean =
    q.optLong("workout", 0L) == step.workout && str(q, "exKey") == step.exKey && str(q, "setKey") == step.setKey

  /** Does a Done for this row wait for the app already? PURE. */
  fun alreadyWaiting(queue: JSONArray, step: Step): Boolean {
    for (k in 0 until queue.length()) {
      val q = queue.optJSONObject(k) ?: continue
      if (sameRow(q, step)) return true
    }
    return false
  }

  /** The Done as it waits for the app; [at] = when the phone heard it. PURE. */
  fun queueEntry(step: Step, at: Long): JSONObject =
    JSONObject()
      .put("workout", step.workout)
      .put("exKey", step.exKey)
      .put("setKey", step.setKey)
      .put("values", step.values ?: JSONObject.NULL)
      .put("label", step.label ?: JSONObject.NULL)
      .put("at", at)
      // Watch logging: the app saves the numbers chosen on the watch (restDone.ts decideQueuedTick).
      .apply { step.log?.let { put("log", it) } }

  /** The row after [step], for the live card and the watch. [queue] = the Dones that wait, with this one in it. PURE. */
  fun nextRow(step: Step, @Suppress("UNUSED_PARAMETER") queue: JSONArray): Next {
    val n = step.next
    val text = str(n, "text") ?: ""
    val exKey = str(n, "exKey") ?: return Next(null, text)
    val setKey = str(n, "setKey") ?: return Next(null, text)
    val open = n.optBoolean("open", false)
    val values = if (open) null else str(n, "values")
    val doneJson = try {
      JSONObject()
        .put("workout", step.workout)
        .put("exKey", exKey)
        .put("setKey", setKey)
        .put("open", open)
        .put("values", values ?: JSONObject.NULL)
        .put("label", str(n, "label") ?: JSONObject.NULL)
        // R-166: the next row's lines for the watch app (livePlan.ts step.watch), as the app sends.
        .apply { n.optJSONObject("watch")?.let { put("watch", it) } }
        .toString()
    } catch (_: Exception) {
      // quiet: a row that cannot be written gives a card with no row; the set of this Done waits for the app already.
      null
    }
    return Next(doneJson, text)
  }
}
