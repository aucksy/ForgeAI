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
 * Round 4 (30 Nov 2026, code review: the floors were loose): the outline must also be THERE and in the right place.
 * Its ink is at least 0.6 x the letters' edge length (a broken or half-drawn outline fails), at least 90 % of its ink
 * lies within 4 px of a letter's edge, and at least 90 % of the edge has ink within 4 px (4: the outline sits 1.5 px
 * outside the letter, anti-aliasing adds about 1 px, and the "solid" test sits about 1 px inside the true edge).
 * Each word has its own "found the letters" floor at about 70 % of its measured count. The pictures go to the
 * build folder, never the shared temp folder.
 */
@RunWith(AndroidJUnit4::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w228dp-h228dp-round-watch-xhdpi")
class OutlineTextRenderTest {
  private val out = File("build/outline-check").apply { mkdirs() }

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

  /** Each pixel set where any pixel within [r] (a square) is set. */
  private fun grow(on: BooleanArray, r: Int): BooleanArray {
    val across = BooleanArray(on.size)
    for (y in 0 until h) for (x in 0 until w) {
      var hit = false
      for (dx in -r..r) { val xx = x + dx; if (xx in 0 until w && on[y * w + xx]) { hit = true; break } }
      across[y * w + x] = hit
    }
    val outp = BooleanArray(on.size)
    for (y in 0 until h) for (x in 0 until w) {
      var hit = false
      for (dy in -r..r) { val yy = y + dy; if (yy in 0 until h && across[yy * w + x]) { hit = true; break } }
      outp[y * w + x] = hit
    }
    return outp
  }

  /**
   * [insideFloor]: about 70 % of the px found well inside this word's letters (run 46317603618: "Rest is over" 152;
   * the numbers' thick strokes give far more), so a check that stops finding the letters fails.
   */
  private fun check(name: String, text: String, size: Float, insideFloor: Int) {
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
    // The letters' edge: solid px with a not-solid neighbour.
    val edge = BooleanArray(solid.size)
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      edge[i] = solid[i] && (!solid[i - 1] || !solid[i + 1] || !solid[i - w] || !solid[i + w])
    }
    val edges = edge.count { it }
    val lit = BooleanArray(outlined.size) { lum(outlined[it]) > 60 }
    val ink = lit.count { it }
    val nearEdge = grow(edge, 4)
    val nearInk = grow(lit, 4)
    val inkOnEdge = lit.indices.count { lit[it] && nearEdge[it] }
    val edgeInked = edge.indices.count { edge[it] && nearInk[it] }
    println("$name: inside $inside (floor $insideFloor), edge $edges, ink $ink, ink near the edge $inkOnEdge, edge with ink $edgeInked")
    assertTrue("$name: only $inside px well inside the letters, floor $insideFloor (the check found no letters)", inside >= insideFloor)
    assertTrue("$name: the outline is thin or missing ($ink lit px for $edges edge px; need 0.6 x)", ink >= 0.6f * edges)
    assertTrue("$name: $litInside px lit well inside the outlined letters (lines through the letters)", litInside <= 2)
    assertTrue("$name: only $inkOnEdge of $ink outline px sit on the letters' edge (need 90 %)", inkOnEdge >= 0.9f * ink)
    assertTrue("$name: only $edgeInked of $edges edge px have outline next to them (need 90 %)", edgeInked >= 0.9f * edges)
  }

  @Test fun restTimeHasNoLinesInside() = check("rest-time", "1:23", RestTimerSizes.COUNTDOWN, insideFloor = 1000)

  @Test fun setNumberHasNoLinesInside() = check("set-number", "Set 2", 96f, insideFloor = 1300)

  @Test fun restIsOverHasNoLinesInside() = check("rest-is-over", "Rest is over", 54f, insideFloor = 105)
}
