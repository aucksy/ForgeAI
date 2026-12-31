package com.forgeai.rest

/**
 * The phone rest card's words, pure (no Android types) so the JVM test holds them.
 *
 * Owner decision (5 Dec 2026, R-910 follow-up): the phone's notifications carry NO "Complete set" any
 * more. Members rarely lift exactly the suggested numbers, so a one-tap save from the shade or lock
 * screen saved wrong numbers. During a rest the card shows only the time buttons, "−15 s", "+15 s" and
 * "Skip"; when the rest ends, "Rest is over" has no buttons and a tap opens the app (Android asks to
 * unlock first). The Wear OS watch keeps its own "Complete set" (members type numbers there).
 *
 * With no button to name a set for, the countdown line drops the "Next: " label R-910 gave it (at the
 * largest text size it pushed the exercise name off the card, G5 finding A1).
 */
object RestWords {
  const val MINUS_15 = "−15 s"
  const val PLUS_15 = "+15 s"
  const val SKIP = "Skip"

  /** The rest card's buttons, in order. Nothing that saves a set. */
  val CARD_BUTTONS = listOf(MINUS_15, PLUS_15, SKIP)

  /** After the counting-down time on the opened-out card's first line: "2:53 left". */
  const val LEFT = " left"

  /** The opened-out card's own line for the set: "Bench Press, set 2", "All sets done", or "" (no line). */
  fun setLine(allDone: Boolean, next: String?): String =
    if (allDone) "All sets done" else next?.trim().orEmpty()

  /** The text after the counting-down time: " left · Bench Press, set 2", " left · All sets done", " left". */
  fun countdownLine(allDone: Boolean, next: String?): String =
    if (allDone) " left · All sets done" else if (!next.isNullOrBlank()) " left · $next" else " left"

  /** R-1179: a note's two lines. */
  data class Note(val title: String, val text: String)

  private val SET_LABEL = Regex("^(.*), ((?:set|drop set|warm-up) [0-9]+)$")

  /**
   * R-1179: the note about a set that waits for the app. The set stands first, so a long exercise name at a larger text
   * size never cuts it; the name begins the second line. No time in it: a watch set is saved for up to 3 hours (R-1164).
   * Twin: restDone.ts noteParts.
   */
  fun waitingNote(label: String?): Note {
    val full = label?.trim().orEmpty()
    val m = SET_LABEL.find(full)
    val name = m?.groupValues?.get(1) ?: full
    val set = m?.groupValues?.get(2)?.replaceFirstChar { it.uppercase() } ?: "Your set"
    val save = "Open MettleUp to save it."
    return Note("$set is not saved yet", if (name.isEmpty()) save else "$name. $save")
  }
}
