/**
 * onboarding-signup-fixes D7 (F423, review C1): the gym logo pop-up comes after the first finished workout since this
 * phone first saw the gym link (phone or watch), never during sign-up or right after joining. PURE (no React Native,
 * no database): GymIconOffer.tsx reads the two times and asks here.
 */

/** Meta key prefix: `gym_icon_link_seen:<CODE>` = when this phone first saw that gym's link (ms, never overwritten). */
export const LINK_SEEN_PREFIX = 'gym_icon_link_seen:';

/** The meta key for one gym's code. PURE. */
export function linkSeenKey(joinCode: string): string {
  return `${LINK_SEEN_PREFIX}${joinCode}`;
}

/** A saved "first seen" value back as ms, or null when missing or not a number. PURE. */
export function parseLinkSeen(v: string | null | undefined): number | null {
  if (v == null || v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Offer the logo? Only when a workout ended AFTER this phone first saw the gym link. A new link with no workout since
 * (the sign-up and join moment) never offers. PURE.
 */
export function shouldOfferGymIcon(i: { linkSeen: number | null; lastFinished: number | null }): boolean {
  if (i.linkSeen == null || i.lastFinished == null) return false;
  return i.lastFinished > i.linkSeen;
}
