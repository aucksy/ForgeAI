package com.forgeai.wear

/**
 * R-207 (29 Oct 2026): the "Ring" watch design (design hand-off 2a) as pure functions, so the JVM
 * tests cover the maths and the screen choice without rendering anything. No Android types here.
 *
 * All sizes are design px on the 456 px round canvas; the screens scale them by
 * screen width / 456 ([RingMath.DESIGN_PX]).
 */

/** Every screen the watch can show (hand-off README, "Screens"). */
enum class WatchScreenKind {
  PERMISSION_HEART_RATE,
  PERMISSION_ALERTS,
  /** F378: the one-time question about the steps of the day; only with no workout open. */
  PERMISSION_STEPS,
  PHONE_NOT_CONNECTED,
  /** R-269: the phone is connected but has no MettleUp app ([PhoneApp.missing]). */
  PHONE_APP_MISSING,
  NOTHING_OPEN,
  /** R-269: the member just tapped Finish on the phone ([WorkoutSaved], about 4 s). */
  WORKOUT_SAVED,
  REST_TIMER,
  REST_IS_OVER,
  BETWEEN_RESTS,
  /** R-723: the one-time "New on your watch" card after the watch app updates ([WatchNews]); only with no workout open. */
  WHATS_NEW,
  /** R-730: a workout is open on the phone, but the watch needs MettleUp Plus ([WatchState.Snapshot.locked]). */
  LOCKED,
}

/** The hand-off's "Screen choice", in its order. */
object ScreenSelector {
  fun select(
    askHeartRate: Boolean,
    askAlerts: Boolean,
    phoneConnected: Boolean,
    workoutOpen: Boolean,
    restRunning: Boolean,
    restOver: Boolean,
    phoneAppMissing: Boolean = false,
    saved: Boolean = false,
    news: Boolean = false,
    locked: Boolean = false,
    askSteps: Boolean = false,
  ): WatchScreenKind = when {
    // R-730: the lock first. Before the permission asks (the locked app uses neither) and before "phone not
    // connected" (the words came from the phone and stay true while it is away).
    locked -> WatchScreenKind.LOCKED
    // 1. Rest running, then rest ended and the set after it not logged yet. Before "phone not
    //    connected" (0.61.0 review): the watch runs the countdown and the buzz itself, so a phone left
    //    in a locker mid-rest must not hide them.
    workoutOpen && restRunning -> WatchScreenKind.REST_TIMER
    workoutOpen && restOver -> WatchScreenKind.REST_IS_OVER
    // R-269: the workout was just saved on the phone: "Workout saved" for a few seconds.
    !workoutOpen && saved -> WatchScreenKind.WORKOUT_SAVED
    // 2. Unasked permissions: heart rate first, then alerts. R-1171: never while a workout is open (they stood over
    //    a new member's first set), and after "Workout saved".
    !workoutOpen && askHeartRate -> WatchScreenKind.PERMISSION_HEART_RATE
    !workoutOpen && askAlerts -> WatchScreenKind.PERMISSION_ALERTS
    // R-723 (owner, 30 Nov 2026): "New on your watch" once after an update, never during a workout. Before
    // "phone not connected": the news is the watch's own and needs no phone; it waits behind "Workout saved".
    !workoutOpen && news -> WatchScreenKind.WHATS_NEW
    // F378: the question about steps, one time and never in a workout. Before "phone not connected": the watch
    // counts the steps itself.
    !workoutOpen && askSteps -> WatchScreenKind.PERMISSION_STEPS
    // 3. Phone disconnected.
    !phoneConnected -> WatchScreenKind.PHONE_NOT_CONNECTED
    // R-269: connected, but MettleUp is not on the phone: say how to get it.
    !workoutOpen && phoneAppMissing -> WatchScreenKind.PHONE_APP_MISSING
    // 4. No workout open.
    !workoutOpen -> WatchScreenKind.NOTHING_OPEN
    // 5. Otherwise.
    else -> WatchScreenKind.BETWEEN_RESTS
  }

