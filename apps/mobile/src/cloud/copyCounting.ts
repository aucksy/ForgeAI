/**
 * R-1330: how the member counts and logs LIBRARY exercises, kept for the account copy, so that totals stay the same on a
 * new phone. A set without its own counting is read the way its exercise counts; the copy sends sets and own exercises,
 * never a library row, so a new phone read such a set the library's way (24 kg x 10 as typed became 480 kg).
 *
 * The phone keeps ONE meta row for it (COPY_COUNTING_KEY), "the book":
 *   list  the rows of the account's item (pack.ts COUNTING_ID), also those this phone did not use or does not know. The
 *         item is packed from this list and from nothing else, so a phone never sends a shorter list than it read.
 *   here  how this phone counted and logged each exercise at the last look, null where it equals the library of this app
 *         version. Only a difference to it is a change of the member. A setting taken from the account is written here at
 *         once, so a phone that only received it never counts as the one that changed it.
 *   unsent  the refs of `list` whose change on this phone has not reached the account yet (joinWithAccount).
 *
 * Two lists are joined per exercise, the newest change wins (joinLists). A bring-back uses the list only for exercises
 * without sets on this phone (takeCounting). Every function runs inside the caller's job in the app's write queue.
 */
import type { SQLiteDatabase } from 'expo-sqlite';

import { catalogEntry } from '@/tracker/catalog/exerciseCatalog';
import type { CatalogEntry } from '@/tracker/catalog/types';
import { countingOf } from '@/tracker/db/exerciseInfo';
import { isLoadMode, isLogType, type LogType } from '@/tracker/engine/logTypes';

import { COPY_COUNTING_KEY } from './accountMeta';
import { COUNTING_ID, packCounting, parseRef, unpackCounting, type CountingRow } from './pack';

type Tx = Pick<SQLiteDatabase, 'runAsync' | 'getAllAsync' | 'getFirstAsync'>;

/** [loadMode, logType], null = the library's own. */
type Setting = [string | null, string | null];

export interface CountingBook {
  list: CountingRow[];
  /** By library key. */
  here: Record<string, Setting>;
  unsent: string[];
}

interface LibraryRow {
  id: string;
  catalog_key: string;
  load_mode: string | null;
  log_type: string | null;
}

const libraryType = (entry: CatalogEntry | null): LogType => entry?.type ?? 'weight_reps';

/** A setting with null where it equals the library of this app version. PURE. */
function nullForm([loadMode, logType]: Setting, entry: CatalogEntry | null): Setting {
  return [loadMode === countingOf(null, entry) ? null : loadMode, logType === libraryType(entry) ? null : logType];
}

/** How the app reads this row now (exerciseInfo.ts resolveExercise), in the null form. PURE. */
function settingOf(row: Pick<LibraryRow, 'load_mode' | 'log_type'>, entry: CatalogEntry | null): Setting {
  return nullForm([countingOf(row.load_mode, entry), isLogType(row.log_type) ? row.log_type : 'weight_reps'], entry);
}

/** The library rows of this phone, the first one of each key. */
async function libraryRows(tx: Tx): Promise<LibraryRow[]> {
  const rows = await tx.getAllAsync<LibraryRow>('SELECT id, catalog_key, load_mode, log_type FROM exercises WHERE catalog_key IS NOT NULL ORDER BY rowid');
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.catalog_key) && seen.add(r.catalog_key));
}

/** The library keys that have at least one set on this phone. */
export async function keysWithSets(tx: Tx): Promise<Set<string>> {
  const rows = await tx.getAllAsync<{ catalog_key: string }>(
    'SELECT DISTINCT catalog_key FROM exercises WHERE catalog_key IS NOT NULL AND id IN (SELECT exercise_id FROM set_entries)',
  );
  return new Set(rows.map((r) => r.catalog_key));
}

/** The book's two parts from its stored text, or null for a missing or damaged one. PURE. */
function parseBook(raw: string | null | undefined): CountingBook | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { list?: unknown; here?: unknown; unsent?: unknown } | null;
    const list = unpackCounting(JSON.stringify(v?.list ?? null));
    if (!v || !list || typeof v.here !== 'object' || v.here === null || Array.isArray(v.here)) return null;
    const here: Record<string, Setting> = {};
    for (const [key, s] of Object.entries(v.here as Record<string, unknown>)) {
      if (!Array.isArray(s)) return null;
      here[key] = [typeof s[0] === 'string' ? s[0] : null, typeof s[1] === 'string' ? s[1] : null];
    }
    return { list, here, unsent: Array.isArray(v.unsent) ? v.unsent.filter((r): r is string => typeof r === 'string') : [] };
  } catch (e) {
    console.warn('[cloud copy] the list of how library exercises count could not be read on this phone; it is made again', e);
    return null;
  }
}

