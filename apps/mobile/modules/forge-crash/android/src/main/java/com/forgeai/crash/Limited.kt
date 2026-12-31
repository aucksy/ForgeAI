package com.forgeai.crash

import java.io.ByteArrayOutputStream
import java.io.InputStream

internal object Limited {
  /** At most [max] bytes of [input]. A read that fails gives what came before it. */
  fun read(input: InputStream, max: Int): ByteArray {
    val out = ByteArrayOutputStream()
    val part = ByteArray(16 * 1024)
    try {
      while (out.size() < max) {
        val n = input.read(part, 0, minOf(part.size, max - out.size()))
        if (n < 0) break
        out.write(part, 0, n)
      }
    } catch (_: java.io.IOException) {
      // quiet: what is there is enough
    }
    return out.toByteArray()
  }
}
