/**
 * R-1141 part 0: the menu of a workout on Profile works again after Repeat or Edit.
 *
 * The workout page goes away after Repeat, so its guard stays held. Profile is a tab: it stays under the open
 * workout, so its buttons must work again when the member comes back.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => {
  const save = { fails: false };
  return {
    save,
    answer: 'none' as 'none' | 'resume',
    start: vi.fn(async () => undefined),
    edit: vi.fn(async () => undefined),
    routine: vi.fn(async () => {
      if (save.fails) throw new Error('disk full');
      return 'r1';
    }),
    shown: vi.fn(),
  };
});

vi.mock('react', () => ({ useRef: (v: unknown) => ({ current: v }), useState: (v: unknown) => [v, () => undefined] }));
vi.mock('@/components/ui', () => ({ askConfirm: async () => false }));
vi.mock('@/lib/tell', () => ({ tell: async () => undefined }));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/plan/routineLimitPrompt', () => ({ roomForRoutines: async () => true, showIfRoutineLimit: () => false }));
vi.mock('@/tracker/db/folderRepo', () => ({ listFolders: async () => [], MY_ROUTINES: 'My routines', OTHER_ROUTINES: 'Other routines' }));
vi.mock('@/tracker/db/routineRepo', () => ({ createRoutineFromWorkout: h.routine }));
vi.mock('@/tracker/db/trackerSets', () => ({ getSessionSetMeta: async () => new Map() }));
vi.mock('@/tracker/services/editDraft', () => ({ uneditableReason: () => null }));
vi.mock('@/tracker/services/finishSummary', () => ({ sessionTitle: () => 'Push' }));
vi.mock('@/tracker/services/workoutDelete', () => ({ deleteWorkout: async () => ({ deleted: true }) }));
vi.mock('@/tracker/services/workoutStart', () => ({ askAboutOpenWorkout: async () => h.answer, showActiveWorkout: h.shown }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  useActiveWorkout: (pick: (s: unknown) => unknown) =>
    pick({ startFromSession: h.start, startEditingSession: h.edit, hydrate: async () => undefined }),
}));

import { useWorkoutActions } from '@/tracker/lib/useWorkoutActions';

type Data = Parameters<ReturnType<typeof useWorkoutActions>['onRepeat']>[0];
type Nav = Parameters<typeof useWorkoutActions>[0];
const DATA = { session: { id: 's1', title: 'Push day', dateISO: '2026-12-24', dayType: 'push', exercises: [] } } as unknown as Data;
const NAV = { push: () => undefined } as unknown as Nav;
const profile = (show = vi.fn()) => ({ show, menu: useWorkoutActions(NAV, show) });
/** The workout opens (0 ms), then slides in (700 ms). */
const slide = async (): Promise<void> => {
  await vi.advanceTimersByTimeAsync(0);
  await vi.advanceTimersByTimeAsync(700);
};
/** "Save as routine" holds its button for 700 ms (part B). */
const saveRoutine = async (menu: ReturnType<typeof useWorkoutActions>): Promise<unknown> => {
  const saved = menu.onSaveRoutine(DATA, null, []);
  await vi.advanceTimersByTimeAsync(700);
  return saved;
};

beforeEach(() => {
  vi.useFakeTimers();
  for (const f of [h.start, h.edit, h.routine, h.shown]) f.mockClear();
  h.answer = 'none';
  h.save.fails = false;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the menu on Profile (a tab: it stays under the open workout)', () => {
  it('Repeat, come back: "Save as routine" works', async () => {
    const { menu, show } = profile();
    void menu.onRepeat(DATA);
    await slide();
    expect(show).toHaveBeenCalledTimes(1);
    expect(await saveRoutine(menu)).toBe('ok');
    expect(h.routine).toHaveBeenCalledTimes(1);
  });
  it('Edit, come back: Repeat works', async () => {
    const { menu, show } = profile();
    void menu.onEdit(DATA);
    await slide();
    void menu.onRepeat(DATA);
    await slide();
    expect(h.edit).toHaveBeenCalledTimes(1);
    expect(h.start).toHaveBeenCalledTimes(1);
    expect(show).toHaveBeenCalledTimes(2);
  });
  it('"Resume workout", come back: "Save as routine" works', async () => {
    h.answer = 'resume';
    const { menu } = profile();
    void menu.onRepeat(DATA);
    await slide();
    expect(h.start).not.toHaveBeenCalled();
    expect(await saveRoutine(menu)).toBe('ok');
    expect(h.routine).toHaveBeenCalledTimes(1);
  });
  it('still works: a second quick tap while the workout slides in does nothing', async () => {
    const { menu } = profile();
    void menu.onRepeat(DATA);
    await vi.advanceTimersByTimeAsync(100);
    expect(await menu.onRepeat(DATA)).toBe('busy');
    expect(h.start).toHaveBeenCalledTimes(1);
  });
});

describe('the workout page (it goes away)', () => {
  it('still works: after Repeat its buttons stay held', async () => {
    const page = useWorkoutActions(NAV);
    expect(await page.onRepeat(DATA)).toBe('ok');
    await vi.advanceTimersByTimeAsync(5000);
    expect(await page.onRepeat(DATA)).toBe('busy');
    expect(h.shown).toHaveBeenCalledTimes(1);
    expect(h.start).toHaveBeenCalledTimes(1);
  });
});

describe('"Save as routine": the tap on a folder', () => {
  it('two quick taps on the folder save one routine, after the list slid away', async () => {
    const { menu } = profile();
    const first = menu.onSaveRoutine(DATA, null, [], 260);
    await vi.advanceTimersByTimeAsync(100);
    expect(h.routine).not.toHaveBeenCalled();
    expect(await menu.onSaveRoutine(DATA, null, [], 260)).toBe('busy');
    await vi.advanceTimersByTimeAsync(160);
    expect(h.routine).toHaveBeenCalledTimes(1);
    // Saved, and the button is still held for a late second tap.
    await vi.advanceTimersByTimeAsync(100);
    expect(await menu.onSaveRoutine(DATA, null, [], 260)).toBe('busy');
    await vi.advanceTimersByTimeAsync(340);
    expect(await first).toBe('ok');
    expect(h.routine).toHaveBeenCalledTimes(1);
  });
  it('the save fails: a later tap tries again', async () => {
    const { menu } = profile();
    h.save.fails = true;
    expect(await saveRoutine(menu)).toBe('failed');
    h.save.fails = false;
    expect(await saveRoutine(menu)).toBe('ok');
    expect(h.routine).toHaveBeenCalledTimes(2);
  });
});

describe('"Create" on Pick exercises', () => {
  it('holds its buttons only when a workout was started, not after "Resume workout"', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src', 'app', 'session', 'pick.tsx'), 'utf8').replace(/\r\n/g, '\n');
    const onCreate = src.slice(src.indexOf('const onCreate ='), src.indexOf('const n = picked.length'));
    expect(onCreate).toContain("how === 'started' ? ('left' as const) : undefined");
  });
});
