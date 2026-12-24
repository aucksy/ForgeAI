package com.forgeai.rest

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/**
 * R-1161 (openspec watch-and-phone-agree): the counter of the watch link with a real file. A new [WearLink.Counter] is
 * a new process: it knows only what the file holds.
 */
class WearLinkTest {
  @get:Rule
  val folder = TemporaryFolder()

  private var clock = 1_763_200_000_000L
  private val news = mutableListOf<String>()
  private val warnings = mutableListOf<String>()

  private fun file() = File(folder.root, "link.json")

  private fun process() = WearLink.Counter(clock = { clock }, info = { news.add(it) }, warn = { what, _ -> warnings.add(what) })

  private fun WearLink.Counter.next(): WearLink.Stamp = next(saved = { file() }, beside = { File(folder.root, "link.json.tmp") })

  @Test
  fun theNextItemHasTheSameIdAndAHigherNumber() {
    val p = process()
    val a = p.next()
    val b = p.next() // in the same millisecond
    assertTrue(a.id.isNotBlank())
    assertEquals(a.id, b.id)
    assertTrue("${b.seq} > ${a.seq}", b.seq > a.seq)
    // It is saved before the item goes, and nothing is left beside it.
    assertEquals(Pair(b.id, b.seq), WearWire.readLink(file().readText()))
    assertFalse(File(folder.root, "link.json.tmp").exists())
    assertEquals(listOf("watch link: new id"), news)
    assertTrue("$warnings", warnings.isEmpty())
  }

  @Test
  fun aRestartKeepsTheIdAndTheNumberStillRises() {
    val first = process()
    first.next()
    val before = first.next()
    // Android ends the app and starts it again; the phone's clock went back one day meanwhile.
    clock -= 24L * 60L * 60_000L
    val after = process().next()
    assertEquals(before.id, after.id)
    assertTrue("${after.seq} > ${before.seq}", after.seq > before.seq)
    assertEquals("a new id only once", 1, news.size)
  }

  @Test
  fun aBrokenFileGivesANewId() {
    val old = process().next()
    file().writeText("{\"id\":\"" + old.id.take(5))
    val p = process()
    val new = p.next()
    assertTrue(new.id.isNotBlank())
    assertNotEquals(old.id, new.id)
    // From here on it is whole again.
    assertEquals(new.id, p.next().id)
    assertEquals(new.id, process().next().id)
    assertEquals(2, news.size)
  }

  @Test
  fun aFolderThatCannotBeWrittenStopsNothing() {
    val p = process()
    val gone = { File(File(folder.root, "gone"), "link.json") }
    val a = p.next(saved = gone, beside = gone)
    val b = p.next(saved = gone, beside = gone)
    assertEquals(a.id, b.id)
    assertTrue(b.seq > a.seq)
    assertEquals(listOf("watch link not saved", "watch link not saved"), warnings)
  }
}
