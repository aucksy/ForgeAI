/**
 * F221, check-in by location: the owner's three calls to the gym server (openspec checkin-by-location, D2). Thin wrappers;
 * the rules and words are in logic/checkinSpot.ts.
 *
 * Until the server has them, the first read answers PGRST202 ("no such function"): the panel remembers that for the life
 * of the page and the card stays hidden, with one quiet note in the console (the same as plan requests). Any other
 * failure (no internet) is not remembered; the card says so only on a device that had a good answer before.
 * The position is never written to the console.
 */

import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { checkinSpotFrom, spotRefusal, type CheckinSpotAnswer } from '../logic/checkinSpot';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from './api';
import { errorText } from './logic';

export type CheckinSpotServer = 'unknown' | 'yes' | 'no';

let server: CheckinSpotServer = 'unknown';

/** This device had a good answer from the gym's server before, so a failed read can say "We could not load this". */
export const SPOT_SEEN_KEY = 'mettleup.checkinSpot.seen.v1';

export function spotSeenBefore(): boolean {
  try {
    return localStorage.getItem(SPOT_SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen(seen: boolean): void {
  if (isDemoLocked()) return; // the demo's pretend server says nothing about the real one
  try {
    if (seen) localStorage.setItem(SPOT_SEEN_KEY, '1');
    else localStorage.removeItem(SPOT_SEEN_KEY);
  } catch (e) {
    // No storage: the card then stays hidden after a failed first read.
    console.info('[check-in spot] this browser keeps no note', e instanceof Error ? e.name : 'unknown');
  }
}

export function checkinSpotServer(): CheckinSpotServer {
  return isDemoLocked() && !demoServer() ? 'no' : server;
}

/**
 * R-1424: everyone who shows the spot hears each answer, with the key that asked: the step in "Set up your gym" ticks when
 * the card saves. A read that started before a change of the same gym says nothing: it may be older than the change.
 */
type SpotListener = (key: string, answer: CheckinSpotAnswer | 'missing') => void;
const listeners = new Set<SpotListener>();
const changes = new Map<string, number>();

export function onSpotAnswer(fn: SpotListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function tell(key: string, answer: CheckinSpotAnswer | 'missing'): void {
  for (const fn of listeners) fn(key, answer);
}

/** One change (save, on, off). The refusal BRANCHES is an answer too: this gym has more than one branch now. */
async function change(key: string, run: () => Promise<unknown>): Promise<CheckinSpotAnswer> {
  const count = () => changes.set(key, (changes.get(key) ?? 0) + 1);
  count();
  try {
    const answer = checkinSpotFrom(await run());
    count();
    tell(key, answer);
    return answer;
  } catch (e) {
    count();
    if (spotRefusal(errorText(e)) === 'BRANCHES') tell(key, { spot: null, branches: true });
    throw e;
  }
}

/** The gym's spot, or 'missing' while the server does not have the calls (then remembered). */
export async function getCheckinSpot(key: string): Promise<CheckinSpotAnswer | 'missing'> {
  if (checkinSpotServer() === 'no') {
    tell(key, 'missing');
    return 'missing';
  }
  const before = changes.get(key);
  try {
    const answer = checkinSpotFrom(await call<unknown>('owner_checkin_spot', { p_key: key }));
    server = 'yes';
    markSeen(true);
    if (changes.get(key) === before) tell(key, answer);
    return answer;
  } catch (e) {
    if (isNoSuchFunction(e)) {
      if (server !== 'no') console.info('[check-in spot] this gym server has no check-in by location yet; the card stays hidden');
      server = 'no';
      markSeen(false);
      tell(key, 'missing');
      return 'missing';
    }
    throw e;
  }
}

export interface NewSpot {
  lat: number;
  lng: number;
  how: 'here' | 'paste';
  /** Whole metres for 'here'; null for 'paste'. */
  accuracyM: number | null;
}

/** Save the spot and switch it on. The server refuses with BRANCHES, BAD_SPOT or NOT_EXACT. */
export async function saveCheckinSpot(key: string, s: NewSpot): Promise<CheckinSpotAnswer> {
  return change(key, () => call<unknown>('owner_save_checkin_spot', { p_key: key, p_lat: s.lat, p_lng: s.lng, p_accuracy_m: s.accuracyM, p_how: s.how }));
}

/** Turn it off (the spot stays saved) or on again. */
export async function setCheckinSpotOn(key: string, on: boolean): Promise<CheckinSpotAnswer> {
  return change(key, () => call<unknown>('owner_set_checkin_spot_on', { p_key: key, p_on: on }));
}

/** Tests only: back to a fresh page. */
export function resetCheckinSpotForTest(): void {
  server = 'unknown';
  changes.clear();
}
