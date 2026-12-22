import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({
  routines: [] as { id: string; name: string; items: unknown[] | null }[],
  fillFails: 0,
  createFails: null as Error | null,
  marked: [] as [string, string][],
}));
vi.mock('@/tracker/db/routineRepo', () => ({
  createRoutine: async (input: { name: string }) => {
    if (store.createFails) throw store.createFails;
    const id = `r${store.routines.length + 1}`;
    store.routines.push({ id, name: input.name, items: null });
    return id;
  },
  syncRoutineToWorkout: async (id: string, items: unknown[]) => {
    if (store.fillFails > 0) {
      store.fillFails -= 1;
      throw new Error('disk busy');
    }
    const r = store.routines.find((x) => x.id === id);
    if (r) r.items = items;
  },
}));
vi.mock('@/tracker/services/routineFromWorkout', () => ({
  markSavedFrom: async (id: string, day: string) => {
    store.marked.push([id, day]);
  },
}));
vi.mock('@/plan/routineLimit', () => ({
  countOwnRoutines: async () => store.routines.length,
  isRoutineLimitError: (e: unknown) => e instanceof Error && e.name === 'RoutineLimitError',
}));

import {
  SAVE_FIRST_ROUTINE,
  RoutineFillError,
  firstRoutineInput,
  offersFirstRoutine,
  routineSaveFailure,
  saveFirstRoutine,
} from '@/tracker/services/saveFirstRoutine';
import type { SessionSummaryData } from '@/tracker/services/finishSummary';

const data = (over: Partial<SessionSummaryData> = {}): SessionSummaryData =>
  ({
    routineName: null,
    exerciseCount: 2,
    setMeta: {},
    session: {
      title: '',
      dayType: 'push',
      dateISO: '2026-10-21',
      exercises: [
        { exercise: { id: 'bench', name: 'Bench Press' }, sets: [{ id: 's1', isWarmup: true }, { id: 's2', isWarmup: false }, { id: 's3', isWarmup: false }] },
        { exercise: { id: 'fly', name: 'Fly' }, sets: [{ id: 's4', isWarmup: true }] },
      ],
    },
    ...over,
  }) as unknown as SessionSummaryData;

const limitError = (): Error => Object.assign(new Error('Basic allows 4 routines'), { name: 'RoutineLimitError' });

beforeEach(() => {
  store.routines = [];
  store.fillFails = 0;
  store.createFails = null;
  store.marked = [];
});

describe('Save a free workout as a routine (backlog, 21 Oct)', () => {
  it('offered only for an empty workout when the member has no routine yet', () => {
    expect(offersFirstRoutine(data(), 0)).toBe(true);
    expect(offersFirstRoutine(data(), 3)).toBe(false);
    expect(offersFirstRoutine(data({ routineName: 'Push Day A' }), 0)).toBe(false);
    expect(offersFirstRoutine(data({ exerciseCount: 0 }), 0)).toBe(false);
  });

  it('keeps each exercise with its working sets (warm-ups left out, at least one set)', () => {
    const { items } = firstRoutineInput(data({ session: { ...data().session, title: '  Chest day ' } as SessionSummaryData['session'] }));
    expect(items).toEqual([
      { exerciseId: 'bench', workingSets: 2 },
      { exerciseId: 'fly', workingSets: 1 },
    ]);
    expect(firstRoutineInput(data({ session: { ...data().session, title: '  Chest day ' } as SessionSummaryData['session'] })).name).toBe('Chest day');
  });

  it('member words never say volume, PR or session', () => {
    for (const w of Object.values(SAVE_FIRST_ROUTINE)) expect(w).not.toMatch(/\b(volume|PR|session)\b/i);
  });
});

describe('F438 part B: the summary save (task 3.1, design D12, D13)', () => {
  it('just finish with no routines: an empty routine id counts as none', () => {
    const s = { ...data().session, routineId: '' } as SessionSummaryData['session'];
    expect(offersFirstRoutine(data({ session: s }), 0)).toBe(true);
    const fromRoutine = { ...data().session, routineId: 'day-1' } as SessionSummaryData['session'];
    expect(offersFirstRoutine(data({ session: fromRoutine }), 0)).toBe(false);
  });

  it('a drop set is not counted as a working set', () => {
    const { items } = firstRoutineInput(data({ setMeta: { s3: { setType: 'drop' } } as unknown as SessionSummaryData['setMeta'] }));
    expect(items[0]).toEqual({ exerciseId: 'bench', workingSets: 1 });
  });

  it('save and finish: the given name is used and the workout day is remembered', async () => {
    const id = await saveFirstRoutine(data(), '  Chest & Arms ');
    expect(store.routines).toEqual([{ id, name: 'Chest & Arms', items: [{ exerciseId: 'bench', workingSets: 2 }, { exerciseId: 'fly', workingSets: 1 }] }]);
    expect(store.marked).toEqual([[id, '2026-10-21']]);
  });

  it('the routine cannot be saved: "Try again" fills the same routine, never a second one', async () => {
    store.fillFails = 1;
    const e = await saveFirstRoutine(data(), 'Chest & Arms').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(RoutineFillError);
    const failure = routineSaveFailure(e);
    expect(failure).toEqual({ line: SAVE_FIRST_ROUTINE.failed, retry: true, fillId: 'r1' });
    expect(store.marked).toEqual([]);
    const id = await saveFirstRoutine(data(), 'Chest & Arms', failure.fillId ?? undefined);
    expect(id).toBe('r1');
    expect(store.routines).toHaveLength(1);
    expect(store.routines[0].items).toHaveLength(2);
    expect(store.marked).toEqual([['r1', '2026-10-21']]);
  });

  it('the limit is reached at the same moment: the failed line only, no "Try again"', async () => {
    store.createFails = limitError();
    const e = await saveFirstRoutine(data(), 'Chest & Arms').catch((x: unknown) => x);
    expect(routineSaveFailure(e)).toEqual({ line: SAVE_FIRST_ROUTINE.failed, retry: false, fillId: null });
    expect(store.routines).toHaveLength(0);
  });

  it('negative: any other error offers "Try again" for the whole save', () => {
    expect(routineSaveFailure(new Error('db locked'))).toEqual({ line: SAVE_FIRST_ROUTINE.failed, retry: true, fillId: null });
  });

  it('the new words are exactly as agreed', () => {
    expect(SAVE_FIRST_ROUTINE.ask).toBe('Will you do these exercises again?');
    expect(SAVE_FIRST_ROUTINE.savedTitle).toBe('Saved as a routine');
    expect(SAVE_FIRST_ROUTINE.savedLine).toBe('Next time, find it in "My routines" on the Workout tab.');
    expect(SAVE_FIRST_ROUTINE.notNow).toBe('Not now');
  });
});
