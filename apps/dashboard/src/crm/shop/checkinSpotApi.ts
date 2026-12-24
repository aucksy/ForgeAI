/**
 * F221, check-in by location: the owner's three calls to the gym server (openspec checkin-by-location, D2). Thin wrappers;
 * the rules and words are in logic/checkinSpot.ts.
 *
 * Until the server has them, the first read answers PGRST202 ("no such function"): the panel remembers that for the life
 * of the page and the card stays hidden, with one quiet note in the console (the same as plan requests). Any other
 * failure (no internet) is not remembered. The position is never written to the console.
 */

import { isDemoLocked } from '../../lib/demoLock';
import { demoServer } from '../../lib/demoServerSlot';
import { checkinSpotFrom, type CheckinSpotAnswer } from '../logic/checkinSpot';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from './api';

export type CheckinSpotServer = 'unknown' | 'yes' | 'no';

let server: CheckinSpotServer = 'unknown';

export function checkinSpotServer(): CheckinSpotServer {
  return isDemoLocked() && !demoServer() ? 'no' : server;
}

/** The gym's spot, or 'missing' while the server does not have the calls (then remembered). */
export async function getCheckinSpot(key: string): Promise<CheckinSpotAnswer | 'missing'> {
  if (checkinSpotServer() === 'no') return 'missing';
  try {
    const answer = checkinSpotFrom(await call<unknown>('owner_checkin_spot', { p_key: key }));
    server = 'yes';
    return answer;
  } catch (e) {
    if (isNoSuchFunction(e)) {
      if (server !== 'no') console.info('[check-in spot] this gym server has no check-in by location yet; the card stays hidden');
      server = 'no';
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
  return checkinSpotFrom(await call<unknown>('owner_save_checkin_spot', { p_key: key, p_lat: s.lat, p_lng: s.lng, p_accuracy_m: s.accuracyM, p_how: s.how }));
}

/** Turn it off (the spot stays saved) or on again. */
export async function setCheckinSpotOn(key: string, on: boolean): Promise<CheckinSpotAnswer> {
  return checkinSpotFrom(await call<unknown>('owner_set_checkin_spot_on', { p_key: key, p_on: on }));
}

/** Tests only: back to a fresh page. */
export function resetCheckinSpotForTest(): void {
  server = 'unknown';
}
