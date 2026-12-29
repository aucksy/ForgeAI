package com.forgeai.crash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream

/** R-1139: Android's deep-crash file, its bytes made here by hand (AOSP tombstone.proto). Pure JVM. */
class TombstoneTest {
  private class Msg {
    val out = ByteArrayOutputStream()

    private fun varint(v: Long) {
      var x = v
      while (x and 0x7fL.inv() != 0L) {
        out.write(((x and 0x7f) or 0x80).toInt())
        x = x ushr 7
      }
      out.write(x.toInt())
    }

    fun num(field: Int, v: Long) = apply {
      varint((field shl 3).toLong())
      varint(v)
    }

    fun bytes(field: Int, b: ByteArray) = apply {
      varint(((field shl 3) or 2).toLong())
      varint(b.size.toLong())
      out.write(b, 0, b.size)
    }

    fun text(field: Int, s: String) = bytes(field, s.toByteArray())
    fun msg(field: Int, m: Msg) = bytes(field, m.done())
    fun done(): ByteArray = out.toByteArray()
  }

  private val ours = "/data/app/~~a==/com.mettleup.app-b==/base.apk!libhermesvm.so"

  private fun frame(file: String, relPc: Long, function: String = "", offset: Long = 0) = Msg()
    .num(1, relPc).num(2, 0x7fff_0000_0000L).num(3, 99)
    .apply { if (function.isNotEmpty()) text(4, function).num(5, offset) }
    .text(6, file).text(8, "secret-build-id")

  private fun thread(id: Long, vararg frames: Msg): Msg {
    val t = Msg().num(1, id).text(2, "secret-thread-name").msg(3, Msg().text(1, "x0").num(2, 7))
    for (f in frames) t.msg(4, f)
    return Msg().num(1, id).msg(2, t)
  }

  /** Process 4000, crashed thread 4021. */
  private fun head() = Msg().num(1, 1).text(2, "secret-phone-model").num(5, 4000).num(6, 4021)
    .msg(10, Msg().num(1, 11).text(2, "SIGSEGV").num(3, 1))
    .text(14, "secret-abort-text")

  private fun full() = head()
    .msg(16, thread(4000, frame("/system/lib64/libutils.so", 1)))
    .msg(16, thread(4021, frame("/apex/com.android.runtime/lib64/bionic/libc.so", 0x10, "abort", 164), frame(ours, 0x5a2d), frame(ours, 0x99, "hermes::run", 12)))
    .text(18, "secret-log-line")

  private fun read(b: ByteArray) = Tombstone.read(b.inputStream())
  private fun lines(c: Tombstone.Crash) = Places.pick(c.places)

  @Test fun the_signal_and_the_places_of_the_thread_that_crashed() {
    val c = read(full().done())
    assertEquals("SIGSEGV", c.signal)
    assertEquals(listOf("libhermesvm.so +fkcn", "libhermesvm.so hermes::run+12", "libc.so abort+164"), lines(c))
  }

  @Test fun nothing_else_of_the_file_comes_out() {
    val c = read(full().done())
    assertFalse((c.signal + lines(c)).contains("secret"))
    assertFalse(lines(c).any { it.contains("/data/app") || it.contains("libutils") })
  }

  @Test fun a_signal_name_that_is_a_sentence_is_dropped() {
    assertEquals("", read(Msg().num(6, 1).msg(10, Msg().text(2, "Rahul was here")).done()).signal)
  }

  @Test fun cut_bytes_never_throw_and_keep_what_came_before() {
    val all = full().done()
    for (n in all.indices) read(all.copyOf(n))
    assertEquals("SIGSEGV", read(all.copyOf(head().done().size + 3)).signal)
    assertTrue(read(ByteArray(500) { 0xff.toByte() }).places.isEmpty())
  }

  @Test fun a_file_of_3_MB_is_read_up_to_2_MB() {
    // The thread stands before the big part, so it is found; one behind it is not.
    val big = ByteArray(3 * 1024 * 1024)
    val before = read(full().bytes(17, big).done())
    assertEquals(3, before.places.size)
    val behind = read(head().bytes(15, big).msg(16, thread(4021, frame(ours, 1))).done())
    assertEquals("SIGSEGV", behind.signal)
    assertTrue(behind.places.isEmpty())
  }

  @Test fun an_offset_is_written_in_letters() {
    assertEquals("fkcn", Places.letters(0x5a2d))
    assertEquals("a", Places.letters(0))
  }
}
