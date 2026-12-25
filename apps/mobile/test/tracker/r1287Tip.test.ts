/**
 * R-1287 (task 1.8, design 3.6): the muscle tip and the easy-week offer inside Up next. In time: in the first picture.
 * Late: at the next visit, and never on another routine. Add, Swap, Undo and "Not now" change it at once, as before.
 * The real `useFirstView`, `useUpNextGuests` and `useShownGuests` run; only the reads are stand-ins.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type R = { id: string; exercises: { exerciseId: string }[] };
type F = { id: string; routines: R[] };
const phone = vi.hoisted(() => ({
  up: 'legs' as string | null,
  status: 'next',
  folders: [] as F[],
  tip: 'calves' as string | null,
  tipMs: 0,
  stalled: 0,
  stalledMs: 0,
  asked: 0,
}));
vi.mock('react', async (original) => ({ ...(await original<object>()), ...(await import('../helpers/hookScreen')).hooks }));
vi.mock('@/lib/qaSteady', () => ({ steadyBuild: () => false }));
vi.mock('@/lib/reportCaught', () => ({ reportCaught: () => undefined }));
vi.mock('@/lib/retryRead', () => ({ readWithRetry: (f: () => Promise<unknown>) => f() }));
vi.mock('@/tracker/db/folderRepo', () => ({ getRoutineAnywhere: async (id: string) => ({ id }) }));
vi.mock('@/tracker/services/workoutFolders', () => ({ getWorkoutFolders: async () => phone.folders }));
vi.mock('@/tracker/services/upNextService', () => ({ upNextToday: (up: { status: string; nextId: string | null }) => up }));
vi.mock('@/tracker/services/coachTargets', () => ({
  stalledLiftsInPlan: () => new Promise((r) => { const n = phone.stalled; setTimeout(() => r(n), phone.stalledMs); }),
}));
vi.mock('@/tracker/services/muscleTips', () => ({
  muscleTipFor: ({ id }: { id: string }) =>
    new Promise((r) => {
      phone.asked += 1;
      const group = phone.tip;
      setTimeout(() => r(group ? { routineId: id, group, line: `${group} on ${id}` } : null), phone.tipMs);
    }),
}));
vi.mock('@/tracker/store/muscleTipsStore', () => {
  const prefs = { on: true, quiet: new Set<string>() };
  return { useMuscleTips: { getState: () => prefs }, quietGroups: () => prefs.quiet };
});
vi.mock('@/tracker/lib/quietAdvice', () => ({ quietAdvice: (put: Set<string>) => ({ groups: put }) }));

import { useFirstView } from '@/lib/useFirstView';
import { tipFor, tipSignature } from '@/tracker/lib/heldTip';
import { useShownGuests, useUpNextGuests, type UpNextGuests } from '@/tracker/services/useUpNextGuests';
import { useMuscleTips } from '@/tracker/store/muscleTipsStore';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';
import { hookScreen } from '../helpers/hookScreen';

const routine = (id: string, ...ex: string[]): R => ({ id, exercises: ex.map((exerciseId) => ({ exerciseId })) });
const plan = (...routines: R[]): F[] => [{ id: 'mine', routines }];
const prefs = useMuscleTips.getState() as unknown as { on: boolean; quiet: Set<string> };
let clock: FakeClock;
beforeEach(() => {
  Object.assign(phone, { up: 'legs', status: 'next', folders: plan(routine('legs', 'squat'), routine('push', 'bench')), tip: 'calves', tipMs: 0, stalled: 0, stalledMs: 0, asked: 0 });
  prefs.on = true;
  prefs.quiet = new Set();
  clock = fakeClock();
});
afterEach(() => clock.stop());

type Up = { status: string; nextId: string | null };
/** The tab's order: guests, reads, what is drawn. */
async function tab() {
  const at = { visit: 1, tick: 0 };
  const screen = hookScreen(() => {
    const guests: UpNextGuests = useUpNextGuests(at);
    const { data, open, reread } = useFirstView<{ up: Up; folders: F[] }>(
      {
        up: async () => {
          const tell = guests.tipAsk();
          const up = { status: phone.status, nextId: phone.up };
          tell(up as never);
          return up;
        },
        folders: async () => phone.folders,
      },
      { visit: at.visit, guestsReady: guests.ready },
    );
    const shown = useShownGuests(guests, { open, nextId: data.up?.status === 'next' ? data.up.nextId : null, folders: data.folders as never });
    return { open, reread, guests, tip: shown.tip as unknown as { line: string } | null, stalled: shown.stalled };
  });
  await clock.settle();
  return {
    line: () => screen.now().tip?.line ?? null,
    now: () => screen.now(),
    lines: () => screen.draws.map((d) => (d.open ? d.tip?.line ?? null : 'before')),
    visit: async () => {
      at.visit += 1;
      screen.again();
      await clock.settle();
    },
    /** `setTick` and its effect. */
    change: async () => {
      at.tick += 1;
      screen.again();
      await clock.settle();
      screen.now().reread();
      await clock.settle();
    },
  };
}

