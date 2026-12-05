package com.forgeai.rest

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** Owner decision 5 Dec 2026 (R-910 follow-up): the phone rest card has only time buttons, and its line no "Next: ". */
class RestWordsTest {
  @Test
  fun cardButtonsAreOnlyTheTimeButtons() {
    assertEquals(listOf("−15 s", "+15 s", "Skip"), RestWords.CARD_BUTTONS)
    assertFalse(RestWords.CARD_BUTTONS.contains("Complete set"))
    assertFalse(RestWords.CARD_BUTTONS.contains("Done"))
  }

  @Test
  fun lineNamesTheNextSetWithoutALabel() {
    assertEquals(" left · Barbell Bench Press, set 2", RestWords.countdownLine(false, "Barbell Bench Press, set 2"))
    assertFalse(RestWords.countdownLine(false, "Squat, set 1").contains("Next:"))
  }

  @Test
  fun allDoneAndNoNextKeepTheirWords() {
    assertEquals(" left · All sets done", RestWords.countdownLine(true, "Squat, set 1"))
    assertEquals(" left", RestWords.countdownLine(false, null))
    assertEquals(" left", RestWords.countdownLine(false, ""))
  }

  @Test
  fun openedCardGivesTheSetItsOwnLine() {
    assertEquals(" left", RestWords.LEFT)
    assertEquals("Barbell Bench Press, set 2", RestWords.setLine(false, "Barbell Bench Press, set 2"))
    assertEquals("All sets done", RestWords.setLine(true, "Squat, set 1"))
    assertEquals("", RestWords.setLine(false, null))
    assertEquals("", RestWords.setLine(false, "  "))
  }
}
