/**
 * F649 (R-1406): what "Make my plan" reads first, how an asked goal lands in the Profile, the first routine of the saved
 * plan, and how many routines still fit on Basic. The database and the plan's access are stand-ins.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  log: [] as string[],
  profile: { goal: 'muscle', experience: 'beginner' } as { goal: string; experience: string } | null,
  mark: null as string | null | Error,
  profileWriteFails: false,
  folders: [] as { id: string; routines: { id: string }[] }[],
  access: { all: false } as { all: boolean },
  own: 0 as number | Error,
}));

vi.mock('@/db', () => ({
  getMeta: async () => {
    if (h.mark instanceof Error) throw h.mark;
    return h.mark;
  },
  setMeta: async (k: string, v: string) => void h.log.push(`${k}=${v}`),
  getDb: () => ({
    getFirstAsync: async (sql: string) => {
      if (!sql.includes('COUNT(*)')) return null;
      if (h.own instanceof Error) throw h.own;
      return { n: h.own };
    },
    getAllAsync: async () => [],
  }),
}));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: (f: () => unknown) => f() }));
vi.mock('@/db/seed/plan', () => ({ PLAN_NAME: 'Demo plan' }));
vi.mock('@/db/repos/userRepo', () => ({
  getProfile: async () => {
    if (!h.profile) throw new Error('User profile not found');
    return h.profile;
  },
}));
vi.mock('@/db/queuedWrites', () => ({
  updateProfile: async (p: unknown) => {
    if (h.profileWriteFails) throw new Error('disk full');
    h.log.push(`profile ${JSON.stringify(p)}`);
  },
}));
vi.mock('@/tracker/db/folderRepo', () => ({ listFolders: async () => h.folders }));
vi.mock('@/plan/memberPlanStore', () => ({ memberAccessNow: () => h.access }));

import { routineRoom } from '@/plan/routineLimit';
import { firstRoutineOf, keepAskedAnswers, readMakePlanStart } from '@/tracker/services/makeMyPlan';

beforeEach(() => {
  h.log.length = 0;
  Object.assign(h, { profile: { goal: 'muscle', experience: 'beginner' }, mark: null, profileWriteFails: false, folders: [], access: { all: false }, own: 0 });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('what the questions start from', () => {
  it('a member who answered the first screens: nothing is asked again', async () => {
    expect(await readMakePlanStart()).toEqual({ goal: 'muscle', level: 'beginner', askGoal: false });
  });
  it('the app picked both: ask; once asked, never again', async () => {
    h.mark = 'due';
    expect((await readMakePlanStart()).askGoal).toBe(true);
    h.mark = 'asked';
    expect((await readMakePlanStart()).askGoal).toBe(false);
  });
  it('negative: a failed read of the Profile or of the mark throws, it is never taken for an answer', async () => {
    h.mark = new Error('locked');
    await expect(readMakePlanStart()).rejects.toThrow('locked');
    h.mark = null;
    h.profile = null;
    await expect(readMakePlanStart()).rejects.toThrow('not found');
  });
});

describe('the asked goal lands in the Profile', () => {
  it('the Profile first, then the mark', async () => {
    await keepAskedAnswers({ goal: 'strength', level: 'intermediate' });
    expect(h.log).toEqual(['profile {"goal":"strength","experience":"intermediate"}', 'straight_in_note=asked']);
  });
  it('negative: no mark after a failed Profile write', async () => {
    h.profileWriteFails = true;
    await expect(keepAskedAnswers({ goal: 'strength', level: 'intermediate' })).rejects.toThrow('disk full');
    expect(h.log).toEqual([]);
  });
});

describe('the first routine of the saved plan', () => {
  it('is the first one of that folder, not of another', async () => {
    h.folders = [{ id: 'other', routines: [{ id: 'x' }] }, { id: 'plan', routines: [{ id: 'a' }, { id: 'b' }] }];
    expect(await firstRoutineOf('plan')).toBe('a');
  });
  it('negative: an empty folder, or none, throws', async () => {
    h.folders = [{ id: 'plan', routines: [] }];
    await expect(firstRoutineOf('plan')).rejects.toThrow();
    await expect(firstRoutineOf('gone')).rejects.toThrow();
  });
});

describe('how many routines still fit', () => {
  it('Basic with none of their own: 4; with 3: 1; over the limit: 0', async () => {
    expect(await routineRoom()).toBe(4);
    h.own = 3;
    expect(await routineRoom()).toBe(1);
    h.own = 7;
    expect(await routineRoom()).toBe(0);
  });
  it('Plus: no limit; a count that fails limits nothing', async () => {
    h.access = { all: true };
    h.own = 9;
    expect(await routineRoom()).toBeNull();
    h.access = { all: false };
    h.own = new Error('locked');
    expect(await routineRoom()).toBeNull();
  });
});
