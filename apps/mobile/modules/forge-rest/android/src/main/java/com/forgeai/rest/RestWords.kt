package com.forgeai.rest

/**
 * R-910 (owner, 5 Dec 2026): the rest card's words, pure (no Android types) so the JVM test holds them.
 * The first button logs the set the card names, with its planned numbers. It said "Done", which members
 * read as "done resting" and so logged a set they never lifted; it now says "Complete set", as the live
 * workout card, "Rest is over" and the watch do. The countdown line labels the set as the next one.
 */
object RestWords {
  const val COMPLETE_SET = "Complete set"

  /** The text after the counting-down time: " left · Next: Bench Press, set 2", " left · All sets done", " left". */
  fun countdownLine(allDone: Boolean, next: String?): String =
    if (allDone) " left · All sets done" else if (!next.isNullOrBlank()) " left · Next: $next" else " left"
}
