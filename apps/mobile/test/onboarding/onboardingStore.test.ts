/**
 * Phase O2 (W1) — the boot gate.
 *
 * `status` decides whether a member sees the first-run welcome screen or their
 * app, and completing the welcome screen wipes the database. So the dangerous
 * case is not "does onboarding work" but "can the app EVER show a first-run
 * screen to someone who already has training". These tests pin that it can't.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  state: {
    hasProfile: false,
    demo: false,
    throwOnRead: false,
    completeError: null as Error | null,
    completed: 0,
    erased: 0,
    demoLoaded: 0,
    resets: 0,
    eraseFailed: [] as string[],
    eraseError: null as Error | null,
    // R-1270: what ran, in its order; is a workout open; how often `discard` still fails; what the watch's step gives back.
    order: [] as string[],
    workoutOpen: false,
    discardFails: 0,
    watchFailed: [] as string[],
  },
  // Declared inside vi.hoisted so the mock factory (also hoisted) can reference it.
  FakeExistingDataError: class FakeExistingDataError extends Error {},
}));

vi.mock('@/onboarding/db/dataActions', () => ({
  ExistingDataError: h.FakeExistingDataError,
  hasMemberProfile: async () => {
    if (h.state.throwOnRead) throw new Error('database is locked');
    return h.state.hasProfile;
  },
  isDemoData: async () => {
    if (h.state.throwOnRead) throw new Error('database is locked');
    return h.state.demo;
  },
  completeOnboarding: async () => {
    if (h.state.completeError) throw h.state.completeError;
    h.state.completed += 1;
    h.state.hasProfile = true;
  },
  eraseAllData: async () => {
    if (h.state.eraseError) throw h.state.eraseError;
    h.state.erased += 1;
    h.state.hasProfile = false;
    h.state.demo = false;
    return h.state.eraseFailed;
  },
  loadDemoData: async () => {
    h.state.demoLoaded += 1;
    h.state.hasProfile = true;
    h.state.demo = true;
  },
}));

// The caches reset() touches — each records that it ran, and the workout draft can
// be made to fail so we can prove a committed wipe is not reported as a failure.
const failing = { discard: false };
/** R-1132 (D7b): what the store was told of the saved workout ("Your earlier workout is saved"). */
const savedWorkout: (string | undefined)[] = [];
vi.mock('@/tracker/store/activeWorkoutStore', () => ({
  useActiveWorkout: {
    setState: (s: { savedWorkout?: string }) => void savedWorkout.push(s.savedWorkout),
    getState: () => ({
      active: h.state.workoutOpen,
      discard: async () => {
        h.state.resets += 1;
        h.state.order.push('workout');
        if (failing.discard) throw new Error('meta write failed');
        if (h.state.discardFails > 0) {
          h.state.discardFails -= 1;
          throw new Error('meta write failed');
        }
        h.state.workoutOpen = false;
      },
    }),
  },
}));
vi.mock('@/tracker/store/restTimerStore', () => ({
  useRestTimer: { getState: () => ({ skip: () => void h.state.order.push('rest') }) },
}));
vi.mock('@/store/chatStore', () => ({
  useChat: { getState: () => ({ load: async () => undefined }) },
}));
vi.mock('@/store/dashboardStore', () => ({
  useDashboard: { getState: () => ({ refresh: async () => undefined }) },
}));
// v0.25.1: the body figure the member chose in Profile.
const prefs = vi.hoisted(() => ({ figure: 'female' as 'male' | 'female' }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({
  useTrackerPrefs: { getState: () => ({ setBodyFigure: (f: 'male' | 'female') => (prefs.figure = f) }) },
}));

// R-632: the phone clean-up after an erase (reminders, Health Connect, widgets, shortcuts), the pop-ups
// waiting or shown, and the pop-up address retried at start.
const phone = vi.hoisted(() => ({ afterErase: 0, retries: 0, notesForgotten: 0, kept: [] as string[][], leftRetries: [] as boolean[] }));
vi.mock('@/tracker/phone/phoneSync', () => ({
  phoneAfterErase: async () => {
    phone.afterErase += 1;
  },
}));
vi.mock('@/onboarding/eraseDevice', () => ({
  retryForgetPushAddress: async () => {
    phone.retries += 1;
  },
  forgetPushRetryNote: async () => {
    phone.notesForgotten += 1;
  },
  // R-680: what still failed after Try again is kept, and tried again at the next start.
  keepEraseLeft: async (failed: string[]) => {
    phone.kept.push(failed);
  },
  retryEraseLeft: async (opts: { hasProfile: boolean }) => {
    phone.leftRetries.push(opts.hasProfile);
  },
  // R-1270: the watch is told to forget its copy.
  eraseWatchCopy: async () => {
    h.state.order.push('watch');
    return h.state.watchFailed;
  },
}));
vi.mock('expo-notifications', async () => (await import('./eraseFakes')).fakeNative);
const look = vi.hoisted(() => ({ choices: [] as string[] }));
vi.mock('@/theme/appearance', () => ({ setLookChoice: (c: string) => void look.choices.push(c) }));

import { notifications, resetFakes } from './eraseFakes';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import type { OnboardingInput } from '@/onboarding/form';
import { usePickStore } from '@/tracker/store/pickStore';

const INPUT = {
  name: 'Rahul Sharma',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 0,
  heightCm: 0,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
} satisfies OnboardingInput;

beforeEach(() => {
  h.state.hasProfile = false;
  h.state.demo = false;
  h.state.throwOnRead = false;
  h.state.completeError = null;
  h.state.completed = 0;
  h.state.erased = 0;
  h.state.demoLoaded = 0;
  h.state.resets = 0;
  h.state.eraseFailed = [];
  h.state.eraseError = null;
  h.state.order = [];
  h.state.workoutOpen = false;
  h.state.discardFails = 0;
  h.state.watchFailed = [];
  failing.discard = false;
  useOnboarding.setState({ status: 'loading', demo: false, busy: false });
});

describe('boot', () => {
  it('shows the welcome flow only when there is genuinely no profile', async () => {
    await useOnboarding.getState().boot();
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('goes straight into the app when a profile exists (every pre-O2 install)', async () => {
    h.state.hasProfile = true;
    await useOnboarding.getState().boot();
    expect(useOnboarding.getState().status).toBe('ready');
  });

  it('NEVER falls back to the welcome flow when the read fails', async () => {
    // A first-run screen over a device full of real training would invite the
    // member to "set up", and setting up wipes. Retry instead.
    h.state.hasProfile = true;
    h.state.throwOnRead = true;
    await useOnboarding.getState().boot();
    expect(useOnboarding.getState().status).toBe('error');
  });

  it('recovers from the error state once the read works again', async () => {
    h.state.hasProfile = true;
    h.state.throwOnRead = true;
    await useOnboarding.getState().boot();
    h.state.throwOnRead = false;
    await useOnboarding.getState().boot();
    expect(useOnboarding.getState().status).toBe('ready');
  });

  it('carries the demo flag through', async () => {
    h.state.hasProfile = true;
    h.state.demo = true;
    await useOnboarding.getState().boot();
    expect(useOnboarding.getState().demo).toBe(true);
  });
});

describe('complete', () => {
  it('enters the app and clears the demo flag', async () => {
    await useOnboarding.getState().complete(INPUT);
    expect(h.state.completed).toBe(1);
    expect(useOnboarding.getState()).toMatchObject({ status: 'ready', demo: false, busy: false });
  });

  it('re-boots into the app (rather than surfacing an error) when the DB turns out to hold data', async () => {
    h.state.completeError = new h.FakeExistingDataError();
    h.state.hasProfile = true;
    await useOnboarding.getState().complete(INPUT);
    expect(useOnboarding.getState().status).toBe('ready');
    expect(useOnboarding.getState().busy).toBe(false);
  });

  it('rethrows a genuine write failure and stays on the welcome screen', async () => {
    useOnboarding.setState({ status: 'welcome' });
    h.state.completeError = new Error('disk full');
    await expect(useOnboarding.getState().complete(INPUT)).rejects.toThrow('disk full');
    expect(useOnboarding.getState()).toMatchObject({ status: 'welcome', busy: false });
  });
});

describe('erase / loadDemo', () => {
  it('erase returns to the welcome flow', async () => {
    useOnboarding.setState({ status: 'ready', demo: true });
    await useOnboarding.getState().erase();
    expect(h.state.erased).toBe(1);
    expect(useOnboarding.getState()).toMatchObject({ status: 'welcome', demo: false, busy: false });
  });

  it('v0.25.1 review: erase puts the body figure back on the default (before: the next member kept the last one\'s)', async () => {
    prefs.figure = 'female';
    useOnboarding.setState({ status: 'ready' });
    await useOnboarding.getState().erase();
    expect(prefs.figure).toBe('male');
    // Loading demo data is not an erase: the figure stays as chosen.
    prefs.figure = 'female';
    await useOnboarding.getState().loadDemo();
    expect(prefs.figure).toBe('female');
  });

  // R-1406 (phone run 52414355565): "Chest" was still ticked on the first page of the next member.
  it('R-1406: an erase, the demo load and the end of the welcome leave no body part or exercise ticked', async () => {
    const tick = () => usePickStore.setState({ parts: ['chest'], picks: ['a'] });
    const ticked = () => [usePickStore.getState().parts, usePickStore.getState().picks];
    tick();
    expect(ticked()).toEqual([['chest'], ['a']]);
    await useOnboarding.getState().erase();
    expect(ticked()).toEqual([[], []]);
    tick();
    await useOnboarding.getState().loadDemo();
    expect(ticked()).toEqual([[], []]);
    tick();
    await useOnboarding.getState().complete(INPUT);
    expect(ticked()).toEqual([[], []]);
  });

  it('R-1132: an erase and the demo load clear the saved workout, so its card goes; the end of the welcome does not say so', async () => {
    useOnboarding.setState({ status: 'ready' });
    savedWorkout.length = 0;
    await useOnboarding.getState().erase();
    expect(savedWorkout).toEqual(['none']);
    await useOnboarding.getState().loadDemo();
    expect(savedWorkout).toEqual(['none', 'none']);
  });

  it('a cache-reset failure does NOT report the committed erase as failed', async () => {
    // Reporting "could not erase" over an emptied database would tell the member
    // nothing happened and invite them to run it again.
    useOnboarding.setState({ status: 'ready' });
    failing.discard = true;
    await expect(useOnboarding.getState().erase()).resolves.toEqual([]);
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('audit H1: leaves for the welcome screen only after a full erase', async () => {
    useOnboarding.setState({ status: 'ready', demo: true });
    const left: string[] = [];
    await expect(
      useOnboarding.getState().erase({
        beforeWelcome: () => {
          left.push(useOnboarding.getState().status);
        },
      }),
    ).resolves.toEqual([]);
    // The screen was left while the app was still showing (before the welcome screen replaced it).
    expect(left).toEqual(['ready']);
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('audit H1: a step left behind keeps the member on the screen and names it', async () => {
    useOnboarding.setState({ status: 'ready', demo: true });
    h.state.eraseFailed = ['ai-keys', 'drive-link'];
    const leave = vi.fn();
    await expect(useOnboarding.getState().erase({ beforeWelcome: leave })).resolves.toEqual(['ai-keys', 'drive-link']);
    expect(leave).not.toHaveBeenCalled();
    expect(useOnboarding.getState()).toMatchObject({ status: 'ready', demo: false, busy: false });
    // R-680: "Try again" failed too: the welcome screen follows, after leaving (the step is kept for the next start).
    await useOnboarding.getState().welcomeAfterErase(leave);
    expect(leave).toHaveBeenCalledTimes(1);
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('R-680: a step still failing on the last try is kept for the next start, and the welcome screen follows', async () => {
    useOnboarding.setState({ status: 'ready', demo: true });
    phone.kept = [];
    h.state.eraseFailed = ['progress-photos'];
    const leave = vi.fn();
    await expect(useOnboarding.getState().erase({ beforeWelcome: leave, lastTry: true })).resolves.toEqual(['progress-photos']);
    expect(phone.kept).toEqual([['progress-photos']]);
    expect(leave).toHaveBeenCalledTimes(1);
    expect(useOnboarding.getState()).toMatchObject({ status: 'welcome', demo: false, busy: false });
  });

  it('R-680: the first try that fails keeps nothing and stays put (the screen offers Try again)', async () => {
    useOnboarding.setState({ status: 'ready' });
    phone.kept = [];
    h.state.eraseFailed = ['progress-photos'];
    await useOnboarding.getState().erase({ beforeWelcome: vi.fn() });
    expect(phone.kept).toEqual([]);
    expect(useOnboarding.getState().status).toBe('ready');
  });

  // R-704 P1 (docs/designs/R-704.md): the first screen after a full erase shows the card's done line in a short bar.
  it('R-704: a full erase leaves its done line for the first screen, with a few seconds on its clock', async () => {
    useOnboarding.setState({ status: 'ready', erasedNote: null });
    const before = Date.now();
    await useOnboarding.getState().erase({ beforeWelcome: vi.fn(), doneLine: 'Everything erased.' });
    const note = useOnboarding.getState().erasedNote;
    expect(note?.line).toBe('Everything erased.');
    expect(note!.until).toBeGreaterThanOrEqual(before + 4000);
  });

  it('R-704: no bar when something stayed on the last try, when the first try failed, or with no done line', async () => {
    const noteOf = () => (useOnboarding.getState() as unknown as { erasedNote?: unknown }).erasedNote;
    useOnboarding.setState({ status: 'ready', erasedNote: null } as never);
    h.state.eraseFailed = ['progress-photos'];
    await useOnboarding.getState().erase({ beforeWelcome: vi.fn(), lastTry: true, doneLine: 'Everything erased.' } as never);
    expect(useOnboarding.getState().status).toBe('welcome');
    expect(noteOf()).toBeNull();
    // G5 code review: start from a live note, so a first-try failure must clear it (not merely leave none).
    useOnboarding.setState({ status: 'ready', erasedNote: { line: 'Everything erased.', until: Date.now() + 5000 } } as never);
    await useOnboarding.getState().erase({ beforeWelcome: vi.fn(), doneLine: 'Everything erased.' } as never);
    expect(noteOf()).toBeNull();
    h.state.eraseFailed = [];
    useOnboarding.setState({ status: 'ready' });
    await useOnboarding.getState().erase({ beforeWelcome: vi.fn() });
    expect(noteOf()).toBeNull();
  });

  it('audit H1: a database that could not be wiped throws, and nothing moves', async () => {
    useOnboarding.setState({ status: 'ready' });
    h.state.eraseError = new Error('disk I/O error');
    const leave = vi.fn();
    await expect(useOnboarding.getState().erase({ beforeWelcome: leave })).rejects.toThrow('disk I/O error');
    expect(leave).not.toHaveBeenCalled();
    expect(useOnboarding.getState()).toMatchObject({ status: 'ready', busy: false });
  });

  it('loadDemo enters the app flagged as demo', async () => {
    await useOnboarding.getState().loadDemo();
    expect(h.state.demoLoaded).toBe(1);
    expect(useOnboarding.getState()).toMatchObject({ status: 'ready', demo: true, busy: false });
  });

  it('drops the in-memory caches on every destructive action', async () => {
    await useOnboarding.getState().erase();
    await useOnboarding.getState().loadDemo();
    await useOnboarding.getState().complete(INPUT);
    expect(h.state.resets).toBe(3);
  });

  it('refreshDemoFlag re-reads the flag (a restore can clear it mid-session)', async () => {
    useOnboarding.setState({ demo: true });
    h.state.demo = false;
    await useOnboarding.getState().refreshDemoFlag();
    expect(useOnboarding.getState().demo).toBe(false);
  });
});

describe('R-1270: an erase also clears the watch', () => {
  beforeEach(() => {
    phone.kept = [];
    useOnboarding.setState({ status: 'ready' });
  });

  it('the watch is told once, after the rest and the workout are gone', async () => {
    h.state.workoutOpen = true;
    await expect(useOnboarding.getState().erase()).resolves.toEqual([]);
    expect(h.state.order).toEqual(['rest', 'workout', 'watch']);
    expect(h.state.resets).toBe(1);
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('a "forget" that could not be given to the phone counts as a failed step: Try again, then kept for the next start', async () => {
    h.state.watchFailed = ['watch'];
    await expect(useOnboarding.getState().erase()).resolves.toEqual(['watch']);
    expect(useOnboarding.getState().status).toBe('ready');
    expect(phone.kept).toEqual([]);
    await expect(useOnboarding.getState().erase({ lastTry: true })).resolves.toEqual(['watch']);
    expect(phone.kept).toEqual([['watch']]);
    expect(useOnboarding.getState().status).toBe('welcome');
  });

  it('it comes after the other steps that failed', async () => {
    h.state.eraseFailed = ['ai-keys'];
    h.state.watchFailed = ['watch'];
    await expect(useOnboarding.getState().erase()).resolves.toEqual(['ai-keys', 'watch']);
  });

  it('a workout that could not be closed is closed once more, and then the watch is told', async () => {
    h.state.workoutOpen = true;
    h.state.discardFails = 1;
    await expect(useOnboarding.getState().erase()).resolves.toEqual([]);
    expect(h.state.order).toEqual(['rest', 'workout', 'workout', 'watch']);
  });

  it('a workout that stays open: the watch is not told, and the step counts as failed', async () => {
    h.state.workoutOpen = true;
    h.state.discardFails = 2;
    await expect(useOnboarding.getState().erase()).resolves.toEqual(['watch']);
    expect(h.state.order).toEqual(['rest', 'workout', 'workout']);
    expect(useOnboarding.getState().status).toBe('ready');
  });

  it('negative: nothing was erased, the demo was loaded or the welcome was finished: the watch is not told', async () => {
    h.state.eraseError = new Error('disk I/O error');
    await expect(useOnboarding.getState().erase()).rejects.toThrow('disk I/O error');
    await useOnboarding.getState().loadDemo();
    await useOnboarding.getState().complete(INPUT);
    expect(h.state.order).not.toContain('watch');
  });
});

describe('R-632: the phone after an erase', () => {
  beforeEach(() => {
    phone.afterErase = 0;
    phone.retries = 0;
    phone.notesForgotten = 0;
    look.choices = [];
    resetFakes();
  });

  it('the phone clean-up runs even when the workout reset before it fails (before: one try skipped it)', async () => {
    useOnboarding.setState({ status: 'ready' });
    failing.discard = true;
    await useOnboarding.getState().erase();
    expect(phone.afterErase).toBe(1);
  });

  it('every waiting reminder is cancelled and every shown pop-up cleared', async () => {
    useOnboarding.setState({ status: 'ready' });
    await useOnboarding.getState().erase();
    expect(notifications.cancelAllScheduledNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(notifications.dismissAllNotificationsAsync).toHaveBeenCalledTimes(1);
  });

  it('finishing the welcome screen forgets an offline erase\'s pop-up note, so the next start keeps the new person\'s address', async () => {
    await useOnboarding.getState().complete(INPUT);
    expect(phone.notesForgotten).toBe(1);
  });

  it('finishing the welcome screen never cancels pop-ups (a gym joined there sets its reminders)', async () => {
    await useOnboarding.getState().complete(INPUT);
    expect(notifications.cancelAllScheduledNotificationsAsync).not.toHaveBeenCalled();
  });

  it('the look is shown as "Automatic" once the welcome screen is up, not while the Erase screen still talks', async () => {
    useOnboarding.setState({ status: 'ready' });
    h.state.eraseFailed = ['ai-keys'];
    await useOnboarding.getState().erase();
    expect(look.choices).toEqual([]);
    await useOnboarding.getState().welcomeAfterErase();
    expect(look.choices).toEqual(['system']);
    h.state.eraseFailed = [];
    await useOnboarding.getState().erase();
    expect(look.choices).toEqual(['system', 'system']);
  });

  it('loading the demo never changes the look', async () => {
    await useOnboarding.getState().loadDemo();
    expect(look.choices).toEqual([]);
  });

  it('R-680: each start finishes an erase that kept failing, told whether the phone has a profile', async () => {
    phone.leftRetries = [];
    h.state.hasProfile = false;
    await useOnboarding.getState().boot();
    h.state.hasProfile = true;
    await useOnboarding.getState().boot();
    await new Promise((r) => setTimeout(r, 0));
    expect(phone.leftRetries).toEqual([false, true]);
  });

  it('each start tries again to drop a pop-up address an offline erase left', async () => {
    h.state.hasProfile = true;
    await useOnboarding.getState().boot();
    await new Promise((r) => setTimeout(r, 0));
    expect(phone.retries).toBe(1);
  });
});