  /** The same, from what the phone published ([WatchState.Snapshot]). */
  fun select(
    snap: WatchState.Snapshot,
    askHeartRate: Boolean,
    askAlerts: Boolean,
    phoneConnected: Boolean,
    phoneAppMissing: Boolean = false,
    now: Long = 0L,
    news: Boolean = false,
    askSteps: Boolean = false,
  ): WatchScreenKind = select(
    askHeartRate = askHeartRate,
    askAlerts = askAlerts,
    phoneConnected = phoneConnected,
    workoutOpen = snap.workoutActive,
    restRunning = snap.rest != null,
    restOver = snap.overAt > 0L,
    phoneAppMissing = phoneAppMissing,
    saved = WorkoutSaved.showing(snap.savedAt, now),
    news = news,
    locked = snap.locked,
    askSteps = askSteps,
  )
}

/**
 * R-269 (1 Nov 2026, owner's UAT list): after Finish on the phone the watch says "Workout saved" for
 * about [SHOW_MS], then the normal "Start a workout on your phone". Before, it jumped straight back,
 * so the member could not tell a saved workout from a lost phone link.
 */
object WorkoutSaved {
  const val SHOW_MS = 4_000L

  /** [savedAt] = when the phone's "saved" reached the watch (0 = none). PURE. */
  fun showing(savedAt: Long, now: Long): Boolean = savedAt > 0L && now - savedAt in 0L until SHOW_MS

  /** How long the screen still has to show (0 = gone). PURE. */
  fun left(savedAt: Long, now: Long): Long = if (showing(savedAt, now)) SHOW_MS - (now - savedAt) else 0L

  /**
   * Does this /forge/workout item mean "just saved"? Only a workout the watch had open ([wasActive])
   * that the phone closed with saved = true. A discard sends saved = false; an older phone app never
   * sends it, so its members keep the old jump straight back. PURE.
   */
  fun justSaved(active: Boolean, saved: Boolean, wasActive: Boolean): Boolean = !active && saved && wasActive
}

/**
 * R-269 (1 Nov 2026): is MettleUp on the phone? The phone app declares the capability [CAPABILITY]
 * (modules/forge-rest/android/src/main/res/values/wear.xml), the mirror of this app's
 * "forgeai_watch_app". A phone app older than that declares nothing, so a phone that already sent
 * this watch a workout ([seenBefore]) counts as having it.
 * R-1161: a phone app that did declare it ([declared]) and does not any more was removed, whatever it sent before.
 */
object PhoneApp {
  const val CAPABILITY = "mettleup_phone_app"

  /**
   * "Get MettleUp on your phone" only when a phone IS connected and nothing says the app is there. PURE.
   * [declared]: a check saw the capability after the phone's last new item ([WatchState.phoneAppDeclared]).
   */
  fun missing(connected: Boolean, hasCapability: Boolean, seenBefore: Boolean, declared: Boolean = false): Boolean =
    connected && !hasCapability && (declared || !seenBefore)

  /** R-1161 (P2): empty answers in a row after one more answer; an answer that names the app starts over. PURE. */
  fun emptyInARow(before: Int, has: Boolean): Int = if (has) 0 else before + 1

  /** R-1274: is the phone there after one more answer? One empty answer changes nothing. PURE. */
  fun connected(before: Boolean, empty: Int): Boolean = empty == 0 || (before && empty < 2)

  /** R-1161 (P2): the same as [missing] on a connected phone, but only after two empty answers in a row. PURE. */
  fun missingAfter(empty: Int, seenBefore: Boolean, declared: Boolean): Boolean =
    empty >= 2 && missing(connected = true, hasCapability = false, seenBefore = seenBefore, declared = declared)

  /** The phone's Play Store page for [pkg] (the watch app has the phone app's package name). */
  fun playStoreUri(pkg: String): String = "market://details?id=$pkg"

  /** What the "Open on phone" button did last: nothing yet, the phone took it, or it did not answer. */
  enum class Request { IDLE, SENT, FAILED }

  /** The line under "Get MettleUp on your phone" after the button's [r]. PURE. */
  fun reason(r: Request): String = when (r) {
    Request.IDLE -> WatchCopy.GET_PHONE_APP_REASON
    Request.SENT -> WatchCopy.GET_PHONE_APP_SENT
    Request.FAILED -> WatchCopy.GET_PHONE_APP_FAILED
  }
}

/** Ring and set-segment geometry (WatchScreen.dc.html, direction "a"). Angles are Compose's: 0 = 3 o'clock, clockwise. */
object RingMath {
  /** The design canvas: a 456 x 456 px round screen. */
  const val DESIGN_PX = 456f

