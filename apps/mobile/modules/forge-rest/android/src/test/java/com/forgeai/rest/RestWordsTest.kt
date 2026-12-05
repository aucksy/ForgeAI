package com.forgeai.rest

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** R-910: the rest card's first button and its countdown line (docs/designs/R-910.md row 44). */
class RestWordsTest {
  @Test
  fun buttonSaysCompleteSetNotDone() {
    assertEquals("Complete set", RestWords.COMPLETE_SET)
  }

  @Test
  fun lineNamesTheNextSet() {
    assertEquals(" left · Next: Barbell Bench Press, set 2", RestWords.countdownLine(false, "Barbell Bench Press, set 2"))
    assertFalse(RestWords.countdownLine(false, "Squat, set 1").contains("Next: Next:"))
  }

  @Test
  fun allDoneAndNoNextKeepTheirWords() {
    assertEquals(" left · All sets done", RestWords.countdownLine(true, "Squat, set 1"))
    assertEquals(" left", RestWords.countdownLine(false, null))
    assertEquals(" left", RestWords.countdownLine(false, ""))
  }
}
