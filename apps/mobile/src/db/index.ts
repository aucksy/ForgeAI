import * as SQLite from 'expo-sqlite';

import { DDL, SCHEMA_VERSION } from '@/db/schema';
import { startupStep } from '@/db/startupError';

/** The database file's name. expo-sqlite keeps it in `<documentDirectory>SQLite/` on Android. */
export const DB_NAME = 'forgeai.db';

/** `meta` key: when the app first opened its database on this phone (ms since 1970, as text). */
export const FIRST_RUN_KEY = 'first_run_at';

/**
 * Single shared database handle. `getDb()` is safe to call from anywhere;
 * `initDb()` must complete once (root layout awaits it) before screens render.
 * Nothing is seeded automatically (Phase O2 / W1): a real member starts EMPTY via
 * src/onboarding, and the demo seed runs only on an explicit "Load demo data".
 */

let db: SQLite.SQLiteDatabase | null = null;
let initPromise: Promise<SQLite.SQLiteDatabase> | null = null;
/** R-1287: only the test build sets this (app/_layout.tsx, lib/qaSteady.ts): a slow phone, whose reads wait. */
let slowReads: ((own: SQLite.SQLiteDatabase) => SQLite.SQLiteDatabase) | null = null;

export function setSlowReads(fn: ((own: SQLite.SQLiteDatabase) => SQLite.SQLiteDatabase) | null): void {
  slowReads = fn;
}

export function getDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('DB not initialised — initDb() must be awaited first');
  return slowReads ? slowReads(db) : db;
}

export async function initDb(): Promise<SQLite.SQLiteDatabase> {
  if (initPromise) return initPromise;
  let attempt: Promise<SQLite.SQLiteDatabase> | null = null;
  attempt = (async () => {
    let handle: SQLite.SQLiteDatabase | null = null;
    try {
      // DS-08: each failure comes out tagged with its step, so the error screen can tell
      // "could not open" from "an upgrade step failed".
      handle = await startupStep('open', async () => {
        // R-1051: always our own native link. Without this, expo-sqlite 56 hands back a database it
        // has cached for the same file, which can outlive the JS that used it (a reload, a quick
        // restart) and then fail its first read with "doesn't contain valid id".
        // F443 (20 Dec 2026): the real cause of the stale link was expo-modules-core's unlocked read on Android,
        // patched in scripts/patch-native.js; this own link and the one reopen at start stay as safety nets.
        const h = await SQLite.openDatabaseAsync(DB_NAME, { useNewConnection: true });
        // If the pragmas fail, this handle is already open — close it below.
        handle = h;
        await h.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
        return h;
      });
      const opened = handle;
      await startupStep('upgrade', () =>
        opened.withExclusiveTransactionAsync(async (tx) => {
          await tx.execAsync(DDL);
          await tx.runAsync(
            `INSERT INTO meta(key, value) VALUES('schema_version', ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
            [String(SCHEMA_VERSION)],
          );
          // MettleUp 0.56.0: when this app first ran on this phone (never overwritten). "Send past
          // workouts" sends only workouts started after it by default: older ones came from the
          // old ForgeAI app, which may have put them in Health Connect already (healthConnect.ts).
          await tx.runAsync(
            `INSERT INTO meta(key, value) VALUES('${FIRST_RUN_KEY}', ?)
             ON CONFLICT(key) DO NOTHING`,
            [String(Date.now())],
          );
        }),
      );
      db = opened;
      return opened;
    } catch (e) {
      // DS-08 / SH-11: never remember a FAILED open — the next initDb() (the error screen's
      // "Try again") must really try again, not hand back the same rejection forever.
      if (initPromise === attempt) initPromise = null;
      const h = handle as SQLite.SQLiteDatabase | null;
      if (h) await h.closeAsync().catch(() => undefined);
      throw e;
    }
  })();
  initPromise = attempt;
  return initPromise;
}

/**
 * Forget the shared handle so the next `initDb()` opens the database afresh (the start-up
 * error screen's "Try again"). Closes the old handle if there is one; a close that fails is
 * ignored — the handle is being thrown away either way. Never call this while screens that
 * use `getDb()` are mounted: it is for the start-up error screen only.
 */
export async function resetDb(): Promise<void> {
  const old = db;
  const pending = initPromise;
  db = null;
  initPromise = null;
  const handle = old ?? (pending ? await pending.catch(() => null) : null);
  if (handle) await handle.closeAsync().catch(() => undefined);
}

/**
 * R-1051: the handle lost its link to its native database. The words come from expo-sqlite 56 on
 * Android (checked in the start-up test; re-check them when expo-sqlite changes). A locked, full
 * or SQL error is a different problem and never matches.
 */
export function isStaleDbHandle(e: unknown): boolean {
  let text = '';
  for (let c: unknown = e, i = 0; c instanceof Error && i < 5; c = (c as { cause?: unknown }).cause, i++) {
    text += `${c.message}\n`;
  }
  return /doesn't contain valid id|cannot be cast to type class expo\.modules\.sqlite\.NativeDatabase/i.test(text);
}

/**
 * R-1051: let a stale handle go and open the database again. Start-up only (the same rule as
 * `resetDb`): nothing that holds a `getDb()` handle may be running.
 */
export async function reopenDb(): Promise<SQLite.SQLiteDatabase> {
  await resetDb();
  return initDb();
}

/** The open handle, or null when the database is not open (never throws). */
export function getDbIfOpen(): SQLite.SQLiteDatabase | null {
  return db;
}

export async function getMeta(key: string): Promise<string | null> {
  const row = await getDb().getFirstAsync<{ value: string }>(
    'SELECT value FROM meta WHERE key = ?',
    [key],
  );
  return row?.value ?? null;
}

export async function setMeta(key: string, value: string): Promise<void> {
  await getDb().runAsync(
    `INSERT INTO meta(key, value) VALUES(?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value],
  );
}