  /** Ring centre radius at 456 px (the outer edge sits 13 px from the screen edge). */
  const val RADIUS = 208f

  /** Ring and segment stroke at 456 px. */
  const val STROKE = 14f

  /** The same in ambient mode. */
  const val AMBIENT_STROKE = 3f

  /** 12 o'clock. */
  const val START_ANGLE = -90f

  /** Gap centred on every boundary between two set segments. */
  const val SEGMENT_GAP = 10f

  /** Design px to this screen's px (or dp, given its width in dp). */
  fun scale(screenWidth: Float): Float = screenWidth / DESIGN_PX

  /**
   * The rest arc: starts at 12 o'clock and runs clockwise for the share of the rest still left,
   * shrinking back toward 12 o'clock as the rest runs out.
   */
  fun restSweep(fractionLeft: Float): Float {
    if (fractionLeft.isNaN()) return 0f
    return 360f * fractionLeft.coerceIn(0f, 1f)
  }

  enum class SegmentState { DONE, CURRENT, UPCOMING }

  data class Segment(val startAngle: Float, val sweep: Float, val state: SegmentState)

  /**
   * One arc per set: each 360/n - 10 degrees, a 10 degree gap centred on every boundary, the first
   * arc starting at 12 o'clock + 5 degrees. [setIndex] is 1-based (the set to do now): earlier sets
   * are done, later ones upcoming. Empty when the set count is unknown.
   */
  fun segments(setIndex: Int, setCount: Int): List<Segment> {
    if (setCount <= 0) return emptyList()
    val each = 360f / setCount
    val sweep = (each - SEGMENT_GAP).coerceAtLeast(0f)
    val current = setIndex.coerceIn(1, setCount) - 1
    return (0 until setCount).map { i ->
      val state = when {
        i < current -> SegmentState.DONE
        i == current -> SegmentState.CURRENT
        else -> SegmentState.UPCOMING
      }
      Segment(START_ANGLE + i * each + SEGMENT_GAP / 2f, sweep, state)
    }
  }
}

/**
 * The next set as the screens show it: built from the phone's /forge/workout lines ([NextSet]).
 * [setLabel] is the phone's own "Set 3 of 5"; [setIndex] / [setCount] are read from it (0 = unknown).
 */
data class SetCard(
  val exercise: String,
  val setLabel: String,
  val setIndex: Int,
  val setCount: Int,
  val previous: String?,
  val next: String?,
)

/** Every word the watch shows, exactly as the hand-off writes it. */
object WatchCopy {
  const val HEART = "♥"
  /** R-674 item 11 (main chat's pick overnight, owner to review): two words, the same on the screen and the alert. */
  const val REST_IS_OVER = "Rest over"
  const val START_A_WORKOUT = "Start a workout on your phone"

  /**
   * UAT 1 Nov 2026 (first run): under "Start a workout on your phone", what to open and what then
   * shows here. A member who just installed the watch app did not know it needs MettleUp on the phone.
   */
  const val NOTHING_OPEN_HINT = "Open MettleUp on your phone. Your rest timer shows up here."
  const val PHONE_NOT_CONNECTED = "Phone not connected"

  /** UAT 1 Nov 2026: says what to check, not only "keep it near" (Bluetooth off is the usual cause). */
  const val KEEP_PHONE_NEAR = "Keep your phone near you with Bluetooth on."
  /** R-269: the phone is connected, but MettleUp is not on it. */
  const val GET_PHONE_APP = "Get MettleUp on your phone"
  const val GET_PHONE_APP_REASON = "Your watch needs the MettleUp app on your phone."
  const val OPEN_ON_PHONE = "Open on phone"
  const val GET_PHONE_APP_SENT = "Look at your phone to install MettleUp."
  const val GET_PHONE_APP_FAILED = "Your phone did not answer. Try again."

  /**
   * R-730: the "needs MettleUp Plus" screen's words come from the phone (planWords.ts WATCH_LOCKED, so the phone
   * can change them without a watch update). Each sentence is its own line block, so nothing is squeezed into one
   * line and cut. At most [LOCK_MAX_LINES] blocks; "" = none. PURE.
   */
  fun lockLines(text: String): List<String> {
    val all = text.split(SENTENCE_END).map { it.trim() }.filter { it.isNotEmpty() }
    if (all.size <= LOCK_MAX_LINES) return all
    return all.take(LOCK_MAX_LINES - 1) + all.drop(LOCK_MAX_LINES - 1).joinToString(" ")
  }

