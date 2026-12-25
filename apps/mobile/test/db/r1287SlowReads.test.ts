/**
 * R-1287 (F0): the slow phone of the test build (lib/qaSteady.ts), against REAL SQL. Without the 'steady' stand-in
 * (a store build) getDb() gives the very same object and mettleup://qa-steady does nothing; with it each read waits,
 * a write and a transaction do not. The first read of the next start can hang once, for the start-up page.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ extra: {} as { qaStandIns?: string[] } }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: h.extra } } }));

import { bootRealApp, type RealDb } from '../helpers/realDb';

let real: RealDb;
const kept = (key: string) => real.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;
const keep = (key: string, value: string) => real.raw.run('INSERT OR REPLACE INTO meta(key, value) VALUES(?, ?)', [key, value]);

async function took(job: () => Promise<unknown>): Promise<number> {
  const from = performance.now();
  await job();
  return performance.now() - from;
}

/** The app of the next start: a fresh module state on the same database. */
async function start(standIn: boolean) {
  if (standIn) h.extra.qaStandIns = ['steady'];
  else delete h.extra.qaStandIns;
  const steady = await import('@/lib/qaSteady');
  const dbs = await import('@/db');
  if (steady.steadyBuild()) dbs.setSlowReads(steady.slowReads);
  return { steady, dbs };
}

beforeEach(async () => {
  real = await bootRealApp();
});

afterEach(() => {
  delete h.extra.qaStandIns;
});

describe('the slow phone of the test build', () => {
  it('NEGATIVE: a store build: getDb() is the same object, the link does nothing, no read waits', async () => {
    keep('qa_slow_reads', '300');
    keep('qa_start_hang', '300');
    const { steady, dbs } = await start(false);
    expect(steady.steadyBuild()).toBe(false);
    expect(dbs.getDb()).toBe(real);
    expect(await steady.armQaSteady({ slow: 500, hang: 500 })).toBe(false);
    expect(kept('qa_slow_reads')).toBe('300');
    expect(kept('qa_start_hang')).toBe('300');
    expect(await took(() => dbs.getDb().getAllAsync('SELECT 1'))).toBeLessThan(150);
  });

  it('a test build without a number: reads come back at once, and getDb() keeps giving one object', async () => {
    const { dbs } = await start(true);
    expect(dbs.getDb()).toBe(dbs.getDb());
    expect(await took(() => dbs.getDb().getAllAsync('SELECT 1'))).toBeLessThan(150);
  });

  it('a test build with slow=200: each read waits; a write and a transaction do not', async () => {
    keep('qa_slow_reads', '200');
    const { dbs } = await start(true);
    const db = dbs.getDb();
    expect(await took(() => db.getAllAsync('SELECT 1'))).toBeGreaterThanOrEqual(190);
    expect(await took(() => db.getFirstAsync('SELECT 1'))).toBeGreaterThanOrEqual(190);
    expect(await took(() => dbs.setMeta('a', 'b'))).toBeLessThan(150);
    expect(
      await took(() =>
        db.withTransactionAsync(async () => {
          await dbs.setMeta('a', 'c');
          expect(await dbs.getMeta('a')).toBe('c');
        }),
      ),
    ).toBeLessThan(150);
    expect(
      await took(() =>
        db.withExclusiveTransactionAsync(async (tx) => {
          await tx.getAllAsync('SELECT 1');
        }),
      ),
    ).toBeLessThan(150);
    expect(await took(() => dbs.getMeta('a'))).toBeGreaterThanOrEqual(190);
    expect(kept('a')).toBe('c');
  });

  it('the link keeps the numbers for the next start; it changes nothing in the running app', async () => {
    const { steady, dbs } = await start(true);
    await dbs.getDb().getAllAsync('SELECT 1');
    expect(await steady.armQaSteady(steady.qaSteadyAsk({ slow: '120' }))).toBe(true);
    expect(kept('qa_slow_reads')).toBe('120');
    expect(kept('qa_start_hang')).toBeNull();
    expect(await took(() => dbs.getDb().getAllAsync('SELECT 1'))).toBeLessThan(100);
    await steady.armQaSteady(steady.qaSteadyAsk({ slow: '0', hang: '400' }));
    expect(kept('qa_slow_reads')).toBe('0');
    expect(kept('qa_start_hang')).toBe('400');
  });

  it('hang: only the first read of that start waits, one time', async () => {
    keep('qa_start_hang', '300');
    const { dbs } = await start(true);
    const [first, second] = await Promise.all([
      took(() => dbs.getDb().getAllAsync('SELECT 1')),
      took(() => dbs.getDb().getAllAsync('SELECT 2')),
    ]);
    expect(first).toBeGreaterThanOrEqual(290);
    expect(second).toBeLessThan(200);
    expect(kept('qa_start_hang')).toBe('');
  });

  it('the numbers of the link: slow up to 1000, hang up to 30000, anything else is not asked', async () => {
    const { qaSteadyAsk } = (await start(true)).steady;
    expect(qaSteadyAsk({ slow: '120' })).toEqual({ slow: 120 });
    expect(qaSteadyAsk({ slow: '5000', hang: '99999' })).toEqual({ slow: 1000, hang: 30000 });
    expect(qaSteadyAsk({ slow: '-5', hang: 'x' })).toEqual({});
    expect(qaSteadyAsk({})).toEqual({});
  });
});
