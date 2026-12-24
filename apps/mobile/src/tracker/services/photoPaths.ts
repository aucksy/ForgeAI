/**
 * R-1152 (F327): photo addresses are put right at each start.
 *
 * Each photo row holds the FULL address of its file. An iPhone may give the app another folder at an app update, and
 * always does on a new iPhone set up from an iCloud Backup (`.../Application/<id>/Documents/`): the files move along,
 * the rows keep the old folder, and the app then found no photo. Only the folder part changes, so the present address
 * is the app's present folder + the photo folder + the same file name.
 *
 * Why the rows keep full addresses: every screen, the backup file and older app versions read them.
 */
import * as FileSystem from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getDb } from '@/db';
import { inOneStep } from '@/db/oneStep';
import { enqueueWrite } from '@/db/writeQueue';

/** The app's own photo folders, directly inside its documents folder. */
export const PHOTO_DIRS = ['progress-photos/', 'workout-photos/', 'exercise-media/', 'profile-photo/'] as const;

/** Every place in the database that holds a photo's address. */
const ADDRESSES = [
  ['progress_photos', 'uri'],
  ['workout_photos', 'uri'],
  ['exercises', 'media_uri'],
  ['user_profile', 'photo_uri'],
] as const;

/**
 * The same file in the app's present folder. An address that is not directly inside one of our photo folders, or an
 * unknown `docDir`, gives the address back as it is. PURE.
 */
export function rebasePath(uri: string, docDir: string): string {
  if (!docDir) return uri;
  let at = -1;
  let folder = '';
  for (const dir of PHOTO_DIRS) {
    const i = uri.lastIndexOf(`/${dir}`);
    if (i > at) {
      at = i;
      folder = dir;
    }
  }
  if (at < 0) return uri;
  const name = uri.slice(at + 1 + folder.length);
  return name.length === 0 || name.includes('/') ? uri : `${docDir}${folder}${name}`;
}

/** The app's documents folder now, ending in "/", or '' when it is not known. */
export function presentDocDir(): string {
  const dir: unknown = FileSystem.documentDirectory;
  return typeof dir === 'string' ? dir : '';
}

/** Every photo address in the database, as the rows hold it. Throws when the rows cannot be read. */
export async function photoAddresses(db: Pick<SQLiteDatabase, 'getAllAsync'> = getDb()): Promise<string[]> {
  const out: string[] = [];
  for (const [table, col] of ADDRESSES) {
    const rows = await db.getAllAsync<{ uri: string }>(`SELECT DISTINCT ${col} AS uri FROM ${table} WHERE ${col} IS NOT NULL`);
    for (const { uri } of rows) out.push(uri);
  }
  return out;
}

/**
 * R-1153: "<folder>/<name>" of a photo in one of our own folders, or null. The same photo has the same short name after
 * the phone moved the app's folder. PURE.
 */
export function photoFileName(uri: string): string | null {
  const at = rebasePath(uri, 'rel:');
  return at !== uri && at.startsWith('rel:') ? at.slice(4) : null;
}

interface Moved {
  table: string;
  col: string;
  from: string;
  to: string;
}

/** The addresses that name another folder than the app's present one. */
async function movedAddresses(docDir: string): Promise<Moved[]> {
  const out: Moved[] = [];
  for (const [table, col] of ADDRESSES) {
    const rows = await getDb().getAllAsync<{ uri: string }>(`SELECT DISTINCT ${col} AS uri FROM ${table} WHERE ${col} IS NOT NULL`);
    for (const { uri } of rows) {
      const to = rebasePath(uri, docDir);
      if (to !== uri) out.push({ table, col, from: uri, to });
    }
  }
  return out;
}

/**
 * Point each photo row at the app's present folder. Every row or none; no file is read, copied or deleted. A row that
 * is right already is not written. Returns how many addresses changed. Throws when the database refuses.
 */
export async function rebasePhotoPaths(docDir: string = presentDocDir()): Promise<number> {
  if (!docDir) return 0;
  const moved = await movedAddresses(docDir);
  if (moved.length === 0) return 0;
  await enqueueWrite(() =>
    inOneStep(async () => {
      for (const m of moved) await getDb().runAsync(`UPDATE ${m.table} SET ${m.col} = ? WHERE ${m.col} = ?`, [m.to, m.from]);
    }),
  );
  return moved.length;
}

/** The cards of a saved workout, each own picture at its present address (the draft keeps the address of its day). */
export function withPresentMedia<T extends { mediaUri?: string | null }>(cards: readonly T[]): T[] {
  return cards.map((c) => {
    if (!c.mediaUri) return c;
    const mediaUri = rebasePath(c.mediaUri, presentDocDir());
    return mediaUri === c.mediaUri ? c : { ...c, mediaUri };
  });
}