  /** The space after a sentence's full stop, "!" or "?" (the stop stays with its sentence). */
  private val SENTENCE_END = Regex("""(?<=[.!?])\s+""")

  const val LOCK_MAX_LINES = 4

  /** R-730: the lock screen's title when an item carries none (the phone always sends planWords.ts WATCH_LOCKED). */
  const val LOCK_TITLE = "MettleUp Plus"

  /** Watch logging (3 Nov 2026, the owner's approved design): every word of the logging screens. */
  const val NOT_SAVED = "Not saved"
  const val TICK_IT_ON_YOUR_PHONE = "Log this set on your phone"
  const val OK = "OK"
  const val SAVED = "Saved"
  /** R-1274: over the boxes when no rest comes: they already belong to the next set. */
  const val SAVED_NEXT = "Saved · Next set"
  /** R-1274: the same line under a long name of another exercise: "Next set" there reads as one more set of it. */
  const val SAVED_NEW = "Saved · New exercise"
  /** R-1179: over the boxes from Done until the phone answers, when no rest runs. */
  const val SAVING = "Saving…"
  const val SKIP = "Skip"
  const val HOW_HARD = "How hard was it?"
  const val EFFORT_SCALE = "6 easy · 10 max"
  /** R-674 item 11: the watch has a crown, not a dial; the step size is left out (he sees it change). */
  const val TURN_THE_CROWN = "Turn the crown"

  /** R-1179: the one-time tip on the first set of an exercise. The crown changes the reps at once (R-455), so it stands first. */
  const val DIAL_TIP = "Turn the crown for reps, tap for weight"
  const val DIAL_TIP_REPS = "Turn the crown to change the reps"
  const val DIAL_TIP_WEIGHT = "Turn the crown to change the weight"

  /** The tip for the boxes that this set has, as [LogMath.crownPick] turns them. PURE. */
  fun dialTip(e: SetEntry): String = if (e.wOn && e.rOn) DIAL_TIP else if (e.rOn) DIAL_TIP_REPS else DIAL_TIP_WEIGHT
  /** R-873: over the boxes and on "Rest over", on the first set of an exercise that comes after another one ([LogFlow.newExercise]). */
  const val NEW_EXERCISE = "New exercise"
  const val NEXT = "Next"
  /** R-674 item 11: written out (a lone "W" read as "weight"). */
  const val WARM_UP_CHIP = "Warm-up"
  /** R-1177 (F604): a drop set, on the set page and on "Rest over". */
  const val DROP_SET = "Drop set"
  /** R-1177: the orange line of the rest screen when the next set is known but has no numbers. */
  const val NEXT_SET = "Next set"
  /** R-674 item 11: the rest buttons say they are seconds. */
  const val MINUS_15 = "−15s"
  const val PLUS_15 = "+15s"
  /** R-674 item 11: what a screen reader says for the reps box and the round button (they had no name). */
  const val REPS_LABEL = "reps"
  const val DONE = "Done"

  /** R-269: right after Finish on the phone. */
  const val WORKOUT_SAVED = "Workout saved"
  const val WORKOUT_SAVED_REASON = "Well done. See the details on your phone."

  /** R-723: the one-time card after the watch app updates; its lines come from the phone's What's new ([WatchNews]). */
  const val NEWS_TITLE = "New on your watch"
  const val GOT_IT = "Got it"
  const val ALLOW = "Allow"
  const val NOT_NOW = "Not now"
  const val TITLE_HEART_RATE = "Heart rate"
  const val TITLE_ALERTS = "Rest alerts"
  const val REASON_HEART_RATE = "Shows how hard your heart works while you rest."
  const val REASON_ALERTS = "Your watch buzzes when rest is over."

  /** F378: the one-time question about the steps of the day (no "1 of 2" line: it stands alone). */
  const val TITLE_STEPS = "Steps"
  const val REASON_STEPS = "See your daily steps while you rest."

