/**
 * "Restore from a backup", step 2 (R-123): put a backup on this phone.
 *
 *  REPLACE ("Replace everything on this phone"): the phone's workouts, routines and folders, own
 *    exercises, rest times, body weight, measurements, food log and coach chat go, and the backup's
 *    come in — the SAME ids, so routines keep their order and workouts keep their routine. The
 *    backup's settings and profile (never the phone number) replace the phone's. Photos already on
 *    the phone stay; the backup's are added. A folder sent by the gym stays (the gym sends it), and
 *    nothing about the gym link, sign-in or membership is touched.
 *  ADD ("Add to what's here"): only what the phone does not have. A workout is already here when it
 *    has the same id, the same content, or the same day and start (within 30 minutes, the import's
 *    own rule, `isAlreadyHere`), so a history already imported from a Hevy file never comes twice.
 *    The phone's profile and settings stay.
 *
 * Exercises are matched by the backup's refs (pack.ts): a library exercise by its library key, the
 * member's own by its id (or an own exercise of the same name already here). Records are worked
 * out again from the sets, as an import does. Before anything changes, a copy of the database is
 * kept in memory (importSafety's safety copy): `undoRestore` puts the phone back for as long as
 * the member stays on the screen. Photos are copied out of the ZIP first, a chunk at a time; a
 * restore that fails deletes them again and changes nothing in the database.
 *
 * R-1153 (F327): a photo comes in when its PICTURE is not on this phone, also when its row is (after a
 * reinstall the rows are back, the pictures are not). Every new file gets a new name, the row turns to it
 * in the restore's own transaction, and an old file goes only after that. So a restore that breaks off,
 * or is refused, never costs a picture that was here. The undo keeps what filled a row of this phone.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { keepBook, readBook } from '@/cloud/copyCounting';
import { applyInTransaction, forgetCopiedState, readLocalItems } from '@/cloud/copyLocal';
import type { LocalItem, MergeApply, MergePlan } from '@/cloud/copyPlan';
import { EMPTY_WORKOUT_ID, ROUTINE_FROM_ID, packHash, parseRef, unpackPrefs, unpackProfile, unpackWorkout } from '@/cloud/pack';
import { RestoreRunningError } from '@/cloud/backupWords';
import { RERUN_AFTER_RESTORE } from '@/cloud/snapshot';
import { getDb, getMeta } from '@/db';
import { exclusiveWrite } from '@/db/exclusiveWrite';
import { eraseMark, PhoneErasedError, stopIfErased } from '@/db/eraseMark';
import { inOneStep } from '@/db/oneStep';
import { enqueueWrite } from '@/db/writeQueue';
import { uuid } from '@/lib/uuid';
import { completeOnboarding, countOwnWorkouts, hasMemberProfile } from '@/onboarding/db/dataActions';
import { restoreSafetyCopy, takeSafetyCopy, type SafetyCopy } from '@/onboarding/db/importSafety';
import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import { isAlreadyHere, type KnownWorkout } from '@/tracker/services/hevyImport';
import { photoFileName, rebasePath, rebasePhotoPaths } from '@/tracker/services/photoPaths';
import { holdRecordsRebuild, rebuildRecordsSoon } from '@/tracker/services/prRebuild';

import { itemData, photoExt, safeId, type BackupFile, type BackupItem, type BackupPhoto, type SettingsBlob } from './backupFormat';
import { BACKUP_META_KEYS, BACKUP_ROW_TABLES } from './backupCollect';
import type { BackupIo } from './backupIo';
import type { OpenedBackup } from './backupOpen';
import type { SettingsIo } from './backupSettings';
import {
  doneWriting,
  dropNewFiles,
  namedPhotos,
  namesOf,
  noteNewFiles,
  RESTORE_ADDED,
  RESTORE_DONE,
  RESTORE_OLD_FILES,
  sweepNewFiles,
  writeNames,
} from './restoreLeftovers';
import { copyEntry, type ZipSource } from './zipStore';

type Tx = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync'>;

export type RestoreMode = 'replace' | 'add';

// ------------------------------------------------------------------ the plan (PURE)

export interface AddPlan {
  apply: BackupItem[];
  /** Workouts left out because the phone already has them. */
  alreadyHere: number;
}

function knownOf(data: string): KnownWorkout | null {
  const w = unpackWorkout(data);
  return w ? { dateISO: w.session.date_iso, startedAt: w.session.started_at, endedAt: w.session.ended_at, title: w.session.title, dayType: w.session.day_type } : null;
}

/** What "Add to what's here" brings in (see the file note). PURE. */
export function planAdd(items: readonly BackupItem[], local: readonly LocalItem[]): AddPlan {
  const here = new Set(local.map((l) => `${l.kind}:${l.id}`));
  const contents = new Set(local.filter((l) => l.kind === 'w').map((l) => l.hash));
  const starts = local.filter((l) => l.kind === 'w').map((l) => knownOf(l.data)).filter((k): k is KnownWorkout => k != null);
  const localPrefs = new Set<string>();
  for (const l of local) if (l.kind === 'p') for (const p of unpackPrefs(l.data) ?? []) localPrefs.add(p.ref);
  const out: AddPlan = { apply: [], alreadyHere: 0 };
  for (const it of items) {
    const [kind, id] = it;
    if (kind === 'u') continue; // the phone's own profile stays
    // R-436: the last empty workout comes in only when this phone has none of its own.
    if (kind === 'p' && id === EMPTY_WORKOUT_ID) {
      if (!here.has(`p:${id}`)) out.apply.push(it);
      continue;
    }
    // F438 part B: the routines saved from a workout always come in; the apply merges them into this phone's map
    // and drops the routines this phone does not have.
    if (kind === 'p' && id === ROUTINE_FROM_ID) {
      out.apply.push(it);
      continue;
    }
    if (kind === 'p') {
      // Only the rest times and record starts of exercises the phone has none for.
      const rows = (it[2] as unknown[]).filter((r) => Array.isArray(r) && typeof r[0] === 'string' && !localPrefs.has(r[0]));
      if (rows.length > 0) out.apply.push(['p', id, rows]);
      continue;
    }
    if (here.has(`${kind}:${id}`)) {
      if (kind === 'w') out.alreadyHere++;
      continue;
    }
    if (kind === 'w') {
      const data = itemData(it);
      const known = knownOf(data);
      if (contents.has(packHash(data)) || (known && isAlreadyHere(known, starts) !== null)) {
        out.alreadyHere++;
        continue;
      }
      if (known) starts.push(known);
    }
    out.apply.push(it);
  }
  return out;
}

