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

  /** R-1179, Z10: the set first, then the exercise. The same labels as in restDone.test.ts (`noteParts`). */
  @Test
  fun theNoteOfAWaitingSetNamesTheSetFirst() {
    val cases = listOf(
      Triple("Bench Press, set 4", "Set 4 is not saved yet", "Bench Press. Open MettleUp to save it."),
      Triple("Bench Press, drop set 1", "Drop set 1 is not saved yet", "Bench Press. Open MettleUp to save it."),
      Triple("Squat, warm-up 1", "Warm-up 1 is not saved yet", "Squat. Open MettleUp to save it."),
      // The name has a comma of its own.
      Triple("Row, Cable, set 12", "Set 12 is not saved yet", "Row, Cable. Open MettleUp to save it."),
      // No label, and a label that names no set.
      Triple(null, "Your set is not saved yet", "Open MettleUp to save it."),
      Triple("  ", "Your set is not saved yet", "Open MettleUp to save it."),
      Triple("Bench Press", "Your set is not saved yet", "Bench Press. Open MettleUp to save it."),
    )
    for ((label, title, text) in cases) {
      val n = RestWords.waitingNote(label)
      assertEquals("title of $label", title, n.title)
      assertEquals("text of $label", text, n.text)
      assertFalse("a time in the note of $label", (n.title + n.text).contains("min"))
    }
  }
}
