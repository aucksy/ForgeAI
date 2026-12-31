package com.forgeai.phone

import android.content.Context
import android.os.SystemClock
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

/**
 * R-1277, R-1303: the widget "Gym right now" as a home screen shows it: its own layout, filled from what the app wrote,
 * and tapped. Before, the words and the two taps were only searched for in the source text. Made-up gym.
 */
@RunWith(RobolectricTestRunner::class)
class GymWidgetTest {
  private val ctx: Context = ApplicationProvider.getApplicationContext()
  private val minute = 60_000L

  @Before fun a_real_clock() {
    if (System.currentTimeMillis() < 1_000_000_000_000L) SystemClock.setCurrentTimeMillis(1_800_000_000_000L)
  }

  /** What the app writes for its widgets. `gym` null: the phone is in no gym. */
  private fun wrote(gym: JSONObject?) {
    val all = JSONObject().put("gym", gym ?: JSONObject.NULL)
    ctx.getSharedPreferences("forgeai_widgets", Context.MODE_PRIVATE).edit().putString("data", all.toString()).commit()
  }

  private fun reading(minutesOld: Long) =
    JSONObject().put("name", "Iron Den").put("word", "Quiet").put("line", "About 4 people").put("at", System.currentTimeMillis() - minutesOld * minute)

  private fun drawn(): View = Widgets.gym(ctx).apply(ctx, FrameLayout(ctx))

  private fun View.says(id: Int): String = findViewById<TextView>(id).text.toString()

  /** What a tap opens. */
  private fun View.opens(id: Int): String? {
    val app = shadowOf(ctx as android.app.Application)
    app.clearNextStartedActivities()
    // The root view is the widget itself: findViewById finds it too.
    assertTrue("nothing hears this tap", findViewById<View>(id).performClick())
    return app.nextStartedActivity?.dataString
  }

  @Test fun a_fresh_reading_says_how_busy_it_is_and_both_taps_open_the_camera() {
    wrote(reading(29))
    val v = drawn()
    assertEquals("Iron Den", v.says(R.id.forge_gym_name))
    assertEquals("Quiet", v.says(R.id.forge_gym_word))
    assertEquals("About 4 people", v.says(R.id.forge_gym_line))
    assertTrue(v.says(R.id.forge_gym_time).startsWith("as of "))
    assertEquals("Check in", v.says(R.id.forge_gym_action))
    assertEquals("forgeai://scan", v.opens(R.id.forge_gym_root))
    assertEquals("forgeai://scan", v.opens(R.id.forge_gym_action))
  }

  @Test fun an_old_reading_names_the_gym_tab_and_opens_it_and_check_in_still_opens_the_camera() {
    wrote(reading(31))
    val v = drawn()
    assertEquals("Not known now", v.says(R.id.forge_gym_word))
    assertEquals("The Gym tab in MettleUp shows how busy it is now", v.says(R.id.forge_gym_line))
    assertTrue(v.says(R.id.forge_gym_time).startsWith("Last checked "))
    assertTrue(v.findViewById<View>(R.id.forge_gym_root).contentDescription.endsWith("Tap to open the Gym tab"))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_root))
    assertEquals("Check in", v.says(R.id.forge_gym_action))
    assertEquals("forgeai://scan", v.opens(R.id.forge_gym_action))
  }

  @Test fun no_reading_yet_says_so_and_opens_the_gym_tab_and_check_in_opens_the_camera() {
    wrote(JSONObject().put("name", "Iron Den").put("word", "").put("line", "").put("at", 0L))
    val v = drawn()
    assertEquals("Not known yet", v.says(R.id.forge_gym_word))
    assertEquals("It shows here as soon as we know", v.says(R.id.forge_gym_line))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_root))
    assertEquals("Check in", v.says(R.id.forge_gym_action))
    assertEquals("forgeai://scan", v.opens(R.id.forge_gym_action))
  }

  /** A launcher keeps the view and only fills it again: the old tap of "Check in" must not stay under "Join your gym". */
  @Test fun the_member_left_the_gym_no_old_tap_stays() {
    wrote(reading(1))
    val v = drawn()
    assertEquals("forgeai://scan", v.opens(R.id.forge_gym_action))
    wrote(null)
    Widgets.gym(ctx).reapply(ctx, v)
    assertEquals("No gym yet", v.says(R.id.forge_gym_word))
    assertEquals("Join your gym", v.says(R.id.forge_gym_action))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_action))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_root))
  }

  @Test fun the_app_was_never_opened_both_taps_open_the_app() {
    assertNull(ctx.getSharedPreferences("forgeai_widgets", Context.MODE_PRIVATE).getString("data", null))
    val v = drawn()
    assertEquals("Open MettleUp", v.says(R.id.forge_gym_word))
    assertEquals("Open", v.says(R.id.forge_gym_action))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_root))
    assertEquals("forgeai://shop", v.opens(R.id.forge_gym_action))
  }
}
