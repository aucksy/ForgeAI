/**
 * R-919 (6 Dec 2026): the workout notification says why it paused, how long the member trained and
 * what to do next ("Workout paused" / "No sets for an hour, so your workout timer stopped after 45 min.
 * Tap to carry on or finish."), plus the pause fixes from R-731's code review (B1-B4).
 * Design: docs/designs/R-919.md (sections 4a, 12 and the plan). Board: https://claude.ai/artifact/BYn3Hn814urTHcgXU9xYiC
 * Tests first: every new behaviour is it.fails until the build turns it into a plain test.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const platform = vi.hoisted(() => ({ OS: 'android' as string }));
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
}));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: platform,
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import * as holdTimer from '@/tracker/services/holdTimerState';
import '@/tracker/services/idlePause';
import { liveCardContent } from '@/tracker/services/liveCard';
import * as liveClockMod from '@/tracker/services/liveClock';
import { tickFromWatch } from '@/tracker/services/restDoneRun';
import { NO_PAUSE, activeMs } from '@/tracker/services/workoutPause';
import { useActiveWorkout, type DraftExercise, type DraftSet } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';

// New exports this card adds, read loosely so the file typechecks before they exist.
type Words = { title: string; text: string };
const L = liveClockMod as unknown as Record<string, unknown>;
const call = <T,>(name: string, ...a: unknown[]): T => (L[name] as (...x: unknown[]) => T)(...a);
const durationWords = (ms: number): string => call<string>('durationWords', ms);
const pausedWords = (auto: boolean, ms: number): Words => call<Words>('pausedWords', auto, ms);
const quietCard = (runningBody: string, paused: { auto: boolean; ms: number } | null): { title: string; body: string } =>
  call('quietCard', runningBody, paused);
const liveClock = (...a: unknown[]): unknown => (liveClockMod.liveClock as unknown as (...x: unknown[]) => unknown)(...a);
const updateSetAt = (exKey: string, setKey: string, patch: Partial<DraftSet>, at?: number): void =>
  (useActiveWorkout.getState().updateSet as unknown as (e: string, k: string, p: Partial<DraftSet>, a?: number) => void)(exKey, setKey, patch, at);

const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');
const MIN = 60_000;
const IDLE_TEXT = 'No sets for an hour, so your workout timer stopped after {time}. Tap to carry on or finish.';
const MEMBER_TEXT = 'You paused your workout timer after {time}. Tap to carry on or finish.';
const SETTINGS_LINE = 'This shows your exercise, your next set, and how long you have trained during an open workout. It never makes a sound.';
const KT = 'modules/forge-rest/android/src/main/java/com/forgeai/rest/';

/** The one table both sides are held to (WorkoutClockTest.kt carries the same pairs). */
const DURATIONS: Array<[number, string]> = [
  [30_000, '1 min'],
  [59_999, '1 min'],
  [45 * MIN + 59_000, '45 min'],
  [60 * MIN, '1 h'],
  [72 * MIN, '1 h 12 min'],
  [125 * MIN, '2 h 5 min'],
];

const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;

function live(patch: Record<string, unknown>): void {
  useActiveWorkout.setState({
    active: true,
    hydrated: true,
    committing: false,
    startedAt: Date.now() - 30 * MIN,
    editingSessionId: null,
    pastLog: false,
    easyWeek: false,
    exercises: [],
    ...NO_PAUSE,
    pausedAuto: false,
    autoSpan: null,
    ...patch,
  } as never);
}

beforeEach(() => {
  useRestTimer.setState({ endsAt: null, startedAt: null, source: null, defaultSec: 90 });
  holdTimer.noteHoldTimer(false);
});
afterEach(() => {
  useRestTimer.getState().skip();
  holdTimer.noteHoldTimer(false);
  vi.useRealTimers();
});

describe('the paused words (one source: liveClock.ts)', () => {
  it.fails('workout time in words: whole minutes, rounded down, never under 1; hours as "1 h 12 min"', () => {
    for (const [ms, words] of DURATIONS) expect(durationWords(ms)).toBe(words);
  });

  it.fails('paused by the app: the reason, the time trained and the next step', () => {
    expect(pausedWords(true, 45 * MIN + 12_000)).toEqual({
      title: 'Workout paused',
      text: 'No sets for an hour, so your workout timer stopped after 45 min. Tap to carry on or finish.',
    });
  });

  it.fails('paused by the member', () => {
    expect(pausedWords(false, 72 * MIN)).toEqual({
      title: 'Workout paused',
      text: 'You paused your workout timer after 1 h 12 min. Tap to carry on or finish.',
    });
  });

  it.fails('the Android fallback quiet notification uses the same words; running, it is unchanged', () => {
    expect(quietCard('1 of 3 sets done', { auto: true, ms: 45 * MIN })).toEqual({
      title: 'Workout paused',
      body: 'No sets for an hour, so your workout timer stopped after 45 min. Tap to carry on or finish.',
    });
    expect(quietCard('1 of 3 sets done', null)).toEqual({ title: 'Workout in progress', body: '1 of 3 sets done' });
  });
});