  /**
   * UAT 1 Nov 2026: the "Rest alerts" screen's second step. After notifications were allowed, the same
   * screen came back unchanged (Alarms & reminders still off) and a second "Allow" jumped into the
   * watch's settings unannounced. Now that step says what it opens. R-1274: it has its own title and picture.
   */
  const val TITLE_ALARMS = "Alerts on time"
  const val REASON_ALARMS = "Turn on Alarms & reminders so the buzz is not late."
  const val OPEN_SETTINGS = "Open settings"

  /** R-1274: the button on the calm page. */
  fun offer(what: WatchAsks.Offer): String = when (what) {
    WatchAsks.Offer.ALERTS -> "Turn on rest alerts"
    WatchAsks.Offer.HEART_RATE -> "Turn on heart rate"
    WatchAsks.Offer.ALARMS -> "Get alerts on time"
    WatchAsks.Offer.STEPS -> "Turn on steps"
  }

  /** R-1412: the button of the rest screen, and the name under it. A screen reader hears [offer]. */
  const val TURN_ON = "Turn on"
  const val HEART_RATE_NAME = "heart rate"
  const val STEPS_NAME = "steps"

  /**
   * UAT 1 Nov 2026: the phone's live-card words when no set is named. The watch showed only the
   * workout's name, so after the last set nothing said the workout was done.
   */
  const val ALL_SETS_DONE = "All sets done. Tap Finish on your phone."

  /** F378: the same two parts on the rest screen: the first in the place of the exercise name, the second under the countdown. */
  const val ALL_SETS_DONE_SHORT = "All sets done"
  const val TAP_FINISH = "Tap Finish on your phone"
  const val ADD_AN_EXERCISE = "Add an exercise on your phone."

  private const val PAUSED = "Paused · "

  /**
   * The phone's workout timer is paused: its live card's line ([WatchState.Snapshot.text]) starts "Paused · "
   * (liveCard.ts). R-636: no longer a reason to let the screen go (only the diary's paused= reads it).
   */
  fun paused(text: String): Boolean = text.trimStart().startsWith(PAUSED.trimEnd())

  /**
   * The line shown when the phone named no set ([text] = its live card's set line, liveCard.ts):
   * "All sets done · Finish" and "Add an exercise to start" in watch words, an older phone app's
   * "Set 3 of 5 · 62.5 kg × 8" as it is; null when there is nothing to say.
   */
  fun statusLine(text: String): String? {
    val t = text.trim().removePrefix(PAUSED).trim()
    if (t.isEmpty()) return null
    if (t.startsWith("All sets done")) return ALL_SETS_DONE
    if (t.startsWith("Add an exercise")) return ADD_AN_EXERCISE
    return t
  }

  /** [statusLine] only while the phone sent no set line (with one, the screens show the set). */
  fun status(snap: WatchState.Snapshot): String? = if (snap.next.set.isBlank()) statusLine(snap.text) else null

  /** "Next: Set 3 of 5 · Bench Press" longer than this splits into two lines. */
  const val LONG_NAME_CHARS = 30

  /** A between-rests exercise name longer than this drops from 26 px to 21 px. */
  const val BETWEEN_NAME_CHARS = 18

  private val SET_OF = Regex("Set +([0-9]+) +of +([0-9]+)")

  /** "Set 3 of 5" -> (3, 5); (0, 0) when the phone sent no set line (or another one). */
  fun parseSet(label: String): Pair<Int, Int> {
    val m = SET_OF.find(label) ?: return 0 to 0
    val i = m.groupValues[1].toIntOrNull() ?: return 0 to 0
    val n = m.groupValues[2].toIntOrNull() ?: return 0 to 0
    if (n <= 0) return 0 to 0
    return i to n
  }

  /**
   * R-1177 (F604, owner, 24 Dec 2026: "remove the phrase set x of x"): the kind of the set, "Warm-up" or "Drop set"; ""
   * for a normal set. Never which set it is: the phone shows that. [label] is the phone's ("Set 4 of 4 · drop"). PURE.
   */
  fun kindOfSet(label: String, warm: Boolean): String = when {
    warm || LogMath.warmLabelPill(label) -> WARM_UP_CHIP
    label.contains("drop", ignoreCase = true) -> DROP_SET
    else -> ""
  }

  fun card(snap: WatchState.Snapshot): SetCard = card(snap.title, snap.next)

