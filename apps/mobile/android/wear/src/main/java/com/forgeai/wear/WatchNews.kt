package com.forgeai.wear

/**
 * R-723 (F301, owner 30 Nov 2026): the watch's one-time "New on your watch" card after the watch app updates.
 *
 * The lines come from the phone's What's new log (apps/mobile/src/lib/whatsNew.ts): the release build writes this
 * version's watch lines into res/values/watch_news.xml (scripts/ci/watch_news.py) together with the build's own
 * version name. The repo keeps that file empty, so a build without that step shows no card.
 *
 * Rules (decide): never on a first install (the member has never seen the old watch app), never twice for one
 * version, never with lines written for another version, never with no lines. Never during a workout: the screen
 * selector (WatchLayout.select) shows it only with no workout open. PURE: MainActivity reads the stored version,
 * the install times and the resource file, and stores the version once the card is seen.
 */
object WatchNews {
  /** The card shows at most this many lines, so it fits a glance on the smallest round watch. */
  const val MAX_LINES = 2

  /** A line as the watch shows it is at most this long (scripts/ci/release_notes_check.py enforces it). */
  const val MAX_CHARS = 90

  /** The card counts as seen after it has been on screen (not dimmed) this long, or on a tap. */
  const val SEEN_AFTER_MS = 3_000L

  /** The SharedPreferences key holding the last version whose card was seen (or skipped). */
  const val PREF_SEEN = "watch_news_seen"

  enum class Decision {
    /** Nothing to do: this version's card was seen or skipped already. */
    NONE,

    /** No card for this version (first install, no lines, lines for another build): just remember it. */
    MARK_SEEN,

    /** Show the card until it is seen. */
    SHOW,
  }

  /**
   * The resource file's lines, cleaned: whitespace collapsed, blanks dropped, at most [MAX_LINES]. A backslash left
   * before a % (watch_news.py writes % as \%) is dropped, so the card never shows one (WatchNewsResourceTest). PURE.
   */
  fun lines(raw: List<String>): List<String> =
    raw.map { it.replace("\\%", "%").trim().replace(Regex("\\s+"), " ") }.filter { it.isNotEmpty() }.take(MAX_LINES)

  /**
   * [current] is the watch app's versionName, [seen] the stored version (null before the first run with this
   * feature), [updated] true when the app was updated rather than freshly installed, [newsVersion] the version
   * the lines file was written for. PURE.
   */
  fun decide(current: String, seen: String?, updated: Boolean, newsVersion: String, lines: List<String>): Decision =
    when {
      current.isBlank() || seen == current -> Decision.NONE
      !updated -> Decision.MARK_SEEN
      newsVersion != current || lines.isEmpty() -> Decision.MARK_SEEN
      else -> Decision.SHOW
    }
}