describe('the words ride in the clock the Android notification keeps (the watch gets today\'s title and text)', () => {
  const T0 = 1_760_000_000_000;

  it.fails('running with an idle time: the title and the self-pause text template, no old prefix', () => {
    const idle = { idleAt: T0 + 70 * MIN + 1, pauseAt: T0 + 11.5 * MIN };
    expect(liveClock(T0, NO_PAUSE, T0 + 20 * MIN, idle)).toEqual({ base: T0, idleAt: idle.idleAt, pauseAt: idle.pauseAt, title: 'Workout paused', text: IDLE_TEXT });
  });

  it.fails('paused by the member: its own words, and the self-pause words for after a closed-app watch tick (B1)', () => {
    const pause = { pausedAt: T0 + 12 * MIN, pausedTotalMs: 0, pauses: [], pausedAuto: false };
    expect(liveClock(T0, pause, T0 + 20 * MIN, null)).toEqual({ paused: 12 * MIN, title: 'Workout paused', text: MEMBER_TEXT, idleText: IDLE_TEXT });
  });

  it.fails('paused by the app: the "No sets for an hour" words', () => {
    const pause = { pausedAt: T0 + 12 * MIN, pausedTotalMs: 0, pauses: [], pausedAuto: true };
    expect(liveClock(T0, pause, T0 + 20 * MIN, null)).toEqual({ paused: 12 * MIN, title: 'Workout paused', text: IDLE_TEXT, idleText: IDLE_TEXT });
  });

  it('A1 (lock): what the watch gets while paused still names the set (liveCardContent unchanged)', () => {
    const w = { startedAt: T0, pausedAt: T0 + 5, exercises: [card('a', [row('a1')])] };
    const c = liveCardContent(w, () => null, 'metric');
    expect(c.title).toBe('Bench Press');
    expect(c.text.startsWith('Paused · ')).toBe(true);
  });
});

describe('the Android side holds no copy of the words and draws the paused card', () => {
  it.fails('Kotlin fills {time} with the same table (WorkoutClockTest.kt holds every pair)', () => {
    const kt = read(`${KT.replace('main', 'test')}WorkoutClockTest.kt`);
    for (const [ms, words] of DURATIONS) {
      expect(kt).toContain(`durationWords(${ms}L)`);
      expect(kt).toContain(`"${words}"`);
    }
  });

  it.fails('no paused sentence is written in Kotlin; the expanded view is set; the settings line names no button', () => {
    const wc = read(`${KT}WorkoutCard.kt`);
    expect(wc).not.toContain('No sets for an hour');
    expect(wc).not.toContain('You paused');
    expect(wc).toContain('setCustomBigContentView');
    expect(wc).toContain(SETTINGS_LINE);
    expect(wc).not.toContain('and Complete set');
  });

  it.fails('the body line can grow in the expanded view (not forced to one line)', () => {
    const xml = read('modules/forge-rest/android/src/main/res/layout/forge_live_card.xml');
    const text = xml.slice(xml.indexOf('@+id/forge_live_text'));
    expect(text.slice(0, text.indexOf('/>'))).not.toContain('android:singleLine="true"');
  });
});

describe.each(['android', 'ios'])('pause fixes from the R-731 code review (%s)', (os) => {
  beforeEach(() => {
    platform.OS = os;
  });

  it.fails('B3: starting the hold timer after an idle hour ends the pause then; closing it unsaved keeps the workout running', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    holdTimer.noteHoldTimer(true);
    let s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.autoSpan).toEqual({ from: last + 90_000, to: now });
    vi.setSystemTime(now + 5 * MIN);
    holdTimer.noteHoldTimer(false);
    s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(activeMs(start, s, now + 5 * MIN)).toBe(11.5 * MIN + 5 * MIN);
  });

  it.fails('B2 (through B3): back after 70 min, the hold timer started, paused part-way, saved 5 min later: the real minutes count', () => {
    vi.useFakeTimers();
    const now = Date.now();
    vi.setSystemTime(now);
    const start = now - 2 * 60 * MIN;
    const last = start + 10 * MIN;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    holdTimer.noteHoldTimer(true);
    vi.setSystemTime(now + 5 * MIN);
    useActiveWorkout.getState().completeTimedSet('a', 'a2', 60);
    const s = useActiveWorkout.getState();
    expect(s.autoSpan).toEqual({ from: last + 90_000, to: now });
    expect(activeMs(start, s, now + 5 * MIN)).toBe(11.5 * MIN + 5 * MIN);
  });

  it.fails('B4: a number typed for a moment before the pause began leaves the pause alone ("Count it" kept)', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    const P = last + 90_000;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    useActiveWorkout.getState().autoPause(P);
    updateSetAt('a', 'a2', { weightKg: 62.5 }, P - MIN);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBe(P);
    expect(s.pausedAuto).toBe(true);
  });

  it.fails('B4: a watch set done before the pause began, received later, leaves the pause alone', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    const P = last + 90_000;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    useActiveWorkout.getState().autoPause(P);
    tickFromWatch('a', 'a2', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, P - 30_000);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBe(P);
    expect(s.pausedAuto).toBe(true);
  });

  it('B4 (lock): a watch set done after the pause began still ends it at its own moment', () => {
    const now = Date.now();
    const start = now - 3 * 60 * MIN;
    const last = start + 10 * MIN;
    const P = last + 90_000;
    live({ startedAt: start, exercises: [card('a', [row('a1', { weightKg: 60, reps: 8, done: true, doneAt: last }), row('a2')], { restSec: 90 })] });
    useActiveWorkout.getState().autoPause(P);
    const at = P + 80 * MIN;
    tickFromWatch('a', 'a2', { w: 60, r: 8, rpe: null, unit: 'kg' }, null, at);
    const s = useActiveWorkout.getState();
    expect(s.pausedAt).toBeNull();
    expect(s.autoSpan).toEqual({ from: P, to: at });
  });
});
