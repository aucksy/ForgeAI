package com.forgeai.wear

/**
 * R-1161: is this item from the phone newer than the last one of its kind? See the spec watch-phone-link. Pure
 * (JVM-tested in WatchLinkRuleTest).
 *
 * seq = the phone's counter (0 = a test push, always applied). link = a text the phone app makes once for each install
 * ("" = an older phone app). fresh = just delivered ([ForgeListenerService]); false = a stored item read again
 * ([WatchSync.refresh]). Before, only the counter counted, and it followed the phone's clock: a phone app installed
 * again after its clock went back was ignored until the clock caught up.
 */
object WatchLink {
  fun accept(seq: Long, link: String, lastSeq: Long, lastLink: String, fresh: Boolean): Boolean =
    seq == 0L ||
      (fresh && link.isNotEmpty() && link != lastLink) ||
      (seq > lastSeq && (fresh || link == lastLink || lastLink.isEmpty()))

  /**
   * R-1270: did the phone write this stored state before it was erased? The "forget" names the last number before the erase
   * ([upTo]) and the install whose counter gave it ([upToLink]), so the state's own number says it, whatever comes first and
   * however late the "forget" is sent. A state of another install has another counter, so nothing can be said about it: it
   * stays, always. [link] empty = an older app wrote it; its numbers follow the same clock. PURE.
   */
  fun writtenBefore(seq: Long, link: String, upTo: Long, upToLink: String): Boolean =
    (link == upToLink || link.isEmpty()) && seq <= upTo

  /** R-1270: an item of the erased time that arrives after the "forget" (two paths have no order): it is not read. PURE. */
  fun erased(seq: Long, link: String, clearUpTo: Long, clearUpToLink: String): Boolean =
    link.isNotEmpty() && link == clearUpToLink && seq in 1L..clearUpTo
}