describe('the tip and a visit', () => {
  it('in time: it is in the first picture', async () => {
    phone.tipMs = 60;
    const t = await tab();
    expect(t.now().open).toBe(false);
    await clock.advance(70);
    expect(t.now().open).toBe(true);
    expect(t.line()).toBe('calves on legs');
    expect(t.lines().find((l) => l !== 'before')).toBe('calves on legs');
  });
  it('late: the page does not wait and nothing comes in; it is in the picture of the next visit', async () => {
    phone.tipMs = 400;
    const t = await tab();
    await clock.advance(130);
    expect(t.now().open).toBe(true);
    await clock.advance(1000);
    expect(t.line()).toBeNull();
    await t.visit();
    await clock.advance(130);
    expect(t.line()).toBe('calves on legs');
  });
  it('late, and her routines changed meanwhile: it is not shown, and the new one waits its turn', async () => {
    phone.tipMs = 400;
    const t = await tab();
    await clock.advance(1000);
    phone.folders = plan(routine('legs', 'squat', 'calf_raise'), routine('push', 'bench'));
    phone.tip = null;
    await t.visit();
    await clock.advance(1000);
    expect(t.line()).toBeNull();
  });
  it('on screen, and the exercise was added on the routine page: it goes with the next picture, also when the new answer is late', async () => {
    const t = await tab();
    await clock.advance(200);
    expect(t.line()).toBe('calves on legs');
    phone.folders = plan(routine('legs', 'squat', 'calf_raise'), routine('push', 'bench'));
    phone.tip = null;
    phone.tipMs = 400;
    await t.visit();
    await clock.advance(130);
    expect(t.now().open).toBe(true);
    expect(t.line()).toBeNull();
  });
  it('a return with nothing changed: it stays, without an empty moment', async () => {
    const t = await tab();
    await clock.advance(200);
    phone.tipMs = 300;
    const before = t.lines().length;
    await t.visit();
    await clock.advance(1000);
    expect(t.line()).toBe('calves on legs');
    expect(t.lines().slice(before).filter((l) => l === null)).toEqual([]);
  });
  it('done today: no tip, and nobody asks for one', async () => {
    phone.status = 'doneToday';
    const t = await tab();
    await clock.advance(200);
    expect(t.line()).toBeNull();
    expect(phone.asked).toBe(0);
  });
});