/** The workouts' starts in a backup, for "how many of this phone's workouts are not in it". PURE. */
export function backupStarts(file: Pick<BackupFile, 'items'>): { dateISO: string; startedAt: number }[] {
  const out: { dateISO: string; startedAt: number }[] = [];
  for (const it of file.items) {
    if (it[0] !== 'w') continue;
    const k = knownOf(itemData(it));
    if (k) out.push({ dateISO: k.dateISO, startedAt: k.startedAt });
  }
  return out;
}

const toApply = (items: readonly BackupItem[]): MergeApply[] => items.map((it) => ({ kind: it[0], id: it[1], data: itemData(it), editedAt: 0 }));

// ------------------------------------------------------------------ the database part

/** A photo of the file that comes in, and what the phone had for it when the restore looked. */
export interface PhotoToBring {
  photo: BackupPhoto;
  /** The address its row named, or null (no row, or no address). */
  before: string | null;
  /** The picture at `before` was surely not on the phone any more. */
  gone: boolean;
}

export interface PlacedPhoto extends PhotoToBring {
  uri: string;
}

/** R-1153: a row of this phone that the file gave a picture to. The undo keeps it. */
export interface RefilledPhoto {
  kind: BackupPhoto['kind'];
  /** The photo's id; an exercise: the exercise's id here; the profile photo: 'profile'. */
  id: string;
  uri: string;
  before: string;
  mediaType: 'image' | 'video' | null;
}

export interface DbOutcome {
  workouts: number;
  folders: number;
  routines: number;
  measurements: number;
  alreadyHere: number;
  skipped: number;
  sessionIds: string[];
  exerciseIds: string[];
  /** Rows the restore wrote a picture onto (exercise: the exercise ids whose picture it set). */
  photoRows: { progress: string[]; workout: string[]; exercise: string[] };
  profilePhoto: string | null;
  /** Placed photo files no row points at (their workout is not here): deleted after. */
  unused: string[];
  refilled: RefilledPhoto[];
  /** Photos left out because their workout is here under another id, from another import ("Add" only). */
  photosOtherWorkout: number;
}

const GYM_FOLDER = `settings LIKE '%"fromGym"%'`;

/** This phone's row for a backup's exercise ref (library key, else own id), or null. */
async function exerciseIdOf(tx: Tx, ref: string): Promise<string | null> {
  const r = parseRef(ref);
  if (!r) return null;
  const row = r.library
    ? await tx.getFirstAsync<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ? ORDER BY rowid LIMIT 1', [r.key])
    : await tx.getFirstAsync<{ id: string }>('SELECT id FROM exercises WHERE id = ?', [r.id]);
  return row?.id ?? null;
}

