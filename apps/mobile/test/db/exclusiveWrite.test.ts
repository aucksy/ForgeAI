/**
 * R-1407 (F650), phone run 52367956364: a new member joined and was verified; a small save of the app landed between the
 * first read and the first change of setup. Setup failed with "database is locked", and the app asked "Kilograms or
 * pounds?". Two real links to one database file, as on a phone.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isDbLocked, LOCK_WAITS_MS, whileLocked } from '@/db/locked';

import { bootRealApp, uninstallRealDb, type RealDb } from '../helpers/realDb';
import { TwoLinkDb } from '../helpers/twoLinkDb';

const input = {
  name: 'Priya', phoneE164: null, age: 0, heightCm: 0, goal: 'muscle', experience: 'beginner', gymName: 'QA Test Gym', bodyWeightKg: null,
  targets: { calorieTarget: 2000, proteinTargetG: 100, carbsTargetG: 200, fatTargetG: 60 },
} as unknown as import('@/onboarding/form').OnboardingInput;

const NOTE = "INSERT INTO meta(key, value) VALUES('small_save', '1') ON CONFLICT(key) DO UPDATE SET value = '1'";

let db: TwoLinkDb;
beforeEach(async () => {
  db = new TwoLinkDb();
  await bootRealApp({ db: db as unknown as RealDb });
});
afterEach(async () => {
  vi.useRealTimers();
  uninstallRealDb();
  await db.closeAsync();
});

const profiles = () => Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM user_profile')?.n);
const small = () => db.one<{ value: string }>("SELECT value FROM meta WHERE key = 'small_save'")?.value ?? null;

describe('setup of a new member while another part of the app saves', () => {
  it('the library as it is: a save between the first read and the first change breaks the big save', async () => {
    const other = db.other();
    db.between = () => other.exec(NOTE);
    const e = await db
      .withExclusiveTransactionAsync(async (tx) => {
        await tx.getFirstAsync('SELECT COUNT(*) AS n FROM user_profile');
        await tx.runAsync("INSERT INTO meta(key, value) VALUES('big_save', '1')");
      })
      .then(() => null, (x: unknown) => x);
    expect(isDbLocked(e)).toBe(true);
  });

  it('setup is saved; the small save at the same moment is refused at once, as before, and never lands later', async () => {
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    const { setMeta } = await import('@/db');
    let late: Promise<unknown> | null = null;
    db.between = () => {
      late = setMeta('small_save', '1').then(() => null, (x: unknown) => x);
    };
    await completeOnboarding(input);
    expect(isDbLocked(await late)).toBe(true);
    expect(profiles()).toBe(1);
    expect(Number(db.one<{ n: number }>('SELECT COUNT(*) AS n FROM exercises')?.n)).toBeGreaterThan(300);
    expect(small()).toBeNull();
    await setMeta('small_save', '1');
    expect(small()).toBe('1');
  });

  it('another save holds the database for a moment: setup waits for it', async () => {
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    const other = db.other();
    other.exec('BEGIN IMMEDIATE');
    other.exec(NOTE);
    setTimeout(() => void (other.isOpen && other.exec('COMMIT')), 200);
    await completeOnboarding(input);
    expect(profiles()).toBe(1);
    expect(small()).toBe('1');
  });

  it('the database never comes free: the old answer, nothing half saved, and the next try works', async () => {
    const { completeOnboarding } = await import('@/onboarding/db/dataActions');
    const other = db.other();
    other.exec('BEGIN IMMEDIATE');
    other.exec(NOTE);
    const e = await completeOnboarding(input).then(() => null, (x: unknown) => x);
    expect(isDbLocked(e)).toBe(true);
    other.exec('ROLLBACK');
    expect(profiles()).toBe(0);
    await completeOnboarding(input);
    expect(profiles()).toBe(1);
  }, 15_000);
});

describe('exclusiveWrite', () => {
  it('runs the job one time only, after the wait', async () => {
    const { exclusiveWrite } = await import('@/db/exclusiveWrite');
    const other = db.other();
    other.exec('BEGIN IMMEDIATE');
    setTimeout(() => void (other.isOpen && other.exec('COMMIT')), 150);
    const ran: string[] = [];
    await exclusiveWrite(async (tx) => {
      ran.push('job');
      await tx.runAsync(NOTE);
    });
    expect(ran).toEqual(['job']);
    expect(db.bigSaves).toBe(2); // the start-up step and this one
    expect(small()).toBe('1');
  });

  it('a job that fails half-way leaves nothing, and it is not tried again', async () => {
    const { exclusiveWrite } = await import('@/db/exclusiveWrite');
    let ran = 0;
    await expect(
      exclusiveWrite(async (tx) => {
        ran++;
        await tx.runAsync(NOTE);
        throw new Error('half-way');
      }),
    ).rejects.toThrow(/half-way/);
    expect(ran).toBe(1);
    expect(small()).toBeNull();
    await exclusiveWrite(async (tx) => void (await tx.runAsync(NOTE)));
    expect(small()).toBe('1');
  });
});

describe('"Erase all data" while a small save comes', () => {
  it('the mark of the person before does not come back after the erase', async () => {
    const { eraseAllData } = await import('@/onboarding/db/dataActions');
    const { setMeta } = await import('@/db');
    let late: Promise<unknown> | null = null;
    db.between = () => {
      late = setMeta('small_save', '1').then(() => null, (x: unknown) => x);
    };
    await eraseAllData();
    expect(late).not.toBeNull();
    await late;
    expect(small()).toBeNull();
  });
});

describe('the start of the app', () => {
  it('another save holds the database for a moment: the app still starts', async () => {
    const other = db.other();
    other.exec('BEGIN IMMEDIATE');
    setTimeout(() => void (other.isOpen && other.exec('COMMIT')), 200);
    vi.resetModules();
    const { initDb } = await import('@/db');
    await initDb();
    expect(db.bigSaves).toBeGreaterThanOrEqual(3); // the first start, the refused try, and the one that went through
  });
});

describe('whileLocked', () => {
  it('another fault is thrown at once', async () => {
    let n = 0;
    await expect(whileLocked(async () => { n++; throw new Error('database or disk is full'); })).rejects.toThrow(/full/);
    expect(n).toBe(1);
  });
  it('the words may stand in the cause, as expo-sqlite gives them on Android', () => {
    const e = new Error("Call to function 'NativeStatement.finalizeAsync' has been rejected.");
    (e as { cause?: unknown }).cause = new Error('Error code : database is locked');
    expect(isDbLocked(e)).toBe(true);
    expect(isDbLocked(new Error("Call to function 'NativeStatement.finalizeAsync' has been rejected.\n→ Caused by: Error code : database is locked"))).toBe(true);
    expect(isDbLocked(new Error('UNIQUE constraint failed'))).toBe(false);
    expect(isDbLocked({ message: 'database is locked' })).toBe(true);
    expect(isDbLocked(null)).toBe(false);
  });
  it('it gives up after about 3 seconds', () => {
    const sum = LOCK_WAITS_MS.reduce((a, b) => a + b, 0);
    expect(sum).toBeGreaterThanOrEqual(2500);
    expect(sum).toBeLessThanOrEqual(3500);
  });
});

describe('the whole family', () => {
  it('no other file starts a big save by itself', () => {
    const src = join(__dirname, '..', '..', 'src');
    const found: string[] = [];
    const walk = (dir: string): void => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(f) && /\.withExclusiveTransactionAsync\(/.test(readFileSync(p, 'utf8'))) found.push(p.slice(src.length + 1).replace(/\\/g, '/'));
      }
    };
    walk(src);
    // db/index.ts: the start-up step, tried again as a whole. cloud/snapshot.ts: the export, which only reads.
    expect(found.sort()).toEqual(['cloud/snapshot.ts', 'db/exclusiveWrite.ts', 'db/index.ts']);
  });
});
