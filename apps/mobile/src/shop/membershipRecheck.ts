/**
 * R-966 (F359; owner's test 10 Dec 2026): after the desk added her and sold a plan, the Gym tab kept "Verify with
 * WhatsApp", also after pulling down. The membership card now re-reads (with R-950's relink try) on every pull and when
 * the app comes back from the background while the Gym tab is open. Shared code: Android and iPhone alike.
 */

/** The part of React Native's AppState used here (tests pass a fake). */
export interface AppStateLike {
  currentState: string;
  addEventListener(event: 'change', cb: (state: string) => void): { remove: () => void };
}

/** A come-back re-reads at most once a minute: switching apps must not call the gym's server each time. */
export const FOREGROUND_RECHECK_MS = 60_000;

/**
 * Calls `onBack` when the app comes back to the front from the background (WhatsApp, the home screen). A pulled-down
 * notification shade (inactive -> active) is not a come-back. Returns the stop function. PURE apart from the listener.
 */
export function watchComeBack(app: AppStateLike, onBack: () => void, now: () => number = Date.now): () => void {
  // Away = the app reached the background since it was last in front (iPhone may pass through "inactive" on the way).
  let away = app.currentState === 'background';
  let firedAt = -Infinity;
  const sub = app.addEventListener('change', (next) => {
    if (next === 'background') away = true;
    if (next !== 'active') return;
    const wasAway = away;
    away = false;
    if (!wasAway) return;
    const t = now();
    if (t - firedAt < FOREGROUND_RECHECK_MS) return;
    firedAt = t;
    onBack();
  });
  return () => sub.remove();
}

/** Numbers each read, so an older answer that comes back last is never drawn over a newer one. PURE. */
export function newestOnly(): { next: () => number; isNewest: (n: number) => boolean } {
  let n = 0;
  return {
    next: () => ++n,
    isNewest: (k) => k === n,
  };
}
