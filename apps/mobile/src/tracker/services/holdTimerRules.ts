/**
 * LW-18: the plank timer is never lost to a brushed screen. PURE.
 *
 * Once the clock has started (running or paused), a touch on the dimmed area does nothing,
 * and Back or × asks first ("Keep 0:42 / Discard / Keep going"). Before Start, all three
 * simply close, as any sheet does.
 */
export type HoldCloseSource = 'backdrop' | 'back' | 'close';

export function holdCloseIntent(source: HoldCloseSource, started: boolean): 'close' | 'ignore' | 'ask' {
  if (!started) return 'close';
  return source === 'backdrop' ? 'ignore' : 'ask';
}

/**
 * R-775 (D-66): the real end of a countdown = first start + goal + the time it sat paused. The
 * system alert is set for this moment, and the set and its rest are dated from it, so coming back
 * to the app 40 s later never moves them. PURE.
 * Careful (G5 review): `pausedMs` here is the time spent PAUSED. The sheet's own `pausedMs` state is the
 * time already COUNTED before the last Resume, so the sheet calls this as (startedAt - counted, 0, goal).
 */
export function holdEndedAt(startedAt: number, pausedMs: number, goalSec: number): number {
  return startedAt + goalSec * 1000 + pausedMs;
}

/**
 * R-775: the sheet's own bell rings only when the app is fully in front AND within 2 s of the real
 * end. Otherwise the system alert already rang, and the set saves silently on return. PURE.
 */
export function holdEndSound(appState: string, now: number, endedAt: number): boolean {
  return appState === 'active' && now - endedAt < 2000;
}
