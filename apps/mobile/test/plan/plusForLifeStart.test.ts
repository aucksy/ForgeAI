/**
 * R-1405: what a member on Basic sees at the moment the gift comes. The app's own planSync runs (its start, its answer to a
 * finished workout, the watch lock) with a made-up server and made-up workouts, and the PLUS pill of the Workout tab, the
 * free-month pop-up and the host of the page "MettleUp Plus is yours." are drawn for real (test/helpers/draw.ts). Scenarios of
 * openspec/changes/plus-for-life: the pill and the watch; no free-month pop-up just before the gift; still works: the watch lock.
 */
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { LifeRow } from '@/plan/plusForLife';

import { draw, type Drawn } from '../helpers/draw';

const h = vi.hoisted(() => ({
  rows: [] as LifeRow[],
  lastFinished: null as number | null,
  /** What the server does with an ask of n workouts; null = no internet. */
  answer: (_n: number): object | null => null,
  answerMs: 0,
  /** What the watch was told: the words of the lock, or null = open. */
  watch: [] as ({ title: string; text: string } | null)[],
  /** The titles of the pop-ups, and the pages that opened by themselves. */
  asked: [] as string[],
  went: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-router', () => ({ useRouter: () => ({ push: (to: string) => void h.went.push(to) }), useSegments: () => ['(tabs)', 'workout'] }));
vi.mock('@/components/ui', () => ({
  askConfirm: async (q: { title: string }) => {
    h.asked.push(q.title);
    return false;
  },
}));
vi.mock('@/db', () => ({ initDb: async () => ({ getFirstAsync: async () => ({ t: h.lastFinished }) }), getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/cloud/config', () => ({ isCloudConfigured: () => true, SUPABASE_URL: 'https://live.example' }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => ({ userId: 'me' }) }));
vi.mock('@/cloud/session', () => ({ isCloudActive: async () => true }));
vi.mock('@/cloud/client', () => {
  const reply = async (name: string, body: { p_workouts?: unknown[] }) => {
    if (name !== 'member_plus_life_ask') return { data: null, error: { message: 'offline' } };
    if (h.answerMs > 0) await new Promise((r) => setTimeout(r, h.answerMs));
    const a = h.answer(body.p_workouts?.length ?? 0);
    return a ? { data: { ok: true, ...a }, error: null } : { data: null, error: { message: 'offline' } };
  };
  return {
    getSupabase: () => ({
      rpc: (name: string, body: { p_workouts?: unknown[] }) => ({ abortSignal: () => reply(name, body) }),
      auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } }, error: null }) },
    }),
  };
});
vi.mock('@/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }), subscribe: () => () => undefined, persist: { hasHydrated: () => true } } }));
vi.mock('@/shop/membershipQa', () => ({ startQaDesk: () => undefined }));
vi.mock('@/theme/gymTheme', async () => ({ useGymTheme: await (await import('../helpers/draw')).storePart({ opening: null as object | null }) }));
vi.mock('@/tracker/store/activeWorkoutStore', async () => ({ useActiveWorkout: await (await import('../helpers/draw')).storePart({ active: false, hydrated: true }) }));
vi.mock('@/tracker/services/restCard', () => ({ setWatchLock: (words: { title: string; text: string } | null) => void h.watch.push(words) }));
vi.mock('@/plan/plusForLifeRead', async () => {
  const { lifeCounted } = await import('@/plan/plusForLife');
  return { readLifeRows: async (since: string, lifeFrom: number | null) => lifeCounted(h.rows, since, lifeFrom) };
});

const NOW = Date.parse('2026-12-30T18:00:00+05:30');
const HOUR = 3_600_000;
const rows = (n: number): LifeRow[] =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, source: 'manual', dateISO: '2026-12-28', startedAt: NOW - 48 * HOUR + i * HOUR + 1_234, endedAt: NOW - 48 * HOUR + i * HOUR + 9_999, workingSets: 2 }));
/** A server with a place left: the 4th workout gives the gift. */
const placeLeft = (n: number): object => (n >= 4 ? { state: 'given', givenOn: '2026-12-30', show: true } : { state: 'open', since: '2026-12-01', promise: true });

let p: Drawn;

