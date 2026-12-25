/**
 * R-1287 (task 1.6): the Workout tab reads all its parts in one round (`workoutReads`), the folders once for each open,
 * and makes the routine of "Save as routine and finish" when the app was closed before the summary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type R = { id: string; name: string; dayType: string; exercises: { exerciseId: string; exercise: { name: string } }[] };
type F = { id: string; name: string; following: boolean; routines: R[]; settings: Record<string, unknown> };
const phone = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  changes: 1,
  folders: [] as unknown[],
  plan: null as unknown,
  followed: null as unknown,
  recent: [] as (string | null)[],
  gymPlan: false,
  started: [] as string[],
  fail: new Set<string>(),
  lists: 0,
  listGate: null as Promise<void> | null,
  made: [] as string[],
  summary: true,
  fillFails: false,
}));
const or = async <T>(name: string, value: T): Promise<T> => {
  if (phone.fail.has(name)) throw new Error(`${name} failed`);
  return value;
};

vi.mock('@/db', () => {
  // One handle, as on a phone: `dataStamp` counts a new handle as a new database.
  const db = {
    getFirstAsync: async (sql: string) => (sql.includes('total_changes') ? { c: phone.changes, v: 1 } : null),
    getAllAsync: async () => [],
    runAsync: async (sql: string, args: unknown[] = []) => {
      if (sql.startsWith('DELETE FROM meta')) phone.meta.delete(String(args[0]));
      return { changes: 1 };
    },
  };
  return { getDb: () => db, getMeta: async (k: string) => phone.meta.get(k) ?? null, setMeta: async (k: string, v: string) => void phone.meta.set(k, v) };
});
vi.mock('@/lib/retryRead', () => ({ readWithRetry: <T>(read: () => Promise<T>) => read() }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: (where: string) => void told.push(where) }));
vi.mock('@/db/repos/planRepo', () => ({ getActivePlan: async () => or('up', phone.plan) }));
vi.mock('@/tracker/db/folderRepo', () => ({
  followedFolder: async () => phone.followed,
  listFolders: async () => {
    phone.lists += 1;
    const now = [...phone.folders];
    if (phone.listGate) await phone.listGate;
    return or('folders', now);
  },
}));
vi.mock('@/tracker/db/startKinds', () => ({
  recentRoutineIds: async (n: number) => or('kinds', phone.recent.slice(0, n)),
  hasGymPlanRoutines: async () => phone.gymPlan,
  startedRoutineIds: async (ids: string[]) => ids.filter((id) => phone.started.includes(id)),
}));
vi.mock('@/tracker/services/planState', () => ({
  getPlanNow: async () => or('plan', phone.plan ? { week: 2 } : null),
  readPlanGoal: async () => or('goal', phone.plan ? 4 : null),
}));
vi.mock('@/tracker/services/upNextService', () => ({ getWorkoutCounts: async (day: string) => or('counts', { total: 7, daysThisWeek: day === '2026-12-26' ? 2 : 0 }) }));
vi.mock('@/tracker/services/finishSummary', () => ({ getSessionSummary: async (id: string) => (phone.summary ? { id } : null) }));
vi.mock('@/tracker/services/saveFirstRoutine', () => ({
  isRoutineFillError: (e: unknown) => e instanceof Error && e.name === 'RoutineFillError',
  saveFirstRoutine: async (_: unknown, name: string) => {
    phone.made.push(name);
    if (phone.fillFails) throw Object.assign(new Error('fill'), { name: 'RoutineFillError' });
  },
}));
vi.mock('@/tracker/store/activeWorkoutStore', () => {
  let state = { hydrated: false, active: false, openingDraft: null as unknown };
  const subs = new Set<(s: typeof state) => void>();
  return {
    useActiveWorkout: {
      getState: () => state,
      setState: (p: Partial<typeof state>) => {
        state = { ...state, ...p };
        for (const f of [...subs]) f(state);
      },
      subscribe: (f: (s: typeof state) => void) => {
        subs.add(f);
        return () => void subs.delete(f);
      },
      count: () => subs.size,
    },
  };
});
const told: string[] = [];

import { readTogether } from '@/lib/firstView';
import { shownFolders } from '@/tracker/lib/shownFolders';
import { ROUTINE_FROM_KEY } from '@/tracker/services/routineFromWorkout';
import { ROUTINE_SAVE_KEY } from '@/tracker/services/routineOffer';
import { forgetWorkoutFolders, getWorkoutFolders } from '@/tracker/services/workoutFolders';
import { makePendingRoutine, workoutReads } from '@/tracker/services/workoutFirstView';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

const DAY = '2026-12-26';
const routine = (id: string, n = 1): R => ({ id, name: id.toUpperCase(), dayType: 'push', exercises: Array.from({ length: n }, (_, i) => ({ exerciseId: `${id}${i}`, exercise: { name: `Ex ${i}` } })) });
const folder = (id: string, routines: R[], settings = {}): F => ({ id, name: id, following: false, routines, settings });
const open = () => readTogether(workoutReads(DAY), { capMs: 800 });
const store = useActiveWorkout as unknown as { setState: (p: object) => void; count: () => number };
const save = (id = 's1') => phone.meta.set(ROUTINE_SAVE_KEY, JSON.stringify({ v: 1, s: id, n: 'Push day' }));

beforeEach(() => {
  phone.meta.clear();
  phone.changes += 1;
  Object.assign(phone, { folders: [], plan: null, followed: null, recent: [], gymPlan: false, started: [], fail: new Set(), lists: 0, listGate: null, made: [], summary: true, fillFails: false });
  told.length = 0;
  forgetWorkoutFolders();
  store.setState({ hydrated: true, active: false, openingDraft: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('one round of reads', () => {
  it('old workouts of the account still come: the count says so', async () => {
    phone.meta.set('cloud_copy_merge_pending', '1');
    expect((await open()).values.counts).toMatchObject({ total: 7, pending: true });
  });

  it('the muscle tip is asked with Up next as soon as it is read, and told when that read failed', async () => {
    const told: unknown[] = [];
    phone.folders = [folder('mine', [routine('a')])];
    const ask = () => (up: unknown) => void told.push(up);
    const { values } = await readTogether(workoutReads(DAY, ask), { capMs: 800 });
    expect(told).toEqual([values.up]);
    phone.fail = new Set(['up']);
    phone.changes += 1;
    const read = await readTogether(workoutReads(DAY, ask), { capMs: 20_000 });
    expect(read.answers.up).toBe('failed');
    expect(told.slice(1)).toEqual([null]);
  });

  it('0 routines: no Up next, an empty list, every part answered', async () => {
    const { values, answers } = await open();
    expect(new Set(Object.values(answers))).toEqual(new Set(['ok']));
    expect(values.up).toMatchObject({ next: null, following: false });
    expect(values).toMatchObject({ kinds: { routineIds: [], gymPlan: false }, plan: null, goal: null, counts: { total: 7, daysThisWeek: 2, pending: false }, folders: [], savedFrom: {}, restDay: null });
  });

  it('1 and 3 routines: the first one is up next, the list keeps its order', async () => {
    phone.folders = [folder('mine', [routine('a')])];
    expect((await open()).values.up?.next?.id).toBe('a');
    phone.changes += 1;
    phone.folders = [folder('mine', [routine('c'), routine('a'), routine('b')])];
    const { values } = await open();
    expect(values.up?.next?.id).toBe('c');
    expect(values.folders?.[0].routines.map((r) => r.id)).toEqual(['c', 'a', 'b']);
  });

  it('a followed plan: Up next from the plan, with its week and its goal', async () => {
    const days = [routine('p1'), routine('p2')];
    phone.plan = { plan: { id: 'ppl', name: 'PPL' }, days };
    phone.followed = { ...folder('ppl', days), following: true };
    phone.folders = [phone.followed];
    const { values } = await open();
    expect(values.up).toMatchObject({ following: true, next: { id: 'p1' }, folder: { id: 'ppl' } });
    expect(values).toMatchObject({ plan: { week: 2 }, goal: 4 });
  });

  it('a trainer’s plan and the previous 3 workouts say how the member starts', async () => {
    phone.gymPlan = true;
    phone.recent = ['a', null, 'b', 'c'];
    expect((await open()).values.kinds).toEqual({ routineIds: ['a', null, 'b'], gymPlan: true });
  });

  it.each([
    ['up', 'workout/up-next-read'],
    ['kinds', 'workout/start-kinds-read'],
    ['plan', 'workout/plan-read'],
    ['goal', 'workout/plan-goal-read'],
    ['counts', 'workout/week-count-read'],
    ['folders', 'workout/folders-read'],
  ])('a failed read of %s is reported by its name and takes no other part with it', async (key, name) => {
    phone.plan = { plan: { id: 'ppl', name: 'PPL' }, days: [routine('p1')] };
    phone.fail = new Set([key]);
    const { answers } = await open();
    expect(Object.entries(answers).filter(([, a]) => a !== 'ok')).toEqual([[key, 'failed']]);
    expect(told).toEqual([name]);
  });
});

describe('whether a workout is open is one of the parts', () => {
  const draft = () => {
    let done = false;
    void workoutReads(DAY).draft().then(() => (done = true));
    return async () => {
      await new Promise((r) => setTimeout(r, 0));
      return done;
    };
  };
  it.each([['hydrated', { hydrated: true }], ['active', { active: true }], ['openingDraft', { openingDraft: { name: null, startedAt: 1 } }]])('answers with %s, and listens no longer', async (_, p) => {
    store.setState({ hydrated: false });
    const done = draft();
    expect(await done()).toBe(false);
    store.setState(p);
    expect(await done()).toBe(true);
    expect(store.count()).toBe(0);
  });
  it('is known already: answers at once', async () => {
    expect(await draft()()).toBe(true);
    expect(store.count()).toBe(0);
  });
});

describe('listFolders runs once for each open', () => {
  it('Up next without a plan and the list share one read', async () => {
    phone.folders = [folder('mine', [routine('a')])];
    const { values } = await open();
    expect(values.up?.next?.id).toBe('a');
    expect(phone.lists).toBe(1);
    await open();
    expect(phone.lists).toBe(1); // nothing was saved since
  });

  it('a change saved in between is never missed', async () => {
    let go = (): void => undefined;
    phone.listGate = new Promise((r) => (go = r));
    phone.folders = [folder('old', [])];
    const first = getWorkoutFolders();
    await new Promise((r) => setTimeout(r, 0));
    phone.changes += 1;
    phone.folders = [folder('new', [])];
    const second = getWorkoutFolders();
    await new Promise((r) => setTimeout(r, 0));
    go();
    await first;
    expect((await second)[0].id).toBe('new');
    expect(phone.lists).toBe(2);
  });

  it('forget drops the running read too: it is not joined and not kept', async () => {
    let go = (): void => undefined;
    phone.listGate = new Promise((r) => (go = r));
    phone.folders = [folder('old', [])];
    const first = getWorkoutFolders();
    await new Promise((r) => setTimeout(r, 0));
    forgetWorkoutFolders();
    phone.listGate = null;
    phone.folders = [folder('new', [])];
    expect((await getWorkoutFolders())[0].id).toBe('new');
    go();
    await first;
    expect((await getWorkoutFolders())[0].id).toBe('new');
    expect(phone.lists).toBe(2);
  });

  it('a failed shared read is not kept', async () => {
    phone.fail = new Set(['folders']);
    await expect(getWorkoutFolders()).rejects.toThrow();
    phone.fail = new Set();
    expect(await getWorkoutFolders()).toEqual([]);
  });
});

describe('the days a routine was saved from', () => {
  it('drops the routines that were started since, and only those', async () => {
    phone.meta.set(ROUTINE_FROM_KEY, JSON.stringify({ v: 1, r: { a: '2026-12-20', b: '2026-12-21' } }));
    phone.started = ['a'];
    const reads = workoutReads(DAY);
    const values = await reads.savedFrom();
    expect(values).toEqual({ b: '2026-12-21' });
    await vi.waitFor(() => expect(JSON.parse(phone.meta.get(ROUTINE_FROM_KEY) ?? '{}')).toEqual({ v: 1, r: { b: '2026-12-21' } }));
  });
});

describe('makePendingRoutine', () => {
  it('nothing is held: no routine, nothing written', async () => {
    expect(await makePendingRoutine()).toBe(false);
    expect(phone.made).toEqual([]);
  });
  it('makes the held routine once', async () => {
    save('once');
    const both = await Promise.all([makePendingRoutine(), makePendingRoutine()]);
    expect(both.filter(Boolean)).toEqual([true]);
    expect(await makePendingRoutine()).toBe(false);
    expect(phone.made).toEqual(['Push day']);
  });
  it('the workout is gone: no routine', async () => {
    save('gone');
    phone.summary = false;
    expect(await makePendingRoutine()).toBe(false);
  });
  it('made but not filled: the tab still reads again', async () => {
    save('half');
    phone.fillFails = true;
    expect(await makePendingRoutine()).toBe(true);
  });
});

describe('shownFolders: a dragged order', () => {
  const a = folder('a', []) as never;
  const b = folder('b', []) as never;
  it('stays until it is taken away, then the read list shows', () => {
    expect(shownFolders([b, a], [a, b])).toEqual([b, a]);
    expect(shownFolders(null, [a, b])).toEqual([a, b]);
  });
  it('nothing read yet: an empty list', () => expect(shownFolders(null, undefined)).toEqual([]));
});
