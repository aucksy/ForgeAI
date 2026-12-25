/**
 * C-59 (R-1147): a renamed workout goes to Health Connect again with its new name, as an edited one does. Only one
 * that started at or after MettleUp's first run on this phone: an older one may be in Health Connect from the old
 * ForgeAI app or from an import, and a second copy would show there. The rename itself is never held back.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const SINCE = 1_700_000_000_000;
const h = vi.hoisted(() => ({
  since: null as number | null,
  rows: {} as Record<string, { started_at: number; title: string }>,
  /** What happened, in order: "write old name -> new name", "send id". */
  steps: [] as string[],
  sendFails: false,
}));

vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: async (_sql: string, args: [string, string]) => {
      h.rows[args[1]].title = args[0];
      h.steps.push(`write ${args[1]}`);
    },
    getFirstAsync: async (_sql: string, args: [string]) => (h.rows[args[0]] ? { started_at: h.rows[args[0]].started_at } : null),
  }),
}));
vi.mock('@/tracker/services/finishSummary', () => ({ sessionTitle: () => '' }));
vi.mock('@/tracker/phone/healthConnect', () => ({
  pastSince: async () => h.since,
  sendWorkoutToHealth: async (id: string) => {
    h.steps.push(`send ${id}`);
    if (h.sendFails) throw new Error('Health Connect is busy');
  },
}));

import { renameWorkout } from '@/tracker/db/workoutNames';
// Read here, so the send after a rename finds it at once.
import '@/tracker/phone/healthConnect';

/** The send runs by itself after the rename. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 50));
const rename = async (id: string, name: string): Promise<void> => {
  await renameWorkout(id, name);
  await settle();
};

beforeEach(() => {
  h.since = SINCE;
  h.rows = {
    mine: { started_at: SINCE + 60_000, title: 'Push 1' },
    forge: { started_at: SINCE - 86_400_000, title: 'Push 1' },
    hevy: { started_at: SINCE - 400 * 86_400_000, title: 'Push 1' },
  };
  h.steps.length = 0;
  h.sendFails = false;
});

describe('C-59: a rename reaches Health Connect', () => {
  it('a workout of MettleUp on this phone: sent one time, after the new name is saved', async () => {
    await rename('mine', 'Chest day');
    expect(h.rows.mine.title).toBe('Chest day');
    expect(h.steps).toEqual(['write mine', 'send mine']);
  });
  it.each([
    ['a workout of the old ForgeAI app', 'forge'],
    ['a workout of an import', 'hevy'],
  ])('%s: the new name is saved, nothing is sent', async (_what, id) => {
    await rename(id, 'Chest day');
    expect(h.rows[id].title).toBe('Chest day');
    expect(h.steps).toEqual([`write ${id}`]);
  });
  it('a first run that is not known: it is sent', async () => {
    h.since = null;
    await rename('forge', 'Chest day');
    expect(h.steps).toEqual(['write forge', 'send forge']);
  });
  it('an empty name writes nothing and sends nothing', async () => {
    await rename('mine', '   ');
    expect(h.rows.mine.title).toBe('Push 1');
    expect(h.steps).toEqual([]);
  });
  it('a send that fails leaves the new name, and the rename does not fail', async () => {
    h.sendFails = true;
    await rename('mine', 'Chest day');
    expect(h.rows.mine.title).toBe('Chest day');
  });
});

describe('C-59: a finished workout always has a name', () => {
  it('each finish on the workout screen hands over the name', () => {
    const src = readFileSync(join(__dirname, '../../src/app/session/active.tsx'), 'utf8');
    const calls = src.match(/\bfinish\((?!\))[\s\S]*?\}\)/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const c of calls) expect(c).toMatch(/\bname: \S/);
  });
});
