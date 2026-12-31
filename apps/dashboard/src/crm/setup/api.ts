/**
 * R-1000 (A-63, 12 Dec 2026): the gym server's copy of the owner's "Set up your gym" choices (supabase 0155).
 * Both calls answer null when the server does not have them yet (0155 not applied): the app then keeps working from
 * this browser's copy, as before.
 */
import { setupFromServer, type SetupState } from '../logic/setupState';
import { isNoSuchFunction } from '../logic/workoutOffer';
import { call } from '../shop/api';

let keepsLocation = false;

/**
 * R-1424: this server can keep the tick `location` (0235), so "Skip this step" may show. A mark in its answers, never part
 * of the kept choices.
 */
export function serverKeepsLocation(): boolean {
  return keepsLocation;
}

function read(raw: unknown): SetupState | null {
  if (raw && typeof raw === 'object' && 'locationTick' in raw) keepsLocation = raw.locationTick === true;
  return setupFromServer(raw);
}

/** Tests only: back to a fresh page. */
export function resetSetupApiForTests(): void {
  keepsLocation = false;
}

/** The gym's copy; null when the server does not have it yet. Other errors are thrown. */
export async function fetchSetupState(key: string): Promise<SetupState | null> {
  try {
    return read(await call<unknown>('owner_setup_state', { p_key: key }));
  } catch (e) {
    if (isNoSuchFunction(e)) return null;
    throw e;
  }
}

/** Sends this browser's copy (owner keys only); answers the gym's copy after the merge. */
export async function saveSetupState(key: string, state: SetupState): Promise<SetupState | null> {
  try {
    return read(await call<unknown>('owner_save_setup_state', { p_key: key, p_state: state }));
  } catch (e) {
    if (isNoSuchFunction(e)) return null;
    throw e;
  }
}
