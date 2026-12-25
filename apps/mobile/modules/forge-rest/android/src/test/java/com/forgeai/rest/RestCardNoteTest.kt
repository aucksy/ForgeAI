package com.forgeai.rest

import android.app.Notification
import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

/**
 * R-1170 (openspec watch-small-faults), scenario X7, the phone's native part: a set of an older workout waits with its
 * note, a new workout starts, and the app lets the old set go. restDoneRun.ts does that with [RestCard.takePending]
 * (restDone.test.ts "X7" proves that it is called at once). Here the real function runs on Android 14.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class RestCardNoteTest {
  private val ctx: Context = RuntimeEnvironment.getApplication()
  private val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun title(id: Int): String? = shadowOf(nm).getNotification(id)?.extras?.getString(Notification.EXTRA_TITLE)

  private fun words(id: Int, key: String): String? = shadowOf(nm).getNotification(id)?.extras?.getCharSequence(key)?.toString()

  @Test
  fun theOldSetIsLetGoItsNoteLeavesAndTheCardOfTheNewWorkoutShows() {
    // A set of an older workout came too late: it waits, and its note is up.
    val done = Intent()
      .putExtra(RestCard.EXTRA_DONE_WORKOUT, 1_000_000L)
      .putExtra(RestCard.EXTRA_DONE_EX, "a")
      .putExtra(RestCard.EXTRA_DONE_SET, "s2")
      .putExtra(RestCard.EXTRA_DONE_LABEL, "Bench Press, set 2")
      .putExtra(RestCard.EXTRA_DONE_LOG, """{"w":82.5,"r":7,"rpe":9.5,"unit":"kg"}""")
    assertNotNull(RestCard.doneTapped(ctx, done))
    RestCard.noteQueued(ctx, "Bench Press, set 2")
    // R-1179, Z10: the set first; the exercise begins the second line, which is whole when the note is opened out.
    assertEquals("Set 2 is not saved yet", title(RestCard.NOTE_ID))
    assertEquals("Bench Press. Open MettleUp to save it.", words(RestCard.NOTE_ID, Notification.EXTRA_TEXT))
    assertEquals("Bench Press. Open MettleUp to save it.", words(RestCard.NOTE_ID, Notification.EXTRA_BIG_TEXT))

    // The new workout's card has its words (the names of WorkoutCard.keep, which would also call Google Play services).
    ctx.getSharedPreferences("forgeai_workout_card", Context.MODE_PRIVATE).edit()
      .putString("title", "Squat").putString("text", "Set 1 of 3").commit()
    WorkoutCard.restore(ctx)
    assertTrue("the note counts as up", RestCard.restUp(ctx))
    assertNull("the card stays away while the note is up", title(WorkoutCard.ID))
    // Only a look at the waiting set takes nothing away.
    assertEquals("s2", RestCard.peekPending(ctx)?.setKey)
    assertNotNull(title(RestCard.NOTE_ID))

    val taken = RestCard.takePending(ctx)

    assertEquals("the app gets the old set one time", "s2", taken?.setKey)
    assertEquals(1_000_000L, taken?.workout)
    assertNull("the old set no longer waits", RestCard.peekPending(ctx))
    assertNull("and it does not come back", RestCard.takePending(ctx))
    assertNull("its note left the phone", title(RestCard.NOTE_ID))
    assertFalse("nothing keeps the card away", RestCard.restUp(ctx))
    assertEquals("the card of the new workout shows", "Squat", title(WorkoutCard.ID))
  }

  /** The longest name of Z10. */
  private val longName = "Single-Arm Overhead Dumbbell Extension"

  /** Done for set 4 of [longName] on the watch, with the app closed and no plan on the phone: the real way to the note. */
  private fun doneWithTheAppClosed(): Notification {
    RestCard.listener = null
    val target = RestCard.DoneTarget(1_000_000L, "a", "s4", false, "60|8||")
    val done = RestCard.doneBroadcast(ctx, target, 0L, "$longName, set 4", """{"w":60,"r":8,"unit":"kg"}""")
    RestActionReceiver().onReceive(ctx, done)
    val note: Notification? = shadowOf(nm).getNotification(RestCard.NOTE_ID)
    assertNotNull("the note is up", note)
    return note!!
  }

  /**
   * R-1179, Z10 and "the note and the live card": what the posted note itself says to Android. A tap opens our app at the
   * open workout and takes the note away; after 10 minutes it goes by itself. That Android does so, only a phone shows.
   */
  @Test
  fun aTapOnTheNoteOpensTheWorkoutAndItGoesAfterTenMinutes() {
    // A library has no app of its own: the phone's launcher finds this one.
    val app = ComponentName(ctx.packageName, "com.mettleup.app.MainActivity")
    val launcher = IntentFilter(Intent.ACTION_MAIN)
    launcher.addCategory(Intent.CATEGORY_LAUNCHER)
    shadowOf(ctx.packageManager).addActivityIfNotPresent(app)
    shadowOf(ctx.packageManager).addIntentFilterForActivity(app, launcher)

    val note = doneWithTheAppClosed()

    // The set stands whole in the title; the long name begins the second line, and all of it is there opened out.
    assertEquals("Set 4 is not saved yet", title(RestCard.NOTE_ID))
    assertEquals("$longName. Open MettleUp to save it.", words(RestCard.NOTE_ID, Notification.EXTRA_TEXT))
    assertEquals("$longName. Open MettleUp to save it.", words(RestCard.NOTE_ID, Notification.EXTRA_BIG_TEXT))

    assertNotNull("a tap opens something", note.contentIntent)
    val tap = shadowOf(note.contentIntent)
    assertTrue("a tap opens a screen", tap.isActivityIntent)
    assertEquals("a tap opens our app", app, tap.savedIntent.component)
    assertTrue("at the open workout", tap.savedIntent.getBooleanExtra(RestCard.EXTRA_OPEN, false))
    assertTrue("a tap takes the note away", note.flags and Notification.FLAG_AUTO_CANCEL != 0)
    // Negative: it is not held in place, so a swipe can take it away too.
    assertEquals("the note can be swiped away", 0, note.flags and (Notification.FLAG_ONGOING_EVENT or Notification.FLAG_NO_CLEAR))
    assertEquals("10 minutes", 600_000L, note.timeoutAfter)
  }

  /**
   * R-1179, "the note and the live card": a swipe (and the end of the 10 minutes) sends the note's delete intent. Then the
   * card of the open workout is back, and the set still waits for the app.
   */
  @Test
  fun aSwipeBringsTheCardBackAndTheSetStillWaits() {
    val note = doneWithTheAppClosed()
    ctx.getSharedPreferences("forgeai_workout_card", Context.MODE_PRIVATE).edit()
      .putString("title", longName).putString("text", "Set 4 of 4").commit()
    WorkoutCard.restore(ctx)
    // Negative: while the note is up, the card stays away.
    assertNull("the card stays away while the note is up", title(WorkoutCard.ID))

    assertNotNull("a swipe tells the app", note.deleteIntent)
    val swipe = shadowOf(note.deleteIntent)
    assertTrue(swipe.isBroadcastIntent)
    assertEquals(ComponentName(ctx, RestActionReceiver::class.java), swipe.savedIntent.component)
    assertEquals(RestCard.ACTION_NOTE_GONE, swipe.savedIntent.action)
    // Android takes the note away and sends that intent.
    nm.cancel(RestCard.NOTE_ID)
    RestActionReceiver().onReceive(ctx, swipe.savedIntent)

    assertEquals("the card of the open workout is back", longName, title(WorkoutCard.ID))
    assertNull("the note does not come back", title(RestCard.NOTE_ID))
    assertEquals("the set still waits for the app", "s4", RestCard.peekPending(ctx)?.setKey)
    assertEquals("with its numbers", """{"w":60,"r":8,"unit":"kg"}""", RestCard.peekPending(ctx)?.log)
  }

  /** R-1172 (openspec watch-numbers-carry), N11: the numbers of "Complete set" are kept with the rest, and never too long. */
  @Test
  fun theButtonKeepsItsNumbersWithTheRest() {
    val log = """{"w":62.5,"r":8,"unit":"kg"}"""
    val changed = RestCard.DoneTarget(1_000_000L, "a", "s2", true, null, log)
    RestCard.setDoneTarget(ctx, changed)
    assertEquals(changed, RestCard.doneTarget(ctx))
    assertEquals(log, RestCard.doneTarget(ctx)?.log)
    // The next one has the numbers of the plan.
    val planned = RestCard.DoneTarget(1_000_000L, "a", "s3", false, "60|8||")
    RestCard.setDoneTarget(ctx, planned)
    assertEquals(planned, RestCard.doneTarget(ctx))
    assertNull(RestCard.doneTarget(ctx)?.log)
    // No row takes the numbers away too.
    RestCard.setDoneTarget(ctx, changed)
    RestCard.setDoneTarget(ctx, null)
    assertNull(RestCard.doneTarget(ctx))
    RestCard.setDoneTarget(ctx, planned)
    assertNull(RestCard.doneTarget(ctx)?.log)
  }

  /** The app's row as restCard.ts `rowJson` writes it. */
  private fun appRow(setKey: String, values: String?, workout: Long = 1_000_000L, open: Boolean = false): String {
    val v = if (values == null) "null" else "\"$values\""
    return """{"workout":$workout,"exKey":"a","setKey":"$setKey","open":$open,"values":$v,"label":"Bench Press, set 2","watch":{"set":"Set 2 of 3"}}"""
  }

  private val fromTheClosedApp = RestCard.DoneTarget(1_000_000L, "a", "s2", true, null, """{"w":57.5,"r":8,"unit":"kg"}""")

  /**
   * R-1172, N12: set 1 was logged with the app closed, and they open the app in that rest (C2: it shows 57.5 x 9). The button
   * means the app's row from then on. No rest runs in this test, so nothing goes to Google Play services.
   */
  @Test
  fun theOpenAppTakesTheButtonOver() {
    RestCard.setDoneTarget(ctx, fromTheClosedApp)
    assertTrue(RestCard.followApp(ctx, appRow("s2", "57.5|9||")))
    val t = RestCard.doneTarget(ctx)
    assertEquals(RestCard.DoneTarget(1_000_000L, "a", "s2", false, "57.5|9||"), t)
    // What the watch sends back has no numbers of its own, so the app decides with its row.
    val sent = WearWire.parseDone(WearWire.restRow(t, "Bench Press, set 2", 5_000L).toByteArray(Charsets.UTF_8))
    assertNotNull(sent)
    assertNull(sent?.log)
    assertEquals("57.5|9||", sent?.values)
    // They type, and the app posts again: nothing changes, so nothing is sent.
    assertFalse(RestCard.followApp(ctx, appRow("s2", "57.5|9||")))
    assertEquals(t, RestCard.doneTarget(ctx))
    // A row with nothing to save has no button.
    val open = RestCard.appTarget(fromTheClosedApp, appRow("s2", null, open = true))
    assertEquals("", WearWire.restRow(open, "Bench Press, set 2", 5_000L))
  }

  /** R-1172, N12, the other side: the button keeps the numbers of the closed app, and a rest of the app is left alone. */
  @Test
  fun theButtonStaysWithoutARowOfTheAppForIt() {
    RestCard.setDoneTarget(ctx, fromTheClosedApp)
    // No row, the set above (the waiting set is not saved yet), another workout, not JSON.
    for (row in listOf(null, "", appRow("s1", "60|8||"), appRow("s2", "60|8||", workout = 2_000_000L), "no json")) {
      assertFalse("row $row", RestCard.followApp(ctx, row))
      assertEquals("row $row", fromTheClosedApp, RestCard.doneTarget(ctx))
    }
    // A button with no numbers of the closed app: the same as before this change, and nothing is sent.
    val planned = RestCard.DoneTarget(1_000_000L, "a", "s2", false, "60|8||")
    RestCard.setDoneTarget(ctx, planned)
    assertFalse(RestCard.followApp(ctx, appRow("s2", "57.5|9||")))
    assertEquals(planned, RestCard.doneTarget(ctx))
    RestCard.setDoneTarget(ctx, null)
    assertFalse(RestCard.followApp(ctx, appRow("s2", "57.5|9||")))
    assertNull(RestCard.doneTarget(ctx))
  }
}
