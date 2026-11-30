/**
 * R-763 (fix queue D-24): the ONE freshness rule for everything the phone keeps from the gym (the plan,
 * the last visit, the workout offer, how busy the gym is). A kept copy is acted on (a reminder set, a card
 * shown) only while it is younger than its age here. Every reader of a kept gym copy imports this file, or
 * sits on the allow-list in test/shop/d24Freshness.test.ts with its reason. Design: docs/designs/R-763.md.
 */

/** How long each kind of kept gym copy can be trusted. */
export const FRESH = {
  /** How busy the gym is: "right now" means the last half hour. */
  busyNow: 30 * 60_000,
  /**
   * The plan, the last visit and the workout offer: a reminder or card that depends on one is used only up
   * to 48 hours after the gym last said it (a desk renewal or a check-in changes it without the app).
   */
  gymFacts: 48 * 3_600_000,
} as const;

/** The background check reads the gym again once the kept copy is this old. */
export const REFRESH_GYM_FACTS_MS = 6 * 3_600_000;
/** After any try (it worked or not) the background waits this long before the next one. */
export const RETRY_GYM_FACTS_MS = 3 * 3_600_000;
/** A read time this far in the future (the clock moved back) is not trusted. */
export const CLOCK_SLACK_MS = 2 * 60_000;

/** The oldest of several read times: something acted on together is as old as its oldest part. Missing = null. PURE. */
export function oldestRead(...ats: readonly (number | null | undefined)[]): number | null {
  let out: number | null = null;
  for (const at of ats) {
    if (at == null || !Number.isFinite(at)) return null;
    out = out == null ? at : Math.min(out, at);
  }
  return out;
}

/** True while a copy read at `readAt` (epoch ms) is still within `maxAgeMs` at `now`. Missing = old. PURE. */
export function isFresh(readAt: number | null | undefined, now: number, maxAgeMs: number): boolean {
  if (readAt == null || !Number.isFinite(readAt)) return false;
  if (readAt - now > CLOCK_SLACK_MS) return false;
  return now - readAt <= maxAgeMs;
}
