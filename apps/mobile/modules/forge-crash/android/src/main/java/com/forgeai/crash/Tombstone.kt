package com.forgeai.crash

import java.io.InputStream

/**
 * R-1139 (design D4): Android's file about a deep (native) crash, AOSP debuggerd/proto/tombstone.proto. The file
 * also holds the abort message, memory, log lines and open files, so only named fields are read: the signal's name
 * and the code places of the thread that crashed. All other fields are skipped unread. PURE.
 */
internal object Tombstone {
  const val MAX_BYTES = 2 * 1024 * 1024

  class Crash(val signal: String, val places: List<Places.Place>)

  // Tombstone
  private const val TID = 6 // 5 is the process number
  private const val SIGNAL = 10
  private const val THREADS = 16
  // Signal
  private const val SIGNAL_NAME = 2
  // One entry of the map "threads"
  private const val KEY = 1
  private const val VALUE = 2
  // Thread
  private const val BACKTRACE = 4
  // BacktraceFrame
  private const val REL_PC = 1
  private const val FUNCTION_NAME = 4
  private const val FUNCTION_OFFSET = 5
  private const val FILE_NAME = 6

  /** Reads at most 2 MB; a broken or cut file gives what was readable before the break. */
  fun read(input: InputStream): Crash {
    val b = Limited.read(input, MAX_BYTES)
    var tid = -1L
    var signal = ""
    fields(b, 0, b.size) { f ->
      when (f.number) {
        TID -> tid = f.value
        SIGNAL -> if (f.isBytes) fields(b, f.from, f.to) { s -> if (s.number == SIGNAL_NAME) signal = s.text(b) }
      }
    }
    val places = mutableListOf<Places.Place>()
    fields(b, 0, b.size) { f ->
      if (f.number == THREADS && f.isBytes) {
        var key = 0L // protobuf leaves out a 0
        var from = 0
        var to = 0
        fields(b, f.from, f.to) { e ->
          if (e.number == KEY) key = e.value
          if (e.number == VALUE && e.isBytes) {
            from = e.from
            to = e.to
          }
        }
        if (key == tid && places.isEmpty()) {
          fields(b, from, to) { t -> if (t.number == BACKTRACE && t.isBytes) places += place(b, t) }
        }
      }
    }
    // A signal name is letters and digits ("SIGSEGV"); anything else is not one.
    return Crash(if (Regex("[A-Z0-9]{1,20}").matches(signal)) signal else "", places)
  }

  private fun place(b: ByteArray, frame: Field): Places.Place {
    var relPc = 0L
    var offset = 0L
    var function = ""
    var file = ""
    fields(b, frame.from, frame.to) { f ->
      when (f.number) {
        REL_PC -> relPc = f.value
        FUNCTION_NAME -> function = f.text(b)
        FUNCTION_OFFSET -> offset = f.value
        FILE_NAME -> file = f.text(b)
      }
    }
    return Places.library(file, relPc, function, offset)
  }

  /** One field: a number in [value], or bytes from [from] up to [to]. */
  private class Field(val number: Int, val value: Long, val from: Int, val to: Int, val isBytes: Boolean) {
    fun text(b: ByteArray): String = if (isBytes) String(b, from, to - from, Charsets.UTF_8) else ""
  }

  /** Walks the fields between [from] and [to]. Stops without an error at the first broken or cut one. */
  private fun fields(b: ByteArray, from: Int, to: Int, each: (Field) -> Unit) {
    var at = from
    var broken = false
    fun varint(): Long {
      var out = 0L
      var shift = 0
      while (shift < 64) {
        if (at >= to) break
        val x = b[at++].toInt()
        out = out or ((x and 0x7f).toLong() shl shift)
        if ((x and 0x80) == 0) return out
        shift += 7
      }
      broken = true
      return 0
    }
    while (at < to) {
      val tag = varint()
      if (broken) return
      val number = (tag ushr 3).toInt()
      when ((tag and 7).toInt()) {
        0 -> {
          val v = varint()
          if (broken) return
          each(Field(number, v, 0, 0, false))
        }
        1 -> at += 8
        2 -> {
          val size = varint()
          if (broken || size < 0 || size > to - at) return
          val start = at
          at += size.toInt()
          each(Field(number, 0, start, at, true))
        }
        5 -> at += 4
        else -> return
      }
    }
  }
}
