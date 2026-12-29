package com.forgeai.crash

import java.io.InputStream

/**
 * R-1139 (design D4): where the app was frozen. Android's text lists every thread; only the code places of the main
 * thread are read, never the names of the others. PURE.
 */
internal object AnrTrace {
  const val MAX_BYTES = 512 * 1024
  private val AT = Regex("""^at ([^\s(]+)\.([^\s(.]+)\((?:[^)]*:(\d+)|[^)]*)\)""")

  fun read(input: InputStream): List<Places.Place> =
    String(Limited.read(input, MAX_BYTES), Charsets.UTF_8)
      .lineSequence()
      .dropWhile { !it.startsWith("\"main\"") }
      .takeWhile { it.isNotBlank() }
      .mapNotNull { AT.find(it.trim()) }
      .map { Places.java(it.groupValues[1], it.groupValues[2], it.groupValues[3].toIntOrNull() ?: 0) }
      .toList()
}
