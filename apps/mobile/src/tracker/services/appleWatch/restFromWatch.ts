/**
 * R-1167 (openspec apple-watch-screens, design.md 7, the table "On the phone"): what a rest button of the Apple Watch
 * (−15s, +15s, or the orange line that ends the rest) does to the phone's rest timer. PURE.
 *
 * The watch names the rest by its start and says when it should end, never "15 more", and it repeats the newest button
 * until the phone has heard it. So each id counts one time; only `'wait'` keeps it open.
 */
import type { RestAsk } from './linkTypes';

/** The same rest: both clocks start it at Done, or at the start the other one sent. */
export const SAME_REST_MS = 1000;

export interface TimerNow {
  /** null = no rest runs. */
  endsAt: number | null;
  startedAt: number | null;
  durationSec: number;
}

/** `addSec` may hold a part of a second; the sum in the timer is a whole ms again. */
export type RestStep = { addSec: number } | { skip: true } | 'wait' | 'nothing';

export const isSameRest = (a: number, b: number): boolean => Math.abs(a - b) <= SAME_REST_MS;

export function restFromWatch(ask: RestAsk, timer: TimerNow, usedIds: ReadonlySet<string>, now: number): RestStep {
  if (usedIds.has(ask.id)) return 'nothing';
  const toCome = ask.endsAt > now;
  if (timer.endsAt != null) {
    // The start as `phoneState` tells it to the watch.
    const startedAt = timer.startedAt ?? timer.endsAt - timer.durationSec * 1000;
    if (isSameRest(startedAt, ask.startedAt)) {
      if (!toCome) return { skip: true };
      const addSec = (ask.endsAt - timer.endsAt) / 1000;
      return addSec === 0 ? 'nothing' : { addSec };
    }
    if (startedAt > ask.startedAt) return 'nothing';
  }
  // No rest, or an older one: the rest it names may still start here, until its wanted end.
  return toCome ? 'wait' : 'nothing';
}
