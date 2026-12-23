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
}
