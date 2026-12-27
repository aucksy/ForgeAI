package com.forgeai.phone

/**
 * R-1277: what a tap on the "Gym right now" widget opens. Its words decide: with a fresh reading it says "Tap to check
 * in" and opens the camera; with an old one, or none, it says "Open MettleUp to see how busy it is now" and opens the Gym
 * tab. The words "Check in" have their own tap. Pure (GymTapTest).
 */
object GymTap {
  fun path(word: String, at: Long, now: Long, freshMs: Long): String {
    // STUB for the red proof: the tap of before R-1277.
    return if (word.isEmpty() && at == Long.MIN_VALUE && now < freshMs) "shop" else "scan"
  }
}
