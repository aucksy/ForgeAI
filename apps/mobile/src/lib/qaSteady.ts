/**
 * R-1287 (F0) device UAT, QA builds only (the 'steady' stand-in in app.json's extra.qaStandIns): the phone test films
 * how much a page moves while it loads (qa/tools/steady.py). Two things help it, and only in that build:
 *  - the grey shapes stand still (components/ui/Skeleton.tsx), or the page would never be still under them;
 *  - a slow phone: mettleup://qa-steady?slow=<ms> (0 to 1000) makes each read of the phone's database wait that long,
 *    from the next start; &hang=<ms> (0 to 30000) makes the first read of the next start wait, one time.
 * Writes and transactions never wait. Store and GitHub release builds carry no stand-in: getDb() gives the database
 * itself, the link does nothing and the grey shapes shimmer.
 */
import Constants from 'expo-constants';
import type { SQLiteDatabase } from 'expo-sqlite';

export const QA_SLOW_READS_KEY = 'qa_slow_reads';
export const QA_START_HANG_KEY = 'qa_start_hang';
const MAX_SLOW = 1000;
const MAX_HANG = 30_000;

/** Does this build carry the stand-in? */
export function steadyBuild(): boolean {
  try {
    const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
    return Array.isArray(list) && list.includes('steady');
  } catch {
    return false; // quiet: no app.json to read (unit tests), so no stand-in.
  }
}

export interface QaSteadyAsk {
  slow?: number;
  hang?: number;
}

/** What a qa-steady link asks for; a number that is missing or wrong is not asked. PURE. */
export function qaSteadyAsk(p: { slow?: string; hang?: string }): QaSteadyAsk {
  const ms = (text: string | undefined, max: number): number | undefined =>
    /^\d+$/.test(text ?? '') ? Math.min(max, Number(text)) : undefined;
  const slow = ms(p.slow, MAX_SLOW);
  const hang = ms(p.hang, MAX_HANG);
  return { ...(slow === undefined ? {} : { slow }), ...(hang === undefined ? {} : { hang }) };
}

/** The link: keeps the numbers for the next start. True when applied; false in a build without the stand-in. */
export async function armQaSteady(ask: QaSteadyAsk): Promise<boolean> {
  if (!steadyBuild()) return false;
  // Loaded here, not at the top: the grey shapes import this file, and they need no database.
  const { setMeta } = await import('@/db');
  const { inOneStep } = await import('@/db/oneStep');
  const { enqueueWrite } = await import('@/db/writeQueue');
  await enqueueWrite(() =>
    inOneStep(async () => {
      if (ask.slow !== undefined) await setMeta(QA_SLOW_READS_KEY, String(ask.slow));
      if (ask.hang !== undefined) await setMeta(QA_START_HANG_KEY, ask.hang > 0 ? String(ask.hang) : '');
    }),
  );
  return true;
}

const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

/** Read one time in each start, from the database itself (these reads never wait). */
let kept: Promise<{ slow: number; hang: number }> | null = null;

async function readKept(db: SQLiteDatabase): Promise<{ slow: number; hang: number }> {
  const value = async (key: string, max: number): Promise<number> => {
    const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
    return Math.min(max, Number(row?.value) || 0);
  };
  const slow = await value(QA_SLOW_READS_KEY, MAX_SLOW);
  const hang = await value(QA_START_HANG_KEY, MAX_HANG);
  if (hang > 0) await db.runAsync('UPDATE meta SET value = ? WHERE key = ?', ['', QA_START_HANG_KEY]);
  return { slow, hang };
}

const slowed = new WeakMap<SQLiteDatabase, SQLiteDatabase>();

/** The database of the test build: the same one, but each getAllAsync and getFirstAsync waits first (db/index.ts). */
export function slowReads(db: SQLiteDatabase): SQLiteDatabase {
  const had = slowed.get(db);
  if (had) return had;
  let inTransaction = 0;
  let first = true;
  const beforeRead = async (): Promise<void> => {
    if (inTransaction > 0) return;
    const hangs = first;
    first = false;
    kept ??= readKept(db);
    const { slow, hang } = await kept;
    const ms = hangs ? Math.max(slow, hang) : slow;
    if (ms > 0) await wait(ms);
  };
  const made = new Proxy(db, {
    get(target, name) {
      const own: unknown = Reflect.get(target, name, target);
      if (typeof own !== 'function') return own;
      const call = own as (...args: unknown[]) => unknown;
      if (name === 'getAllAsync' || name === 'getFirstAsync') {
        return async (...args: unknown[]): Promise<unknown> => {
          await beforeRead();
          return call.apply(target, args);
        };
      }
      if (name === 'withTransactionAsync') {
        return async (...args: unknown[]): Promise<unknown> => {
          inTransaction += 1;
          try {
            return await call.apply(target, args);
          } finally {
            inTransaction -= 1;
          }
        };
      }
      return call.bind(target);
    },
  });
  slowed.set(db, made);
  return made;
}
