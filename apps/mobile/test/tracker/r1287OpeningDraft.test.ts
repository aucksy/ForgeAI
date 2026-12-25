/**
 * R-1287 (task 1.2): the open workout comes first. As soon as the saved text is read the Workout tab knows it
 * (`openingDraft`); a tap on Resume opens it after 300 ms although its numbers are still read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const META = new Map<string, string>();
let targetsMs = 2000;
vi.mock('@/db', () => ({
  getDb: () => ({ withTransactionAsync: async (f: () => Promise<void>) => f(), getAllAsync: async () => [], getFirstAsync: async () => null, runAsync: async () => undefined }),
  getMeta: async (k: string) => META.get(k) ?? null,
  setMeta: async (k: string, v: string) => void META.set(k, v),
}));
vi.mock('@/tracker/services/coachTargets', () => ({
  getTargetsForCards: () => new Promise((r) => setTimeout(() => r(new Map()), targetsMs)),
  getTargetsForLooseCards: async () => new Map(),
}));
vi.mock('@/plan/memberPlanStore', () => ({
  canUseNow: () => true,
  useMemberPlan: Object.assign(() => null, { subscribe: () => () => undefined, getState: () => ({}) }),
}));

import { upNextCard } from '@/tracker/lib/upNext';
import { NUMBERS_FAIL_MS, RESTORE_TARGETS_WAIT_MS, RESUME_TAP_WAIT_MS, useActiveWorkout, waitsForNumbers } from '@/tracker/store/activeWorkoutStore';
import { useTargets } from '@/tracker/store/targetStore';

import { fakeClock, type FakeClock } from '../helpers/fakeClock';

const KEY = 'activeWorkoutDraft';
const START = 1_765_999_000_000;
const row = (key: string) => ({ key, weightKg: null, reps: null, done: false, isWarmup: false, setType: 'normal', rpe: null });
const draft = () => ({
  startedAt: START,
  dayType: 'full',
  planDayId: 'day-1',
  routineId: 'day-1',
  workoutName: 'Pull 1',
  exercises: [{ key: 'a', exerciseId: 'bench', name: 'Bench Press', logType: 'weight_reps', sets: [row('a1')], previousSets: [{ weightKg: 60, reps: 8 }] }],
});
const st = () => useActiveWorkout.getState();
const fresh = useActiveWorkout.getState();
let clock: FakeClock;

beforeEach(() => {
  clock = fakeClock();
  targetsMs = 2000;
  META.clear();
  useTargets.setState({ sig: null, plus: null, targets: new Map() });
  useActiveWorkout.setState({ ...fresh, active: false, hydrated: false, openingDraft: null, numbersFor: null, exercises: [], startedAt: null });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(async () => {
  await clock.advance(NUMBERS_FAIL_MS + 1000);
  clock.stop();
  vi.restoreAllMocks();
});

describe('the saved workout is known before its numbers', () => {
  it('knows it as soon as the text is read', async () => {
    META.set(KEY, JSON.stringify(draft()));
    void st().hydrate();
    await clock.settle();
    expect(st().openingDraft).toEqual({ name: 'Pull 1', startedAt: START });
  });

  it('shows it while the Targets take 2 s, and is never without both', async () => {
    META.set(KEY, JSON.stringify(draft()));
    const states: string[] = [];
    void st().hydrate();
    await clock.settle();
    const off = useActiveWorkout.subscribe((s) => states.push(`${s.active ? 'active' : ''}${s.openingDraft ? 'opening' : ''}`));
    await clock.advance(1900);
    expect(st()).toMatchObject({ active: false, hydrated: false, openingDraft: { name: 'Pull 1' } });
    await clock.advance(100);
    off();
    expect(st()).toMatchObject({ active: true, hydrated: true, openingDraft: null, numbersFor: null });
    expect(states).not.toContain('');
    expect(clock.waiting()).toBe(0);
  });

  it('broken text, or none, ends with neither', async () => {
    META.set(KEY, '{"startedAt": 17');
    await st().hydrate();
    expect(st()).toMatchObject({ active: false, hydrated: true, openingDraft: null, numbersFor: null, savedWorkout: 'none' });
  });

  it('opens at the limit of 3 s as before, and waits on for its numbers', async () => {
    targetsMs = 5000;
    META.set(KEY, JSON.stringify(draft()));
    let result = 'waits';
    void st().hydrate().then(() => (result = 'done'));
    await clock.advance(RESTORE_TARGETS_WAIT_MS);
    expect(result).toBe('done');
    expect(st()).toMatchObject({ active: true, hydrated: false, numbersFor: START, startedAt: START, openingDraft: null });
    expect(waitsForNumbers(st())).toBe(true);
    await clock.advance(2000);
    expect(st()).toMatchObject({ active: true, hydrated: true, numbersFor: null });
    expect(clock.waiting()).toBe(0);
  });
});

describe('a tap on Resume or Discard', () => {
  it('opens the workout 300 ms later, with its numbers still to come', async () => {
    META.set(KEY, JSON.stringify(draft()));
    const done = st().hydrate();
    await clock.settle();
    st().hurryRestore();
    st().hurryRestore();
    await clock.advance(RESUME_TAP_WAIT_MS - 1);
    expect(st().active).toBe(false);
    await clock.advance(1);
    await done;
    expect(st()).toMatchObject({ active: true, hydrated: false, numbersFor: START, openingDraft: null });
    // Another `hydrate` does not end the wait.
    await st().hydrate();
    expect(st().hydrated).toBe(false);
  });

  it('does nothing when no workout is being opened', async () => {
    st().hurryRestore();
    await clock.advance(1000);
    expect(st()).toMatchObject({ active: false, openingDraft: null });
  });

  it('a Discard in the wait leaves nothing for the next workout', async () => {
    META.set(KEY, JSON.stringify(draft()));
    const done = st().hydrate();
    await clock.settle();
    st().hurryRestore();
    await clock.advance(RESUME_TAP_WAIT_MS);
    await done;
    await st().discard();
    st().startEmpty();
    const next = st().startedAt;
    await clock.advance(NUMBERS_FAIL_MS);
    expect(st()).toMatchObject({ active: true, hydrated: true, numbersFor: null, startedAt: next, exercises: [] });
  });

  it('a workout begun meanwhile wins', async () => {
    META.set(KEY, JSON.stringify(draft()));
    const done = st().hydrate();
    await clock.settle();
    st().startEmpty();
    await clock.advance(3000);
    await done;
    expect(st()).toMatchObject({ active: true, hydrated: true, exercises: [], openingDraft: null, numbersFor: null });
    expect(st().startedAt).not.toBe(START);
  });
});

it('the card has no count line while the workout opens', () => {
  const c = upNextCard({ open: { name: 'Pull 1', countsLine: '', started: 'Started 10:05' } } as unknown as Parameters<typeof upNextCard>[0]);
  expect(JSON.stringify(c)).toContain('Started 10:05 · Pull 1');
  expect(JSON.stringify(c)).not.toContain('Pull 1 ·');
});
