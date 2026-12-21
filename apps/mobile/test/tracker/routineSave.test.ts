/**
 * F438 part B, tasks 2.2 and 2.3 (design D4, D11): the save choice is worked out on the Finish tap within 300 ms,
 * and "Save as routine and finish" is handed to the summary once (memory and the meta key).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('DELETE FROM meta')) meta.delete(String(args[0]));
      return { changes: 1 };
    },
  }),
  getMeta: async (k: string) => meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => {
    meta.set(k, v);
  },
}));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: <T>(fn: () => Promise<T>) => fn() }));

const reads = vi.hoisted(() => ({ delayMs: 0, fail: false }));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
vi.mock('@/tracker/db/folderRepo', () => ({
  listFolders: async () => {
    await wait(reads.delayMs);
    if (reads.fail) throw new Error('read failed');
    return [];
  },
}));
vi.mock('@/plan/routineLimit', () => ({ countOwnRoutines: async () => 0 }));
vi.mock('@/tracker/db/exerciseInfo', () => ({
  getTrackerExercisesByIds: async (ids: string[]) =>
    new Map(ids.map((id) => [id, { muscles: { primary: id === 'bench' ? ['chest'] : ['triceps'] } }])),
}));

import { finishSaveChoice } from '@/tracker/services/finishSaveChoice';
import { ROUTINE_SAVE_KEY, holdRoutineSave, takePendingRoutineSave, takeRoutineSave } from '@/tracker/services/routineOffer';

const draft = {
  routineId: '',
  planDayId: null,
  editing: false,
  workoutName: null,
  startedAt: new Date(2026, 11, 14, 18).getTime(),
  exercises: [
    { exerciseId: 'bench', sets: [{ done: true }] },
    { exerciseId: 'pushdown', sets: [{ done: true }] },
  ],
};

beforeEach(() => {
  meta.clear();
  reads.delayMs = 0;
  reads.fail = false;
});

describe('the save choice on the Finish tap (task 2.2)', () => {
  it("a new member's first workout: the choice and the body-part name", async () => {
    expect(await finishSaveChoice(draft)).toEqual({ saveChoice: true, defaultName: 'Chest & Arms' });
  });
  it('slow read: reads slower than 300 ms open the sheet as today', async () => {
    reads.delayMs = 400;
    expect(await finishSaveChoice(draft)).toEqual({ saveChoice: false, defaultName: null });
  });
  it('negative: a failed read opens the sheet as today', async () => {
    reads.fail = true;
    expect(await finishSaveChoice(draft)).toEqual({ saveChoice: false, defaultName: null });
  });
});

describe('the active screen hands the save over only after the workout is saved (task 2.2)', () => {
  const screen = readFileSync(join(__dirname, '..', '..', 'src/app/session/active.tsx'), 'utf8');
  const onFinish = screen.slice(screen.indexOf('const onFinish = async'), screen.indexOf('// LW-11: once Finish has saved'));

  it('finish fails: the hold comes after finish() returns an id, inside the same try, so a throw writes none', () => {
    const save = onFinish.indexOf('const id = await finish(');
    const hold = onFinish.indexOf('if (choice.saveRoutine) await holdRoutineSave(id, savedName.trim());');
    expect(save).toBeGreaterThan(0);
    expect(hold).toBeGreaterThan(save);
    expect(onFinish.indexOf('if (id) {')).toBeLessThan(hold);
    expect(hold).toBeLessThan(onFinish.indexOf("router.replace({ pathname: '/session/finish'"));
  });
  it('double tap on a finish button: the finishing guard returns before a second save or hold', () => {
    expect(onFinish).toMatch(/if \(finishing\.current \|\| useActiveWorkout\.getState\(\)\.committing\) return;\s*finishing\.current = true;/);
    expect(onFinish.match(/holdRoutineSave\(/g)?.length).toBe(1);
  });
  it('the sheet gets the choice as fixed props', () => {
    expect(screen).toMatch(/defaultName=\{sheetName\}/);
    expect(screen).toMatch(/saveChoice=\{saveOffer\.saveChoice\}/);
  });
});

describe('holdRoutineSave and the takes (task 2.3)', () => {
  it('taken once by the summary; negative: a second take gives null', async () => {
    await holdRoutineSave('s1', 'Chest & Arms');
    expect(await takeRoutineSave('s1')).toEqual({ sessionId: 's1', name: 'Chest & Arms' });
    expect(await takeRoutineSave('s1')).toBeNull();
    expect(meta.has(ROUTINE_SAVE_KEY)).toBe(false);
    expect(await takePendingRoutineSave()).toBeNull();
  });
  it('app closed before the summary: the key alone is taken by takePendingRoutineSave, once', async () => {
    meta.set(ROUTINE_SAVE_KEY, JSON.stringify({ v: 1, s: 's2', n: 'Push day' }));
    expect(await takePendingRoutineSave()).toEqual({ sessionId: 's2', name: 'Push day' });
    expect(await takePendingRoutineSave()).toBeNull();
    expect(await takeRoutineSave('s2')).toBeNull();
  });
  it('negative: a damaged key is never taken', async () => {
    meta.set(ROUTINE_SAVE_KEY, '{broken');
    expect(await takePendingRoutineSave()).toBeNull();
  });
});
