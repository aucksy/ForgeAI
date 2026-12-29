/**
 * R-1405 (design D13): the app is still asking our server about Plus for life at its start. "Your free month has ended"
 * (PlanNotice) waits for that, at most 8 seconds, so it never comes just before "Free for life.".
 */
import { create } from 'zustand';

export const LIFE_BUSY_MAX_MS = 8_000;

/** `busySince` = the launch, until the ask at the start is over (an answer, no answer, or nobody signed in); then null. */
export const useLifeBusy = create<{ busySince: number | null }>(() => ({ busySince: Date.now() }));

export function lifeAskSettled(): void {
  if (useLifeBusy.getState().busySince !== null) useLifeBusy.setState({ busySince: null });
}

/** How long a pop-up still waits (ms); 0 = it may show. A clock that was set back does not make it wait longer. PURE. */
export function lifeBusyLeft(busySince: number | null, now: number): number {
  if (busySince === null) return 0;
  return Math.max(0, LIFE_BUSY_MAX_MS - Math.max(0, now - busySince));
}
