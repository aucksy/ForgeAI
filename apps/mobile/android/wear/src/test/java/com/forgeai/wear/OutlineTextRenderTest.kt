package com.forgeai.wear

import android.graphics.BitmapFactory
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/**
 * 30 Nov 2026 G5 feel review round 3 (both reviewers, MUST FIX): the dim screens' big outlined numbers ("1:23",
 * "Set 2", "Rest is over") showed lines running through the letters, so "Set 2" read as crossed out. The font's
 * letters are built from pieces that overlap, and a plain outline draws every piece's edge, also the ones inside
 * the letter. The outline must be the letter's outer edge only: nothing lit well inside a letter.
 *
 * Each word is drawn twice at the same place: filled (to find the inside of the letters) and outlined (as the dim
 * screen draws it). Pixels at least 3 px inside a filled letter must be dark in the outlined one.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w228dp-h228dp-round-watch-xhdpi")
class OutlineTextRenderTest {
  private val out = File(System.getProperty("java.io.tmpdir"), "outline-check").apply { mkdirs() }

  private fun render(name: String, text: String, size: Float, outlined: Boolean): IntArray {
    val file = File(out, "$name-${if (outlined) "outlined" else "filled"}.png")
    captureRoboImage(file.absolutePath) {
      val px = Px(RingMath.scale(LocalConfiguration.current.screenWidthDp.toFloat()), LocalDensity.current)
      Box(Modifier.fillMaxSize().background(Color.Black), contentAlignment = Alignment.Center) {
        Line(text, px, size, FontWeight.ExtraBold, Color.White, outlined = outlined)
      }
    }
    val img = BitmapFactory.decodeFile(file.absolutePath)
    val px = IntArray(img.width * img.height)
    img.getPixels(px, 0, img.width, 0, 0, img.width, img.height)
    w = img.width
    h = img.height
    return px
  }

  private var w = 0
  private var h = 0

  private fun lum(p: Int) = maxOf((p shr 16) and 0xFF, (p shr 8) and 0xFF, p and 0xFF)

  // "Rest is over" has thinner letters than the numbers: 152 px well inside them in run 46316662837, so the "found
  // letters" floor is 100.
  private fun check(name: String, text: String, size: Float) {
    val filled = render(name, text, size, outlined = false)
    val outlined = render(name, text, size, outlined = true)
    val solid = BooleanArray(filled.size) { lum(filled[it]) > 200 }
    var inside = 0
    var litInside = 0
    val m = 3
    for (y in m until h - m) for (x in m until w - m) {
      var deep = true
      loop@ for (dy in -m..m) for (dx in -m..m) if (!solid[(y + dy) * w + x + dx]) { deep = false; break@loop }
      if (!deep) continue
      inside++
      if (lum(outlined[y * w + x]) > 60) litInside++
    }
    val ink = outlined.count { lum(it) > 60 }
    assertTrue("$name: only $inside px well inside the letters (the check found no letters)", inside > 100)
    assertTrue("$name: the outline is missing ($ink lit px)", ink > 200)
    assertTrue("$name: $litInside px lit well inside the outlined letters (lines through the letters)", litInside <= 2)
  }

  @Test fun restTimeHasNoLinesInside() = check("rest-time", "1:23", RestTimerSizes.COUNTDOWN)

  @Test fun setNumberHasNoLinesInside() = check("set-number", "Set 2", 96f)

  @Test fun restIsOverHasNoLinesInside() = check("rest-is-over", "Rest is over", 54f)
}
