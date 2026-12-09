/**
 * R-947 (family D-14): how much room the desk browser has left, read BEFORE anything is lost.
 *
 * Browser: `navigator.storage.estimate()` gives the site's allowance (quota) and what it uses. The
 * allowance is a share of the free disk, so "allowance minus used" is the room really left; a warning
 * comes under 200 MB (G2, critic 7 and 14: a percentage of the allowance warned too late on small
 * disks and too early on big ones).
 * Browser-only gym (local.ts): its whole gym lives in one localStorage entry of at most ~5 MB, so it
 * is measured by its own size and warns at 4 MB.
 *
 * Readings only. The desk banner's words wait for the owner's yes on a Claude Design picture.
 */

export const BROWSER_FREE_WARN_BYTES = 200 * 1024 * 1024;
/** localStorage holds about 5 million characters per site; warn at 4 million. */
export const LOCAL_GYM_WARN_CHARS = 4_000_000;

export type RoomLevel = 'ok' | 'warn' | 'unknown';

export interface StorageReading {
  quota?: number;
  usage?: number;
}

/** The level for a browser reading (null or a reading that makes no sense = unknown). PURE. */
export function browserFreeLevel(r: StorageReading | null | undefined): RoomLevel {
  const quota = r?.quota;
  const usage = r?.usage;
  if (typeof quota !== 'number' || typeof usage !== 'number' || !Number.isFinite(quota) || !Number.isFinite(usage) || quota <= 0 || usage < 0) {
    return 'unknown';
  }
  return quota - usage < BROWSER_FREE_WARN_BYTES ? 'warn' : 'ok';
}

/** The level for the browser-only gym's stored size in characters. PURE. */
export function localGymLevel(chars: number | null | undefined): RoomLevel {
  if (chars == null || !Number.isFinite(chars) || chars < 0) return 'unknown';
  return chars >= LOCAL_GYM_WARN_CHARS ? 'warn' : 'ok';
}

/** The browser's reading, or null when it has none or refuses (logged). */
export async function readBrowserFree(
  storage: { estimate?: () => Promise<StorageReading> } | undefined = typeof navigator !== 'undefined' ? navigator.storage : undefined,
): Promise<StorageReading | null> {
  if (!storage?.estimate) return null;
  try {
    const r = await storage.estimate();
    return { quota: r.quota, usage: r.usage };
  } catch (e) {
    console.warn('[storage] free space could not be read', e);
    return null;
  }
}