async function hasTable(tx: Tx, name: string): Promise<boolean> {
  return (await tx.getFirstAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?", [name])) != null;
}

async function setMetaTx(tx: Tx, key: string, value: string | null): Promise<void> {
  if (value == null) await tx.runAsync('DELETE FROM meta WHERE key = ?', [key]);
  else await tx.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
}

/** Empty what Replace replaces (gym folders, photos, library and the gym link stay). */
async function wipeForReplace(tx: Tx, keepOwnIds: ReadonlySet<string>): Promise<void> {
  await tx.runAsync('DELETE FROM set_entries');
  await tx.runAsync('DELETE FROM personal_records');
  await tx.runAsync('DELETE FROM workout_sessions');
  await tx.runAsync(`DELETE FROM plan_exercises WHERE plan_day_id IN (SELECT d.id FROM plan_days d JOIN workout_plans p ON p.id = d.plan_id WHERE NOT (p.${GYM_FOLDER}) OR p.settings IS NULL)`);
  await tx.runAsync(`DELETE FROM plan_days WHERE plan_id IN (SELECT id FROM workout_plans WHERE NOT (${GYM_FOLDER}) OR settings IS NULL)`);
  await tx.runAsync(`DELETE FROM workout_plans WHERE NOT (${GYM_FOLDER}) OR settings IS NULL`);
  await tx.runAsync('DELETE FROM exercise_prefs');
  await tx.runAsync('DELETE FROM body_weight');
  await tx.runAsync('DELETE FROM body_measurements');
  for (const t of Object.keys(BACKUP_ROW_TABLES)) if (await hasTable(tx, t)) await tx.runAsync(`DELETE FROM ${t}`);
  // The member's own exercises the backup does not have and nothing kept still uses.
  const own = await tx.getAllAsync<{ id: string }>(
    'SELECT id FROM exercises WHERE catalog_key IS NULL AND id NOT IN (SELECT exercise_id FROM plan_exercises)',
  );
  for (const e of own) if (!keepOwnIds.has(e.id)) await tx.runAsync('DELETE FROM exercises WHERE id = ?', [e.id]);
  // Not the sample member any more.
  await tx.runAsync("DELETE FROM meta WHERE key = 'demo_data'");
}

/** The pictures of exercises and the profile in our own folders, as "<folder>/<name>". */
async function exerciseAndProfilePictures(tx: Tx): Promise<string[]> {
  const rows = await tx.getAllAsync<{ uri: string | null }>('SELECT media_uri AS uri FROM exercises WHERE media_uri IS NOT NULL UNION SELECT photo_uri AS uri FROM user_profile');
  return rows.map((r) => (r.uri ? photoFileName(r.uri) : null)).filter((n): n is string => n !== null);
}

type PhotoRows = Pick<DbOutcome, 'photoRows' | 'profilePhoto' | 'unused' | 'refilled' | 'photosOtherWorkout'>;

/**
 * The rows of the photos copied in (a workout photo only when its workout is here). R-1153: a progress or workout photo
 * that has its row already turns that row to the new file. `items` = what this restore brings in.
 */
async function photoRowsInTransaction(tx: Tx, file: BackupFile, mode: RestoreMode, items: readonly BackupItem[], placed: readonly PlacedPhoto[]): Promise<PhotoRows> {
  const out: PhotoRows = { photoRows: { progress: [], workout: [], exercise: [] }, profilePhoto: null, unused: [], refilled: [], photosOtherWorkout: 0 };
  const workoutsOf = (list: readonly BackupItem[]): Set<string> => new Set(list.filter((i) => i[0] === 'w').map((i) => i[1]));
  const inFile = workoutsOf(file.items);
  const coming = workoutsOf(items);
  /** The row is here: it names the new file from now on. */
  const refill = async (table: 'progress_photos' | 'workout_photos', p: PlacedPhoto): Promise<void> => {
    const row = await tx.getFirstAsync<{ uri: string }>(`SELECT uri FROM ${table} WHERE id = ?`, [p.photo.id]);
    if (!row) {
      out.unused.push(p.uri);
      return;
    }
    await tx.runAsync(`UPDATE ${table} SET uri = ? WHERE id = ?`, [p.uri, p.photo.id]);
    out.refilled.push({ kind: p.photo.kind, id: p.photo.id, uri: p.uri, before: row.uri, mediaType: null });
  };
  const exercisePictures = new Map<string, string>();

  for (const p of placed) {
    if (p.photo.kind === 'progress') {
      const r = await tx.runAsync('INSERT OR IGNORE INTO progress_photos (id, date_iso, uri, created_at) VALUES (?, ?, ?, ?)', [
        p.photo.id,
        p.photo.date ?? new Date().toISOString().slice(0, 10),
        p.uri,
        p.photo.createdAt ?? Date.now(),
      ]);
      if (r.changes > 0) out.photoRows.progress.push(p.photo.id);
      else await refill('progress_photos', p);
    } else if (p.photo.kind === 'workout') {
      const from = p.photo.sessionId;
      const session = from ? await tx.getFirstAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE id = ?', [from]) : null;
      if (!session || !(await hasTable(tx, 'workout_photos'))) {
        out.unused.push(p.uri);
        if (mode === 'add' && !session && from && inFile.has(from) && !coming.has(from)) out.photosOtherWorkout++;
        continue;
      }
      const r = await tx.runAsync('INSERT OR IGNORE INTO workout_photos (id, session_id, uri, position, created_at) VALUES (?, ?, ?, ?, ?)', [
        p.photo.id,
        session.id,
        p.uri,
        p.photo.position ?? 0,
        p.photo.createdAt ?? Date.now(),
      ]);
      if (r.changes > 0) out.photoRows.workout.push(p.photo.id);
      else await refill('workout_photos', p);
    } else if (p.photo.kind === 'exercise') {
      const id = p.photo.ref ? await exerciseIdOf(tx, p.photo.ref) : null;
      if (!id) {
        out.unused.push(p.uri);
        continue;
      }
      const mediaType = p.photo.mediaType === 'video' ? 'video' : 'image';
      const was = (await tx.getFirstAsync<{ uri: string | null }>('SELECT media_uri AS uri FROM exercises WHERE id = ?', [id]))?.uri ?? null;
      // Add keeps a picture the phone already has for that exercise; `before` = the address whose picture is gone.
      const r =
        mode === 'add'
          ? await tx.runAsync('UPDATE exercises SET media_uri = ?, media_type = ? WHERE id = ? AND (media_uri IS NULL OR media_uri = ?)', [p.uri, mediaType, id, p.before])
          : await tx.runAsync('UPDATE exercises SET media_uri = ?, media_type = ? WHERE id = ?', [p.uri, mediaType, id]);
      if (r.changes === 0) {
        out.unused.push(p.uri);
        continue;
      }
      const earlier = exercisePictures.get(id); // two entries of the file for this one exercise: the last one counts
      if (earlier) out.unused.push(earlier);
      else out.photoRows.exercise.push(id);
      exercisePictures.set(id, p.uri);
      const line = out.refilled.find((x) => x.kind === 'exercise' && x.id === id);
      if (line) {
        line.uri = p.uri;
        line.mediaType = mediaType;
      } else if (p.gone && p.before !== null && was === p.before) {
        out.refilled.push({ kind: 'exercise', id, uri: p.uri, before: p.before, mediaType });
      }
    } else {
      const was = (await tx.getFirstAsync<{ uri: string | null }>('SELECT photo_uri AS uri FROM user_profile LIMIT 1'))?.uri ?? null;
      const r =
        mode === 'add'
          ? await tx.runAsync("UPDATE user_profile SET photo_uri = ? WHERE photo_uri IS NULL OR photo_uri = '' OR photo_uri = ?", [p.uri, p.before])
          : await tx.runAsync('UPDATE user_profile SET photo_uri = ?', [p.uri]);
      if (r.changes === 0) {
        out.unused.push(p.uri); // a photo was set while the file came in: it stays
        continue;
      }
      out.profilePhoto = p.uri;
      if (p.gone && p.before !== null && was === p.before) out.refilled.push({ kind: 'profile', id: 'profile', uri: p.uri, before: p.before, mediaType: null });
    }
  }
  return out;
}

/**
 * The whole database part, inside the caller's transaction. `placed`: the photos already copied out
 * of the ZIP (rows are written for them here).
 */
export async function restoreInTransaction(tx: Tx, file: BackupFile, mode: RestoreMode, placed: readonly PlacedPhoto[]): Promise<DbOutcome> {
  const picturesBefore = mode === 'replace' ? await exerciseAndProfilePictures(tx) : [];
  const local = mode === 'add' ? await readLocalItems(tx) : [];
  let items: BackupItem[];
  let alreadyHere = 0;
  if (mode === 'replace') {
    await wipeForReplace(tx, new Set(file.items.filter((i) => i[0] === 'x').map((i) => i[1])));
    items = file.items;
  } else {
    const plan = planAdd(file.items, local);
    items = plan.apply;
    alreadyHere = plan.alreadyHere;
  }

  const merge: MergePlan = { apply: toApply(items), remove: [], remember: [], serverDeletes: [], keptLocal: 0 };
  // R-1330: how the file's library exercises count, before its sets go in: a set that this phone's exercise would count
  // another way keeps the file's counting. Add: only an exercise without sets here and without a counting of its own.
  for (const [ref, , loadMode] of file.libraryEdits) {
    const r = parseRef(ref);
    if (!r || !r.library || loadMode == null) continue;
    await tx.runAsync(
      mode === 'add'
        ? 'UPDATE exercises SET load_mode = ? WHERE catalog_key = ? AND load_mode IS NULL AND id NOT IN (SELECT exercise_id FROM set_entries)'
        : 'UPDATE exercises SET load_mode = ? WHERE catalog_key = ?',
      [loadMode, r.key],
    );
  }
  // The counting of the file's library exercises goes with it: a set can land on an own exercise of that name (R-1260 D12).
  const applied = await applyInTransaction(tx, merge, new Map(file.libraryEdits.map(([ref, , loadMode]) => [ref, loadMode])));

  // Food log and coach chat: as they were (an id already here stays as it is).
  for (const [table, cols] of Object.entries(BACKUP_ROW_TABLES)) {
    const rows = file.rows[table];
    if (!rows || rows.length === 0 || !(await hasTable(tx, table))) continue;
    for (const r of rows) {
      if (typeof r.id !== 'string') continue;
      await tx.runAsync(`INSERT OR IGNORE INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => r[c] ?? null));
    }
  }

  const photos = await photoRowsInTransaction(tx, file, mode, items, placed);

  // How the member logs library exercises (Add: only where the phone has nothing of its own). The counting went in first.
  // The file names no type = the library's own: for an exercise that this restore made (R-1330, copyLocal.ts `resolve`).
  for (const [ref, logType] of file.libraryEdits) {
    const r = parseRef(ref);
    if (!r || !r.library) continue;
    await tx.runAsync(
      mode === 'add'
        ? 'UPDATE exercises SET log_type = COALESCE(log_type, ?, ?) WHERE catalog_key = ?'
        : 'UPDATE exercises SET log_type = COALESCE(?, log_type, ?) WHERE catalog_key = ?',
      [logType, catalogEntry(r.key)?.type ?? null, r.key],
    );
  }

  // Hidden library exercises, by key → this phone's rows.
  const hidden: string[] = [];
  for (const ref of file.hiddenExercises) {
    const r = parseRef(ref);
    if (!r || !r.library) continue;
    const row = await tx.getFirstAsync<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ? ORDER BY rowid LIMIT 1', [r.key]);
    if (row) hidden.push(row.id);
  }
  const hiddenNow = await tx.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = 'hidden_exercises'");
  let keep: string[] = [];
  if (mode === 'add' && hiddenNow?.value) {
    try {
      const v: unknown = JSON.parse(hiddenNow.value);
      if (Array.isArray(v)) keep = v.filter((x): x is string => typeof x === 'string');
    } catch {
      keep = [];
    }
  }
  const allHidden = [...new Set([...keep, ...hidden])];
  if (mode === 'replace' || hidden.length > 0) await setMetaTx(tx, 'hidden_exercises', allHidden.length > 0 ? JSON.stringify(allHidden) : null);

  // The import marks that belong to the workouts.
  for (const key of BACKUP_META_KEYS) {
    // Every app that writes this file (MettleUp, ForgeAI 0.55.2) already runs the import clock repair
    // at each start, so its workouts are repaired even when the mark is missing (a phone that never
    // imported): never let the repair move them again.
    const v = key === 'import_clock_real_v1' ? file.meta[key] ?? '1' : file.meta[key];
    if (mode === 'replace') await setMetaTx(tx, key, typeof v === 'string' ? v : null);
    else if (typeof v === 'string' && (await tx.getFirstAsync<{ key: string }>('SELECT key FROM meta WHERE key = ?', [key])) == null) await setMetaTx(tx, key, v);
  }
  if (mode === 'replace') {
    // The restored data may be from before a one-time repair: they run again at the next start.
    await tx.runAsync(`DELETE FROM meta WHERE key IN (${RERUN_AFTER_RESTORE.map(() => '?').join(', ')})`, [...RERUN_AFTER_RESTORE]);
    // The cloud copy's memory no longer describes this phone (snapshot.ts does the same). R-1330: the book of how
    // exercises count stays: what the restore changed is a change made now, and the account's list hears it.
    const book = await readBook(tx);
    await forgetCopiedState(tx);
    if (book) await keepBook(tx, book);
  }

  // R-1153: pictures that no row names any more. They stay for an undo; a later start of the app removes them. The small
  // ones that a full picture replaced go right after this (`removeSmallerOnes`): here for an app that closes before that.
  const wasGone = new Map(placed.map((p) => [p.uri, p.gone ? p.before : null]));
  const small = photos.refilled
    .filter((x) => (x.kind === 'progress' || x.kind === 'workout') && wasGone.get(x.uri) !== x.before)
    .map((x) => photoFileName(x.before))
    .filter((n): n is string => n !== null);
  const before = [...picturesBefore, ...small];
  const named = before.length > 0 ? await namedPhotos(tx) : new Set<string>();
  const left = before.filter((n) => !named.has(n));
  if (left.length > 0) {
    const kept = await tx.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [RESTORE_OLD_FILES]);
    await writeNames(tx, RESTORE_OLD_FILES, [...namesOf(kept?.value ?? null), ...left]);
  }

  const kinds = (k: string): BackupItem[] => items.filter((i) => i[0] === k);
  return {
    workouts: applied.workouts,
    folders: kinds('r').length,
    routines: kinds('r').reduce((s, r) => s + (Array.isArray(r[2][2]) ? (r[2][2] as unknown[]).length : 0), 0),
    measurements: kinds('m').length + kinds('b').length,
    alreadyHere,
    skipped: applied.skipped.length,
    sessionIds: kinds('w').map((w) => w[1]),
    exerciseIds: applied.exerciseIds,
    ...photos,
  };
}

// ------------------------------------------------------------------ the whole restore

export interface RestoreProgress {
  step: 'photos' | 'data' | 'records';
  done: number;
  total: number;
}

export interface UndoToken {
  mode: RestoreMode;
  copy: SafetyCopy;
  sessionIds: string[];
  photoRows: { progress: string[]; workout: string[]; exercise: string[] };
  /** The files the restore added. Those that filled a row of this phone are in `refilled` only. */
  files: string[];
  /** R-1153: absent in an undo copy that an older version wrote. */
  refilled?: RefilledPhoto[];
  settings: SettingsBlob | null;
}

export type RestoreResult =
  | { kind: 'restored'; outcome: DbOutcome; photos: number; photosFailed: number; healthConnectWasOn: boolean; undo: UndoToken }
  | { kind: 'no-space'; needBytes: number; freeBytes: number };

export const RESTORE_SPARE_BYTES = 30 * 1024 * 1024;

const pause = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

/** What this phone holds now, for the choices (the sample member's workouts not counted). */
export async function phoneContents(): Promise<{ workouts: number; folders: number; measurements: number }> {
  const db = getDb();
  const r = await db.getFirstAsync<{ f: number; m: number }>(
    'SELECT (SELECT COUNT(*) FROM workout_plans) AS f, (SELECT COUNT(*) FROM body_weight) + (SELECT COUNT(*) FROM body_measurements) AS m',
  );
  return { workouts: await countOwnWorkouts().catch(() => 0), folders: r?.f ?? 0, measurements: r?.m ?? 0 };
}

/** What the phone has for one photo of the file. */
export interface PhotoLook {
  hasRow: boolean;
  /** The address its row names, or null. */
  before: string | null;
  /** The picture is surely not on the phone (`BackupIo.gone`). */
  gone: boolean;
  /** Its size, or null when it is not there or could not be read. */
  hereBytes: number | null;
  /** The size of the picture in the file. */
  fileBytes: number;
  /** The file has a workout or a photo that this phone has too. */
  sameMember: boolean;
}

/**
 * R-1153: does this photo of the file come in? One that could not be read counts as here. A smaller picture gives way
 * only for a progress or workout photo: its id belongs to one picture; an exercise or the profile may have another by now.
 * "Add" puts a profile photo in only from a file of this member, also when there is none: a face of another person never.
 * PURE.
 */
export function photoStep(kind: BackupPhoto['kind'], mode: RestoreMode, l: PhotoLook): 'bring' | 'skip' {
  if (kind === 'progress' || kind === 'workout') {
    if (!l.hasRow || l.gone) return 'bring';
    return l.hereBytes !== null && l.hereBytes < l.fileBytes ? 'bring' : 'skip';
  }
  if (mode === 'replace') return 'bring';
  if (l.before && !l.gone) return 'skip';
  return kind === 'exercise' || l.sameMember ? 'bring' : 'skip';
}

interface PhotosToBring {
  bring: PhotoToBring[];
  /** Left out: their workout is here under another id, from another import ("Add" only). */
  otherWorkout: number;
}

/** The photos a restore copies in: those whose picture the phone does not have. Only looks, writes nothing. */
async function photosToBring(io: BackupIo, opened: OpenedBackup, mode: RestoreMode): Promise<PhotosToBring> {
  const db = getDb();
  const { file } = opened;
  const own = async (sql: string): Promise<Map<string, string>> => new Map((await db.getAllAsync<{ id: string; uri: string }>(sql)).map((r) => [r.id, r.uri]));
  const progress = await own('SELECT id, uri FROM progress_photos');
  const workout = await own('SELECT id, uri FROM workout_photos');
  const profile = (await db.getFirstAsync<{ uri: string | null }>('SELECT photo_uri AS uri FROM user_profile LIMIT 1'))?.uri || null;
  const media = new Map<string, string | null>();
  for (const e of await db.getAllAsync<{ id: string; catalog_key: string | null; uri: string | null }>('SELECT id, catalog_key, media_uri AS uri FROM exercises ORDER BY rowid')) {
    media.set(`x:${e.id}`, e.uri);
    // The first row of a library key, as `exerciseIdOf` finds it.
    if (e.catalog_key && !media.has(`c:${e.catalog_key}`)) media.set(`c:${e.catalog_key}`, e.uri);
  }
  const here = (uri: string): string => rebasePath(uri, io.docDir);
  const all = [...progress.values(), ...workout.values(), ...media.values(), profile].filter((u): u is string => !!u).map(here);
  const gone = all.length > 0 ? await io.gone([...new Set(all)]) : new Set<string>();
  const workouts = new Set((await db.getAllAsync<{ id: string }>('SELECT id FROM workout_sessions')).map((r) => r.id));
  const sameMember =
    file.items.some((i) => i[0] === 'w' && workouts.has(i[1])) ||
    file.photos.some((p) => (p.kind === 'progress' && progress.has(p.id)) || (p.kind === 'workout' && workout.has(p.id)));

  // "Add": a photo needs its workout, here already or coming in now. Without it the photo takes no room and is not unpacked.
  const inFile = new Set(file.items.filter((i) => i[0] === 'w').map((i) => i[1]));
  const hasWorkout = (p: BackupPhoto): boolean => !!p.sessionId && workouts.has(p.sessionId);
  const plan = mode === 'add' && file.photos.some((p) => p.kind === 'workout' && !hasWorkout(p)) ? planAdd(file.items, await readLocalItems(db)).apply : [];
  const comingIn = new Set(plan.filter((i) => i[0] === 'w').map((i) => i[1]));

  const out: PhotosToBring = { bring: [], otherWorkout: 0 };
  const seen = new Set<string>();
  for (const photo of file.photos) {
    const { kind } = photo;
    if (kind === 'exercise' && photo.ref == null) continue;
    const key = kind === 'profile' ? kind : `${kind} ${kind === 'exercise' ? photo.ref : photo.id}`;
    if (seen.has(key)) continue; // a second entry for the same photo: the first counts
    seen.add(key);
    const row = kind === 'progress' ? progress.get(photo.id) : kind === 'workout' ? workout.get(photo.id) : kind === 'exercise' ? media.get(photo.ref ?? '') : profile;
    const before = row || null;
    const isGone = before !== null && gone.has(here(before));
    const look: PhotoLook = {
      hasRow: row !== undefined && row !== null,
      before,
      gone: isGone,
      hereBytes: before !== null && !isGone ? io.fileSize(here(before)) : null,
      fileBytes: opened.entries.get(photo.file)?.size ?? 0,
      sameMember,
    };
    if (photoStep(kind, mode, look) === 'skip') continue;
    if (mode === 'add' && kind === 'workout' && !hasWorkout(photo) && !comingIn.has(photo.sessionId ?? '')) {
      if (inFile.has(photo.sessionId ?? '')) out.otherWorkout++;
      continue;
    }
    out.bring.push({ photo, before, gone: isGone });
  }
  return out;
}

const bytesOf = (opened: OpenedBackup, bring: readonly PhotoToBring[]): number => bring.reduce((s, b) => s + (opened.entries.get(b.photo.file)?.size ?? 0), 0);

/** R-1153: always a new name, so a file of this phone is never written over. */
function destFor(io: BackupIo, p: BackupPhoto): string {
  const ext = photoExt(p.file);
  const name = `${safeId(p.id) ?? uuid()}-${uuid().slice(0, 8)}.${ext}`;
  if (p.kind === 'progress') return `${io.docDir}progress-photos/${name}`;
  if (p.kind === 'workout') return `${io.docDir}workout-photos/${name}`;
  if (p.kind === 'exercise') return `${io.docDir}exercise-media/${uuid()}.${photoExt(p.file, p.mediaType === 'video')}`;
  return `${io.docDir}profile-photo/${uuid()}.${ext}`;
}

/**
 * A new phone on the welcome screen has no profile yet: make it from the backup's (the welcome's
 * own path: the profile row and the exercise library), so the restore has a member to restore into.
 */
export async function ensureProfileFor(file: BackupFile, mark: number = eraseMark()): Promise<void> {
  if (await hasMemberProfile()) return;
  const u = file.items.find((i) => i[0] === 'u');
  const p = u ? unpackProfile(itemData(u)) : null;
  const goal = p && ['muscle', 'fat_loss', 'strength', 'general'].includes(p.goal) ? (p.goal as 'muscle') : 'general';
  const experience = p && ['beginner', 'intermediate', 'advanced'].includes(p.experience) ? (p.experience as 'beginner') : 'beginner';
  await completeOnboarding({
    name: p?.name?.trim() || 'Member',
    phoneE164: null,
    goal,
    experience,
    age: p?.age ?? 0,
    heightCm: p?.height_cm ?? 0,
    gymName: '',
    bodyWeightKg: null,
    targets: { calorieTarget: p?.calorie_target ?? 0, proteinTargetG: p?.protein_target_g ?? 0, carbsTargetG: p?.carbs_target_g ?? 0, fatTargetG: p?.fat_target_g ?? 0 },
  }, mark);
}

interface RestoreOptions {
  settings: SettingsIo;
  onProgress?: (p: RestoreProgress) => void;
  mark?: number;
  /** A Google Drive restore: the id its undo copy has. What it adds is then kept with its data (`addedByRun`). */
  undoRun?: string;
}

/** One restore at a time in the app's process: a second one would look at the phone while the first is half in. */
let running = false;

export function stopIfRestoring(): void {
  if (running) throw new RestoreRunningError();
}

/**
 * `mark` = the erase mark at the member's tap (R-1132); without it, the mark now. Throws PhoneErasedError after an erase,
 * RestoreRunningError while another restore runs (then nothing was looked at or changed).
 */
export async function restoreBackup(io: BackupIo, opened: OpenedBackup, mode: RestoreMode, o: RestoreOptions): Promise<RestoreResult> {
  stopIfRestoring();
  running = true;
  try {
    return await restoreOnly(io, opened, mode, o);
  } finally {
    doneWriting();
    running = false;
  }
}

async function restoreOnly(io: BackupIo, opened: OpenedBackup, mode: RestoreMode, o: RestoreOptions): Promise<RestoreResult> {
  const { file } = opened;
  const mark = o.mark ?? eraseMark();
  // R-1153: what an earlier restore left behind goes first; then the rows name the app's present folder (a failure of
  // that ends the restore here, with nothing changed).
  await sweepNewFiles(io).catch((e: unknown) => console.warn('[backup] the photos of an earlier restore stay until the next start', e));
  await rebasePhotoPaths(io.docDir);
  // Room first: nothing is written (not even a new phone's profile) when the photos would not fit.
  const { bring, otherWorkout } = await photosToBring(io, opened, mode);
  const needBytes = bytesOf(opened, bring);
  const free = io.freeBytes();
  if (free != null && needBytes + RESTORE_SPARE_BYTES > free) return { kind: 'no-space', needBytes: needBytes + RESTORE_SPARE_BYTES, freeBytes: free };
  const madeProfile = !(await hasMemberProfile());
  await ensureProfileFor(file, mark);
  const runId = o.undoRun ?? uuid();
  try {
    const r = await restoreWithProfile(io, opened, mode, o, bring, mark, runId);
    if (r.kind === 'restored') r.outcome.photosOtherWorkout += otherWorkout;
    return r;
  } catch (e) {
    // A new phone's restore that failed: back to the welcome screen as it was (no "Member" left behind). R-1153: not
    // when this run's data is in.
    if (madeProfile && mark === eraseMark()) {
      await enqueueWrite(async () => {
        stopIfErased(mark);
        await getDb().runAsync("DELETE FROM user_profile WHERE NOT EXISTS (SELECT 1 FROM meta WHERE key = 'restore_done' AND value = ?)", [runId]);
      }).catch((err: unknown) =>
        console.warn('[backup] the profile made for a failed restore could not be removed', err),
      );
    }
    throw e;
  }
}

/** Free space a restore needs for its photos, or null when it fits. */
export async function restoreRoomShort(io: BackupIo, opened: OpenedBackup, mode: RestoreMode): Promise<{ needBytes: number; freeBytes: number } | null> {
  const needBytes = bytesOf(opened, (await photosToBring(io, opened, mode)).bring) + RESTORE_SPARE_BYTES;
  const free = io.freeBytes();
  return free != null && needBytes > free ? { needBytes, freeBytes: free } : null;
}

/** After an error at the end of the transaction: is this run's data in? */
async function dataIsIn(runId: string): Promise<'yes' | 'no' | 'unknown'> {
  try {
    return (await getMeta(RESTORE_DONE)) === runId ? 'yes' : 'no';
  } catch (e) {
    console.warn('[ForgeErr] backup: not known if the restore is in; its photos stay until the next start', e);
    return 'unknown';
  }
}

/**
 * R-1153: the small copy of a progress or workout photo, once its row names the full picture. Only a file in our own
 * folder, that can be read, is smaller, and that no row names. Never throws.
 */
async function removeSmallerOnes(io: BackupIo, refilled: readonly RefilledPhoto[]): Promise<void> {
  const old = refilled.filter((x) => (x.kind === 'progress' || x.kind === 'workout') && photoFileName(x.before) !== null);
  if (old.length === 0) return;
  try {
    const named = await namedPhotos();
    for (const x of old) {
      const uri = rebasePath(x.before, io.docDir);
      const was = io.fileSize(uri);
      const now = io.fileSize(x.uri);
      if (was !== null && now !== null && was < now && !named.has(photoFileName(uri) ?? '')) io.remove(uri);
    }
  } catch (e) {
    console.warn('[backup] the smaller copies of the photos stay', e);
  }
}

/** What a restore added beside the database's own rows, and the settings it replaced: what an undo has to take away. */
export type RestoreAdded = Required<Pick<UndoToken, 'photoRows' | 'files' | 'refilled' | 'settings'>>;

/**
 * What the Google Drive restore `run` added, as its own transaction kept it: for an undo copy that was written before the
 * restore and never heard of its end (the app was closed right after the data was in). Null when there is none of that
 * run. Throws when it cannot be read.
 */
export async function addedByRun(run: string): Promise<RestoreAdded | null> {
  const raw = await getMeta(RESTORE_ADDED);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { run?: unknown; added?: RestoreAdded } | null;
    return v?.run === run && v.added ? v.added : null;
    // unread-ok: it was read, but it is damaged; the undo then deletes no photo, and says so here
  } catch (e) {
    console.warn('[backup] what the restore added is damaged; its photos stay', e);
    return null;
  }
}

/** The undo copy knows it now, or the undo is over. Never throws. */
export async function forgetAddedByRun(): Promise<void> {
  await enqueueWrite(async () => {
    await getDb().runAsync('DELETE FROM meta WHERE key = ?', [RESTORE_ADDED]);
  }).catch((e: unknown) => console.warn('[backup] what the restore added stays in the database', e));
}

async function restoreWithProfile(
  io: BackupIo,
  opened: OpenedBackup,
  mode: RestoreMode,
  o: RestoreOptions,
  bring: PhotoToBring[],
  mark: number,
  runId: string,
): Promise<RestoreResult> {
  const { file } = opened;

  const copy = await takeSafetyCopy();
  const oldSettings = mode === 'replace' ? await o.settings.read() : null;

  // 1. The pictures, out of the ZIP, a chunk at a time.
  // R-1153: their names are kept first, so a restore that is closed half way leaves nothing behind for ever.
  const coming: PlacedPhoto[] = bring.map((b) => ({ ...b, uri: destFor(io, b.photo) }));
  const newNames = coming.map((c) => photoFileName(c.uri)).filter((n): n is string => n !== null);
  await noteNewFiles(newNames, mark);
  const placed: PlacedPhoto[] = [];
  let failed = 0;
  if (coming.length > 0) {
    const h = io.openRead(opened.uri);
    try {
      const src: ZipSource = { size: h.size, readAt: (off, n) => h.readAt(off, n) };
      for (const [i, c] of coming.entries()) {
        if (mark !== eraseMark()) break; // R-1132: no more files; the database step below stops and removes these
        o.onProgress?.({ step: 'photos', done: i, total: coming.length });
        const entry = opened.entries.get(c.photo.file);
        if (!entry) {
          failed++;
          continue;
        }
        const dest = c.uri;
        try {
          io.mkdir(dest.slice(0, dest.lastIndexOf('/') + 1));
          const w = io.openWrite(dest);
          try {
            await copyEntry(src, entry, async (chunk) => {
              w.write(chunk);
              await pause(); // a long video never freezes the screen
            });
          } finally {
            w.close();
          }
          placed.push(c);
        } catch (e) {
          console.warn('[backup] a photo could not be put back', e);
          io.remove(dest);
          failed++;
        }
        await pause();
      }
    } finally {
      h.close();
    }
  }

  // 2. The database, in one go.
  o.onProgress?.({ step: 'data', done: 0, total: 1 });
  const end: { outcome: DbOutcome | null } = { outcome: null };
  const addedOf = (r: DbOutcome): RestoreAdded => {
    const not = new Set([...r.unused, ...r.refilled.map((x) => x.uri)]);
    return { photoRows: r.photoRows, files: placed.map((p) => p.uri).filter((u) => !not.has(u)), refilled: r.refilled, settings: oldSettings };
  };
  // R-1132 (C-67): a close of the app before the records are worked out: they are worked out after the next start.
  const recordsDone = await holdRecordsRebuild();
  try {
    await enqueueWrite(async () => {
      // R-1132: the phone was erased while the photos were unpacked: nothing is put back (the catch removes them).
      stopIfErased(mark);
      await exclusiveWrite(async (tx) => {
        const r = await restoreInTransaction(tx, file, mode, placed);
        if (o.undoRun) await setMetaTx(tx, RESTORE_ADDED, JSON.stringify({ run: runId, added: addedOf(r) }));
        await setMetaTx(tx, RESTORE_DONE, runId); // the last write: this mark is there = the data is in
        end.outcome = r;
      });
    });
  } catch (e) {
    doneWriting();
    const isIn = end.outcome === null ? 'no' : await dataIsIn(runId);
    if (isIn !== 'yes') {
      if (end.outcome === null) for (const p of placed) io.remove(p.uri);
      // Not known: every new photo and their list stay; the next start removes those that no row names.
      if (isIn === 'no') await sweepNewFiles(io, newNames).catch((err: unknown) => console.warn('[backup] the new photos stay until the next start', err));
      await recordsDone(isIn === 'no'); // 'no': nothing came in
      throw e;
    }
    console.warn('[ForgeErr] backup: the database gave an error after the restore was in; it goes on', e);
  }
  const outcome = end.outcome;
  if (!outcome) throw new Error('restore transaction ended without a result');
  doneWriting();
  for (const u of outcome.unused) io.remove(u);
  const usedFiles = placed.map((p) => p.uri).filter((u) => !outcome.unused.includes(u));
  await removeSmallerOnes(io, outcome.refilled);
  // Only what a row names now: a photo that was not used and could not be removed goes at the next start.
  await dropNewFiles(usedFiles.map(photoFileName).filter((n): n is string => n !== null));

  // 3. Records from the sets (Replace: every exercise, as all records went). The data is in: from here on an error is no
  // failed restore ("Nothing was changed"). Only an erase meanwhile still ends it.
  o.onProgress?.({ step: 'records', done: 0, total: 1 });
  try {
    stopIfErased(mark);
    let ids = outcome.exerciseIds;
    if (mode === 'replace') {
      const all = await getDb().getAllAsync<{ exercise_id: string }>('SELECT DISTINCT exercise_id FROM set_entries');
      ids = [...new Set([...ids, ...all.map((r) => r.exercise_id)])];
    }
    // R-764: a failed rebuild waits in the outbox and is tried again (logged); never throws.
    stopIfErased(mark);
    if (ids.length > 0) await rebuildRecordsSoon(ids);
  } catch (e) {
    await recordsDone(false); // the data is in, its records are not right: the note stays, and they are tried again
    if (e instanceof PhoneErasedError) throw e;
    console.warn('[ForgeErr] backup: the records after a restore were not worked out (tried again later)', e);
  }
  await recordsDone();
  stopIfErased(mark);

  // 4. Settings (Replace only: Add keeps the phone's own).
  let healthConnectWasOn = false;
  if (mode === 'replace') {
    healthConnectWasOn = await o.settings
      .apply(file.settings, { fromBackup: true, mark })
      .then((r) => r.healthConnectWasOn)
      .catch((e: unknown) => {
        console.warn('[backup] settings not all put back', e);
        return false;
      });
    stopIfErased(mark);
  }

  return {
    kind: 'restored',
    outcome,
    photos: usedFiles.length,
    photosFailed: failed,
    healthConnectWasOn,
    undo: { mode, copy, sessionIds: outcome.sessionIds, ...addedOf(outcome) },
  };
}

/**
 * R-1153: after an undo put the old rows back: a row of an exercise or the profile whose picture was gone names the
 * picture that the file brought. A row the member changed since, and a line whose new file is gone, stay as they are.
 */
export async function putBackRefilled(io: BackupIo, refilled: readonly RefilledPhoto[], mark: number): Promise<void> {
  const lines = refilled
    .filter((x) => x.kind === 'exercise' || x.kind === 'profile')
    .map((x) => ({ ...x, uri: rebasePath(x.uri, io.docDir), before: rebasePath(x.before, io.docDir) }));
  if (lines.length === 0) return;
  const gone = await io.gone(lines.map((x) => x.uri));
  await enqueueWrite(async () => {
    stopIfErased(mark);
    const db = getDb();
    await inOneStep(async () => {
      for (const x of lines) {
        if (gone.has(x.uri)) continue;
        const row =
          x.kind === 'exercise'
            ? await db.getFirstAsync<{ uri: string | null }>('SELECT media_uri AS uri FROM exercises WHERE id = ?', [x.id])
            : await db.getFirstAsync<{ uri: string | null }>('SELECT photo_uri AS uri FROM user_profile LIMIT 1');
        if (!row?.uri || rebasePath(row.uri, io.docDir) !== x.before) continue;
        if (x.kind === 'exercise') await db.runAsync('UPDATE exercises SET media_uri = ?, media_type = ? WHERE id = ?', [x.uri, x.mediaType, x.id]);
        else await db.runAsync('UPDATE user_profile SET photo_uri = ?', [x.uri]);
      }
    });
  });
}

/** Put the phone back as it was before the restore (while the member is still on the screen). */
export async function undoRestore(io: BackupIo, t: UndoToken, settings: SettingsIo): Promise<{ keptNewer: number }> {
  const mark = t.copy.mark ?? eraseMark(); // R-1132: erased since the restore: nothing is put back
  const r = await restoreSafetyCopy(t.copy, { importedSessionIds: t.sessionIds });
  await enqueueWrite(async () => {
    stopIfErased(mark);
    const db = getDb();
    await inOneStep(async () => {
      for (const id of t.photoRows.progress) await db.runAsync('DELETE FROM progress_photos WHERE id = ?', [id]);
      for (const id of t.photoRows.workout) await db.runAsync('DELETE FROM workout_photos WHERE id = ?', [id]);
    });
    // Exercise pictures: the safety copy put each exercise row back with its own picture already.
  });
  await putBackRefilled(io, t.refilled ?? [], mark);
  for (const f of t.files) io.remove(f);
  if (t.settings) await settings.apply(t.settings, { mark }).catch((e: unknown) => console.warn('[backup] settings not all put back on undo', e));
  return r;
}