  fun card(exercise: String, next: NextSet): SetCard {
    val label = next.set.trim()
    val (i, n) = parseSet(label)
    return SetCard(
      exercise = exercise.trim(),
      setLabel = label,
      setIndex = i,
      setCount = n,
      // R-674 item 11: "Previous workout", so it is not read as the set just done.
      previous = next.last.trim().ifEmpty { null }?.let { "Previous workout $it" },
      next = next.goal.trim().ifEmpty { null }?.let { "Next $it" },
    )
  }

  /**
   * R-674 item 11: the rest screen's line says the numbers of the set that comes next: "Next: 62.5 kg × 8", "Next:
   * warm-up, 20 kg × 10", "Next: drop set, 40 kg × 10". R-1177 (F604): never which set it is ([kindOfSet]). null when
   * the phone sent no numbers ([restLine] then says what is known).
   */
  fun restNext(c: SetCard, warm: Boolean): String? {
    val goal = c.next?.removePrefix("Next ")?.trim().orEmpty()
    if (goal.isEmpty()) return null
    val kind = kindOfSet(c.setLabel, warm).lowercase()
    return if (kind.isEmpty()) "Next: $goal" else "Next: $kind, $goal"
  }

  /** F378: the orange line of the rest screen when it cannot name a set, and what a screen reader says for its tap. */
  const val END_REST = "End rest"
  const val END_REST_SPOKEN = "End the rest and open the next set"

  /** F378: all that a screen reader says for the tap area over the orange [line]: the line itself, then what a tap does. PURE. */
  fun restLineSpoken(line: String): String = if (line == END_REST) END_REST_SPOKEN else "$line. $END_REST_SPOKEN"

  /** F378: how long the rest screen waits for the phone to name the next set before the line says [END_REST]. */
  const val REST_LINE_WAIT_MS = 3_000L

  /**
   * F378: the orange line of the rest screen; a tap on it ends the rest, so a rest always gets one. [restNext] when
   * the next set has numbers; without numbers its kind ("Next: warm-up", "Next: drop set"), else [NEXT_SET] (R-1177);
   * [END_REST] when no set is left or the phone named none. While the phone has not named the next
   * set ([nextKnown] false) the card still holds the set just done: null, then [END_REST] once [waitedMs] (since the
   * set was sent) reaches [REST_LINE_WAIT_MS]. More than that below 0 (the watch's clock went back) counts as waited
   * too, so a rest can always be ended. PURE.
   */
  fun restLine(card: SetCard, warm: Boolean, nextKnown: Boolean, waitedMs: Long): String? {
    if (!nextKnown) return if (waitedMs in -REST_LINE_WAIT_MS until REST_LINE_WAIT_MS) null else END_REST
    val kind = kindOfSet(card.setLabel, warm).lowercase()
    return restNext(card, warm) ?: when {
      kind.isNotEmpty() -> "Next: $kind"
      card.setLabel.isNotEmpty() -> NEXT_SET
      else -> END_REST
    }
  }

  /** "Next: Set 3 of 5"; null when the phone sent no set line. */
  fun nextSetHeader(c: SetCard): String? = if (c.setLabel.isEmpty()) null else "Next: ${c.setLabel}"

  /** "Next: Set 3 of 5 · Bench Press" (the one-line form). */
  fun nextSetLine(c: SetCard): String? {
    val head = nextSetHeader(c) ?: return null
    return if (c.exercise.isEmpty()) head else "$head · ${c.exercise}"
  }

  /** The long-name rule: the one-line form is longer than 30 characters. */
  fun isLongName(c: SetCard): Boolean = (nextSetLine(c)?.length ?: 0) > LONG_NAME_CHARS

  /** Between rests: the name drops to 21 px past 18 characters. */
  fun isLongBetweenName(name: String): Boolean = name.length > BETWEEN_NAME_CHARS

  /** "Set 2" and "of 4" (between rests); null when the set is unknown. */
  fun setNumber(c: SetCard): String? = if (c.setCount > 0) "Set ${c.setIndex}" else null

  fun setOf(c: SetCard): String? = if (c.setCount > 0) "of ${c.setCount}" else null

