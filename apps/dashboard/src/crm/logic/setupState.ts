/**
 * R-1000 (A-63, 12 Dec 2026): the owner's "Set up your gym" choices, kept with the gym on its server (supabase 0155) so
 * a second browser or a new laptop shows the same ticks. This browser keeps a copy (it works offline and in the demo).
 * PURE. The merge follows the server's rules exactly (owner_save_setup_state):
 *  - hand ticks only add (brand, staff, timings, poster: the steps the app cannot see by itself; location: skipped, 0235);
 *  - "link shared" only turns on;
 *  - "move this list down" (hidden) and "Not now" for the web page each keep the newer change, by their own time;
 *    a field this browser never changed has time 0 and never beats a set one (a fresh phone undoes nothing).
 */
import type { StepKey } from './getStarted';

export const HAND_TICKS: readonly StepKey[] = ['brand', 'location', 'staff', 'timings', 'poster'];

export interface SetupState {
  ticked: StepKey[];
  linkShared: boolean;
  hidden: boolean;
  /** When this field was last changed by hand (ms); 0 = never. */
  hiddenAt: number;
  pageNotNow: boolean;
  pageNotNowAt: number;
}

export const EMPTY_SETUP: SetupState = { ticked: [], linkShared: false, hidden: false, hiddenAt: 0, pageNotNow: false, pageNotNowAt: 0 };

const time = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

function ticks(v: unknown): StepKey[] {
  if (!Array.isArray(v)) return [];
  return HAND_TICKS.filter((k) => v.includes(k)).slice().sort();
}

/** Any stored or received copy, cleaned; null when it is not an object at all. */
export function setupFromServer(raw: unknown): SetupState | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    ticked: ticks(r.ticked),
    linkShared: r.linkShared === true,
    hidden: r.hidden === true,
    hiddenAt: time(r.hiddenAt),
    pageNotNow: r.pageNotNow === true,
    pageNotNowAt: time(r.pageNotNowAt),
  };
}

/** The two copies put together; the same answer whichever goes first. */
export function mergeSetup(a: SetupState, b: SetupState): SetupState {
  const newer = (x: { v: boolean; at: number }, y: { v: boolean; at: number }) =>
    y.at > x.at ? y : x.at > y.at ? x : { v: x.v || y.v, at: x.at };
  const h = newer({ v: a.hidden, at: a.hiddenAt }, { v: b.hidden, at: b.hiddenAt });
  const p = newer({ v: a.pageNotNow, at: a.pageNotNowAt }, { v: b.pageNotNow, at: b.pageNotNowAt });
  return {
    ticked: ticks([...a.ticked, ...b.ticked]),
    linkShared: a.linkShared || b.linkShared,
    hidden: h.v,
    hiddenAt: h.at,
    pageNotNow: p.v,
    pageNotNowAt: p.at,
  };
}

export function sameSetup(a: SetupState, b: SetupState): boolean {
  return (
    a.ticked.join(',') === b.ticked.join(',') &&
    a.linkShared === b.linkShared &&
    a.hidden === b.hidden &&
    a.hiddenAt === b.hiddenAt &&
    a.pageNotNow === b.pageNotNow &&
    a.pageNotNowAt === b.pageNotNowAt
  );
}

/** A change made on this browser: the field that changed gets `now` as its time; ticks and the link need none. */
export function stampChanges(before: SetupState, after: SetupState, now: number): SetupState {
  return {
    ...after,
    hiddenAt: after.hidden !== before.hidden ? now : after.hiddenAt,
    pageNotNowAt: after.pageNotNow !== before.pageNotNow ? now : after.pageNotNowAt,
  };
}
