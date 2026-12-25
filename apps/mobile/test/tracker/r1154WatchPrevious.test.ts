/**
 * R-1154 (S3): with "Suggest my next weight and reps" off, the watch and the notification card get the same numbers as the
 * rows. Here workoutPresence itself runs, with the real rows' rule behind it (rowFill, fillForSet) and the real plan of
 * the sets ahead; only the native card at the end is ours, and it keeps what it was sent.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

interface Post {
  /** What "Done" on the card saves: "40|13||" is 40 kg with 13 reps. */
  values: string | null;
  entry: { w: number; r: number } | null;
  plan: { steps: { setKey: string | null; text: string; values: string | null }[] };
}
const posts = vi.hoisted(() => [] as unknown[]);

vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
  showWorkoutOngoing: async () => undefined,
  clearWorkoutOngoing: async () => undefined,
}));
vi.mock('@/tracker/services/restCard', () => {
  const nothing = (): undefined => undefined;
  const post = (_t: string, _x: string, _i: unknown, done: { values?: string } | null, _l: unknown, plan: string | null, _c: unknown, watch: { entry?: unknown } | null): boolean => {
    posts.push({ values: done?.values ?? null, entry: watch?.entry ?? null, plan: JSON.parse(plan ?? '{"steps":[]}') });
    return true;
  };
  return {
    onRestCardChange: () => nothing, readRestCard: nothing, reconcileWithCard: () => ({ do: 'nothing' }), restCardHolds: () => false,
    showRestCard: () => true, phoneUses24Hour: () => true, ringerMode: () => 'normal', postDoneNote: nothing, takePendingDone: nothing,
    setRestQuiet: nothing, setRestRingThroughDnd: nothing, setRestSoundNative: nothing, setWatchOpenNative: nothing, setWatchWorkoutNative: nothing,
    dismissRestOver: nothing, liveWorkoutCardAvailable: () => true, showLiveWorkoutCard: post, hideLiveWorkoutCard: post, clearLiveWorkoutCard: nothing,
  };
});
vi.mock('@/tracker/services/liveCardImage', () => ({ liveCardImage: () => null }));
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
    // The pretend storage of the phone: every native package is this one stub in the cloud run (vitest.config.ts).
    getItem: async () => null,
    setItem: async () => undefined,
    removeItem: async () => undefined,
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: { OS: 'test' },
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

import { LIVE_CARD_EVERY_MS, startWorkoutPresence } from '@/tracker/services/workoutPresence';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

const row = (key: string, over: object = {}) => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...over });
/** Barbell Row, 40 kg with 13, 13 and 12 reps in the previous workout; set 1 as given. */
const barbellRow = (first: object) => ({
  key: 'c', exerciseId: 'row', name: 'Barbell Row', muscleGroup: 'back', equipment: 'barbell', logType: 'weight_reps', loadMode: 'one',
  previousSets: [13, 13, 12].map((reps) => ({ weightKg: 40, reps })), previousWarmups: [], prevTyped: true,
  sets: [row('s1', first), row('s2'), row('s3')],
});
const open = (first: object): void =>
  useActiveWorkout.setState({ active: true, hydrated: true, editingSessionId: null, pastLog: false, startedAt: Date.now() - 60_000, workoutName: 'Pull', exercises: [barbellRow(first)] } as never);
const last = (): Post => posts[posts.length - 1] as Post;
/** Longer than the shortest time between two posts of the card. */
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, LIVE_CARD_EVERY_MS + 60));

let stop: () => void = () => undefined;
beforeEach(() => {
  posts.length = 0;
});
afterEach(() => {
  stop();
  useTrackerPrefs.setState({ suggestNext: true });
});

/** What the watch opens with, what "Done" saves, and the sets ahead (also used with the app closed). */
const sent = (): unknown => {
  const p = last();
  return { watch: [p.entry?.w, p.entry?.r], done: p.values, ahead: p.plan.steps.filter((s) => s.setKey).map((s) => s.text) };
};
const PREVIOUS = { watch: [40, 13], done: '40|13||', ahead: ['Set 2 of 3 · 40 kg × 13', 'Set 3 of 3 · 40 kg × 12'] };

describe('the watch and the notification card with suggestions off (S3)', () => {
  it('after set 1 with 11 reps, set 2 is sent with its own previous 40 kg and 13 reps, and set 3 with 12', () => {
    useTrackerPrefs.setState({ suggestNext: false });
    open({});
    stop = startWorkoutPresence();
    open({ weightKg: 40, reps: 11, done: true, doneAt: Date.now() });
    expect(sent()).toEqual(PREVIOUS);
  });
  it('after set 1 at 45 kg, sets 2 and 3 are sent at 45 kg with their own previous reps', () => {
    useTrackerPrefs.setState({ suggestNext: false });
    open({});
    stop = startWorkoutPresence();
    open({ weightKg: 45, reps: 13, done: true, doneAt: Date.now() });
    expect(sent()).toEqual({ watch: [45, 13], done: '45|13||', ahead: ['Set 2 of 3 · 45 kg × 13', 'Set 3 of 3 · 45 kg × 12'] });
  });
  it('the switch turned off in an open workout sends them again, with no tick', async () => {
    open({ weightKg: 40, reps: 11, done: true, doneAt: Date.now() });
    stop = startWorkoutPresence();
    // On: set 2 follows this workout (R-439), so it is not the previous 13.
    expect(last().values).not.toBe('40|13||');
    useTrackerPrefs.getState().setSuggestNext(false);
    await settle();
    expect(sent()).toEqual(PREVIOUS);
  });
});
