package com.forgeai.crash

/** R-1139 (design D5): the code places of a crash, as lines. PURE. */
internal object Places {
  const val MAX = 12
  private const val OWN_FIRST = 4
  private val OWN = listOf("com.forgeai.", "com.facebook.react.", "expo.modules.", "com.swmansion.")

  class Place(val text: String, val own: Boolean)

  /** At most 12 lines: up to 4 of our own app first, then the other lines, both in their order. */
  fun pick(all: List<Place>): List<String> {
    val first = all.withIndex().filter { it.value.own }.take(OWN_FIRST).map { it.index }.toSet()
    return (all.filterIndexed { i, _ -> i in first } + all.filterIndexed { i, _ -> i !in first }).take(MAX).map { it.text }
  }

  fun java(className: String, method: String, line: Int): Place {
    val at = if (line > 0) ":$line" else ""
    return Place("$className.$method$at".take(200), OWN.any { className.startsWith(it) })
  }

  /** A line of a library. [path] is where Android loaded it from; only its last name is kept. */
  fun library(path: String, relPc: Long, function: String, functionOffset: Long): Place {
    val name = path.substringAfterLast('/').substringAfterLast('!').ifEmpty { "unknown" }
    val at = if (function.isNotEmpty()) "${function.take(150)}+$functionOffset" else "+${letters(relPc)}"
    return Place("$name $at", path.contains("/data/app/") || path.contains("base.apk!"))
  }

  /** Hexadecimal with 0..f written as a..p: the server blanks digits when it names a kind of crash. */
  fun letters(offset: Long): String =
    java.lang.Long.toHexString(offset).map { 'a' + Character.digit(it, 16) }.joinToString("")
}
