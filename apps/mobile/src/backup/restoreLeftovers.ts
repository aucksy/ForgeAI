/**
 * R-1153 (F327): the photo files a restore may leave on the phone, as two short lists in `meta`.
 *  - `restore_new_files`: the photos a restore is writing now. The app was closed half way: the next restore or the next
 *    start removes those that no row names.
 *  - `restore_old_files`: exercise and profile pictures that "Replace" took off their rows. "Undo restore" puts back rows
 *    that name them, so they go only at a start of the app, when no undo needs them any more.
 * A list holds "<folder>/<name>", so it stays right when the phone moves the app's folder. A file that a row names is
 * never removed, and nothing is removed while the rows cannot be read.
 */
import * as FileSystem from 'expo-file-system/legacy';
import type { SQLiteDatabase } from 'expo-sqlite';

import { getDb, getMeta } from '@/db';
import { stopIfErased } from '@/db/eraseMark';
import { enqueueWrite } from '@/db/writeQueue';
import { RESTORE_COPY_FILE } from '@/onboarding/eraseList';
import { photoAddresses, photoFileName, presentDocDir } from '@/tracker/services/photoPaths';

import type { BackupIo } from './backupIo';

/** How long "Undo the last restore" stays offered (after a Google Drive restore). */
export const UNDO_RESTORE_TTL_MS = 24 * 60 * 60 * 1000;

export const RESTORE_NEW_FILES = 'restore_new_files';
export const RESTORE_OLD_FILES = 'restore_old_files';
/** The id of the last restore whose data is in: written as the last step of its transaction. */
export const RESTORE_DONE = 'restore_done';

type Run = Pick<SQLiteDatabase, 'runAsync'>;

/** A stored list. One that is damaged counts as empty: its files stay on the phone, and nothing is removed. PURE. */
export function namesOf(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch (e) {
    console.warn('[backup] the list of restored photos is damaged', e);
    return [];
  }
}

/** Write a list; an empty one takes its key away. Inside a queued job or a transaction. */
export async function writeNames(db: Run, key: typeof RESTORE_NEW_FILES | typeof RESTORE_OLD_FILES, names: readonly string[]): Promise<void> {
  if (names.length === 0) await db.runAsync('DELETE FROM meta WHERE key = ?', [key]);
  else await db.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, JSON.stringify([...new Set(names)])]);
}

/** The photos that a row names, as "<folder>/<name>". Throws when the rows cannot be read. */
export async function namedPhotos(db?: Pick<SQLiteDatabase, 'getAllAsync'>): Promise<Set<string>> {
  return new Set((await photoAddresses(db)).map(photoFileName).filter((n): n is string => n !== null));
}

/** Before the first photo of a restore is written: its names, beside any that are in the list. Throws = write no photo. */
export async function noteNewFiles(names: readonly string[], mark: number): Promise<void> {
  if (names.length === 0) return;
  await enqueueWrite(async () => {
    stopIfErased(mark);
    await writeNames(getDb(), RESTORE_NEW_FILES, [...namesOf(await getMeta(RESTORE_NEW_FILES)), ...names]);
  });
}

/** After a restore that ended: its own names leave the list (another run's leftovers stay in it). Never throws. */
export async function dropNewFiles(names: readonly string[]): Promise<void> {
  if (names.length === 0) return;
  const mine = new Set(names);
  await enqueueWrite(async () => {
    await writeNames(getDb(), RESTORE_NEW_FILES, namesOf(await getMeta(RESTORE_NEW_FILES)).filter((n) => !mine.has(n)));
  }).catch((e: unknown) => console.warn('[backup] the list of restored photos stays until the next start', e));
}

/** Remove the files of a list that no row names; what could not be removed is the answer. In a queued job. */
async function removeUnnamed(io: BackupIo, names: readonly string[]): Promise<string[]> {
  const named = await namedPhotos(); // throws: nothing is removed
  const unnamed = [...new Set(names)].filter((n) => !named.has(n));
  if (unnamed.length === 0) return [];
  for (const n of unnamed) io.remove(io.docDir + n);
  const gone = await io.gone(unnamed.map((n) => io.docDir + n));
  return unnamed.filter((n) => !gone.has(io.docDir + n));
}

/** The leftovers of a restore that was closed half way (`also`: names that may not be in the list). Throws when the rows cannot be read. */
export async function sweepNewFiles(io: BackupIo, also: readonly string[] = []): Promise<void> {
  await enqueueWrite(async () => {
    const raw = await getMeta(RESTORE_NEW_FILES);
    const names = [...namesOf(raw), ...also];
    if (raw === null && names.length === 0) return;
    await writeNames(getDb(), RESTORE_NEW_FILES, await removeUnnamed(io, names));
  });
}

/** Is the undo of a Google Drive restore still offered, or not to be told? Its copy holds rows that name the old pictures. */
async function undoMayNeedThem(): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(`${presentDocDir()}${RESTORE_COPY_FILE}`);
    if (!info.exists) return false;
    const seconds: unknown = info.modificationTime;
    return typeof seconds !== 'number' || !(seconds > 0) || Date.now() - seconds * 1000 < UNDO_RESTORE_TTL_MS;
  } catch (e) {
    console.warn('[backup] the undo copy could not be looked at; the old pictures stay', e);
    return true;
  }
}

/** The pictures "Replace" took off their rows. ONLY at a start of the app: until then the page offers "Undo restore". */
export async function sweepOldFiles(io: BackupIo): Promise<void> {
  if (await undoMayNeedThem()) return;
  await enqueueWrite(async () => {
    await writeNames(getDb(), RESTORE_OLD_FILES, await removeUnnamed(io, namesOf(await getMeta(RESTORE_OLD_FILES))));
  });
}

/** At the start of the app. Two short reads, and nothing more when no restore left anything. */
export async function sweepAtStart(): Promise<void> {
  const fresh = await getMeta(RESTORE_NEW_FILES);
  const old = await getMeta(RESTORE_OLD_FILES);
  if (!fresh && !old) return;
  const { deviceBackupIo } = await import('./backupIo');
  if (fresh) await sweepNewFiles(deviceBackupIo);
  if (old) await sweepOldFiles(deviceBackupIo);
}
