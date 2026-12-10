/**
 * R-966 (F360; owner's test 10 Dec 2026): she typed and proved her number on WhatsApp during setup, but Profile's
 * "Mobile number" stayed empty. The number the gym's WhatsApp check proved now fills that box when it is empty.
 * - Only the FIRST try: "Try another number" may be a family member's number (G2).
 * - Never over a number she typed, never after she pressed Remove on it (PHONE_REMOVED_KEY, set by Profile).
 * - On the welcome there is no profile yet: the number waits (this phone only, 24 h) and is written when setup is done.
 * The number stays on this phone (and its own backup, like a typed one); the server copy and "Download my data" never
 * hold it (cloud/copyLocal.ts). Shared code: Android and iPhone alike.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { parsePhone } from './form';

export const PROVEN_PHONE_KEY = 'forgeai-proven-phone';
/** Set when she removes the number in Profile (cleared when she types one): a proof never brings it back. */
export const PHONE_REMOVED_KEY = 'forgeai-phone-removed';
/** A waiting number older than this is dropped (a backup restored later never fills Profile). */
export const PROVEN_KEEP_MS = 24 * 60 * 60 * 1000;

export type FillResult = 'filled' | 'kept' | 'noProfile';

export interface ProvenDeps {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
  /** Writes the number only into an empty Profile box (dataActions.fillMemberPhoneIfEmpty). */
  fill: (phone: string) => Promise<FillResult>;
  now?: () => number;
}

const clock = (d: ProvenDeps): number => (d.now ? d.now() : Date.now());

/** The waiting number, when still fresh. PURE. */
function waiting(raw: string | null, nowMs: number): string | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as { phone?: unknown; at?: unknown } | null;
    if (!o || typeof o.phone !== 'string' || typeof o.at !== 'number') return null;
    return nowMs - o.at >= 0 && nowMs - o.at < PROVEN_KEEP_MS ? o.phone : null;
  } catch {
    // quiet: a damaged record is the same as none
    return null;
  }
}

/** Writes a waiting proven number into an empty Profile box. 'none' = nothing waiting. Never throws. */
export async function applyProvenPhone(d: ProvenDeps): Promise<FillResult | 'none'> {
  try {
    const raw = await d.getItem(PROVEN_PHONE_KEY);
    if (!raw) return 'none';
    const phone = waiting(raw, clock(d));
    if (!phone || (await d.getItem(PHONE_REMOVED_KEY))) {
      await d.removeItem(PROVEN_PHONE_KEY);
      return 'none';
    }
    const r = await d.fill(phone);
    if (r !== 'noProfile') await d.removeItem(PROVEN_PHONE_KEY);
    return r;
  } catch (e) {
    console.warn('[ForgeErr] proven number: could not fill Profile', e);
    return 'none';
  }
}

/**
 * After the gym's WhatsApp check proved `mobile` (the 10 digits she typed) on try `attempt`: fill Profile now, or keep
 * it waiting for setup. 'skipped' = a second try, a number she removed, or not a number. Never throws.
 */
export async function keepProvenPhone(mobile: string, attempt: number, d: ProvenDeps): Promise<FillResult | 'skipped' | 'none'> {
  try {
    if (attempt !== 1) return 'skipped';
    if (await d.getItem(PHONE_REMOVED_KEY)) return 'skipped';
    const p = parsePhone(mobile);
    if (!p.ok || !p.phone) return 'skipped';
    await d.setItem(PROVEN_PHONE_KEY, JSON.stringify({ phone: p.phone, at: clock(d) }));
    return await applyProvenPhone(d);
  } catch (e) {
    console.warn('[ForgeErr] proven number: could not keep it', e);
    return 'skipped';
  }
}

/** Profile's Remove sets the mark; typing a number (or Undo) clears it. Never throws. */
export async function notePhoneRemoved(removed: boolean): Promise<void> {
  try {
    if (removed) await AsyncStorage.setItem(PHONE_REMOVED_KEY, '1');
    else await AsyncStorage.removeItem(PHONE_REMOVED_KEY);
  } catch (e) {
    console.warn('[ForgeErr] proven number: could not save the Remove mark', e);
  }
}

/** This phone's storage and database. */
export function deviceProvenDeps(): ProvenDeps {
  return {
    getItem: (k) => AsyncStorage.getItem(k),
    setItem: (k, v) => AsyncStorage.setItem(k, v),
    removeItem: (k) => AsyncStorage.removeItem(k),
    fill: async (phone) => {
      const { fillMemberPhoneIfEmpty } = await import('./db/dataActions');
      return fillMemberPhoneIfEmpty(phone);
    },
  };
}
