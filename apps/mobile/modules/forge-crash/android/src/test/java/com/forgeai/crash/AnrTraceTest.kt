package com.forgeai.crash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** R-1139: only the main thread's code places leave Android's text about a freeze. Pure JVM. */
class AnrTraceTest {
  private val text = """
    |----- pid 4000 at 2027-01-03 10:00:00 -----
    |Cmd line: com.mettleup.app
    |
    |"Signal Catcher" daemon prio=10 tid=6 Runnable
    |  at com.forgeai.other.Before.run(SourceFile:1)
    |
    |"main" prio=5 tid=1 Sleeping
    |  | group="main" sCount=1 ucsCount=0 flags=1 obj=0x72a3 self=0xb4
    |  native: #00 pc 000000000009  /apex/lib64/bionic/libc.so (syscall+32)
    |  at java.lang.Thread.sleep(Native method)
    |  - sleeping on <0x0a> (a java.lang.Object)
    |  at com.forgeai.crash.PlannedCrash.freeze(SourceFile:18)
    |  at android.os.Handler.dispatchMessage(Handler.java:106)
    |  at android.app.ActivityThread.<init>(unavailable:0)
    |
    |"mqt_v_js" prio=5 tid=20 Native
    |  at com.forgeai.other.After.run(SourceFile:2)
    |
  """.trimMargin()

  private fun lines(s: String) = AnrTrace.read(s.byteInputStream()).map { it.text }

  @Test fun only_the_places_of_the_main_thread() {
    assertEquals(
      listOf(
        "java.lang.Thread.sleep",
        "com.forgeai.crash.PlannedCrash.freeze:18",
        "android.os.Handler.dispatchMessage:106",
        "android.app.ActivityThread.<init>",
      ),
      lines(text),
    )
  }

  @Test fun our_own_place_comes_first_in_the_report() {
    assertEquals("com.forgeai.crash.PlannedCrash.freeze:18", Places.pick(AnrTrace.read(text.byteInputStream())).first())
  }

  @Test fun no_main_thread_or_no_text_gives_no_places() {
    assertTrue(lines("").isEmpty())
    assertTrue(lines(text.replace("\"main\" prio", "\"other\" prio")).isEmpty())
  }

  @Test fun a_very_long_text_ends_the_read() {
    assertTrue(lines("x\n".repeat(AnrTrace.MAX_BYTES) + text).isEmpty())
  }
}
