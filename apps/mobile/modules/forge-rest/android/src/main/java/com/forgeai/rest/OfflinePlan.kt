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
    /** The boxes of the tapped row on the watch; null = none known. */
    val entry: WatchEntry? = null,
  )

  /** The row after the tapped one: [doneJson] as the live card's row (null = all sets are done), [text] its set line. */
  class Next(val doneJson: String?, val text: String)

  /** A text of [o], or null when it is missing, null or empty. PURE. */
  fun str(o: JSONObject, k: String): String? =
    if (o.isNull(k)) null else o.optString(k, "").ifEmpty { null }

  /**
   * Does a Done with the watch's numbers [log] have all that a set with the boxes [entry] needs: reps, and a weight
   * when the type needs one (0 is a weight)? PURE.
   */
  fun canSave(entry: WatchEntry?, log: String?): Boolean {
    if (log.isNullOrEmpty()) return false
    return try {
      val o = JSONObject(log)
      o.optDouble("r", 0.0) > 0.0 && (entry?.wNeed != true || !o.isNull("w"))
    } catch (e: Exception) {
      // quiet: numbers that do not read back are no numbers; the Done then waits for the app, with its note.
      false
    }
  }

  /**
   * The tapped row in the kept [plan], or null when the plan cannot place it. An open row (nobody knows its numbers)
   * is taken only with the watch's own numbers ([canSave]). PURE.
   */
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
    val entry = WearWire.entry(step.optJSONObject("watch")?.optJSONObject("entry"))
    if (step.optBoolean("open", false) && !canSave(entry, log)) return null
    val values = str(step, "values")
    // The button carries the hint it was posted with: a card older than the plan never ticks
    // other numbers than the ones it showed.
    if (tappedValues != null && tappedValues != values) return null
    return Step(workout, exKey, setKey, values, str(step, "label"), step.optInt("rest", 0), next, log, entry)
  }

  private fun isRow(q: JSONObject, workout: Long, exKey: String, setKey: String): Boolean =
    q.optLong("workout", 0L) == workout && str(q, "exKey") == exKey && str(q, "setKey") == setKey

  /** Is the waiting Done [q] for the row of [step]? The same keys in another workout are another row. PURE. */
  fun sameRow(q: JSONObject, step: Step): Boolean = isRow(q, step.workout, step.exKey, step.setKey)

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

  /** [v] as the app writes a weight: "60", "62.5"; at most two decimals for kg, one for lb. */
  private fun weightText(v: Double, unit: String): String {
    val p = if (unit == "lb") 10.0 else 100.0
    val x = Math.round(v * p) / p
    return if (x == Math.floor(x)) x.toLong().toString() else x.toString()
  }

  /**
   * The numbers of the set above in words ("60 kg × 8", "8 reps"), by the forms that the app put in the plan
   * (livePlan.ts PlanFrom): `w` for a weight above 0, and for a type that always names its weight (`bare` null); else
   * `bare`. "" when there is no form, or a number that it needs. PURE.
   */
  fun words(from: JSONObject, log: JSONObject): String {
    val w = if (log.isNull("w")) null else log.optDouble("w", 0.0)
    val r = Math.round(log.optDouble("r", 0.0))
    if (r <= 0L) return ""
    val form = (if ((w != null && w > 0.0) || from.isNull("bare")) str(from, "w") else str(from, "bare")) ?: return ""
    if (w == null && form.contains("{w}")) return ""
    return form
      .replace("{reps}", if (r == 1L) "1 rep" else "$r reps")
      .replace("{r}", r.toString())
      .replace("{w}", weightText(w ?: 0.0, log.optString("unit", "kg")))
  }

  /**
   * The watch lines and the set line of the next row, with the numbers of the set above in its empty boxes; null =
   * nothing to copy: no `from`, that set does not wait here, other units, or the row has a number of its own (the
   * boxes and the words must never say two things).
   */
  private fun withNumbersAbove(step: Step, queue: JSONArray): Pair<JSONObject, String>? {
    val n = step.next
    val from = n.optJSONObject("from") ?: return null
    val above = str(from, "setKey") ?: return null
    val exKey = str(n, "exKey") ?: return null
    var logged: String? = null
    for (k in 0 until queue.length()) {
      val q = queue.optJSONObject(k) ?: continue
      if (isRow(q, step.workout, exKey, above)) logged = str(q, "log")
    }
    val log = JSONObject(logged ?: return null)
    val lines = n.optJSONObject("watch") ?: return null
    // A copy: the plan's own row stays as it is.
    val watch = JSONObject(lines.toString())
    val entry = watch.optJSONObject("entry") ?: return null
    if (!entry.isNull("w") || !entry.isNull("r")) return null
    if (entry.optString("unit", "kg") != log.optString("unit", "kg")) return null
    val words = words(from, log)
    if (words.isEmpty()) return null
    if (entry.optBoolean("wOn", false) && !log.isNull("w")) entry.put("w", log.getDouble("w"))
    if (entry.optBoolean("rOn", false)) entry.put("r", log.getLong("r"))
    watch.put("goal", words)
    val set = str(watch, "set")
    return Pair(watch, if (set == null) words else "$set · $words")
  }

  /**
   * The row after [step], for the live card and the watch. [queue] = the Dones that wait, with this one in it: an
   * empty row that follows a set logged on the watch takes the numbers of that set (its `from` in the plan). It
   * stays open: the numbers are only shown in the boxes, and his next Done says what he did. PURE.
   */
  fun nextRow(step: Step, queue: JSONArray): Next {
    val n = step.next
    val copied = try {
      withNumbersAbove(step, queue)
    } catch (e: Exception) {
      // quiet: without the copy the boxes stay empty, as the app sent them, and he sets the numbers himself.
      null
    }
    val text = copied?.second ?: str(n, "text") ?: ""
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
        .apply { (copied?.first ?: n.optJSONObject("watch"))?.let { put("watch", it) } }
        .toString()
    } catch (_: Exception) {
      // quiet: a row that cannot be written gives a card with no row; the set of this Done waits for the app already.
      null
    }
    return Next(doneJson, text)
  }
}
