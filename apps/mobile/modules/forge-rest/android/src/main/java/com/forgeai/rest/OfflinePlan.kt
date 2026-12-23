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
  /**
   * How long a Done counts: the plan that the app left may place it, and one that the plan cannot place waits this
   * long for the app (the same 3 hours as LATE_MAX_AGE_MS in restDone.ts).
   */
  const val PLAN_MAX_MS = 3L * 60L * 60_000L

  /**
   * A second Done for the same set, this soon after the first one reached the phone, corrects it. The watch says
   * "Not saved" after 10 seconds, so he has time to turn the crown.
   */
  const val FIX_MS = 45_000L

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

  // ------------------------------------------------------------------ a second Done for the same set
  /**
   * He tapped Done again for the same set: the new numbers, with the Done time (`at`) of the first Done, and with its
   * effort when he picked none this time. Null = nothing to correct: the same numbers, or a number is missing in the
   * new Done. PURE.
   */
  fun fixLog(entry: WatchEntry?, old: String?, new: String?): String? {
    if (new == null || !canSave(entry, new)) return null
    val n = JSONObject(new)
    val o = try {
      if (old.isNullOrEmpty()) JSONObject() else JSONObject(old)
    } catch (e: Exception) {
      // quiet: first numbers that do not read back could not be saved; the new ones are complete, so they count.
      JSONObject()
    }
    if (!n.has("rpe") && o.has("rpe")) n.put("rpe", o.getDouble("rpe"))
    if (o.has("at")) n.put("at", o.getLong("at"))
    val same = n.optString("unit") == o.optString("unit") && listOf("w", "r", "rpe").all { n.optDouble(it, -1.0) == o.optDouble(it, -1.0) }
    return if (same) null else n.toString()
  }

  /**
   * The queue with the new numbers in its newest entry, when that is this set and it came at most [FIX_MS] ago;
   * null = this Done changes nothing. PURE.
   */
  fun corrected(queue: JSONArray, step: Step, now: Long): JSONArray? {
    val k = queue.length() - 1
    val q = queue.optJSONObject(k) ?: return null
    if (!sameRow(q, step) || now - q.optLong("at", 0L) !in 0L..FIX_MS) return null
    val log = fixLog(step.entry, str(q, "log"), step.log) ?: return null
    // A copy: the queue that waits stays as it is until this one is written.
    return JSONArray(queue.toString()).apply { getJSONObject(k).put("log", log) }
  }

  /**
   * The rows that the app took ([OfflineTick.keyOf]), without the ones that its new [plan] names. The app names only
   * sets that are not ticked at that moment: he unticked such a set, or the app took several and ticks this one a moment
   * later. It may be logged again; the app itself answers "already" for a set that it ticked. PURE.
   */
  fun forgetTaken(taken: List<String>, plan: JSONObject): List<String> {
    val workout = plan.optLong("workout", 0L)
    val steps = plan.optJSONArray("steps") ?: return taken
    val named = HashSet<String>()
    for (k in 0 until steps.length()) {
      val s = steps.optJSONObject(k) ?: continue
      val exKey = str(s, "exKey") ?: continue
      val setKey = str(s, "setKey") ?: continue
      named.add(OfflineTick.keyOf(workout, exKey, setKey))
    }
    return taken.filter { it !in named }
  }

  // ------------------------------------------------------------------ a Done that the plan cannot place
  /**
   * The boxes of a row that the plan cannot place: from the card that still names it ([cardDone], the live card's row
   * JSON), else from the plan; null = not known. PURE.
   */
  fun entryOf(cardDone: String?, plan: JSONObject?, exKey: String, setKey: String): WatchEntry? {
    val card = try {
      if (cardDone.isNullOrEmpty()) null else JSONObject(cardDone)
    } catch (e: Exception) {
      // quiet: a card row that does not read back names no boxes; the plan may still know them.
      null
    }
    val rows = ArrayList<JSONObject>()
    if (card != null) rows.add(card)
    val steps = plan?.optJSONArray("steps")
    if (steps != null) {
      for (k in 0 until steps.length()) steps.optJSONObject(k)?.let { rows.add(it) }
    }
    for (row in rows) {
      if (str(row, "exKey") != exKey || str(row, "setKey") != setKey) continue
      val entry = WearWire.entry(row.optJSONObject("watch")?.optJSONObject("entry"))
      if (entry != null) return entry
    }
    return null
  }

  /**
   * One Done waits for the app. The first complete one stays: with no plan the phone names no next set, so a later
   * Done for "the same set" is another set. PURE.
   */
  fun place(old: RestCard.PendingDone?, new: RestCard.PendingDone, entry: WatchEntry?): RestCard.PendingDone {
    if (old == null || old.open || old.workout != new.workout || new.at - old.at !in 0L..PLAN_MAX_MS) return new
    if (new.open || old.exKey != new.exKey || old.setKey != new.setKey || !canSave(entry, new.log)) return old
    // He corrects a number: his new numbers, the time of the first Done.
    if (new.at - old.at <= FIX_MS) return fixLog(entry, old.log, new.log)?.let { new.copy(at = old.at, log = it) } ?: old
    // The first one has no watch numbers, or lacks the weight: it could not be saved as he did it.
    return if (canSave(entry, old.log)) old else new
  }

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
