/**
 * The opt-in photo backup's arithmetic (audit PG-17, owner decision D11). PURE.
 *
 * Android's own backup holds at most 25 MB per app, and above that it backs up NOTHING —
 * the workouts included. So photos get what is left after the database, under a fixed ceiling:
 * the database plus the photos stay under 22 MB (3 MB of headroom for settings and growth
 * between two nightly backups), and photos never take more than 15 MB.
 */

export const MB = 1024 * 1024;
/** The most the photos may take. */
export const PHOTO_BUDGET_MAX = 15 * MB;
/** Database + photos stay under this (Android's limit is 25 MB). */
export const BACKUP_SAFE_TOTAL = 22 * MB;

/** Android's own backup: above this, it backs up NOTHING for the app (the workouts included). */
export const ANDROID_BACKUP_LIMIT = 25 * MB;

/**
 * R-947 (family D-14, G2 critic 8): where the app stands against Android's backup, decided by the
 * database (the workouts), not by the photos. `otherBytes` = the other backed-up files (the Profile
 * photo's copy). 'photos-out': past 22 MB the photos leave the backup first and the workouts stay;
 * 'too-big': past 25 MB Android backs up nothing, so the member must hear the true next step (words
 * wait for the owner's yes). PURE.
 */
export function androidBackupFit(databaseBytes: number, otherBytes = 0): 'ok' | 'photos-out' | 'too-big' {
  const total = Math.max(0, databaseBytes) + Math.max(0, otherBytes);
  if (total > ANDROID_BACKUP_LIMIT) return 'too-big';
  if (total > BACKUP_SAFE_TOTAL) return 'photos-out';
  return 'ok';
}

/** Bytes the photos may take, given how big the database is now. */
export function photoBudgetBytes(databaseBytes: number): number {
  const left = BACKUP_SAFE_TOTAL - Math.max(0, databaseBytes);
  return Math.max(0, Math.min(PHOTO_BUDGET_MAX, left));
}

export interface SizedPhoto {
  id: string;
  dateISO: string;
  createdAt: number;
  bytes: number;
}

/**
 * The newest photos that fit, newest first, stopping at the first that does not — so what is
 * kept is always "your newest N", never a scatter with gaps. `total` = how many there are.
 */
export function pickNewestThatFit(photos: readonly SizedPhoto[], budget: number): { keep: string[]; bytes: number; total: number } {
  const newest = [...photos].sort((a, b) => (a.dateISO !== b.dateISO ? (a.dateISO < b.dateISO ? 1 : -1) : b.createdAt - a.createdAt));
  const keep: string[] = [];
  let bytes = 0;
  for (const p of newest) {
    if (bytes + p.bytes > budget) break;
    keep.push(p.id);
    bytes += p.bytes;
  }
  return { keep, bytes, total: photos.length };
}

function mbText(bytes: number): string {
  const mb = bytes / MB;
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}

const photosText = (n: number): string => `${n} ${n === 1 ? 'photo' : 'photos'}`;

/**
 * What Profile → Backup says about the photos. `failed` = photos that couldn't be copied
 * (a picture the phone can't shrink): said as such, never as "older ones stay on this phone".
 */
export function photoBackupLine(s: { kept: number; total: number; bytes: number; failed?: number }): string {
  const failed = s.failed ?? 0;
  if (s.total === 0) return 'No photos to back up yet.';
  if (failed > 0) {
    const notFit = s.total - s.kept - failed > 0;
    if (s.kept === 0) return `No photos backed up: ${photosText(failed)} couldn’t be copied${notFit ? '; the others don’t fit' : ''}.`;
    return `Ready for your phone’s backup: ${s.kept} of your ${photosText(s.total)} (${mbText(s.bytes)}). ${photosText(failed)} couldn’t be copied${notFit ? '; the older ones are only on this phone' : ''}.`;
  }
  if (s.kept === 0) return 'No room for photos: your workouts fill the backup. Use "Save to phone gallery" instead.';
  if (s.kept < s.total) return `Ready for your phone’s backup: your newest ${s.kept} of ${s.total} photos (${mbText(s.bytes)}). The older ones are only on this phone.`;
  return `Ready for your phone’s backup: ${photosText(s.total)} (${mbText(s.bytes)}).`;
}

/**
 * R-1150 (photos-come-back, design D8, W1 to W10): every word about where the photos are, in one place. The app promises
 * only what it knows: it made copies; it does not know whether the phone's own backup is on or when it ran.
 */
export const PHOTO_WORDS = {
  cardTitle: 'Photos',
  switchTitle: 'Keep copies of my photos',
  switchCaption:
    'MettleUp keeps small copies of your newest photos for your phone’s own Google backup. If that backup is on, the copies come back when you install MettleUp again with the same Google account.',
  switchOn:
    'You turn the backup itself on in your phone’s settings. Videos are too big, so they are not copied. Your MettleUp account does not keep photos.',
  switchOff: 'Your photos are only on this phone. If you remove the app, you lose them.',
  iphoneCard:
    'Your photos and videos are part of your iPhone’s iCloud Backup when it is on in iPhone settings. They come back when you set up an iPhone from that backup. If you delete the app and install it again, they do not come back. Your MettleUp account does not keep photos.',
  saveFile: 'Save a file with all my photos',
  notHere: 'Not here',
  restore: 'Restore from a backup',
  addSheet: 'Up to 4. Private.',
} as const;

/** W7, for a screen reader: `n` = the photo's place in the row, from 1. PURE. */
export function notHereSpoken(n: number): string {
  return `Photo ${n} is not on this phone. Remove`;
}

/** W8: the line under photos that are gone ("" for none). PURE. */
export function missingLine(n: number): string {
  if (n <= 0) return '';
  return n === 1
    ? '1 photo is not on this phone any more. If you saved a backup file, you can bring it back.'
    : `${n} photos are not on this phone any more. If you saved a backup file, you can bring them back.`;
}

/** W9: where the photos are, under "Photos" on a workout and under "Progress photos". PURE. */
export function photoPlaceLine({ iphone, on }: { iphone: boolean; on: boolean }): string {
  if (iphone) return 'Private. They are on this phone, and in its iCloud Backup when that is on.';
  return on ? 'Private. Your phone’s own backup can keep small copies.' : 'Private. They are only on this phone.';
}

/** The backup copy's file name for a photo copied as-is: its id and its own extension. */
export function backupName(id: string, uri: string): string {
  const m = /\.([a-z0-9]{2,5})(?:\?|#|$)/i.exec(uri);
  return `${id}.${m ? m[1].toLowerCase() : 'jpg'}`;
}

/** A shrunk backup copy is always a JPEG, so it is named .jpg (a PNG's copy is "id.jpg"). */
export function shrunkBackupName(id: string): string {
  return `${id}.jpg`;
}

/** Every name a photo's backup copy may have (shrunk, or as-is from before) — to delete it. */
export function backupNames(id: string, uri: string): string[] {
  return [...new Set([shrunkBackupName(id), backupName(id, uri)])];
}

/** The photo id a backup file belongs to ("abc.jpg" → "abc"). */
export function idOfBackupName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}
