package com.forgeai.wear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * F378 (R-1173): the member's step count stays in the memory of the open watch screen. The privacy notice promises that
 * MettleUp does not save or send it, so this test reads the source files as text and goes red when somebody saves,
 * sends or logs the number. The last tests read, in the same way, rules of the listener and of the question that need a
 * real watch to run.
 */
class StepsPrivateTest {
  private val dir = "src/main/java/com/forgeai/wear"
  private fun source(name: String): String = File("$dir/$name").readText()

  /** The code lines (no comments) that name the number in the screen's memory. */
  private fun numberLines(code: String): List<String> =
    code.lines().map { it.trim() }
      .filterNot { it.startsWith("//") || it.startsWith("*") || it.startsWith("/*") }
      .filter { Regex("""\b(daySteps|qaSteps)\b""").containsMatchIn(it) }

  /**
   * What each log or diary call is given: the plain words between quotes are left out, a value put into them ("$x",
   * "${x.y}") stays.
   */
  private fun logged(code: String): List<String> =
    Regex("""\b(Log\.\w+|AmbientDiag\.note|println)\(""").findAll(code).map { given(code, it.range.last + 1) }.toList()

  private fun given(code: String, from: Int): String {
    val out = StringBuilder()
    var depth = 1
    var words = false
    var i = from
    while (i < code.length) {
      val c = code[i]
      if (words) {
        if (c == '\\') {
          i++
        } else if (c == '"') {
          words = false
        } else if (c == '$') {
          var end = i + 1
          if (code[end] == '{') {
            end = code.indexOf('}', end)
          } else {
            while (code[end].isLetterOrDigit() || code[end] == '_') end++
          }
          out.append(' ').append(code, i + 1, end).append(' ')
          i = if (code[end] == '}') end else end - 1
        }
      } else if (c == '"') {
        words = true
      } else {
        if (c == '(') depth++
        if (c == ')') depth--
        if (depth == 0) break
        out.append(c)
      }
      i++
    }
    return out.toString().trim()
  }

  private fun leaks(code: String): List<String> = logged(code).filter { it.contains("steps", ignoreCase = true) }

  @Test
  fun nothingThatIsSavedOrSentKnowsTheSteps() {
    for (name in listOf("WatchState.kt", "WatchSync.kt", "WatchActions.kt", "SetSender.kt", "DiagSend.kt")) {
      assertFalse(
        "$name names DaySteps. What to do: take it out. The step count is never saved or sent (privacy notice, section 4C).",
        source(name).contains("DaySteps", ignoreCase = true),
      )
    }
  }

  @Test
  fun onlyThreeFilesHoldTheNumber() {
    val files = File(dir).listFiles().orEmpty().filter { it.name.endsWith(".kt") && it.readText().contains("DaySteps") }
    assertEquals(listOf("DaySteps.kt", "MainActivity.kt", "StepCount.kt"), files.map { it.name }.sorted())
  }

  @Test
  fun theScreenOnlyKeepsShowsAndForgetsTheNumber() {
    val allowed = setOf(
      "private var daySteps by mutableStateOf<DaySteps?>(null)",
      "private var qaSteps by mutableStateOf<DaySteps?>(null)",
      "onSteps = { daySteps = it },",
      "daySteps = null",
      "daySteps = StepsRule.kept(daySteps, keepSteps)",
      "qaSteps = StepsRule.kept(qaSteps, keepSteps)",
      "daySteps = StepsRule.kept(daySteps, stepsAllowed)",
      "steps = StepsRule.shown(qaSteps ?: daySteps, now, TimeZone.getDefault()),",
      "stepsCan = qaSteps != null || (stepsAllowed && stepsCan != false),",
      "qaSteps = if (j.has(\"steps\")) DaySteps(j.optLong(\"steps\", 0L), System.currentTimeMillis()) else null",
    )
    val lines = numberLines(source("MainActivity.kt"))
    assertTrue("the test does not find the number in MainActivity.kt", lines.size >= allowed.size)
    val other = lines.filterNot { it in allowed }
    assertTrue(
      "MainActivity.kt uses the step count in a new way: $other. What to do: never save, send or log it; when the new " +
        "line only shows or forgets it, add the line to this list.",
      other.isEmpty(),
    )
    // Everywhere else StepsRule.kept decides (DayStepsTest): a second place, onStop for example, would lose the number
    // in the middle of a workout.
    assertEquals("only onStepsLost forgets the number without StepsRule.kept", 1, lines.count { it == "daySteps = null" })
  }

  @Test
  fun noLogOrDiaryLineHoldsTheNumber() {
    val screen = source("MainActivity.kt")
    assertTrue("no log lines found in MainActivity.kt", logged(screen).size >= 20)
    assertEquals(emptyList<String>(), leaks(screen))
    // The two files that draw the number get it under the name "steps".
    for (name in listOf("LogScreens.kt", "WatchScreens.kt")) {
      val code = source(name)
      assertTrue("$name does not get the number as \"steps\" any more: this test looks for the wrong word", code.contains("steps: Long?"))
      assertEquals("a log line of $name holds the steps", emptyList<String>(), leaks(code))
    }
    // StepCount.kt: each log line has fixed words, and at most the error beside them.
    val lines = logged(source("StepCount.kt"))
    assertTrue("no log lines found in StepCount.kt", lines.size >= 4)
    for (line in lines) {
      assertTrue(
        "a log line of StepCount.kt holds more than fixed words: $line",
        Regex("""TAG,\s*(,\s*(e|throwable))?""").matches(line),
      )
    }
  }