describe('still works: Add, Swap, Undo, "Not now" and another plan', () => {
  it('Add or Swap: it goes at once, nothing follows; Undo: it is back at once', async () => {
    const t = await tab();
    await clock.advance(200);
    const was = phone.folders;
    t.now().guests.tipDone();
    await clock.settle();
    expect(t.line()).toBeNull();
    phone.folders = plan(routine('legs', 'squat', 'calf_raise'), routine('push', 'bench'));
    phone.tip = null;
    await t.change();
    await clock.advance(500);
    expect(t.line()).toBeNull();
    phone.folders = was;
    phone.tip = 'calves';
    phone.tipMs = 300;
    await t.change();
    await clock.advance(400);
    expect(t.line()).toBe('calves on legs');
  });
  it('"Not now": it goes at once, and stays away at the next visit, also while the new answer is awaited', async () => {
    const t = await tab();
    await clock.advance(200);
    prefs.quiet = new Set(['calves']);
    phone.tip = null;
    phone.tipMs = 400;
    t.now().guests.tipDone();
    await clock.settle();
    expect(t.line()).toBeNull();
    await t.visit();
    await clock.advance(1000);
    expect(t.line()).toBeNull();
  });
  it('another plan is followed on the tab: the old tip goes with the old routine, never on the new one', async () => {
    const t = await tab();
    await clock.advance(200);
    phone.up = 'push';
    phone.tip = null;
    phone.tipMs = 500;
    await t.change();
    expect(t.line()).toBeNull();
    await clock.advance(1000);
    expect(t.line()).toBeNull();
  });
  it('a routine is dragged to a new place: the tip does not go and come back', async () => {
    const t = await tab();
    await clock.advance(200);
    phone.folders = plan(routine('push', 'bench'), routine('legs', 'squat'));
    phone.tipMs = 300;
    const before = t.lines().length;
    await t.change();
    await clock.advance(1000);
    expect(t.line()).toBe('calves on legs');
    expect(t.lines().slice(before).filter((l) => l !== 'calves on legs')).toEqual([]);
  });
});

describe('the easy-week offer', () => {
  it('in time: in the first picture; late: the next visit', async () => {
    phone.stalled = 3;
    const t = await tab();
    await clock.advance(200);
    expect(t.now().stalled).toBe(3);
    phone.stalled = 0;
    phone.stalledMs = 400;
    await t.visit();
    await clock.advance(1000);
    expect(t.now().stalled).toBe(3);
    await t.visit();
    await clock.advance(1000);
    expect(t.now().stalled).toBe(0);
  });
  it('after a change on the tab the new count shows at once', async () => {
    const t = await tab();
    await clock.advance(200);
    phone.stalled = 4;
    phone.stalledMs = 200;
    await t.change();
    await clock.advance(300);
    expect(t.now().stalled).toBe(4);
  });
});

describe('tipFor and tipSignature', () => {
  const held = { routineId: 'legs', sig: 's', tip: { group: 'calves' } } as never;
  const now = { nextId: 'legs', sig: 's', quiet: () => false };
  it('only its own routine, the same routines, and a muscle that is not put away', () => {
    expect(tipFor(held, now)).toBeTruthy();
    expect(tipFor(null, now)).toBeNull();
    expect(tipFor(held, { ...now, nextId: 'push' })).toBeNull();
    expect(tipFor(held, { ...now, nextId: null })).toBeNull();
    expect(tipFor(held, { ...now, sig: 'other' })).toBeNull();
    expect(tipFor(held, { ...now, sig: null })).toBeNull();
    expect(tipFor(held, { ...now, quiet: (g) => g === 'calves' })).toBeNull();
  });
  it('another exercise, order, routine or folder gives another text', () => {
    const of = (f: F[]) => tipSignature(f as never);
    const base = of(plan(routine('a', 'x', 'y'), routine('b')));
    expect(of(plan(routine('a', 'x', 'y'), routine('b')))).toBe(base);
    for (const f of [plan(routine('a', 'y', 'x'), routine('b')), plan(routine('b'), routine('a', 'x', 'y')), plan(routine('a', 'x', 'y')), plan(routine('a', 'x'), routine('b', 'y')), [{ id: 'other', routines: plan(routine('a', 'x', 'y'), routine('b'))[0].routines }]]) expect(of(f)).not.toBe(base);
  });
});

describe('the wiring [source-text check]', () => {
  const tabSrc = readFileSync(join(__dirname, '../../src/app/(tabs)/workout.tsx'), 'utf8').replace(/\r\n/g, '\n');
  it('the page waits a moment for the guests, except under an open workout or with a notice', () => {
    expect(tabSrc).toContain('const allGuests = inHand || picked != null || (guests.ready && savedRead);');
    expect(tabSrc).toContain('useFirstView(workoutReads(day, guests.tipAsk), { visit,');
  });
  it('each answer to the tip takes it away at once', () => {
    expect(tabSrc.match(/guests\.tipDone\(\);/g)).toHaveLength(3);
    expect(tabSrc).toMatch(/undoMuscleTip\(done\)\n\s*\.then\(\(\) => setTick\(/);
  });
});