/** A launch of the app by a member whose free month began on 1 November, so it has ended: Basic. */
async function launch(kept: object = {}): Promise<void> {
  const { EMPTY_PLAN } = await import('@/plan/memberPlan');
  const { useMemberPlan } = await import('@/plan/memberPlanStore');
  await useMemberPlan.persist.rehydrate();
  useMemberPlan.setState({ ...EMPTY_PLAN, trialStartedOn: '2026-11-01', ...kept });
  const { PlanLabel } = await import('@/components/brand/PlanLabel');
  const { PlanNotice } = await import('@/plan/PlanNotice');
  const { PlusLifeHost } = await import('@/plan/PlusLifeHost');
  const { startPlanSync } = await import('@/plan/planSync');
  p = draw(createElement(Fragment, null, createElement(PlanLabel), createElement(PlanNotice), createElement(PlusLifeHost, { setUp: true, started: true })));
  // planSync loads these when it needs them; loaded here, the pretend clock never runs ahead of a file that is still read.
  await Promise.all([import('@/plan/plusServer'), import('@/plan/plusForLife'), import('@/plan/plusForLifeRead'), import('@/shop/workoutDone'), import('@/tracker/services/restCard')]);
  startPlanSync();
  await quiet();
}
/** Until all that was started is done, with the clock standing still. */
async function quiet(): Promise<void> {
  for (let i = 0; i < 6; i++) await p.settle();
}
/** Time goes by in small steps, so an answer and what follows it come in their real order. */
async function later(ms: number): Promise<void> {
  const step = Math.max(100, ms / 60);
  for (let gone = 0; gone < ms; gone += step) {
    await vi.advanceTimersByTimeAsync(Math.min(step, ms - gone));
    await p.settle();
  }
  await quiet();
}

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  Object.assign(h, { rows: [], lastFinished: null, answer: () => null, answerMs: 0, watch: [], asked: [], went: [] });
});
afterEach(() => {
  p.unmount();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('the pill and the watch', () => {
  it('a member on Basic gets the gift at the 4th workout: the PLUS pill shows and the watch opens at once', async () => {
    const { WATCH_LOCKED } = await import('@/plan/planWords');
    h.rows = rows(3);
    h.lastFinished = h.rows[2].endedAt;
    h.answer = placeLeft;
    await launch({ seenEnded: '2026-11-30' });
    // still works: the watch lock: Basic, no gift
    expect(h.watch).toEqual([WATCH_LOCKED]);
    expect(p.has('plan-label')).toBe(false);

    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const workout = useActiveWorkout as unknown as { setState: (s: object) => void };
    workout.setState({ active: true });
    await quiet();
    h.rows = rows(4);
    h.lastFinished = h.rows[3].endedAt;
    workout.setState({ active: false });
    await p.until(() => h.watch.length > 1);
    await quiet();
    expect(Date.now()).toBe(NOW);
    expect(h.watch).toEqual([WATCH_LOCKED, null]);
    expect(p.has('plan-label')).toBe(true);
    expect(p.text()).toContain('PLUS');
  });

  it('still works: the watch lock: a member on Basic with no gift stays locked, told once, with the words as before', async () => {
    h.rows = rows(2);
    h.answer = placeLeft;
    await launch({ seenEnded: '2026-11-30' });
    await later(20_000);
    expect(h.watch).toEqual([{ title: 'MettleUp Plus', text: 'The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone.' }]);
    expect(p.has('plan-label')).toBe(false);
  });
});

describe('no free-month pop-up just before the gift', () => {
  it('the free month has ended and 4 workouts count: only the page of the gift opens, also with a slow answer', async () => {
    h.rows = rows(4);
    h.answer = placeLeft;
    // Two asks (the first day, then the 4 workouts), so the gift comes after 6 seconds.
    h.answerMs = 3_000;
    await launch();
    await later(5_900);
    expect([h.asked, h.went]).toEqual([[], []]);
    await later(600);
    expect([h.asked, h.went]).toEqual([[], ['/plus-for-life']]);
    await later(60_000);
    expect(h.asked).toEqual([]);
  });

  it('still works: the free-month pop-ups: with 3 workouts the pop-up shows once, as soon as the server has answered', async () => {
    h.rows = rows(3);
    h.answer = placeLeft;
    h.answerMs = 1_000;
    await launch();
    expect(h.asked).toEqual([]);
    await later(1_100);
    expect([h.asked, h.went]).toEqual([['Your free month has ended'], []]);
    await later(60_000);
    expect(h.asked).toHaveLength(1);
  });
});
