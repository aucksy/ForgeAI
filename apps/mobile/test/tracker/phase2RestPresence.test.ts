/**
 * Phase 2, packet D — the workout cards during a rest (RT-05) and alert choices that change
 * mid-rest (RT-07, RT-12). Fails on the code before this packet.
 * R-1161 (watch-and-phone-agree): the two switches that the watch follows, and the workout's start time.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const seen = { ongoing: [] as string[], quiet: [] as boolean[], dnd: [] as boolean[], sound: [] as string[], open: [] as boolean[], link: [] as string[] };
let holds = false;
/** The native live workout card is in this build (only the R-1161 start-time test says so). */
let nativeCard = false;
vi.mock('@/tracker/services/workoutAlerts', () => ({
  scheduleRestEnd: async () => undefined,
  cancelRestEnd: async () => undefined,
  showWorkoutOngoing: async (_t: string, body: string) => {
    seen.ongoing.push(body);
  },
  clearWorkoutOngoing: async () => undefined,
}));
vi.mock('@/tracker/services/restCard', () => ({
  onRestCardChange: () => () => undefined,
  readRestCard: () => undefined,
  reconcileWithCard: () => ({ do: 'nothing' }),
  restCardHolds: () => holds,
  showRestCard: () => true,
  // 13 Oct 2026: no native live workout card here (the old quiet card is what this checks).
  liveWorkoutCardAvailable: () => nativeCard,
  showLiveWorkoutCard: () => {
    if (nativeCard) seen.link.push('show');
    return nativeCard;
  },
  hideLiveWorkoutCard: () => {
    if (nativeCard) seen.link.push('hide');
    return nativeCard;
  },
  clearLiveWorkoutCard: () => undefined,
  phoneUses24Hour: () => true,
  ringerMode: () => 'normal',
  dismissRestOver: () => undefined,
  setRestQuiet: (q: boolean) => {
    seen.quiet.push(q);
  },
  setRestSoundNative: (id: string) => {
    seen.sound.push(id);
  },
  setRestRingThroughDnd: (on: boolean) => {
    seen.dnd.push(on);
  },
  setWatchOpenNative: (on: boolean) => {
    seen.open.push(on);
  },
  setWatchWorkoutNative: (startedAt: number) => {
    seen.link.push(`start ${startedAt}`);
  },
}));
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined }));
vi.mock('@/db', () => ({ getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/tracker/store/activeWorkoutStore', async () => {
  const { create } = await import('zustand');
  const useActiveWorkout = create(() => ({
    active: true,
    hydrated: true,
    editingSessionId: null as string | null,
    exercises: [{ sets: [{ done: true, isWarmup: false }, { done: false, isWarmup: false }] }] as unknown[],
  }));
  return { useActiveWorkout, waitsForNumbers: () => false };
});
vi.mock('react-native', () => ({
  AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
  Platform: { OS: 'test' },
}));

import { startWorkoutPresence } from '@/tracker/services/workoutPresence';
import { useActiveWorkout } from '@/tracker/store/activeWorkoutStore';
import { useRestAlertPrefs } from '@/tracker/store/restAlertPrefsStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';
import { useTrackerPrefs } from '@/tracker/store/trackerPrefsStore';

describe('workout cards during a rest', () => {
  beforeEach(() => {
    seen.ongoing = [];
    seen.quiet = [];
    seen.dnd = [];
    seen.sound = [];
    useRestTimer.setState({ endsAt: null, startedAt: null, source: null });
    useTrackerPrefs.setState({ sounds: true });
    useRestAlertPrefs.setState({ ringThroughDnd: false });
  });

  it('RT-05: one card — the workout card keeps the set count while the rest card shows the rest', () => {
    const stop = startWorkoutPresence();
    holds = true;
    useRestTimer.setState({ endsAt: new Date(2026, 9, 5, 18, 42).getTime() });
    expect(seen.ongoing.at(-1)).toBe('1 of 2 sets done');
    holds = false; // a build without the rest card: this card names the rest, in 24-hour time
    useRestTimer.setState({ endsAt: new Date(2026, 9, 5, 18, 43).getTime() });
    expect(seen.ongoing.at(-1)).toBe('Rest · next set at 18:43');
    stop();
  });

  it('RT-07 / RT-12: sounds and Do Not Disturb choices reach the running rest at once', () => {
    const stop = startWorkoutPresence();
    expect(seen.quiet).toEqual([false]);
    useTrackerPrefs.getState().setSounds(false);
    expect(seen.quiet).toEqual([false, true]);
    useRestAlertPrefs.getState().setRingThroughDnd(true);
    expect(seen.dnd).toEqual([false, true]);
    // R-55: the rest-over sound reaches the native alert at once too (the chime unless picked).
    expect(seen.sound).toEqual(['forge']);
    useTrackerPrefs.getState().setRestSound('bell');
    expect(seen.sound).toEqual(['forge', 'bell']);
    useTrackerPrefs.getState().setRestSound('forge');
    stop();
  });
});

describe('R-1161: the switches and the start time that the watch follows', () => {
  type Persist = { hasHydrated: () => boolean; onFinishHydration: (cb: () => void) => () => void };
  const store = useRestAlertPrefs as unknown as { persist?: Persist };
  const realPersist = store.persist;
  let stop: () => void = () => undefined;
  beforeEach(() => {
    seen.dnd = [];
    seen.open = [];
    seen.link = [];
    holds = false;
    nativeCard = false;
    useRestTimer.setState({ endsAt: null, startedAt: null, source: null });
    useRestAlertPrefs.setState({ ringThroughDnd: false, watchOpen: true });
  });
  afterEach(() => {
    stop();
    stop = () => undefined;
    nativeCard = false;
    store.persist = realPersist;
  });

  it('L6: a change of each switch is sent once, and only that switch', () => {
    store.persist = { hasHydrated: () => true, onFinishHydration: () => () => undefined };
    stop = startWorkoutPresence();
    expect(seen.dnd).toEqual([false]);
    expect(seen.open).toEqual([true]);
    useRestAlertPrefs.getState().setWatchOpen(false);
    expect(seen.open).toEqual([true, false]);
    expect(seen.dnd).toEqual([false]);
    useRestAlertPrefs.getState().setRingThroughDnd(true);
    expect(seen.dnd).toEqual([false, true]);
    expect(seen.open).toEqual([true, false]);
    // The same choice again, or another field of the store: nothing is sent.
    useRestAlertPrefs.getState().setWatchOpen(false);
    useRestAlertPrefs.getState().markAlertsHint(1);
    expect(seen.open).toEqual([true, false]);
    expect(seen.dnd).toEqual([false, true]);
  });

  it('L7: before the saved choices are read nothing is sent, so "on" never goes out for a saved "off"', () => {
    const waiting = new Set<() => void>();
    store.persist = {
      hasHydrated: () => false,
      onFinishHydration: (cb) => {
        waiting.add(cb);
        return () => {
          waiting.delete(cb);
        };
      },
    };
    stop = startWorkoutPresence();
    expect(seen.open).toEqual([]);
    expect(seen.dnd).toEqual([]);
    // The saved choices are read: the open switch off, "Ring through Do Not Disturb" on.
    useRestAlertPrefs.setState({ watchOpen: false, ringThroughDnd: true });
    for (const cb of [...waiting]) cb();
    expect(seen.open.at(-1)).toBe(false);
    expect(seen.dnd.at(-1)).toBe(true);
    // Never the defaults, not even for a moment.
    expect(seen.open).not.toContain(true);
    expect(seen.dnd).not.toContain(false);
    expect(waiting.size).toBe(0);
  });

  it('stopped before the saved choices are read: nothing is sent later', () => {
    const waiting = new Set<() => void>();
    store.persist = {
      hasHydrated: () => false,
      onFinishHydration: (cb) => {
        waiting.add(cb);
        return () => {
          waiting.delete(cb);
        };
      },
    };
    startWorkoutPresence()();
    expect(waiting.size).toBe(0);
    expect(seen.open).toEqual([]);
    expect(seen.dnd).toEqual([]);
  });

  it('the start time goes before the live card, so the first item about a workout names it', () => {
    nativeCard = true;
    const before = useActiveWorkout.getState();
    useActiveWorkout.setState({ startedAt: 1_760_000_000_000, exercises: [] } as never);
    stop = startWorkoutPresence();
    expect(seen.link).toEqual(['start 1760000000000', 'show']);
    // Stopped before the stand-in store is put back, so nothing is posted for it.
    stop();
    stop = () => undefined;
    useActiveWorkout.setState({ startedAt: undefined, exercises: before.exercises } as never);
  });

  it('with no native rest module (an iPhone) the two calls do nothing', async () => {
    const real = await vi.importActual<typeof import('@/tracker/services/restCard')>('@/tracker/services/restCard');
    expect(() => real.setWatchOpenNative(false)).not.toThrow();
    expect(() => real.setWatchWorkoutNative(1_760_000_000_000)).not.toThrow();
  });
});
