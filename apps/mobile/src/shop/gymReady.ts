/**
 * onboarding-signup-fixes D9 (F433, review A4): the Gym part of the Gym tab shows one "Loading your gym…" row until
 * its parts have their first answer, then all at once, so no card replaces another while the member looks.
 * The pure rule here; the gate and the hook are in gymSectionReady.tsx. Shared code: Android and iPhone alike.
 */

/** Every part of the Gym part that reports its first answer (shown, hidden or failed all count). */
export const GYM_READY_KEYS = ['membership', 'challenge', 'busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in'] as const;
export type GymReadyKey = (typeof GYM_READY_KEYS)[number];

/** The longest wait: 4 seconds after the gate first drew, whatever has not answered shows in its own place later. */
export const GYM_READY_CAP_MS = 4000;

/** The loading row's words (design "Words": src/shop/ShopScreen.tsx, Gym section loading). */
export const GYM_READY_WORDS = { loading: 'Loading your gym…' } as const;

/** Ready = every part reported, or 4,000 ms since the gate drew. PURE. */
export function gymReady(reported: ReadonlySet<string>, drawnAt: number, now: number): boolean {
  if (GYM_READY_KEYS.every((k) => reported.has(k))) return true;
  return now - drawnAt >= GYM_READY_CAP_MS;
}
