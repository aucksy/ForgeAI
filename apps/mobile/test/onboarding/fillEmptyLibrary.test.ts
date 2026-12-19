/**
 * R-1103 #2 (owner, 19 Dec 2026: "If I choose to create a routine directly ... there are no exercises to be found
 * to add"): every exercise picker reads the exercises table, and only the end of onboarding filled it. App start now
 * fills an EMPTY table with the bundled library (fillEmptyExerciseLibrary) and leaves a filled one alone.
 * Before this change the function did not exist and app start never filled the table: these tests fail there.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import { CATALOG } from '@/tracker/catalog/exerciseCatalog';

vi.mock('@/lib/uuid', () => {
  let n = 0;
  return { uuid: () => `id-${++n}` };
});

const { fillEmptyExerciseLibrary } = await import('@/onboarding/db/catalog');

/** A stand-in database: `count` rows in exercises; every INSERT adds its rows. */
function fakeDb(count: number) {
  const state = { count, inserts: 0 };
  const db = {
    getFirstAsync: vi.fn(async (sql: string) => {
      expect(sql).toMatch(/COUNT\(\*\) AS n FROM exercises/);
      return { n: state.count };
    }),
    runAsync: vi.fn(async (sql: string, params: unknown[]) => {
      expect(sql).toMatch(/^INSERT (OR IGNORE )?INTO exercises/);
      state.inserts += 1;
      const cols = sql.slice(sql.indexOf('(') + 1, sql.indexOf(')')).split(',').length;
      state.count += params.length / cols;
      return { changes: params.length / cols, lastInsertRowId: 0 };
    }),
  };
  return { db, state };
}

describe('R-1103 #2: an empty exercise list is filled at app start', () => {
  it('fills an empty list with the whole bundled library', async () => {
    const { db, state } = fakeDb(0);
    const added = await fillEmptyExerciseLibrary(db as never);
    expect(added).toBe(CATALOG.length);
    expect(added).toBeGreaterThan(100);
    expect(state.count).toBe(CATALOG.length);
  });

  it('leaves a list that has exercises alone (negative case)', async () => {
    const { db, state } = fakeDb(402);
    expect(await fillEmptyExerciseLibrary(db as never)).toBe(0);
    expect(state.inserts).toBe(0);
    expect(db.runAsync).not.toHaveBeenCalled();
  });

  it('app start calls the fill for every member, after the catalog sync', () => {
    const src = readFileSync(join(__dirname, '../../src/onboarding/store/onboardingStore.ts'), 'utf8');
    const sync = src.indexOf('await syncExerciseCatalog()');
    const fill = src.indexOf('fillEmptyExerciseLibrary(getDb())');
    expect(sync).toBeGreaterThan(0);
    expect(fill).toBeGreaterThan(sync);
    // Not behind the member-profile check: a way in with no profile gets the list too.
    expect(src.slice(sync, fill)).not.toMatch(/hasMemberProfile/);
  });
});
