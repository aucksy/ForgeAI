package com.forgeai.wear

/**
 * R-723 (F301, owner 30 Nov 2026): the watch's one-time "New on your watch" card after the watch app updates.
 * Tests first (change-360 G3): stubs so WatchNewsTest compiles; the build fills them in.
 */
object WatchNews {
  const val MAX_LINES = 2
  const val MAX_CHARS = 90
  const val SEEN_AFTER_MS = 3_000L

  enum class Decision { NONE, MARK_SEEN, SHOW }

  fun lines(raw: List<String>): List<String> = emptyList()

  fun decide(current: String, seen: String?, updated: Boolean, newsVersion: String, lines: List<String>): Decision =
    Decision.NONE
}
