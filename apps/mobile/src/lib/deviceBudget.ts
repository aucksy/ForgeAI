/**
 * R-947 (family D-14): how much room the phone has left, read BEFORE anything is lost. A phone with
 * almost no free space can fail to save a workout, a clip or the cloud copy's queue; until now the
 * member heard about it only after a save failed (SaveProblemBanner).
 *
 * Readings only. The words that show a warning wait for the owner's yes on a Claude Design picture;
 * when they come, they show at most once a day and never as a banner that stays (G2, critic 7 and 14).
 */
import * as FileSystem from 'expo-file-system/legacy';

/** Under this much free space the phone is "nearly full" (a long workout, its photos and clips fit in it). */
export const FREE_WARN_BYTES = 300 * 1024 * 1024;

export type FreeSpaceLevel = 'ok' | 'warn' | 'unknown';

/** The level for a reading of free bytes (null = the phone did not say). PURE. */
export function freeSpaceLevel(freeBytes: number | null | undefined): FreeSpaceLevel {
  if (freeBytes == null || !Number.isFinite(freeBytes) || freeBytes < 0) return 'unknown';
  return freeBytes < FREE_WARN_BYTES ? 'warn' : 'ok';
}

/** Show the warning now? Only when nearly full and not already shown today (YYYY-MM-DD, local). PURE. */
export function warnFreeSpaceToday(level: FreeSpaceLevel, lastWarnedDay: string | null | undefined, today: string): boolean {
  return level === 'warn' && lastWarnedDay !== today;
}

/** Free bytes on the phone, or null when it cannot be read (logged). */
export async function readFreeBytes(): Promise<number | null> {
  try {
    const free = await FileSystem.getFreeDiskStorageAsync();
    return Number.isFinite(free) ? free : null;
  } catch (e) {
    console.warn('[ForgeErr] free space could not be read', e);
    return null;
  }
}