const bookText = (book: CountingBook): string =>
  `{"list":${packCounting(book.list)},"here":${JSON.stringify(book.here)}${book.unsent.length > 0 ? `,"unsent":${JSON.stringify(book.unsent)}` : ''}}`;

async function storedBook(tx: Tx): Promise<string | null> {
  return (await tx.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [COPY_COUNTING_KEY]))?.value ?? null;
}

/** This phone's book; null when it is missing (never made, or the copy records were forgotten) or damaged. */
export async function readBook(tx: Tx): Promise<CountingBook | null> {
  return parseBook(await storedBook(tx));
}

/** Written only when its text changed. */
export async function saveBook(tx: Tx, book: CountingBook): Promise<void> {
  const text = bookText(book);
  if (text === (await storedBook(tx))) return;
  await tx.runAsync('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [COPY_COUNTING_KEY, text]);
}

/**
 * Write what the member changed since the last look into the book, with the time `at`. Looks at the library exercises with
 * sets here and at those it already knows; the setting of an exercise that was never logged is not told to the account.
 * No book yet (the first run after the update, a sign-in, a restore): the time is unknown, so 1, and the item's copy
 * record goes too: a missing book never reads as "the member deleted the list".
 */
export async function noteChanges(tx: Tx, at: number): Promise<CountingBook> {
  const known = await readBook(tx);
  if (!known) await tx.runAsync("DELETE FROM cloud_copy_state WHERE kind = 'p' AND item_id = ?", [COUNTING_ID]);
  const book: CountingBook = known ?? { list: [], here: {}, unsent: [] };
  const held = await keysWithSets(tx);
  const list = new Map(book.list.map((r) => [r[1], r]));
  for (const row of await libraryRows(tx)) {
    const key = row.catalog_key;
    if (!held.has(key) && !(key in book.here)) continue;
    const entry = catalogEntry(key);
    const now = settingOf(row, entry);
    // The library itself may have changed since the last look: both sides in the null form of this app version.
    const before = nullForm(book.here[key] ?? [null, null], entry);
    if (now[0] === before[0] && now[1] === before[1]) continue;
    const ref = `c:${key}`;
    const old = list.get(ref);
    if (old && now[0] === (old[2] ?? null) && now[1] === (old[3] ?? null)) {
      book.here[key] = now; // the list says so already
      continue;
    }
    const changedAt = known ? Math.max(at, old ? old[0] + 1 : 1) : 1;
    list.set(ref, [changedAt, ref, now[0], now[1], ...(old ? old.slice(4) : [])]);
    if (!book.unsent.includes(ref)) book.unsent.push(ref);
    book.here[key] = now;
  }
  book.list = [...list.values()];
  await saveBook(tx, book);
  return book;
}

/** Two lists as one. Per exercise the newest change wins; at the same time the account's row (`theirs`). PURE. */
export function joinLists(mine: readonly CountingRow[], theirs: readonly CountingRow[]): CountingRow[] {
  const out = new Map(mine.map((r) => [r[1], r]));
  for (const r of theirs) {
    const own = out.get(r[1]);
    if (!own || r[0] >= own[0]) out.set(r[1], r);
  }
  return [...out.values()];
}

/**
 * This phone's list joined with the account's item (its `rows`, last changed at `editedAt`). A phone whose date runs ahead
 * writes rows of a far later time, and those would win for ever (design D9.12). The server keeps the ITEM's time at most a
 * day ahead, and no row is newer than the item it came in. So the account's rows are read with the item's time at most;
 * and a row of this phone that is later than the item, but was sent before (not in `unsent`), gives way to the account's.
 * PURE.
 */
export function joinWithAccount(mine: readonly CountingRow[], unsent: readonly string[], rows: readonly CountingRow[], editedAt: number): CountingRow[] {
  const theirs = rows.map((r): CountingRow => (r[0] > editedAt ? [editedAt, r[1], ...r.slice(2)] : r));
  const listed = new Set(theirs.map((r) => r[1]));
  return joinLists(mine.filter((r) => r[0] <= editedAt || !listed.has(r[1]) || unsent.includes(r[1])), theirs);
}

/** The account has this list now (`data`, as sent): its rows are no longer unsent, unless one changed here meanwhile. */
export async function markListSent(tx: Tx, data: string | null): Promise<void> {
  const book = await readBook(tx);
  if (!book || book.unsent.length === 0) return;
  const sent = new Set(((data && unpackCounting(data)) || []).map((r) => JSON.stringify(r)));
  const waits = new Set(book.list.filter((r) => !sent.has(JSON.stringify(r))).map((r) => r[1]));
  await saveBook(tx, { ...book, unsent: book.unsent.filter((ref) => waits.has(ref)) });
}

/** Join the account's item into this phone's book, and give the book. */
export async function joinRows(tx: Tx, rows: readonly CountingRow[], editedAt: number): Promise<CountingBook> {
  const book = (await readBook(tx)) ?? (await noteChanges(tx, 1));
  book.list = joinWithAccount(book.list, book.unsent, rows, editedAt);
  await saveBook(tx, book);
  return book;
}

/**
 * Use the list on this phone, for each library exercise that is here and has no set here (`held` = the keys that have one,
 * read before the bring-back writes). An exercise with sets is never touched: its totals would change. An unknown value,
 * of a newer app, leaves its field alone. `only`: this one key. Returns the exercises it wrote.
 */
export async function takeCounting(tx: Tx, book: CountingBook, held: ReadonlySet<string>, only?: string): Promise<string[]> {
  const taken: string[] = [];
  if (book.list.length === 0) return taken;
  const byKey = new Map((await libraryRows(tx)).map((r) => [r.catalog_key, r]));
  for (const [, ref, loadMode = null, logType = null] of book.list) {
    const p = parseRef(ref);
    if (!p?.library || held.has(p.key) || (only !== undefined && p.key !== only)) continue;
    const row = byKey.get(p.key);
    if (!row) continue;
    const entry = catalogEntry(p.key);
    const next = {
      load_mode: loadMode === null || isLoadMode(loadMode) ? loadMode : row.load_mode,
      log_type: logType === null ? libraryType(entry) : isLogType(logType) ? logType : row.log_type,
    };
    await tx.runAsync('UPDATE exercises SET load_mode = ?, log_type = ? WHERE id = ?', [next.load_mode, next.log_type, row.id]);
    book.here[p.key] = settingOf(next, entry);
    taken.push(row.id);
  }
  await saveBook(tx, book);
  return taken;
}

/**
 * After a restore that replaced this phone's data (design D9.11): the book from before it (`book`) stays, so the next look
 * tells the account's list what the restore changed, as a change made now. Not for an exercise without sets in the restored
 * data: it is as one that was never logged, and the workouts that the account brings back count the account's way.
 */
export async function keepBook(tx: Tx, book: CountingBook): Promise<void> {
  const held = await keysWithSets(tx);
  for (const row of await libraryRows(tx)) {
    const key = row.catalog_key;
    if (held.has(key) || !(key in book.here)) continue;
    const entry = catalogEntry(key);
    const now = settingOf(row, entry);
    const before = nullForm(book.here[key], entry);
    if (now[0] !== before[0] || now[1] !== before[1]) delete book.here[key];
  }
  await saveBook(tx, book);
}

/**
 * After a bring-back (design D9.10): an exercise that got its FIRST sets from the account, has no row in the list, and has
 * a setting of its own here. That setting was never told (noteChanges). It goes into `here` as it is, so the next look does
 * not take it for a change made now, which would change those workouts on every later phone.
 */
export async function noteBroughtBack(tx: Tx, book: CountingBook, held: ReadonlySet<string>): Promise<void> {
  const listed = new Set(book.list.map((r) => r[1]));
  const now = await keysWithSets(tx);
  for (const row of await libraryRows(tx)) {
    const key = row.catalog_key;
    if (held.has(key) || !now.has(key) || listed.has(`c:${key}`)) continue;
    const setting = settingOf(row, catalogEntry(key));
    if (setting[0] !== null || setting[1] !== null) book.here[key] = setting;
  }
  await saveBook(tx, book);
}