  /** The overtime timer on "Rest over": "−0:12" (a minus sign, U+2212), counting up from −0:00. */
  fun overtime(nowMs: Long, overAtMs: Long): String {
    val sec = ((nowMs - overAtMs).coerceAtLeast(0L)) / 1000L
    return "−" + RestText.clock(sec)
  }

  /**
   * The heart-rate line: [text] is "♥ 132", or words while [waiting] (no reading): "♥ Reading…" ([SEARCHING]),
   * "♥ Check strap" ([OFF_WRIST]), or "♥ —" (bright only: the sensor is not running).
   */
  data class HeartLine(val text: String, val waiting: Boolean)

  /**
   * R-636 round 2: the words after the heart while the watch is off the wrist (or too loose to read). Round 3
   * (30 Nov 2026, both reviewers, MUST FIX): "Off wrist" was false for someone wearing a loose watch and did not say
   * what to do; "Check strap" is true either way and is the fix.
   */
  const val OFF_WRIST = "Check strap"

  /**
   * Round 3 (both reviewers, MUST FIX: a bare "♥ —" meant nothing): the words while the sensor looks for a pulse.
   * G5 round 7 (30 Nov 2026, the main chat's pick; the owner lets Claude decide UX): "Reading…" (was "Finding…":
   * the fresh reviewers could not tell what was being found; the watch is reading the pulse).
   */
  const val SEARCHING = "Reading…"

  /**
   * G5 round 7 (30 Nov 2026, the main chat's pick; round 6 wrote down that TalkBack read a held grey number like a
   * live one): what a screen reader is given for [line]. A held number (grey, [HeartLine.waiting] with digits) is
   * "last reading 140 beats per minute", so a member who cannot see the grey hears it is not live. null = the line's
   * own words (a live number, "Reading…", "Check strap", the dash), unchanged.
   */
  fun heartSpoken(line: HeartLine): String? {
    if (!line.waiting) return null
    val n = line.text.removePrefix(HEART).trim()
    return if (n.isNotEmpty() && n.all { it in '0'..'9' }) "last reading $n beats per minute" else null
  }

  /**
   * Round 4 (30 Nov 2026, code review, important): how long the last number stays (grey) after the sensor stops
   * reading for a moment. Health Services sends a reading about once a second; a strap that shifts on a sweaty wrist
   * drops it for one to a few seconds ("searching"), and the row flickered "♥ 140" / "♥ Reading…" several times a
   * minute. 10 s covers those drops; a number older than that is no longer the heart rate now (it moves 20 or more
   * beats in 10 s after a set), so it is never shown.
   */
  const val HEART_HOLD_MS = 10_000L

  /**
   * The heart line, or null (no line, the column re-centres) when the member said no or the watch has no sensor.
   * R-636 (owner, 28 Nov 2026: "not capturing the heart rate when it's dim"): bright and dim ([ambient], the watch's
   * or the app's own dim screen; the sensor runs dimmed only while the app holds the screen, SelfDim.measureHeart).
   * Feel reviews round 2 and 3 (30 Nov 2026, MUST FIX): words, never a bare dash and never a number left over.
   * - Reading: the live number ("♥ 132"); a number older than [HEART_HOLD_MS] is not live: as searching.
   * - Searching (WAITING): "♥ Reading…" ([SEARCHING], was "Finding…" before G5 round 7); round 4: for [HEART_HOLD_MS] after the last number
   *   ([bpmAgeMs], null = unknown, so no hold) the last number stays, grey (waiting), so a short drop does not flicker.
   * - Off the body (or too loose to read): "♥ Check strap" ([OFF_WRIST]) at once.
   * - Unavailable, READING with 0 or no number: bright "♥ —" grey (round 4, code review: an old number stayed in the
   *   live colour), dim no line. G5 round 6: READING whose last reading was a 0 after a good number is drawn as
   *   searching ([shownStatus] with the [HeartHold]): the number grey for the hold, then "Reading…".
   */
  fun heartLine(allowed: Boolean, status: HeartRate.Status, bpm: Double?, ambient: Boolean, bpmAgeMs: Long? = null): HeartLine? {
    if (!allowed || status == HeartRate.Status.NO_SENSOR) return null
    if (status == HeartRate.Status.OFF_WRIST) return HeartLine("$HEART $OFF_WRIST", waiting = true)
    val value = RestText.bpm(bpm)
    val number = value != "—"
    val held = number && bpmAgeMs != null && bpmAgeMs in 0L..HEART_HOLD_MS
    val stale = number && bpmAgeMs != null && bpmAgeMs > HEART_HOLD_MS
    return when {
      status == HeartRate.Status.READING && number && !stale -> HeartLine("$HEART $value", waiting = false)
      status == HeartRate.Status.WAITING && held -> HeartLine("$HEART $value", waiting = true)
      status == HeartRate.Status.WAITING || (status == HeartRate.Status.READING && stale) -> HeartLine("$HEART $SEARCHING", waiting = true)
      ambient -> null
      else -> HeartLine("$HEART —", waiting = true)
    }
  }

