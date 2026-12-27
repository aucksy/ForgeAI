/**
 * J2: the running WhatsApp check of "Find my gym", kept on the phone: the phone may close the app while WhatsApp is in
 * front, and she then came back to an empty form. As the join page does (gymFirstApi GYM_CHECK_KEY): the check, the
 * number she typed and her first name, on this phone only. Never the proof: that is a one-time pass, in memory only.
 * It goes when the message arrived, when the check ended, at "Start again", when she leaves the page, at a sign-out, for
 * another account, at an erase and at Leave gym (findGymApi.forgetFound). Never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { CHECK_GRACE_MS } from '@/onboarding/gymFirst';

import { checkStartFrom, mobile10, type CheckStart } from './findGym';

export const FIND_CHECK_KEY = 'forgeai-find-gym-check';

export interface SavedFindCheck {
  start: CheckStart;
  /** The 10-digit number that this check is for. */
  mobile: string;
  first: string;
  /** The account that was signed in (null = none): the next person on this phone never gets the number. */
  person: string | null;
}

/** The saved check of this account while it can still be answered; null = none, damaged, too old, another account's. PURE. */
export function findCheckFrom(raw: string | null, person: string | null, nowMs: number): SavedFindCheck | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<SavedFindCheck> | null;
    const start = checkStartFrom(o?.start);
    if (!o || !start || typeof o.mobile !== 'string' || mobile10(o.mobile) !== o.mobile || typeof o.first !== 'string') return null;
    if ((o.person ?? null) !== person || nowMs >= start.expiresAt + CHECK_GRACE_MS) return null;
    return { start, mobile: o.mobile, first: o.first, person };
  } catch {
    // quiet: a damaged record is the same as none (the form shows)
    return null;
  }
}

export async function saveFindCheck(c: SavedFindCheck): Promise<void> {
  try {
    await AsyncStorage.setItem(FIND_CHECK_KEY, JSON.stringify(c));
  } catch (e) {
    console.warn('[find-gym] could not save the running check; a closed app starts again', e);
  }
}

export async function dropFindCheck(): Promise<void> {
  try {
    await AsyncStorage.removeItem(FIND_CHECK_KEY);
  } catch (e) {
    console.warn('[find-gym] could not remove the running check', e);
  }
}

/** The check to go on with, for the account that is signed in now. A record that is no use any more goes. */
export async function readFindCheck(person: string | null): Promise<SavedFindCheck | null> {
  try {
    const raw = await AsyncStorage.getItem(FIND_CHECK_KEY);
    const c = findCheckFrom(raw, person, Date.now());
    if (raw && !c) void dropFindCheck();
    return c;
  } catch (e) {
    console.warn('[find-gym] could not read the running check', e);
    return null;
  }
}