  /** The other way round: the reader above does find a number in a log line. */
  @Test
  fun aNumberInALogLineIsFound() {
    assertEquals(1, leaks("Log.i(\"ForgeWear\", \"count \${daySteps?.steps} (new)\")").size)
    assertEquals(1, leaks("AmbientDiag.note(this, \"count \$steps\")").size)
    assertEquals(1, leaks("Log.i(TAG, \"count \" + it.steps)").size)
    assertEquals(1, leaks("Log.w(\n  TAG,\n  \"count\",\n  Exception(daySteps.toString()),\n)").size)
    // As LogScreens.kt writes the number on the screen.
    assertEquals(1, leaks("Log.d(\"ForgeWear\", \"rest \" + String.format(java.util.Locale.US, \"%,d\", steps))").size)
    assertEquals(0, leaks("Log.i(TAG, \"steps: listening\")\nval n = daySteps").size)
    assertEquals(1, numberLines("prefs().edit().putLong(\"n\", daySteps!!.steps).apply()").size)
    assertEquals(0, numberLines("// daySteps lives here only").size)
  }

  @Test
  fun theQuestionHasItsOwnKey() {
    val code = source("MainActivity.kt")
    assertTrue(code.contains("KEY_ASKED_STEPS = \"askedSteps\""))
    assertTrue(code.contains("prefs().getBoolean(KEY_ASKED_STEPS, false)"))
    // asked(key) also counts the old key "asked", which was given before the steps existed.
    assertFalse("the old key counts for steps", code.contains("asked(KEY_ASKED_STEPS)"))
  }

  /** The code of a file without its comment lines, each run of spaces and new lines as one space. */
  private fun flat(name: String): String =
    source(name).lines().map { it.trim() }
      .filterNot { it.startsWith("//") || it.startsWith("*") || it.startsWith("/*") }
      .joinToString(" ").replace(Regex("""\s+"""), " ")

  /** Red when a double tap on the screen before can press "Not now" (for ever), or one on "Not now" can press Done. */
  @Test
  fun noTouchCountsWhenTheQuestionComesAndWhenItGoes() {
    val code = flat("MainActivity.kt")
    // R-1171: the same for the questions about heart rate, alerts and "Alarms & reminders".
    assertTrue(
      code.contains(
        "DisposableEffect(question, alertsAlarmOnly) { if (question != null) dropTouches() onDispose { if (question != null) dropTouches() } }",
      ),
    )
    for (page in listOf("PERMISSION_HEART_RATE", "PERMISSION_ALERTS", "PERMISSION_STEPS")) {
      assertTrue("$page is not one of the questions", code.substringAfter("val question =").substringBefore("DisposableEffect").contains("it == WatchScreenKind.$page"))
    }
    assertTrue(code.contains("fun dropTouches() { dropTouchUntil = SystemClock.uptimeMillis() + STEPS_NO_TOUCH_MS }"))
  }

  /** Red when the "no" of a second tap on "Allow" stays after the member allowed it, or when coming back asks again. */
  @Test
  fun backInFrontThePermissionItselfCounts() {
    val resume = flat("MainActivity.kt").substringAfter("override fun onResume()", "").substringBefore("override fun onPause()")
    assertTrue(resume.contains("if (!stepsAllowed && hasStepsPermission()) { stepsAllowed = true stepsAnswered() }"))
    assertFalse(resume.contains("askSteps") || resume.contains("askStepsPermission") || resume.contains("allowSteps()"))
  }

  /**
   * Health Services keeps one callback for the whole app. Red when a late answer for a screen that is gone clears it (it
   * can belong to the next screen), or when a stop does not send the clear itself.
   */
  @Test
  fun onlyAStopClearsTheListener() {
    val code = flat("StepCount.kt")
    assertTrue(code.contains("override fun onRegistered() { if (!wanted) return registered = true"))
    assertTrue(code.contains("fun stop() { if (!wanted) return wanted = false registered = false clear() }"))
    assertEquals("calls of clear()", 1, Regex("""(?<!fun )\bclear\(\)""").findAll(code).count())
  }

  @Test
  fun theManifestAsksForItAndSaysWhy() {
    val manifest = File("src/main/AndroidManifest.xml").readText()
    assertTrue(manifest.contains("<uses-permission android:name=\"android.permission.ACTIVITY_RECOGNITION\" />"))
    assertTrue(
      manifest.contains(
        "The steps of the day on the rest screen (Health Services STEPS_DAILY). Asked one time, only with no workout open (F378).",
      ),
    )
  }
}