  /**
   * The sensor status the screen is drawn with (30 Nov 2026, with the dim searching words): while the sensor is off (the
   * watch's own dim with Always-on ON, a let-go, SelfDim.measureHeart false) its last status is stale, so the
   * screen gets UNAVAILABLE: no dim line, never a dash or a number from a sensor that is not running (Always-on
   * ON dim stays as before: no heart line). No sensor stays no sensor. Bright screens with a heart line always
   * measure, so they never see this.
   * G5 round 6 (30 Nov 2026, fresh code review, important): the sensor can keep saying it reads while it sends only 0
   * (a slipped strap). After a good number ([hold] has one and its last reading was a 0, [HeartHold.zero]) that is drawn
   * as searching (WAITING): the number grey for the hold, then "Reading…", never the live colour for a pulse that is
   * not coming. C-80: with no good number yet: "Reading…" too.
   */
  fun shownStatus(measuring: Boolean, status: HeartRate.Status, hold: HeartHold = HeartHold()): HeartRate.Status = when {
    !measuring && status != HeartRate.Status.NO_SENSOR -> HeartRate.Status.UNAVAILABLE
    status == HeartRate.Status.READING && (hold.zero || hold.bpm == null) -> HeartRate.Status.WAITING
    else -> status
  }
}

/**
 * R-636 round 5 (30 Nov 2026, code review): the last heart number the screen may show and when it came ([atMs],
 * 0 = none), for the short hold ([WatchCopy.HEART_HOLD_MS]). PURE: it has no clock of its own; [MainActivity] passes
 * the watch's clock since start-up (SystemClock.elapsedRealtime), never the wall clock, which a network or manual
 * time change moves (round 4 timed the hold on it; G5 round 6: a time-zone change does not move it, as round 5 said).
 * The JVM tests drive the timing. [zero]: the latest reading was a 0 (G5 round 6, [WatchCopy.shownStatus]).
 */
data class HeartHold(val bpm: Double? = null, val atMs: Long = 0L, val zero: Boolean = false) {
  /**
   * A reading [value] from the sensor at [nowMs]. Round 5 (code review, important): a slipped strap can make the
   * sensor send 0 instead of going quiet. A 0, less or not a number is no reading: the last good number and its time
   * stay, so the row does not flip "♥ 140" / "♥ —" and a search after it keeps the grey number for the hold.
   * G5 round 6: the 0 is remembered ([zero]) so the kept number is drawn grey, not live; a good reading clears it.
   */
  fun reading(value: Double, nowMs: Long): HeartHold =
    if (value > 0.0) HeartHold(value, nowMs) else if (zero) this else copy(zero = true)

  /** How old the number is at [nowMs] (null = none), for [WatchCopy.heartLine]. */
  fun ageMs(nowMs: Long): Long? = if (atMs > 0L) (nowMs - atMs).coerceAtLeast(0L) else null

  /** How long from [nowMs] until the hold is over and the screen must redraw ("Reading…"); null = nothing to wake for. */
  fun wakeInMs(nowMs: Long): Long? = ageMs(nowMs)?.let { WatchCopy.HEART_HOLD_MS + 50L - it }?.takeIf { it > 0L }

  /**
   * R-1175: does the screen change with [next], which came at [nowMs]? Another number, a 0 after a number (grey) or a good
   * reading after it, or a number again after "Reading…". The same number again draws nothing. PURE.
   */
  fun draws(next: HeartHold, nowMs: Long): Boolean =
    RestText.bpm(bpm) != RestText.bpm(next.bpm) || zero != next.zero || (ageMs(nowMs) ?: 0L) > WatchCopy.HEART_HOLD_MS
}
